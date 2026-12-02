import React, { useEffect, useRef, useState } from "react";
import {
  Building2,
  Check,
  Home,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  RotateCw,
} from "lucide-react";
import {
  distanceMeters,
  type CheckInLocation,
  type OfficeGeofence,
} from "../../shared/attendance.ts";
import { useWorkspace } from "../context/WorkspaceContext.tsx";

type Point = { latitude: number; longitude: number };
type Fix = Point & { accuracyMeters: number; capturedAt: number };
type Mode = CheckInLocation["mode"];

function useDevicePosition(th: boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  function locate() {
    const id = ++request.current;
    setError("");
    setFix(null);
    if (!window.isSecureContext || !navigator.geolocation) {
      setPending(false);
      setError(
        th
          ? "เปิดหน้านี้ผ่าน HTTPS ในเบราว์เซอร์ที่รองรับตำแหน่งที่ตั้ง"
          : "Open this page over HTTPS in a browser that supports location.",
      );
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (id !== request.current) return;
        const { latitude, longitude, accuracy } = position.coords;
        setPending(false);
        if (
          ![latitude, longitude, accuracy].every(Number.isFinite) ||
          accuracy < 0
        ) {
          setError(
            th
              ? "พิกัดจากอุปกรณ์ไม่สมบูรณ์ ลองดึงอีกครั้ง"
              : "The device returned an invalid location. Try again.",
          );
          return;
        }
        setFix({
          latitude,
          longitude,
          accuracyMeters: accuracy,
          capturedAt: position.timestamp,
        });
      },
      (err) => {
        if (id !== request.current) return;
        setPending(false);
        if (err.code === 1)
          setError(
            th
              ? "กรุณาเปิดสิทธิ์ตำแหน่งที่ตั้งของเว็บไซต์ในเบราว์เซอร์ แล้วกดดึงพิกัดอีกครั้ง"
              : "Allow location in your browser settings, then try again.",
          );
        else if (err.code === 3)
          setError(
            th
              ? "การค้นหาตำแหน่งหมดเวลา โปรดลองอีกครั้ง"
              : "Location request timed out. Please try again.",
          );
        else
          setError(
            th
              ? "อุปกรณ์หาตำแหน่งไม่พบ เปิดบริการตำแหน่งแล้วลองอีกครั้ง"
              : "Location unavailable. Turn on device location and try again.",
          );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }
  return { fix, pending, error, locate };
}

const radiusText = (meters: number, th: boolean) =>
  meters >= 1000
    ? (meters / 1000).toLocaleString(th ? "th-TH" : "en-GB", {
        maximumFractionDigits: 3,
      }) + (th ? " กม." : " km")
    : meters.toLocaleString(th ? "th-TH" : "en-GB", {
        maximumFractionDigits: 1,
      }) + (th ? " ม." : " m");

function Coordinates({ point }: { point: Point }) {
  return (
    <span className="geo-coordinates">
      {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
    </span>
  );
}

// The tile provider receives tile indices. The exact marker and accuracy circle are drawn on the device.
function LocationMap({
  point,
  th,
  radius,
}: {
  point: Point;
  th: boolean;
  radius?: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(15);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!viewport.current) return;
    const element = viewport.current;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setFailed(false), [zoom, point.latitude, point.longitude]);
  const height = 220,
    count = 2 ** zoom;
  const polar = Math.abs(point.latitude) > 85.0511;
  const lat =
    (Math.max(-85.0511, Math.min(85.0511, point.latitude)) * Math.PI) / 180;
  const x = ((point.longitude + 180) / 360) * count * 256;
  const y = ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * count * 256;
  const left = x - width / 2,
    top = y - height / 2;
  const tiles: React.ReactNode[] = [];
  for (
    let i = Math.floor(left / 256);
    width > 0 && !polar && i < Math.ceil((left + width) / 256);
    i++
  ) {
    for (
      let j = Math.max(0, Math.floor(top / 256));
      j < Math.min(count, Math.ceil((top + height) / 256));
      j++
    ) {
      tiles.push(
        <img
          key={zoom + "/" + i + "/" + j}
          alt=""
          draggable={false}
          src={
            "https://tile.openstreetmap.org/" +
            zoom +
            "/" +
            (((i % count) + count) % count) +
            "/" +
            j +
            ".png"
          }
          referrerPolicy="strict-origin-when-cross-origin"
          onError={() => setFailed(true)}
          style={{ left: i * 256 - left, top: j * 256 - top }}
        />,
      );
    }
  }
  const circle = radius
    ? Math.min(
        (2 * radius * count * 256) / (40075016.686 * Math.cos(lat)),
        2 * Math.max(width, height),
      )
    : 0;
  return (
    <div
      className="geo-map"
      ref={viewport}
      aria-label={th ? "แผนที่ตำแหน่ง" : "Location map"}
    >
      {tiles}
      {!polar && circle > 0 && (
        <span
          aria-hidden="true"
          className="geo-circle"
          style={{ width: circle, height: circle }}
        />
      )}
      <span aria-hidden="true" className="geo-pin">
        <MapPin size={23} fill="currentColor" />
      </span>
      <div className="geo-zoom">
        <button
          type="button"
          disabled={zoom >= 18}
          aria-label={th ? "ซูมเข้า" : "Zoom in"}
          onClick={() => setZoom((z) => z + 1)}
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          disabled={zoom <= 2}
          aria-label={th ? "ซูมออก" : "Zoom out"}
          onClick={() => setZoom((z) => z - 1)}
        >
          <Minus size={16} />
        </button>
      </div>
      {(polar || failed) && (
        <small className="geo-tile-status">
          {th
            ? "โหลดแผนที่บริเวณนี้ไม่ได้ ดูพิกัดด้านล่าง"
            : "Map unavailable here. Coordinates are shown below."}
        </small>
      )}
      <a
        className="geo-attribution"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}

export function LocationCheckIn({
  office,
  busy,
  onCheckIn,
}: {
  office: OfficeGeofence | null;
  busy: boolean;
  onCheckIn: (location: CheckInLocation) => Promise<void>;
}) {
  const { lang } = useWorkspace(),
    th = lang === "th";
  const [mode, setMode] = useState<Mode | null>(null);
  const { fix, pending, error, locate } = useDevicePosition(th);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    if (!fix) return;
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.max(0, fix.capturedAt + 120000 - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [fix]);
  const distance =
    mode === "office" && fix && office ? distanceMeters(fix, office) : null;
  const within =
    mode === "wfh" ||
    (mode === "office" &&
      office &&
      distance !== null &&
      distance <= office.radiusMeters);
  const valid = !!(mode && fix && within && !pending && !busy && !expired);
  function select(next: Mode) {
    setMode(next);
    locate();
  }
  return (
    <div className="geo-checkin">
      <fieldset disabled={busy} className="geo-choice">
        <legend>{th ? "วันนี้ทำงานที่ไหน" : "Where are you working?"}</legend>
        <button
          type="button"
          disabled={!office}
          aria-pressed={mode === "office"}
          onClick={() => select("office")}
        >
          <Building2 size={17} />
          {th ? "เข้าออฟฟิศ" : "Office"}
        </button>
        <button
          type="button"
          aria-pressed={mode === "wfh"}
          onClick={() => select("wfh")}
        >
          <Home size={17} />
          WFH
        </button>
      </fieldset>
      {!office && (
        <p className="att-note">
          {th
            ? "HR ยังไม่ได้ตั้งพิกัดออฟฟิศ"
            : "HR has not set the office location yet."}
        </p>
      )}
      {!mode && (
        <p className="att-note">
          {th
            ? "เลือกเพื่อดึงพิกัดครั้งนี้ ตอน WFH จะแสดงแผนที่จาก OpenStreetMap"
            : "Choose a workplace to get your current position. WFH displays an OpenStreetMap."}
        </p>
      )}
      <div aria-live="polite">
        {pending && (
          <p className="att-note">
            <LocateFixed size={14} />{" "}
            {th
              ? "กำลังค้นหาพิกัดจากอุปกรณ์…"
              : "Getting your device location…"}
          </p>
        )}
        {error && <p className="geo-warning">{error}</p>}
        {fix && mode === "wfh" && (
          <LocationMap point={fix} radius={fix.accuracyMeters} th={th} />
        )}
        {fix && (
          <p className="geo-fix">
            <MapPin size={15} />
            <Coordinates point={fix} /> · {th ? "ความแม่นยำ" : "Accuracy"} ±
            {radiusText(fix.accuracyMeters, th)}
          </p>
        )}
        {distance !== null && office && (
          <p className={within ? "geo-good" : "geo-warning"}>
            {(within
              ? th
                ? "อยู่ในรัศมี"
                : "Inside office radius"
              : th
                ? "อยู่นอกรัศมี"
                : "Outside office radius") +
              " · " +
              (th ? "ห่างออฟฟิศ " : "Distance ") +
              radiusText(distance, th) +
              " / " +
              (th ? "รัศมี " : "radius ") +
              radiusText(office.radiusMeters, th)}
          </p>
        )}
        {fix && expired && (
          <p className="geo-warning">
            {th
              ? "พิกัดหมดอายุ ดึงพิกัดใหม่ก่อนเข้างาน"
              : "This location has expired. Get a fresh location to clock in."}
          </p>
        )}
      </div>
      <div className="att-clock-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!valid}
          onClick={() => {
            if (valid && mode && fix) {
              if (Date.now() - fix.capturedAt > 120000) {
                setExpired(true);
                return;
              }
              void onCheckIn({
                mode,
                latitude: fix.latitude,
                longitude: fix.longitude,
                accuracyMeters: fix.accuracyMeters,
              });
            }
          }}
        >
          <Check size={16} />
          {th ? "เข้างาน" : "Clock in"}
        </button>
        {mode && (
          <button
            type="button"
            className="btn"
            disabled={pending || busy}
            onClick={locate}
          >
            <RotateCw size={15} />
            {th ? "ดึงพิกัดอีกครั้ง" : "Get location again"}
          </button>
        )}
      </div>
    </div>
  );
}

export function OfficeLocationSettings() {
  const { snapshot, client, lang, runAction } = useWorkspace(),
    th = lang === "th";
  const saved = snapshot.settings.officeGeofence;
  const [latitude, setLatitude] = useState(saved ? String(saved.latitude) : "");
  const [longitude, setLongitude] = useState(
    saved ? String(saved.longitude) : "",
  );
  const [radius, setRadius] = useState(
    saved ? String(saved.radiusMeters) : "100",
  );
  const [unit, setUnit] = useState<"m" | "km">("m");
  const [busy, setBusy] = useState(false),
    [map, setMap] = useState(false);
  const { fix, pending, error, locate } = useDevicePosition(th);
  useEffect(() => {
    if (fix) {
      setLatitude(fix.latitude.toFixed(6));
      setLongitude(fix.longitude.toFixed(6));
    }
  }, [fix]);
  const point = { latitude: Number(latitude), longitude: Number(longitude) };
  const validPoint =
    latitude.trim() !== "" &&
    longitude.trim() !== "" &&
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180;
  const meters = Number(radius) * (unit === "km" ? 1000 : 1);
  const valid = validPoint && Number.isFinite(meters) && meters > 0;
  async function save(office: OfficeGeofence | null) {
    setBusy(true);
    try {
      const result = await runAction(
        () => client.updateOfficeGeofence(office),
        th ? "บันทึกพิกัดออฟฟิศแล้ว" : "Office location saved",
      );
      if (office === null && result !== undefined) {
        setLatitude("");
        setLongitude("");
        setMap(false);
      }
    } finally {
      setBusy(false);
    }
  }
  function switchUnit(value: "m" | "km") {
    if (value === unit) return;
    if (radius !== "" && Number.isFinite(meters))
      setRadius(
        String(Number((meters / (value === "km" ? 1000 : 1)).toPrecision(12))),
      );
    setUnit(value);
  }
  return (
    <form
      className="card geo-office-settings"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) void save({ ...point, radiusMeters: meters });
      }}
    >
      <div className="att-clock-head">
        <h2>
          <Building2 size={20} />
          {th ? "จุดเช็คอินออฟฟิศ" : "Office check-in location"}
        </h2>
        <button
          type="button"
          className="btn"
          disabled={busy || pending}
          onClick={locate}
        >
          <LocateFixed size={16} />
          {th ? "ใช้พิกัดปัจจุบัน" : "Use current location"}
        </button>
      </div>
      <p className="att-note">
        {th
          ? "พนักงานเข้าออฟฟิศต้องเช็คอินภายในรัศมีนี้"
          : "Office check-ins must be within this distance of the office."}
      </p>
      {saved && (
        <p className="geo-saved">
          {th ? "จุดที่ใช้งาน" : "Active location"} ·{" "}
          <Coordinates point={saved} /> · {radiusText(saved.radiusMeters, th)}
        </p>
      )}
      <p className="geo-device-status" aria-live="polite">
        {pending
          ? th
            ? "กำลังค้นหาพิกัด…"
            : "Getting device location…"
          : error}
      </p>
      <fieldset disabled={busy || pending} className="geo-office-fields">
        <label>
          {th ? "ละติจูด" : "Latitude"}
          <input
            className="input"
            type="number"
            min="-90"
            max="90"
            step="any"
            required
            placeholder="-90 … 90"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
          />
        </label>
        <label>
          {th ? "ลองจิจูด" : "Longitude"}
          <input
            className="input"
            type="number"
            min="-180"
            max="180"
            step="any"
            required
            placeholder="-180 … 180"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
          />
        </label>
        <label>
          {th ? "รัศมีที่อนุญาต" : "Allowed radius"}
          <input
            className="input"
            type="number"
            min="0"
            step="any"
            required
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </label>
        <label>
          {th ? "หน่วยระยะทาง" : "Distance unit"}
          <select
            className="select"
            value={unit}
            onChange={(e) => switchUnit(e.target.value as "m" | "km")}
          >
            <option value="m">{th ? "เมตร" : "Meters"}</option>
            <option value="km">{th ? "กิโลเมตร" : "Kilometers"}</option>
          </select>
        </label>
      </fieldset>
      {map && validPoint && (
        <LocationMap
          th={th}
          point={point}
          radius={meters > 0 ? meters : undefined}
        />
      )}
      <div className="att-clock-actions">
        <button
          className="btn btn-primary"
          disabled={!valid || busy || pending}
          type="submit"
        >
          {th ? "บันทึกจุดเช็คอิน" : "Save office location"}
        </button>
        <button
          className="btn"
          type="button"
          disabled={!validPoint}
          aria-expanded={map}
          onClick={() => setMap(!map)}
        >
          {map
            ? th
              ? "ปิดแผนที่"
              : "Hide map"
            : th
              ? "ดูจุดบนแผนที่"
              : "Preview map"}
        </button>
        {saved && (
          <button
            className="btn"
            type="button"
            disabled={busy || pending}
            onClick={() => {
              if (
                window.confirm(
                  th
                    ? "ปิดการเช็คอินแบบออฟฟิศจนกว่าจะตั้งพิกัดใหม่หรือไม่?"
                    : "Clear the office location and disable office check-ins?",
                )
              )
                void save(null);
            }}
          >
            {th ? "ล้างจุดเช็คอิน" : "Clear office location"}
          </button>
        )}
      </div>
    </form>
  );
}
