import React from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  Clock,
  Users,
  UserCheck,
} from 'lucide-react';
import { formatCurrency, formatDateLocalized } from '../../shared/thaiRules.ts';
import type { CandidateStage } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { STAGE_LABELS, UI_TEXT } from '../i18n/dictionary.ts';
import { Avatar, StatusBadge } from './Common.tsx';

export function OverviewPage() {
  const { snapshot, lang, navigate } = useWorkspace();
  const t = UI_TEXT[lang];
  const activeEmployees = snapshot.employees.filter((e) => e.status === 'Active');
  const pendingLeaves = snapshot.leaves.filter((l) => l.status === 'Pending');
  const openJobs = snapshot.jobs.filter((j) => j.status === 'Open');
  const activeCandidates = snapshot.candidates.filter(
    (c) => c.stage !== 'Rejected' && c.stage !== 'Hired',
  );
  const hiredCount = snapshot.candidates.filter((c) => c.stage === 'Hired').length;

  const stages: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];
  const stageCounts = stages.map((st) => ({
    stage: st,
    count: snapshot.candidates.filter((c) => c.stage === st).length,
  }));
  const maxStage = Math.max(1, ...stageCounts.map((s) => s.count));

  const upcomingInterviews = snapshot.interviews
    .filter((i) => i.status === 'Scheduled')
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    .slice(0, 3);

  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'});
  const novPayroll = snapshot.payroll.filter((p) => p.period === today.slice(0,7));
  const totalNovNet = novPayroll.reduce((acc, p) => acc + p.net_pay, 0);
  const paidCount = novPayroll.filter((p) => p.status === 'Paid').length;

  const upcomingHolidays = snapshot.holidays.filter((h) => h.date >= today).slice(0, 3);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{t.overviewEyebrow}</div>
          <h1 className="page-title">
            {t.greeting}, {lang === 'th' ? snapshot.adminProfile.full_name_th : snapshot.adminProfile.full_name_en}
          </h1>
          <p className="page-subtitle">
            {formatDateLocalized(today, lang, snapshot.settings.date_era)} · {t.overviewSubtitle}
          </p>
        </div>
        <div className="toolbar-group">
          <button className="btn" onClick={() => navigate('/employee/time-off')}>
            {lang === 'th' ? `ตรวจคำขอลา (${pendingLeaves.length})` : `Review leave (${pendingLeaves.length})`}
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/payroll')}>
            {lang === 'th' ? 'จัดการงวดเงินเดือน' : 'Run payroll'}
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/employee/manage')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">{t.kpiEmployees}</span>
            <Users size={16} color="var(--chart-blue)" />
          </div>
          <div className="kpi-value">{activeEmployees.length}</div>
          <div className="kpi-hint">{t.kpiEmployeesHint}</div>
        </div>

        <div className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/recruitment/candidates')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">{t.kpiCandidates}</span>
            <UserCheck size={16} color="var(--blue-deep)" />
          </div>
          <div className="kpi-value">{activeCandidates.length}</div>
          <div className="kpi-hint">{t.kpiCandidatesHint}</div>
        </div>

        <div className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/recruitment/jobs')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">{t.kpiJobs}</span>
            <Briefcase size={16} color="var(--chart-navy)" />
          </div>
          <div className="kpi-value">{openJobs.length}</div>
          <div className="kpi-hint">{t.kpiJobsHint}</div>
        </div>

        <div className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/employee/time-off')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">{t.kpiLeaves}</span>
            <Clock size={16} color="var(--amber-ink)" />
          </div>
          <div className="kpi-value">{pendingLeaves.length}</div>
          <div className="kpi-hint">{t.kpiLeavesHint}</div>
        </div>
      </div>

      <div className="overview-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.hiringGlance}</h3>
                <div style={{ fontSize: 12, color: 'var(--quiet)' }}>
                  {snapshot.candidates.length} {lang === 'th' ? 'ผู้สมัครทั้งหมด' : 'total candidates'} · {hiredCount}{' '}
                  {lang === 'th' ? 'รับเข้าทำงานแล้ว' : 'successful hires'}
                </div>
              </div>
              <button className="btn btn-sm" onClick={() => navigate('/recruitment/pipeline')}>
                {t.viewPipeline} <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {stageCounts.map(({ stage, count }) => (
                <div key={stage} style={{ display: 'grid', gridTemplateColumns: '125px 1fr 36px', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted)' }}>
                    {STAGE_LABELS[stage][lang]}
                  </span>
                  <div style={{ height: 10, borderRadius: 999, background: 'var(--soft)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.round((count / maxStage) * 100)}%`,
                        minWidth: count > 0 ? 12 : 0,
                        height: '100%',
                        borderRadius: 999,
                        background: stage === 'Hired' ? '#10b981' : 'var(--chart-blue)',
                      }}
                    />
                  </div>
                  <strong style={{ textAlign: 'right', fontSize: 12 }}>{count}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.teamByDept}</h3>
              <button className="btn btn-sm" onClick={() => navigate('/employee/organization')}>
                {lang === 'th' ? 'ดูผังองค์กร' : 'Open team map'} <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {snapshot.departments.map((dept) => {
                const count = activeEmployees.filter((e) => e.department_id === dept.id).length;
                return (
                  <div key={dept.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 999,
                          backgroundColor: dept.color,
                        }}
                      />
                      <span style={{ fontWeight: 500 }}>{lang === 'th' ? dept.name_th : dept.name_en}</span>
                      <span className="badge badge-neutral">{dept.short_label}</span>
                    </div>
                    <strong>
                      {count} {lang === 'th' ? 'คน' : 'people'}
                    </strong>
                  </div>
                );
              })}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--quiet)' }}>
                <span>{lang === 'th' ? 'ผู้บริหารระดับสูง (Executive)' : 'Executive Leadership'}</span>
                <strong>{activeEmployees.filter((e) => !e.department_id).length}</strong>
              </div>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                {lang === 'th' ? 'งวดเงินเดือน' : 'Payroll summary'} · {today.slice(0,7)}
              </h3>
              <StatusBadge tone="blue">
                {paidCount}/{novPayroll.length} {lang === 'th' ? 'จ่ายแล้ว' : 'Paid'}
              </StatusBadge>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--chart-navy)', marginBottom: 4 }}>
              {formatCurrency(totalNovNet, snapshot.settings.currency)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--quiet)' }}>
              {lang === 'th'
                ? `คำนวณประกันสังคม ม.33 (เพดาน ฿${snapshot.settings.sso_wage_cap.toLocaleString()}) · กองทุนสำรองเลี้ยงชีพ (PVD) · ภาษี ภ.ง.ด.1 อัตโนมัติ`
                : `Auto-computed Thai SSO (cap ฿${snapshot.settings.sso_wage_cap.toLocaleString()}), PVD & PND.1 withholding tax`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.upcomingInterviews}</h3>
              <button className="btn btn-sm" onClick={() => navigate('/schedule')}>
                {t.viewSchedule}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcomingInterviews.map((iv) => {
                const cand = snapshot.candidates.find((c) => c.id === iv.candidate_id);
                const interviewer = snapshot.employees.find((e) => e.id === iv.interviewer_id);
                return (
                  <div
                    key={iv.id}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      border: '1px solid var(--line-soft)',
                      background: 'var(--ground)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--blue-deep)', fontWeight: 600 }}>
                      <span>{formatDateLocalized(iv.scheduled_at, lang, snapshot.settings.date_era)}</span>
                      <span>{iv.scheduled_at.slice(11, 16)}</span>
                    </div>
                    <div style={{ fontWeight: 600, marginTop: 2 }}>{iv.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {cand?.full_name} · {lang === 'th' ? interviewer?.full_name_th : interviewer?.full_name_en}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <CalendarClock size={16} color="var(--chart-blue)" />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                {lang === 'th' ? 'วันหยุดนักขัตฤกษ์ไทยที่ใกล้ถึง' : 'Upcoming Thai Holidays'}
              </h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {upcomingHolidays.map((h) => (
                <div key={h.date} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                  <span>{lang === 'th' ? h.name_th : h.name_en}</span>
                  <span style={{ color: 'var(--quiet)' }}>
                    {formatDateLocalized(h.date, lang, snapshot.settings.date_era)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>{t.recentActivity}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {snapshot.activity.slice(0, 5).map((act) => (
                <div key={act.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <Avatar name={act.actor_name} color="#357af6" size={26} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{act.actor_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {lang === 'th' ? act.action_th : act.action_en}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
