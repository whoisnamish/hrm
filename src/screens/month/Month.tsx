import { CalendarCheck, Check as Tick, ChevronDown, Coins, IndianRupee, Lock, SearchCheck } from 'lucide-react'
import { PERIOD } from '@/data/seed'
import { go, STEPS, useRoute, type Step } from '@/router'
import { attendanceTodo, stepsDone, useStore } from '@/store'
import { Button, Card, Icon, Knob, Menu, MenuItem, Pan } from '@/ui/kit'
import { Check } from './Check'
import { Extras } from './Extras'
import { PastMonth, Pay } from './Pay'

const LOOK = {
  extras: { name: 'Extras', due: 'Aim for 4 Jan', icon: Coins, view: Extras },
  check: { name: 'Check', due: 'Aim for 5 Jan', icon: SearchCheck, view: Check },
  pay: { name: 'Pay', due: 'Due 7 Jan', icon: IndianRupee, view: Pay },
}
const PAST: Record<string, { name: string; paidOn: string }> = { november: { name: 'November', paidOn: '5 December' }, october: { name: 'October', paidOn: '6 November' } }

export function useStep(): Step {
  const s = useStore()
  const part = useRoute((r) => r.route.part) as Step
  const done = stepsDone(s)
  if (STEPS.includes(part)) return part
  const next = done.indexOf(false)
  return STEPS[next < 0 ? 2 : next]!
}

export function MonthTop() {
  const s = useStore()
  const part = useRoute((r) => r.route.part)
  const past = s.sample ? PAST[part] : undefined
  const n = past ? 3 : stepsDone(s).filter(Boolean).length
  return (
    <>
      <Menu align="start" trigger={<button className="monthbtn press"><span className="h1">{past ? `${past.name} 2026` : PERIOD.label}</span><Icon of={ChevronDown} /></button>}>
        <MenuItem onSelect={() => go('month', '', '', 1)}>{PERIOD.label}</MenuItem>
        {s.sample && Object.entries(PAST).map(([k, m]) => <MenuItem key={k} onSelect={() => go('month', k, '', -1)}>{m.name} 2026<Icon of={Lock} /></MenuItem>)}
      </Menu>
      <span className="tag" style={{ background: '#fff' }}>{n} of 3 done</span>
    </>
  )
}

export function Month() {
  const s = useStore()
  const { route, direction } = useRoute()
  const step = useStep()
  const past = s.sample ? PAST[route.part] : undefined
  if (past) return <Pan id={past.name} direction={direction}><PastMonth {...past} /></Pan>
  const done = stepsDone(s)
  const View = LOOK[step].view
  const todo = attendanceTodo(s)
  return (
    <>
      <nav className="card track" aria-label={`Steps for ${PERIOD.name}`}>
        <Knob index={STEPS.indexOf(step)} />
        {STEPS.map((k, i) => (
          <button key={k} className={`press ${done[i] ? 'done' : ''}`} aria-current={k === step ? 'step' : undefined} onClick={() => k !== step && go('month', k)}>
            <span className={`dot ${done[i] ? 'pulse' : ''}`}><Icon of={done[i] ? Tick : LOOK[k].icon} /></span>
            <span><b>{LOOK[k].name}</b><small className="small soft">{done[i] ? 'Done' : LOOK[k].due}</small></span>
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
