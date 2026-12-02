import { BriefcaseBusiness, CalendarClock, CalendarDays, ChevronRight, CircleDot, Clock3, Layers3, ListChecks, UserRoundCheck, UsersRound } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatCurrency, formatDateLocalized } from '../../shared/thaiRules.ts';
import { UI_TEXT, STAGE_LABELS } from '../i18n/dictionary.ts';
import type { CandidateStage } from '../../shared/types.ts';

export function OverviewPage() {
  const { snapshot, lang, navigate } = useWorkspace();
  const th = lang === 'th';
  const t = UI_TEXT[lang];
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
  const month = today.slice(0, 7);
  const dateLabel = (day: string) => formatDateLocalized(day, lang, snapshot.settings.date_era);
  const employees = snapshot.employees.filter(person => person.status === 'Active');
  const leaveCount = snapshot.leaves.filter(leave => leave.status === 'Pending').length;
  const metrics = [
    { title: t.kpiEmployees, value: employees.length, icon: UsersRound, route: '/employee/manage', tone: 'mint' },
    { title: t.kpiLeaves, value: leaveCount, icon: ListChecks, route: '/employee/time-off', tone: 'amber' },
    { title: t.kpiCandidates, value: snapshot.candidates.filter(c => !['Hired', 'Rejected'].includes(c.stage)).length, icon: UserRoundCheck, route: '/recruitment/candidates', tone: 'violet' },
    { title: t.kpiJobs, value: snapshot.jobs.filter(j => j.status === 'Open').length, icon: BriefcaseBusiness, route: '/recruitment/jobs', tone: 'cyan' },
  ];
  const events = [
    ...snapshot.workPlans.filter(p => p.end.slice(0, 10) >= today && p.status !== 'done').map(p => ({
      id: p.id, title: p.title, date: p.start.slice(0, 10) < today ? today : p.start.slice(0, 10), time: p.start.slice(0, 10) < today ? '' : p.start.slice(11, 16),
      type: th ? 'แผนงาน' : 'Work plan', route: '/planner', icon: Layers3,
    })),
    ...snapshot.interviews.filter(i => i.status === 'Scheduled' && i.scheduled_at.slice(0, 10) >= today).map(i => ({
      id: i.id, title: i.title, date: i.scheduled_at.slice(0, 10), time: i.scheduled_at.slice(11, 16),
      type: th ? 'สัมภาษณ์' : 'Interview', route: '/schedule', icon: CalendarClock,
    })),
    ...snapshot.holidays.filter(h => h.date >= today).map(h => ({
      id: h.date, title: th ? h.name_th : h.name_en, date: h.date, time: '',
      type: th ? 'วันหยุด' : 'Holiday', route: '/planner', icon: CalendarDays,
    })),
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 4);
  const departments = snapshot.departments.map(dept => ({
    id: dept.id, label: th ? dept.name_th : dept.name_en, count: employees.filter(e => e.department_id === dept.id).length,
  }));
  const unassigned = employees.filter(e => !e.department_id).length;
  if (unassigned) departments.push({ id: 'unassigned', label: th ? 'ยังไม่ระบุแผนก' : 'Unassigned', count: unassigned });
  departments.sort((a, b) => b.count - a.count);
  const payroll = snapshot.payroll.filter(p => p.period === month);
  const stages: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];

  return (
    <div className="overview-board">
      <header className="overview-hero">
        <div className="hero-art" aria-hidden="true">
          {Array.from({length: 16}, (_, i) => <i key={i} style={{ transform: `rotate(${-38 + i * 4}deg) translateX(${i * 3}px)` }} />)}
        </div>
        <div className="hero-content">
          <time className="hero-date" dateTime={today}><CalendarDays size={15} />{dateLabel(today)}</time>
          <h1>{th ? 'ภาพรวมบุคลากร' : 'People overview'}</h1>
          <p>{th ? snapshot.settings.company_name_th : snapshot.settings.company_name_en}</p>
          <button className="btn hero-action" onClick={() => navigate('/attendance')}><Clock3 size={17} />{th ? 'ดูเวลาเข้าออกงาน' : 'View attendance'}</button>
        </div>
      </header>

      <section className="metric-grid" aria-label={th ? 'สรุปบุคลากร' : 'Workforce summary'}>
        {metrics.map(({ title, value, icon: Icon, route, tone }) => (
          <button className="metric-tile" onClick={() => navigate(route)} key={route}>
            <span className={`metric-symbol ${tone}`}><Icon size={19} strokeWidth={1.7} /></span>
            <span className="metric-data"><span>{title}</span><strong>{value.toLocaleString(lang)}</strong></span>
            <ChevronRight className="metric-chevron" size={16} />
          </button>
        ))}
      </section>

      <div className="overview-panels">
        <section className="overview-panel">
          <div className="panel-heading"><h2>{th ? 'กำหนดการถัดไป' : 'Upcoming agenda'}</h2><button className="text-action" onClick={() => navigate('/planner')}>{th ? 'เปิดปฏิทิน' : 'Calendar'}</button></div>
          {events.length ? <ul className="agenda-list">
            {events.map(({ id, title, date, time, type, route, icon: Icon }) => {
              const localDate = new Date(date + 'T12:00:00+07:00');
              return <li key={route+id}><button onClick={() => navigate(route)}>
                <time className="agenda-date" dateTime={date}><strong>{Number(date.slice(8))}</strong><span>{localDate.toLocaleDateString(th ? 'th-TH' : 'en-GB', { month: 'short', timeZone: 'Asia/Bangkok' })}</span></time>
                <span className="agenda-detail"><strong>{title}</strong><small><Icon size={13} />{type}{time && ' · ' + time}</small></span>
                <ChevronRight size={15} className="agenda-chevron" />
              </button></li>;
            })}
          </ul> : <p className="panel-empty">{th ? 'ยังไม่มีกำหนดการถัดไป' : 'No upcoming events.'}</p>}
        </section>
        <section className="overview-panel">
          <div className="panel-heading"><h2>{t.teamByDept}</h2><button className="text-action" onClick={() => navigate('/employee/organization')}>{th ? 'ดูผังองค์กร' : 'Team map'}</button></div>
          {departments.length ? <ul className="department-chart">
            {departments.slice(0, 5).map(({ id, label, count }) => <li key={id}><div><span>{label}</span><strong>{count}</strong></div>
              <progress value={count} max={Math.max(1, employees.length)} aria-label={label} />
            </li>)}
          </ul> : <p className="panel-empty">{th ? 'ยังไม่มีแผนกในระบบ' : 'No departments yet.'}</p>}
        </section>
      </div>

      <details className="overview-more"><summary>{th ? 'การสรรหา เงินเดือน และกิจกรรมล่าสุด' : 'Recruitment, payroll and recent activity'}<ChevronRight size={17}/></summary>
        <div className="overview-detail-grid">
          <section><div className="panel-heading"><h2>{t.hiringGlance}</h2><button className="text-action" onClick={() => navigate('/recruitment/pipeline')}>{t.viewPipeline}</button></div>
            <ul>{stages.map(stage => <li key={stage}><span>{STAGE_LABELS[stage][lang]}</span><strong>{snapshot.candidates.filter(c=>c.stage===stage).length}</strong></li>)}</ul></section>
          <section><div className="panel-heading"><h2>{th ? 'เงินเดือนสุทธิ' : 'Net payroll'}</h2><button className="text-action" onClick={() => navigate('/payroll')}>{month}</button></div>
            <p className="payroll-amount">{formatCurrency(payroll.reduce((sum,p)=>sum+p.net_pay,0),snapshot.settings.currency)}</p>
            <p>{th ? 'จ่ายแล้ว' : 'Paid'} {payroll.filter(p=>p.status==='Paid').length} / {payroll.length}</p>
          </section>
          <section><h2>{t.recentActivity}</h2>{snapshot.activity.length ? <ul className="activity-list">{snapshot.activity.slice(0,3).map(act=><li key={act.id}><CircleDot size={13}/><span>{th ? act.action_th : act.action_en}</span></li>)}</ul> : <p>{th ? 'ยังไม่มีกิจกรรม' : 'No activity yet.'}</p>}</section>
        </div>
      </details>
    </div>
  );
}
