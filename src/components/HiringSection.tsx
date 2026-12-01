import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Search,
  Star,
  Upload,
  UserPlus,
} from 'lucide-react';
import { formatCurrency, formatDateLocalized } from '../../shared/thaiRules.ts';
import type {
  Candidate,
  CandidateSource,
  CandidateStage,
  EmploymentType,
  JobOpening,
  JobStatus,
} from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { EMPLOYMENT_TYPE_LABELS, JOB_STATUS_LABELS, STAGE_LABELS, UI_TEXT } from '../i18n/dictionary.ts';
import { Avatar, Drawer, Modal, StatusBadge } from './Common.tsx';

const STAGES: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];

export function HiringSection({ subRoute }: { subRoute: 'candidates' | 'pipeline' | 'jobs' }) {
  const { snapshot, lang, navigate } = useWorkspace();
  const t = UI_TEXT[lang];
  const openJobs = snapshot.jobs.filter((j) => j.status === 'Open').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'การสรรหาและคัดเลือกบุคลากร' : 'RECRUITING & ATS'}</div>
          <h1 className="page-title">{t.navHiring}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'จัดการผู้สมัครงาน บอร์ดขั้นตอนสรรหาแบบลากวาง และตำแหน่งงานที่เปิดรับในบริษัท'
              : 'Track applicants, drag candidates across stages, and manage open Thai roles.'}
          </p>
        </div>
      </div>

      <div className="subnav-tabs">
        <button
          className={`subnav-tab ${subRoute === 'candidates' ? 'active' : ''}`}
          onClick={() => navigate('/recruitment/candidates')}
        >
          {t.tabCandidates} ({snapshot.candidates.length})
        </button>
        <button
          className={`subnav-tab ${subRoute === 'pipeline' ? 'active' : ''}`}
          onClick={() => navigate('/recruitment/pipeline')}
        >
          {t.tabKanban}
        </button>
        <button
          className={`subnav-tab ${subRoute === 'jobs' ? 'active' : ''}`}
          onClick={() => navigate('/recruitment/jobs')}
        >
          {t.tabJobs} <span className="nav-badge">{openJobs}</span>
        </button>
      </div>

      {subRoute === 'candidates' && <TalentPool />}
      {subRoute === 'pipeline' && <HiringBoard />}
      {subRoute === 'jobs' && <JobOpeningsView />}
    </div>
  );
}

function TalentPool() {
  const { snapshot, lang, client } = useWorkspace();
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState('ALL');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.candidates.filter((c) => {
      if (jobFilter !== 'ALL' && c.job_id !== jobFilter) return false;
      if (stageFilter !== 'ALL' && c.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q)
      );
    });
  }, [snapshot.candidates, search, jobFilter, stageFilter]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const selectedCand = snapshot.candidates.find((c) => c.id === selectedId) ?? null;

  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-group">
          <div className="search-input-wrap">
            <Search size={14} />
            <input
              className="input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={lang === 'th' ? 'ค้นหาชื่อ อีเมล ช่องทาง...' : 'Search candidate...'}
            />
          </div>
          <select
            className="select"
            value={jobFilter}
            onChange={(e) => {
              setJobFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">{lang === 'th' ? 'ทุกตำแหน่งงาน' : 'All positions'}</option>
            {snapshot.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {lang === 'th' ? j.title_th : j.title_en}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">{lang === 'th' ? 'ทุกขั้นตอน' : 'All stages'}</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>
                {STAGE_LABELS[st][lang]}
              </option>
            ))}
          </select>
        </div>

        <div className="toolbar-group">
          <button className="btn" onClick={() => client.downloadExportCsv('candidates', snapshot)}>
            <Download size={14} />
            {lang === 'th' ? 'ส่งออก CSV' : 'Export'}
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <UserPlus size={14} />
            {lang === 'th' ? 'เพิ่มผู้สมัคร' : 'Add talent'}
          </button>
        </div>
      </div>

      <div className="table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{lang === 'th' ? 'ผู้สมัคร' : 'Candidate'}</th>
                <th>{lang === 'th' ? 'ตำแหน่งที่สมัคร' : 'Position'}</th>
                <th>{lang === 'th' ? 'ขั้นตอน' : 'Stage'}</th>
                <th>{lang === 'th' ? 'ช่องทาง' : 'Source'}</th>
                <th>{lang === 'th' ? 'ประสบการณ์' : 'Experience'}</th>
                <th>{lang === 'th' ? 'คะแนน' : 'Rating'}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((cand) => {
                const job = snapshot.jobs.find((j) => j.id === cand.job_id);
                return (
                  <tr key={cand.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(cand.id)}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar name={cand.full_name} color={cand.avatar_color} size={32} />
                        <div>
                          <div style={{ fontWeight: 600 }}>{cand.full_name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>{cand.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>{job ? (lang === 'th' ? job.title_th : job.title_en) : '-'}</td>
                    <td>
                      <StatusBadge
                        tone={
                          cand.stage === 'Hired'
                            ? 'green'
                            : cand.stage === 'Rejected'
                              ? 'red'
                              : cand.stage === 'Offer'
                                ? 'blue'
                                : 'neutral'
                        }
                      >
                        {STAGE_LABELS[cand.stage][lang]}
                      </StatusBadge>
                    </td>
                    <td>{cand.source}</td>
                    <td>
                      {cand.experience_years} {lang === 'th' ? 'ปี' : 'yrs'}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            size={13}
                            fill={i < cand.rating ? '#f59e0b' : 'none'}
                            color={i < cand.rating ? '#f59e0b' : '#cbd5e1'}
                          />
                        ))}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(cand.id);
                        }}
                      >
                        {lang === 'th' ? 'ดูโปรไฟล์' : 'View profile'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="toolbar" style={{ marginTop: 12 }}>
          <span style={{ fontSize: 12, color: 'var(--quiet)' }}>
            {lang === 'th' ? `หน้า ${safePage} จาก ${totalPages}` : `Page ${safePage} of ${totalPages}`}
          </span>
          <div className="toolbar-group">
            <button className="btn btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
              {lang === 'th' ? 'ก่อนหน้า' : 'Previous'}
            </button>
            <button
              className="btn btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              {lang === 'th' ? 'ถัดไป' : 'Next'}
            </button>
          </div>
        </div>
      )}

      {selectedCand && (
        <CandidateDrawer candidate={selectedCand} onClose={() => setSelectedId(null)} />
      )}
      {showAdd && <AddCandidateModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function CandidateDrawer({ candidate, onClose }: { candidate: Candidate; onClose: () => void }) {
  const { snapshot, lang, client, runAction, navigate } = useWorkspace();
  const [tab, setTab] = useState<'overview' | 'interviews' | 'notes'>('overview');
  const [noteInput, setNoteInput] = useState('');

  const job = snapshot.jobs.find((j) => j.id === candidate.job_id);
  const dept = snapshot.departments.find((d) => d.id === job?.department_id);
  const notes = snapshot.candidateNotes.filter((n) => n.candidate_id === candidate.id);
  const interviews = snapshot.interviews.filter((i) => i.candidate_id === candidate.id);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runAction(
      () => client.uploadCandidateResume(candidate.id, file),
      lang === 'th' ? `อัปโหลดเรซูเม่ ${file.name} สำเร็จ` : `Uploaded ${file.name}`,
    );
  };

  return (
    <Drawer title={candidate.full_name} onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name={candidate.full_name} color={candidate.avatar_color} size={46} />
          <div>
            <StatusBadge tone={candidate.stage === 'Hired' ? 'green' : 'blue'}>
              {STAGE_LABELS[candidate.stage][lang]}
            </StatusBadge>
            <div style={{ fontWeight: 600, marginTop: 4 }}>
              {job ? (lang === 'th' ? job.title_th : job.title_en) : ''}
            </div>
            <div style={{ fontSize: 12, color: 'var(--quiet)' }}>
              {dept ? (lang === 'th' ? dept.name_th : dept.name_en) : ''}
            </div>
          </div>
        </div>

        <div className="toolbar-group">
          <button className="btn btn-sm" onClick={() => navigate('/schedule')}>
            {lang === 'th' ? 'นัดสัมภาษณ์' : 'Schedule'}
          </button>
          <button
            className="btn btn-sm btn-blue"
            disabled={candidate.stage === 'Rejected' || Boolean(candidate.hired_employee_id)}
            onClick={() =>
              runAction(
                () => client.hireCandidate(candidate.id),
                lang === 'th'
                  ? `รับ ${candidate.full_name} เข้าทำงานและสร้างทะเบียนพนักงานแล้ว!`
                  : `Hired ${candidate.full_name} into People directory!`,
              )
            }
          >
            <CheckCircle2 size={14} />
            {candidate.hired_employee_id
              ? lang === 'th'
                ? 'รับเข้าทำงานแล้ว'
                : 'Hired'
              : lang === 'th'
                ? 'รับเข้าทำงาน (Hire)'
                : 'Hire'}
          </button>
        </div>
      </div>

      <div className="field" style={{ marginBottom: 14 }}>
        <label>{lang === 'th' ? 'ปรับขั้นตอนการคัดเลือก (Pipeline Stage)' : 'Pipeline Stage'}</label>
        <select
          className="select"
          value={candidate.stage}
          onChange={(e) =>
            runAction(
              () => client.moveCandidateStage(candidate.id, e.target.value as CandidateStage),
              lang === 'th' ? 'อัปเดตขั้นตอนผู้สมัครแล้ว' : 'Stage updated',
            )
          }
        >
          {STAGES.map((st) => (
            <option key={st} value={st}>
              {STAGE_LABELS[st][lang]}
            </option>
          ))}
        </select>
      </div>

      <div className="subnav-tabs" style={{ marginBottom: 14 }}>
        <button className={`subnav-tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          {lang === 'th' ? 'ข้อมูลทั่วไป' : 'Overview'}
        </button>
        <button className={`subnav-tab ${tab === 'interviews' ? 'active' : ''}`} onClick={() => setTab('interviews')}>
          {lang === 'th' ? `สัมภาษณ์ (${interviews.length})` : `Interviews (${interviews.length})`}
        </button>
        <button className={`subnav-tab ${tab === 'notes' ? 'active' : ''}`} onClick={() => setTab('notes')}>
          {lang === 'th' ? `บันทึก (${notes.length})` : `Notes (${notes.length})`}
        </button>
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card card-compact">
            <div className="form-grid">
              <div>
                <div style={{ fontSize: 11, color: 'var(--quiet)' }}>Email</div>
                <div>{candidate.email}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'เบอร์โทร' : 'Phone'}</div>
                <div>{candidate.phone}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'ที่อยู่' : 'Location'}</div>
                <div>{candidate.location}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'ช่องทาง / ประสบการณ์' : 'Source / Exp'}</div>
                <div>
                  {candidate.source} · {candidate.experience_years} {lang === 'th' ? 'ปี' : 'yrs'}
                </div>
              </div>
            </div>
          </div>

          <div className="card card-compact">
            <div className="eyebrow">{lang === 'th' ? 'คะแนนประเมินผู้สมัคร' : 'CANDIDATE RATING'}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 2 }}
                  onClick={() =>
                    runAction(
                      () => client.updateCandidate(candidate.id, { rating: star }),
                      lang === 'th' ? `ให้คะแนน ${star} ดาวแล้ว` : `Rated ${star} stars`,
                    )
                  }
                >
                  <Star
                    size={20}
                    fill={star <= candidate.rating ? '#f59e0b' : 'none'}
                    color={star <= candidate.rating ? '#f59e0b' : '#cbd5e1'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="card card-compact">
            <div className="eyebrow">{lang === 'th' ? 'ไฟล์เรซูเม่ (PDF ไม่เกิน 10 MB)' : 'RESUME (PDF <= 10 MB)'}</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={16} color="var(--chart-blue)" />
                <span>{candidate.resume_filename || (lang === 'th' ? 'ยังไม่ได้อัปโหลดไฟล์ PDF' : 'No PDF uploaded')}</span>
              </div>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={13} />
                {lang === 'th' ? 'อัปโหลด PDF' : 'Upload PDF'}
                <input type="file" accept="application/pdf,.pdf" hidden onChange={handleFile} />
              </label>
            </div>
            {candidate.resume_url && (
              <a
                href={candidate.resume_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm"
                style={{ marginTop: 8 }}
              >
                {lang === 'th' ? 'เปิดดูไฟล์เรซูเม่' : 'Open PDF'}
              </a>
            )}
          </div>
        </div>
      )}

      {tab === 'interviews' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {interviews.length === 0 ? (
            <div style={{ color: 'var(--quiet)' }}>
              {lang === 'th' ? 'ยังไม่มีตารางสัมภาษณ์' : 'No interviews scheduled yet.'}
            </div>
          ) : (
            interviews.map((iv) => (
              <div key={iv.id} className="card card-compact">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{iv.title}</strong>
                  <StatusBadge tone="blue">{iv.status}</StatusBadge>
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {formatDateLocalized(iv.scheduled_at, lang, snapshot.settings.date_era)} · {iv.scheduled_at.slice(11, 16)} ·{' '}
                  {iv.location}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!noteInput.trim()) return;
              const ok = await runAction(
                () => client.addCandidateNote(candidate.id, noteInput),
                lang === 'th' ? 'เพิ่มบันทึกแล้ว' : 'Note added',
              );
              if (ok) setNoteInput('');
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              className="input"
              style={{ flex: 1 }}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={lang === 'th' ? 'เพิ่มบันทึกการประเมินผู้สมัคร...' : 'Add evaluation note...'}
            />
            <button className="btn btn-primary" type="submit">
              {lang === 'th' ? 'บันทึก' : 'Add'}
            </button>
          </form>
          {notes.map((n) => (
            <div key={n.id} className="card card-compact">
              <div style={{ fontWeight: 600, fontSize: 12 }}>{n.author_name}</div>
              <div style={{ marginTop: 4 }}>{n.content}</div>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}

function AddCandidateModal({ onClose }: { onClose: () => void }) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '081-000-0000',
    location: 'กรุงเทพฯ',
    job_id: snapshot.jobs[0]?.id ?? '',
    stage: 'Applied' as CandidateStage,
    source: 'JobsDB' as CandidateSource,
    experience_years: 3,
    rating: 4,
    avatar_color: '#357af6',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () => client.createCandidate(form),
      lang === 'th' ? 'เพิ่มผู้สมัครใหม่แล้ว' : 'Candidate added',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={lang === 'th' ? 'เพิ่มผู้สมัครงานใหม่' : 'Add talent'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="cand-form" type="submit">
            {lang === 'th' ? 'บันทึกผู้สมัคร' : 'Save candidate'}
          </button>
        </>
      }
    >
      <form id="cand-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label>{lang === 'th' ? 'ชื่อ-นามสกุล*' : 'Full Name*'}</label>
          <input
            className="input"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Email*</label>
          <input
            className="input"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เบอร์โทรศัพท์' : 'Phone'}</label>
          <input
            className="input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'จังหวัด / ที่อยู่' : 'Location'}</label>
          <input
            className="input"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </div>
        <div className="field full">
          <label>{lang === 'th' ? 'ตำแหน่งที่สมัคร*' : 'Position*'}</label>
          <select
            className="select"
            value={form.job_id}
            onChange={(e) => setForm({ ...form, job_id: e.target.value })}
          >
            {snapshot.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {lang === 'th' ? j.title_th : j.title_en}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ช่องทางรับสมัคร' : 'Source'}</label>
          <select
            className="select"
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value as CandidateSource })}
          >
            {(['JobsDB', 'LinkedIn', 'Website', 'Referral', 'Job board', 'Community', 'Other'] as const).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ประสบการณ์ (ปี)' : 'Experience (years)'}</label>
          <input
            className="input"
            type="number"
            min={0}
            value={form.experience_years}
            onChange={(e) => setForm({ ...form, experience_years: Number(e.target.value) })}
          />
        </div>
      </form>
    </Modal>
  );
}

function HiringBoard() {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [jobFilter, setJobFilter] = useState('ALL');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CandidateStage | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = snapshot.candidates.filter((c) => jobFilter === 'ALL' || c.job_id === jobFilter);
  const selectedCand = snapshot.candidates.find((c) => c.id === selectedId) ?? null;

  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-group">
          <select className="select" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
            <option value="ALL">{lang === 'th' ? 'แสดงทุกตำแหน่งงาน' : 'All positions'}</option>
            {snapshot.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {lang === 'th' ? j.title_th : j.title_en}
              </option>
            ))}
          </select>
          <span style={{ fontSize: 12, color: 'var(--quiet)' }}>
            {lang === 'th' ? 'ลากการ์ดเพื่อเปลี่ยนขั้นตอนสรรหา' : 'Drag candidate cards between stages'}
          </span>
        </div>
        <button className="btn" onClick={() => client.downloadExportCsv('candidates', snapshot)}>
          <Download size={14} />
          {lang === 'th' ? 'ส่งออก CSV' : 'Export'}
        </button>
      </div>

      <div className="kanban-grid">
        {STAGES.map((stage) => {
          const cards = visible.filter((c) => c.stage === stage);
          return (
            <div
              key={stage}
              className={`kanban-col ${dragOverStage === stage ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(stage);
              }}
              onDragLeave={() => setDragOverStage(null)}
              onDrop={async (e) => {
                e.preventDefault();
                setDragOverStage(null);
                if (!draggedId) return;
                await runAction(
                  () => client.moveCandidateStage(draggedId, stage),
                  lang === 'th' ? `ย้ายไปยัง ${STAGE_LABELS[stage].th}` : `Moved to ${stage}`,
                );
                setDraggedId(null);
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 4px 6px' }}>
                <strong style={{ fontSize: 12.5 }}>{STAGE_LABELS[stage][lang]}</strong>
                <span className="nav-badge">{cards.length}</span>
              </div>
              {cards.map((cand) => {
                const job = snapshot.jobs.find((j) => j.id === cand.job_id);
                return (
                  <div
                    key={cand.id}
                    className="kanban-card"
                    draggable
                    onDragStart={() => setDraggedId(cand.id)}
                    onClick={() => setSelectedId(cand.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Avatar name={cand.full_name} color={cand.avatar_color} size={26} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>{cand.full_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--quiet)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {job ? (lang === 'th' ? job.title_th : job.title_en) : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 11, color: 'var(--muted)' }}>
                      <span>{cand.source}</span>
                      <span>★ {cand.rating}/5</span>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {selectedCand && (
        <CandidateDrawer candidate={selectedCand} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}

function JobOpeningsView() {
  const { snapshot, lang, client } = useWorkspace();
  const [editingJob, setEditingJob] = useState<JobOpening | null>(null);
  const [showModal, setShowModal] = useState(false);

  return (
    <div>
      <div className="toolbar">
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
          {lang === 'th'
            ? `เปิดรับทั้งหมด ${snapshot.jobs.filter((j) => j.status === 'Open').length} ตำแหน่ง (ฐานเงินเดือนบาท/เดือน)`
            : `${snapshot.jobs.filter((j) => j.status === 'Open').length} open roles`}
        </span>
        <div className="toolbar-group">
          <button className="btn" onClick={() => client.downloadExportCsv('jobs', snapshot)}>
            <Download size={14} />
            {lang === 'th' ? 'ส่งออก CSV' : 'Export'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingJob(null);
              setShowModal(true);
            }}
          >
            <Plus size={14} />
            {lang === 'th' ? 'เปิดตำแหน่งใหม่' : 'Create position'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
        {snapshot.jobs.map((job) => {
          const dept = snapshot.departments.find((d) => d.id === job.department_id);
          const count = snapshot.candidates.filter((c) => c.job_id === job.id).length;
          return (
            <div key={job.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <span className="badge badge-neutral" style={{ marginBottom: 6 }}>
                    {dept ? (lang === 'th' ? dept.name_th : dept.name_en) : ''}
                  </span>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                    {lang === 'th' ? job.title_th : job.title_en}
                  </h3>
                </div>
                <StatusBadge
                  tone={job.status === 'Open' ? 'green' : job.status === 'Paused' ? 'amber' : 'neutral'}
                >
                  {JOB_STATUS_LABELS[job.status][lang]}
                </StatusBadge>
              </div>
              <div style={{ fontSize: 12, color: 'var(--quiet)', marginTop: 6 }}>
                {EMPLOYMENT_TYPE_LABELS[job.employment_type]?.[lang] ?? job.employment_type} · {job.location}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--blue-deep)', marginTop: 8 }}>
                {formatCurrency(job.salary_min, snapshot.settings.currency)} –{' '}
                {formatCurrency(job.salary_max, snapshot.settings.currency)} / {lang === 'th' ? 'เดือน' : 'mo'}
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: '8px 0 14px' }}>
                {lang === 'th' ? job.description_th : job.description_en}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--quiet)' }}>
                  {count} {lang === 'th' ? 'ผู้สมัคร' : 'applicants'}
                </span>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setEditingJob(job);
                    setShowModal(true);
                  }}
                >
                  {lang === 'th' ? 'แก้ไขตำแหน่ง' : 'Edit'}
                </button>
              </div>
            </div>
          );
        })}

        <button
          className="card"
          style={{
            borderStyle: 'dashed',
            borderColor: 'rgba(0,0,0,0.22)',
            background: 'transparent',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 190,
            gap: 8,
            color: 'var(--muted)',
          }}
          onClick={() => {
            setEditingJob(null);
            setShowModal(true);
          }}
        >
          <Briefcase size={22} />
          <strong>{lang === 'th' ? '+ เปิดรับตำแหน่งงานใหม่' : '+ Create a new position'}</strong>
        </button>
      </div>

      {showModal && <JobFormModal existing={editingJob} onClose={() => setShowModal(false)} />}
    </div>
  );
}

function JobFormModal({ existing, onClose }: { existing: JobOpening | null; onClose: () => void }) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [form, setForm] = useState({
    title_th: existing?.title_th ?? '',
    title_en: existing?.title_en ?? '',
    department_id: existing?.department_id ?? snapshot.departments[0]?.id ?? '',
    employment_type: existing?.employment_type ?? ('Fulltime' as EmploymentType),
    location: existing?.location ?? 'สาทร, กรุงเทพฯ (Hybrid)',
    status: existing?.status ?? ('Open' as JobStatus),
    salary_min: existing?.salary_min ?? 45000,
    salary_max: existing?.salary_max ?? 75000,
    description_th: existing?.description_th ?? '',
    description_en: existing?.description_en ?? '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      title_en: form.title_en || form.title_th,
      description_en: form.description_en || form.description_th,
    };
    const res = await runAction(
      () => (existing ? client.updateJob(existing.id, payload) : client.createJob(payload)),
      lang === 'th' ? 'บันทึกประกาศรับสมัครงานแล้ว' : 'Job opening saved',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={existing ? (lang === 'th' ? 'แก้ไขตำแหน่งงาน' : 'Edit position') : lang === 'th' ? 'เปิดตำแหน่งงานใหม่' : 'New opening'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="job-form" type="submit">
            {lang === 'th' ? 'บันทึก' : 'Save'}
          </button>
        </>
      }
    >
      <form id="job-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field full">
          <label>{lang === 'th' ? 'ชื่อตำแหน่งงาน*' : 'Position Title*'}</label>
          <input
            className="input"
            required
            value={form.title_th}
            onChange={(e) => setForm({ ...form, title_th: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'แผนก*' : 'Department*'}</label>
          <select
            className="select"
            value={form.department_id}
            onChange={(e) => setForm({ ...form, department_id: e.target.value })}
          >
            {snapshot.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'th' ? d.name_th : d.name_en}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ประเภทการจ้าง' : 'Employment Type'}</label>
          <select
            className="select"
            value={form.employment_type}
            onChange={(e) => setForm({ ...form, employment_type: e.target.value as EmploymentType })}
          >
            <option value="Fulltime">{EMPLOYMENT_TYPE_LABELS.Fulltime[lang]}</option>
            <option value="Parttime">{EMPLOYMENT_TYPE_LABELS.Parttime[lang]}</option>
            <option value="Contract">{EMPLOYMENT_TYPE_LABELS.Contract[lang]}</option>
            <option value="Internship">{EMPLOYMENT_TYPE_LABELS.Internship[lang]}</option>
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สถานที่ปฏิบัติงาน*' : 'Location*'}</label>
          <input
            className="input"
            required
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สถานะ' : 'Status'}</label>
          <select
            className="select"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as JobStatus })}
          >
            <option value="Open">{JOB_STATUS_LABELS.Open[lang]}</option>
            <option value="Paused">{JOB_STATUS_LABELS.Paused[lang]}</option>
            <option value="Closed">{JOB_STATUS_LABELS.Closed[lang]}</option>
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เงินเดือนต่ำสุด (บาท/เดือน)' : 'Min Salary (THB)'}</label>
          <input
            className="input"
            type="number"
            min={0}
            value={form.salary_min}
            onChange={(e) => setForm({ ...form, salary_min: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เงินเดือนสูงสุด (บาท/เดือน)' : 'Max Salary (THB)'}</label>
          <input
            className="input"
            type="number"
            min={0}
            value={form.salary_max}
            onChange={(e) => setForm({ ...form, salary_max: Number(e.target.value) })}
          />
        </div>
        <div className="field full">
          <label>{lang === 'th' ? 'รายละเอียดงาน' : 'Description'}</label>
          <textarea
            className="textarea"
            value={form.description_th}
            onChange={(e) => setForm({ ...form, description_th: e.target.value })}
          />
        </div>
      </form>
    </Modal>
  );
}
