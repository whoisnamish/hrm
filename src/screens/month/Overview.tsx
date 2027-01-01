import { Cake, CalendarCheck, CalendarDays, CalendarHeart, Check, ChevronRight, CircleAlert, Hourglass, IndianRupee, Landmark, ListTodo, PartyPopper, PieChart, ShieldCheck, TrendingUp, UserMinus, UserPlus, UserRound, Users, type LucideIcon } from 'lucide-react'
import { Trend } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { addDays, MONTHS } from '@/lib/dates'
import { count, rupees } from '@/lib/format'
import { go, STEPS } from '@/router'
import {
  attendanceRate, attendanceTodo, blanks, earlierMonths, explain, hasLeft, joinersForHr, joinsLater, missingBank, missingDetails, onPayroll, salary, stepsDone, today, total, useStore, waitingForHr, type State,
} from '@/store'
import { Button, Card, CardHead, Chip, Icon, PageHead, Tag } from '@/ui/kit'
import { showPeople } from '../People'
import { InsightsCard, Why } from './Insights'

const SOON = 45

interface Todo { icon: LucideIcon; tone: string; text: string; note: string; open: () => void }
/** Each line only points at the page where the work is done. */
function todos(s: State): Todo[] {
  const list: (Todo | false)[] = []
  const boxes = s.attendanceLocked ? 0 : blanks(s), leave = waitingForHr(s).length, joining = joinersForHr(s).length, now = today(s).waiting.length
  const here = s.people.filter((p) => !hasLeft(p))
  const noBank = here.filter(missingBank), missing = here.filter((p) => missingDetails(p).length), appraisals = here.filter((p) => p.appraisalDue)
  const pay = s.locked ? 0 : onPayroll(s).filter((p) => explain(s, p).problems.some((x) => x.to === 'extras')).length
  list.push(
    noBank.length > 0 && { icon: Landmark, tone: 'red', text: `${count(noBank.length, 'person has', 'people have')} no bank account`, note: `${noBank.map((p) => p.name).slice(0, 2).join(', ')} can’t be paid yet`, open: () => (noBank.length === 1 ? go('people', noBank[0]!.id) : showPeople('Missing details')) },
    pay > 0 && { icon: CircleAlert, tone: 'red', text: `${count(pay, 'salary needs', 'salaries need')} fixing`, note: 'Too much is taken off', open: () => go('payroll', 'check') },
    boxes > 0 && { icon: CalendarCheck, tone: 'amber', text: `${count(boxes, 'box', 'boxes')} to mark for ${PERIOD.name}`, note: 'Attendance has to be locked before payroll', open: () => go('attendance') },
    leave > 0 && { icon: Hourglass, tone: 'amber', text: `${count(leave, 'leave request')} to answer`, note: 'Waiting for you', open: () => go('leave') },
    now > 0 && { icon: CalendarDays, tone: 'blue', text: `${count(now, 'person', 'people')} not checked in today`, note: 'Mark who is here', open: () => go('attendance', 'today') },
    joining > 0 && { icon: UserPlus, tone: 'blue', text: `${count(joining, 'person', 'people')} waiting to join`, note: 'Check their details and set their pay', open: () => go('people') },
    missing.length > 0 && { icon: UserRound, tone: '', text: `${count(missing.length, 'person has', 'people have')} missing details`, note: 'UAN, education, bank or date of birth', open: () => showPeople('Missing details') },
    appraisals.length > 0 && { icon: TrendingUp, tone: '', text: `${count(appraisals.length, 'yearly appraisal')} due`, note: appraisals.map((p) => p.name).join(', '), open: () => showPeople('Appraisal due') },
    !s.sample && !s.rules.professionalTax && { icon: ShieldCheck, tone: '', text: 'Check your pay rules', note: 'Professional tax is off until you set it', open: () => go('setup', 'pay-rules') },
  )
  return list.filter((x): x is Todo => !!x)
}

/** The next time a day and month come round, counted from today. */
const nextTime = (date: string) => { const d = TODAY.slice(0, 4) + date.slice(4); return d >= TODAY ? d : Number(TODAY.slice(0, 4)) + 1 + date.slice(4) }

interface Coming { date: string; icon: LucideIcon; text: string; note: string }
function comingUp(s: State): Coming[] {
  const until = addDays(TODAY, SOON)
  const inNext = (n: number) => { const [y, m] = PERIOD.key.split('-').map(Number); return `${m === 12 ? y! + 1 : y}-${String((m! % 12) + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}` }
  const here = s.people.filter((p) => !hasLeft(p))
  const staying = here.filter((p) => !p.lastDay && !joinsLater(p))
  const list: Coming[] = [
    ...(stepsDone(s)[2] ? [] : [{ date: inNext(s.payDay), icon: IndianRupee, text: `Pay ${PERIOD.name} salaries`, note: `${rupees(total(s))} to ${count(onPayroll(s).length, 'person', 'people')}` }]),
    { date: inNext(15), icon: ShieldCheck, text: 'PF and ESI are due', note: `For ${PERIOD.name}` },
    ...s.branches[0]!.holidays.map((h) => ({ date: h.date, icon: CalendarHeart, text: h.name, note: 'Holiday' })),
    ...here.filter((p) => p.lastDay).map((p) => ({ date: p.lastDay!, icon: UserMinus, text: p.name, note: 'Last day' })),
    ...here.filter(joinsLater).map((p) => ({ date: p.since, icon: UserPlus, text: p.name, note: 'First day' })),
    ...staying.filter((p) => p.details.dob).map((p) => ({ date: nextTime(p.details.dob), icon: Cake, text: p.name, note: 'Birthday' })),
    ...staying.map((p) => ({ date: nextTime(p.since), icon: PartyPopper, text: p.name, note: `${count(Number(nextTime(p.since).slice(0, 4)) - Number(p.since.slice(0, 4)), 'year')} here` })).filter((x) => !x.note.startsWith('0')),
  ]
  return list.filter((x) => x.date >= TODAY && x.date <= until).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8)
}

export function Overview() {
  const s = useStore()
  const people = onPayroll(s)
  const net = total(s)
  const now = today(s)
  const todo = todos(s)
  const coming = comingUp(s)
  const next = stepsDone(s).indexOf(false)
  const leaving = s.people.filter((p) => p.lastDay && !hasLeft(p)).length
  const staff = s.people.filter((p) => !hasLeft(p) && !joinsLater(p)).length
  const teams = s.company.departments.map((name) => { const l = people.filter((p) => p.department === name); return { name, n: l.length, cost: l.reduce((n, p) => n + salary(s, p).net, 0) } }).filter((t) => t.n).sort((a, b) => b.cost - a.cost)
  const most = Math.max(1, ...teams.map((t) => t.cost))
  const earlier = earlierMonths(s)
  const months = earlier.length ? [...earlier, { month: PERIOD.key, net, people: people.length }] : []
  return (
    <div className="stack">
      <PageHead title="Overview" text={todo.length ? `${count(todo.length, 'thing needs', 'things need')} you.` : 'Nothing needs you right now.'}>
        {!s.attendanceLocked && attendanceTodo(s) ? <Button kind="main" onClick={() => go('attendance')}>Finish attendance</Button>
          : next >= 0 && people.length > 0 && <Button kind="main" onClick={() => go('payroll', STEPS[next])}>{['Go to Extras', 'Check salaries', 'Go to Pay'][next]}</Button>}
      </PageHead>
      <div className="stats">
        <Stat deep icon={IndianRupee} title={s.locked ? `Pay for ${PERIOD.name}` : `To pay for ${PERIOD.name}`} big={rupees(net)} note={`${count(people.length, 'person', 'people')}, by ${s.payDay} ${PERIOD.next}`} onClick={() => go('payroll', 'check')} />
        <Stat icon={CalendarCheck} title="At work today" big={now.working.length ? `${now.here.length} of ${now.working.length}` : 'Day off'} note={now.working.length ? `${now.away.length} away, ${now.waiting.length} not marked` : 'Nobody is due in'} onClick={() => go('attendance', 'today')} />
        <Stat icon={CalendarDays} title="Attendance" big={`${attendanceRate(s).rate}%`} note={`of marked days in ${PERIOD.name}`} onClick={() => go('attendance', 'summary')} />
        <Stat icon={Users} title="People" big={String(staff)} note={leaving ? `${leaving} leaving soon` : 'Nobody is leaving'} onClick={() => go('people')} />
      </div>
      <InsightsCard />
      <div className="halves">
        <Card>
          <CardHead icon={ListTodo} title="To do">{todo.length > 0 && <span className="right"><Tag tone="amber">{todo.length}</Tag></span>}</CardHead>
          <div className="rows">
            {todo.map((t) => <button key={t.text} className="row nowrap" style={{ flexWrap: 'nowrap' }} onClick={t.open}><Chip icon={t.icon} tone={t.tone} /><span className="grow"><b>{t.text}</b><p>{t.note}</p></span><Icon of={ChevronRight} /></button>)}
            {!todo.length && <p className="empty"><Icon of={Check} /> All done.</p>}
          </div>
        </Card>
        <Card>
          <CardHead icon={CalendarHeart} title="Coming up" />
          <div className="rows">
            {coming.map((c) => <div key={c.date + c.text + c.note} className="row nowrap" style={{ flexWrap: 'nowrap' }}><span className="when"><b>{Number(c.date.slice(8))}</b>{MONTHS[Number(c.date.slice(5, 7)) - 1]!.slice(0, 3)}</span><span className="grow"><b>{c.text}</b><p>{c.note}</p></span><Chip icon={c.icon} /></div>)}
          </div>
        </Card>
      </div>
      {people.length > 0 && <div className={months.length ? 'halves' : ''}>
        <Card style={{ paddingBottom: 16 }}>
          <CardHead icon={PieChart} title="Pay by department"><Why of={['biggest-team']} /></CardHead>
          {teams.map((t) => <div className="share" key={t.name}><span>{t.name} <span className="soft small num">{t.n}</span></span><span className="meter" aria-hidden><i style={{ width: `${(t.cost / most) * 100}%` }} /></span><b className="num">{rupees(t.cost)}</b></div>)}
        </Card>
        {months.length > 0 && <Card><CardHead icon={TrendingUp} title="Pay over the last months"><Why of={['pay-year', 'pay-change']} /></CardHead><div style={{ padding: '8px 24px 20px' }}><Trend height={290} points={months.map((m) => { const name = MONTHS[Number(m.month.slice(5)) - 1]!; return { label: name.slice(0, 3), name, value: m.net, note: `${m.people} people` } })} /></div></Card>}
      </div>}
    </div>
  )
}

const Stat = ({ icon, title, big, note, deep, onClick }: { icon: LucideIcon; title: string; big: string; note: string; deep?: boolean; onClick: () => void }) => (
  <button className={`card stat press ${deep ? 'deep' : ''}`} onClick={onClick}>
    <span className="cardhead"><Chip icon={icon} tone={deep ? 'glass' : ''} /><b>{title}</b></span>
    <span className="key">{big}</span><span className="soft small">{note}</span>
  </button>
)
