import { CalendarCheck, Check as Tick, ChevronDown, Coins, IndianRupee, Lock, SearchCheck } from 'lucide-react'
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

/** The month being paid, and the way to earlier ones. */
export function PayrollTop() {
  const s = useStore()
  const part = useRoute((r) => r.route.part)
  const past = pastMonths(s)[part]
  const n = past ? 3 : stepsDone(s).filter(Boolean).length
  return (
    <>
      <Menu align="start" trigger={<button className="monthbtn press"><span className="h1">{past?.label ?? PERIOD.label}</span><Icon of={ChevronDown} /></button>}>
        <MenuItem onSelect={() => go('payroll', '', '', 1)}>{PERIOD.label}</MenuItem>
        {Object.entries(pastMonths(s)).map(([k, m]) => <MenuItem key={k} onSelect={() => go('payroll', k, '', -1)}>{m.label}<Icon of={Lock} /></MenuItem>)}
      </Menu>
      <span className="tag" style={{ background: '#fff' }}>{n} of 3 done</span>
    </>
  )
}

export function Month() {
  const { route, direction } = useRoute()
  return route.part === 'insights' ? <Pan id={'insights ' + route.extra} direction={direction}>{route.extra ? <InsightPage id={route.extra} /> : <Insights />}</Pan> : <Pan id="overview" direction={direction}><Overview /></Pan>
}

/** Extras, Check, Pay. It opens at the first step that isn't done. */
export function Payroll() {
  const s = useStore()
  const { route, direction } = useRoute()
  const past = pastMonths(s)[route.part]
  if (past) return <Pan id={past.label} direction={direction}><PastMonth {...past} /></Pan>
  const done = stepsDone(s)
  const step = STEPS.find((k) => k === route.part) ?? STEPS[done.indexOf(false)] ?? 'pay'
  const View = LOOK[step].view
  const todo = attendanceTodo(s)
  return (
    <>
      <nav className="card track" aria-label={`Steps for ${PERIOD.name}`}>
        <Knob index={STEPS.indexOf(step)} />
        {STEPS.map((k, i) => (
          <button key={k} className={`press ${done[i] ? 'done' : ''}`} aria-current={k === step ? 'step' : undefined} onClick={() => k !== step && go('payroll', k)}>
            <span className={`dot ${done[i] ? 'pulse' : ''}`}><Icon of={done[i] ? Tick : LOOK[k].icon} /></span>
            <span><b>{LOOK[k].name}</b><small className="small soft">{done[i] ? 'Done' : LOOK[k].due(s.payDay)}</small></span>
          </button>
        ))}
      </nav>
      {!s.attendanceLocked && (
        <Card className="notice" style={{ marginBottom: 24 }}><span className="chip amber"><Icon of={CalendarCheck} /></span><p className="grow">{PERIOD.name} attendance isn’t locked yet{todo && `: ${todo}`}. You can still look around. Days nobody marked count as paid for now, so amounts may change.</p><Button onClick={() => go('attendance')}>Go to Attendance</Button></Card>
      )}
      <div className="stage"><Pan id={step} direction={direction}><View /></Pan></div>
    </>
  )
}
