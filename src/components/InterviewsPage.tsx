import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, Plus } from 'lucide-react';
import { generateInterviewIcs } from '../../shared/domainEngine.ts';
import { formatDateLocalized } from '../../shared/thaiRules.ts';
import type { Interview, InterviewStatus } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { INTERVIEW_STATUS_LABELS, UI_TEXT } from '../i18n/dictionary.ts';
import { Modal, StatusBadge } from './Common.tsx';

export function InterviewsPage() {
  const { snapshot, lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [statusFilter, setStatusFilter] = useState<'ALL' | InterviewStatus>('ALL');
  const [editing, setEditing] = useState<Interview | null>(null);
  const [showModal, setShowModal] = useState(false);

  const filtered = useMemo(
    () =>
      snapshot.interviews
        .filter((i) => statusFilter === 'ALL' || i.status === statusFilter)
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
    [snapshot.interviews, statusFilter],
  );

  const today = new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Bangkok'});
  const [month,setMonth] = useState(today.slice(0,7));
  const first = new Date(month+'-01T12:00:00Z');
  const monthDays = Array.from({length:new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()},(_,i)=>i+1);
  const interviewDays = new Set(
    snapshot.interviews
      .filter((i) => i.scheduled_at.startsWith(month))
      .map((i) => Number(i.scheduled_at.slice(8, 10))),
  );

  const downloadIcs = (iv: Interview) => {
    const cand = snapshot.candidates.find((c) => c.id === iv.candidate_id);
    const interviewer = snapshot.employees.find((e) => e.id === iv.interviewer_id);
    const ics = generateInterviewIcs(
      iv,
      cand?.full_name ?? 'Candidate',
      interviewer?.full_name_en ?? 'Interviewer',
    );
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${iv.id}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'การนัดหมายและปฏิทิน' : 'INTERVIEW SCHEDULE'}</div>
          <h1 className="page-title">{t.navInterviews}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'จัดตารางสัมภาษณ์ ตรวจสอบเวลาชนกันอัตโนมัติ และส่งออกไฟล์ปฏิทิน .ics'
              : 'Schedule candidate interviews with conflict detection and .ics calendar export.'}
          </p>
        </div>
        <div className="toolbar-group">
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | InterviewStatus)}
          >
            <option value="ALL">{lang === 'th' ? 'ทุกสถานะ' : 'All statuses'}</option>
            <option value="Scheduled">{INTERVIEW_STATUS_LABELS.Scheduled[lang]}</option>
            <option value="Completed">{INTERVIEW_STATUS_LABELS.Completed[lang]}</option>
            <option value="Cancelled">{INTERVIEW_STATUS_LABELS.Cancelled[lang]}</option>
          </select>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditing(null);
              setShowModal(true);
            }}
          >
            <Plus size={14} />
            {lang === 'th' ? 'นัดสัมภาษณ์ใหม่' : 'Plan interview'}
          </button>
        </div>
      </div>

      <div className="overview-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((iv) => {
            const cand = snapshot.candidates.find((c) => c.id === iv.candidate_id);
            const job = snapshot.jobs.find((j) => j.id === cand?.job_id);
            const interviewer = snapshot.employees.find((e) => e.id === iv.interviewer_id);
            return (
              <div key={iv.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <StatusBadge
                        tone={iv.status === 'Scheduled' ? 'blue' : iv.status === 'Completed' ? 'green' : 'red'}
                      >
                        {INTERVIEW_STATUS_LABELS[iv.status][lang]}
                      </StatusBadge>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--blue-deep)' }}>
                        {formatDateLocalized(iv.scheduled_at, lang, snapshot.settings.date_era)} ·{' '}
                        {iv.scheduled_at.slice(11, 16)} ({iv.duration_minutes} {lang === 'th' ? 'นาที' : 'min'})
                      </span>
                    </div>
                    <h3 style={{ margin: 0, fontSize: 15 }}>{iv.title}</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
                      {lang === 'th' ? 'ผู้สมัคร:' : 'Candidate:'} <strong>{cand?.full_name}</strong> (
                      {job ? (lang === 'th' ? job.title_th : job.title_en) : ''})
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--quiet)', marginTop: 2 }}>
                      {lang === 'th' ? 'ผู้สัมภาษณ์:' : 'Interviewer:'}{' '}
                      {lang === 'th' ? interviewer?.full_name_th : interviewer?.full_name_en} · {iv.location}
                    </div>
                    {iv.notes && (
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>{iv.notes}</div>
                    )}
                  </div>

                  <div className="toolbar-group">
                    <button className="btn btn-sm" onClick={() => downloadIcs(iv)}>
                      <Calendar size={13} />
                      {lang === 'th' ? 'เพิ่มลงปฏิทิน (.ics)' : 'Add to calendar'}
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setEditing(iv);
                        setShowModal(true);
                      }}
                    >
                      <Edit3 size={13} />
                      {lang === 'th' ? 'แก้ไข' : 'Edit'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card" style={{ alignSelf: 'start' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>
            <input aria-label="Calendar month" type="month" className="input" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontSize: 11.5 }}>
            {(lang==='th'?['อา','จ','อ','พ','พฤ','ศ','ส']:['Su','Mo','Tu','We','Th','Fr','Sa']).map((d) => (
              <div key={d} style={{ color: 'var(--quiet)', fontWeight: 600, paddingBottom: 4 }}>
                {d}
              </div>
            ))}
            {Array.from({length:first.getUTCDay()},(_,i)=><span key={'blank'+i}/>)}
            {monthDays.map((day) => {
              const isToday = today === month+'-'+String(day).padStart(2,'0');
              const hasInterview = interviewDays.has(day);
              return (
                <div
                  key={day}
                  style={{
                    padding: '6px 0',
                    borderRadius: 8,
                    background: isToday
                      ? '#141414'
                      : hasInterview
                        ? 'var(--blue-wash)'
                        : 'transparent',
                    color: isToday ? '#fff' : hasInterview ? 'var(--blue-deep)' : 'var(--ink)',
                    fontWeight: isToday || hasInterview ? 700 : 400,
                  }}
                >
                  {day}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {showModal && <InterviewModal existing={editing} onClose={() => setShowModal(false)} />}
    </div>
  );
}

function InterviewModal({ existing, onClose }: { existing: Interview | null; onClose: () => void }) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const activeEmps = snapshot.employees.filter((e) => e.status === 'Active');
  const [form, setForm] = useState({
    title: existing?.title ?? 'สัมภาษณ์รอบเทคนิคและวัฒนธรรมองค์กร',
    candidate_id: existing?.candidate_id ?? snapshot.candidates[0]?.id ?? '',
    interviewer_id: existing?.interviewer_id ?? activeEmps[0]?.id ?? '',
    scheduled_at: existing?.scheduled_at ?? new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'})+'T09:00',
    duration_minutes: existing?.duration_minutes ?? 60,
    location: existing?.location ?? 'Google Meet / ห้องประชุมสาทร',
    status: existing?.status ?? ('Scheduled' as InterviewStatus),
    notes: existing?.notes ?? '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () => client.upsertInterview(form, existing?.id),
      lang === 'th' ? 'บันทึกตารางสัมภาษณ์แล้ว' : 'Interview saved',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={existing ? (lang === 'th' ? 'แก้ไขนัดสัมภาษณ์' : 'Edit interview') : lang === 'th' ? 'นัดสัมภาษณ์ใหม่' : 'Plan interview'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="iv-form" type="submit">
            {lang === 'th' ? 'บันทึกนัดหมาย' : 'Save'}
          </button>
        </>
      }
    >
      <form id="iv-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field full">
          <label>{lang === 'th' ? 'หัวข้อการสัมภาษณ์*' : 'Interview Title*'}</label>
          <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ผู้สมัคร*' : 'Candidate*'}</label>
          <select className="select" value={form.candidate_id} onChange={(e) => setForm({ ...form, candidate_id: e.target.value })}>
            {snapshot.candidates.map((c) => (
              <option key={c.id} value={c.id}>{c.full_name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ผู้สัมภาษณ์*' : 'Interviewer*'}</label>
          <select className="select" value={form.interviewer_id} onChange={(e) => setForm({ ...form, interviewer_id: e.target.value })}>
            {activeEmps.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {lang === 'th' ? emp.full_name_th : emp.full_name_en}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'วันและเวลา*' : 'Date & Time*'}</label>
          <input
            className="input"
            type="datetime-local"
            required
            value={form.scheduled_at.slice(0, 16)}
            onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ระยะเวลา (นาที)' : 'Duration (min)'}</label>
          <input
            className="input"
            type="number"
            min={15}
            step={15}
            value={form.duration_minutes}
            onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สถานที่ / ลิงก์ประชุม' : 'Location / Meeting link'}</label>
          <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สถานะ' : 'Status'}</label>
          <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as InterviewStatus })}>
            <option value="Scheduled">{INTERVIEW_STATUS_LABELS.Scheduled[lang]}</option>
            <option value="Completed">{INTERVIEW_STATUS_LABELS.Completed[lang]}</option>
            <option value="Cancelled">{INTERVIEW_STATUS_LABELS.Cancelled[lang]}</option>
          </select>
        </div>
        <div className="field full">
          <label>{lang === 'th' ? 'หมายเหตุสำหรับผู้สัมภาษณ์' : 'Notes'}</label>
          <textarea className="textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
      </form>
    </Modal>
  );
}
