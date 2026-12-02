import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";
const themeKey = "siamnext.theme";
const soundKey = "siamnext.sound";
const system = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* The choice still applies in this tab. */
  }
}
function resolvedTheme(): Theme {
  const saved = read(themeKey);
  return saved === "light" || saved === "dark"
    ? saved
    : system.matches
      ? "dark"
      : "light";
}
let preferences = { theme: resolvedTheme(), sound: read(soundKey) !== "off" };
let audio: AudioContext | undefined;
let lastChime = -Infinity;
function apply(theme: Theme, sound: boolean) {
  preferences = { theme, sound };
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  listeners.forEach((listener) => listener());
}
apply(preferences.theme, preferences.sound);
system.addEventListener("change", () => {
  if (!read(themeKey)) apply(resolvedTheme(), preferences.sound);
});
window.addEventListener("storage", (e) => {
  if (e.key === null || e.key === themeKey || e.key === soundKey)
    apply(resolvedTheme(), read(soundKey) !== "off");
});
export function toggleTheme() {
  const theme = preferences.theme === "dark" ? "light" : "dark";
  write(themeKey, theme);
  apply(theme, preferences.sound);
}
function unlockAudio() {
  if (!preferences.sound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
  } catch {
    /* Browsers without available audio still show visual feedback. */
  }
}
window.addEventListener("pointerdown", unlockAudio, { passive: true });
window.addEventListener("keydown", unlockAudio);
export function playNotification(kind: "info" | "error" = "info") {
  if (
    !preferences.sound ||
    audio?.state !== "running" ||
    performance.now() - lastChime < 470
  )
    return;
  lastChime = performance.now();
  const now = audio.currentTime;
  const tone = audio.createOscillator(),
    gain = audio.createGain();
  tone.type = "sine";
  tone.frequency.setValueAtTime(kind === "error" ? 420 : 660, now);
  tone.frequency.setValueAtTime(kind === "error" ? 330 : 880, now + 0.09);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  tone.connect(gain);
  gain.connect(audio.destination);
  tone.onended = () => {
    tone.disconnect();
    gain.disconnect();
  };
  tone.start();
  tone.stop(now + 0.23);
}
export function toggleSound() {
  const sound = !preferences.sound;
  write(soundKey, sound ? "on" : "off");
  apply(preferences.theme, sound);
  if (sound) {
    unlockAudio();
    if (audio)
      void audio
        .resume()
        .then(() => playNotification())
        .catch(() => {});
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useInterfacePreferences() {
  return useSyncExternalStore(subscribe, () => preferences);
}
