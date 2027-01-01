import { CalendarCheck, Check as Tick, ChevronDown, Coins, IndianRupee, LayoutDashboard, Lock, SearchCheck } from 'lucide-react'
import { PERIOD } from '@/data/seed'
import { monthName } from '@/lib/dates'
import { go, STEPS, useRoute } from '@/router'
import { attendanceTodo, stepsDone, useStore, type State } from '@/store'
import { Button, Card, Icon, Knob, Menu, MenuItem, Pan } from '@/ui/kit'
import { Check } from './Check'
import { Extras } from './Extras'
import { InsightPage, Insights } from './Insights'
import { Overview } from './Overview'
import { PastMonth, Pay } from './Pay'

const NEXT = PERIOD.next.slice(0, 3)
const LOOK = {
  extras: { name: 'Extras', due: (day: number) => `Aim for ${day - 3} ${NEXT}`, icon: Coins, view: Extras },
  check: { name: 'Check', due: (day: number) => `Aim for ${day - 2} ${NEXT}`, icon: SearchCheck, view: Check },
  pay: { name: 'Pay', due: (day: number) => `Due ${day} ${NEXT}`, icon: IndianRupee, view: Pay },
}
interface Past { label: string; paidOn?: string; month?: string }
const SAMPLE_PAST: Record<string, Past> = { november: { label: 'November 2026', paidOn: '5 December' }, october: { label: 'October 2026', paidOn: '6 November' } }
const pastMonths = (s: State): Record<string, Past> =>
  s.sample ? SAMPLE_PAST : Object.fromEntries(Object.keys(s.past).sort().reverse().map((month) => [month, { label: monthName(month), month }]))

export function MonthTop() {
  const s = useStore()
  const part = useRoute((r) => r.route.part)
  const past = pastMonths(s)[part]
  const n = past ? 3 : stepsDone(s).filter(Boolean).length
  return (
    <>
      <Menu align="start" trigger={<button className="monthbtn press"><span className="h1">{past?.label ?? PERIOD.label}</span><Icon of={ChevronDown} /></button>}>
        <MenuItem onSelect={() => go('month', '', '', 1)}>{PERIOD.label}</MenuItem>
        {Object.entries(pastMonths(s)).map(([k, m]) => <MenuItem key={k} onSelect={() => go('month', k, '', -1)}>{m.label}<Icon of={Lock} /></MenuItem>)}
      </Menu>
      <span className="tag" style={{ background: '#fff' }}>{n} of 3 done</span>
    </>
  )
}

export function Month() {
  const s = useStore()
  const { route, direction } = useRoute()
  const step = STEPS.find((k) => k === route.part)
  const past = pastMonths(s)[route.part]
  if (past) return <Pan id={past.label} direction={direction}><PastMonth {...past} /></Pan>
  if (route.part === 'insights') return <Pan id={'insights ' + route.extra} direction={direction}>{route.extra ? <InsightPage id={route.extra} /> : <Insights />}</Pan>
  const done = stepsDone(s)
  const View = step ? LOOK[step].view : Overview
  const todo = attendanceTodo(s)
  return (
    <>
      <nav className="card track" aria-label={`Steps for ${PERIOD.name}`}>
        <Knob index={step ? STEPS.indexOf(step) + 1 : 0} />
        <button className="press" aria-current={step ? undefined : 'page'} onClick={() => step && go('month', '', '', -1)}>
          <span className="dot"><Icon of={LayoutDashboard} /></span><span><b>Overview</b><small className="small soft">To do</small></span>
        </button>
        {STEPS.map((k, i) => (
          <button key={k} className={`press ${done[i] ? 'done' : ''}`} aria-current={k === step ? 'step' : undefined} onClick={() => k !== step && go('month', k)}>
            <span className={`dot ${done[i] ? 'pulse' : ''}`}><Icon of={done[i] ? Tick : LOOK[k].icon} /></span>
            <span><b>{LOOK[k].name}</b><small className="small soft">{done[i] ? 'Done' : LOOK[k].due(s.payDay)}</small></span>
          </button>
        ))}
      </nav>
      {step && !s.attendanceLocked && (
        <Card className="notice" style={{ marginBottom: 24 }}><span className="chip amber"><Icon of={CalendarCheck} /></span><p className="grow">{PERIOD.name} attendance isn’t locked yet{todo && `: ${todo}`}. You can still look around. Days nobody marked count as paid for now, so amounts may change.</p><Button onClick={() => go('attendance')}>Go to Attendance</Button></Card>
      )}
      <div className="stage"><Pan id={step ?? 'overview'} direction={direction}><View /></Pan></div>
    </>
  )
}
