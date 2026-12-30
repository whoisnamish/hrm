import { CalendarCheck, CalendarDays, Check, CircleHelp, Clock3, FileSpreadsheet, Lock, LockOpen, Upload } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { DayBars, Dots, Split, type DayCount } from '@/charts/charts'
import { PERIOD, PROBLEMS } from '@/data/seed'
import { isOff, weekday } from '@/lib/dates'
import { count } from '@/lib/format'
import { go } from '@/router'
import { answer, correctDay, decemberRequest, findPerson, importAttendance, lockAttendance, onPayroll, questionsLeft, undoAnswer, unlockAttendance, useStore } from '@/store'
import type { DayStatus, Person } from '@/types'
import { Avatar, Button, Card, Field, Form, Icon, PageHead, Pop, say, Tag, useMistake, CardHead } from '@/ui/kit'
import { LeaveTag } from '@/screens/Leave'

export const STATUS: Record<DayStatus, string> = { P: 'Present', HD: 'Half-day', A: 'Absent', WH: 'Work from home', OD: 'On duty', L: 'Leave', WO: 'Weekly off', H: 'Holiday', Q: 'Needs an answer', X: 'Before joining' }
const LETTER: Record<DayStatus, string> = { P: '', HD: '½', A: 'A', WH: 'W', OD: 'D', L: 'L', WO: '–', H: 'H', Q: '?', X: '' }
const EDITABLE: DayStatus[] = ['P', 'HD', 'A', 'WH', 'OD']
const DAYS = Array.from({ length: PERIOD.days }, (_, i) => i + 1)
const dateOf = (d: number) => `${PERIOD.key}-${String(d).padStart(2, '0')}`

export function Attendance() {
  const s = useStore()
  const [reading, setReading] = useState(false)
  useEffect(() => {
    if (!reading) return
    const t = setTimeout(() => { importAttendance(); say('24 people read') }, 750)
    return () => clearTimeout(t)
  }, [reading])

  if (!s.imported)
    return (
      <div className="stack">
        <PageHead title="Attendance" text={`Bring in ${PERIOD.name} from the attendance reader.`} />
        <Card className="iris drop" aria-busy={reading}>
          <div className="paper" aria-hidden><i /><i /><i><Icon of={FileSpreadsheet} /></i></div>
          <h2>{reading ? 'Reading 24 people' : 'Drop the reader file here'}</h2>
          {reading ? <div className="loading"><i /></div> : (
            <>
              <p className="soft">Excel or CSV, straight from the machine. No need to tidy it first.</p>
              <Button kind="main" icon={Upload} onClick={() => setReading(true)}>Choose file</Button>
              <p className="small soft">For now, this loads a made-up December file.</p>
            </>
          )}
        </Card>
      </div>
    )

  const left = questionsLeft(s)
  const people = onPayroll(s)
  return (
    <div className="stack">
      <PageHead title="Attendance" text={s.attendanceLocked ? `${PERIOD.name} is locked for all ${people.length} people.` : left ? `${count(left, 'thing')} to answer, then lock.` : 'Everything is answered. Click any day to correct it, or lock.'}>
        {!s.attendanceLocked && <Button kind="main" icon={Lock} disabled={left > 0} onClick={() => { lockAttendance(); say('Attendance locked'); go('month', 'extras') }}>Lock attendance</Button>}
      </PageHead>
      {s.locked ? <Notice icon={Lock} text="Payroll is locked, so attendance can’t change." />
        : s.attendanceLocked ? <Notice icon={Lock} text="Nobody can change a day until it’s unlocked."><Unlock /></Notice>
        : s.unlockReason && <Notice icon={LockOpen} text={`Unlocked by Aarti Joshi. Reason: “${s.unlockReason}”`} />}
      <div className="cols">
        <div className="stack">
          {!s.attendanceLocked && <Questions left={left} />}
          <ByDay />
        </div>
        <div className="stack">
          <Summary />
          <HalfDays />
        </div>
      </div>
      <Sheet />
    </div>
  )
}

const Notice = ({ icon, text, children }: { icon: typeof Lock; text: string; children?: React.ReactNode }) => (
  <Card className="notice"><span className="chip"><Icon of={icon} /></span><p className="grow">{text}</p>{children}</Card>
)

function Unlock() {
  const [why, setWhy] = useState('')
  const m = useMistake()
  return (
    <Pop title="Unlock December?" text="Salaries will be worked out again." trigger={<Button icon={LockOpen}>Unlock</Button>}>
      {(close) => (
        <Form onSend={() => { if (!why.trim()) return m.fail('why', 'Give a reason. It’s kept in the history.'); close(); unlockAttendance(why.trim()); say('Attendance unlocked') }}>
          <Field label="Reason" name="why" value={why} onChange={setWhy} mistake={m.mistake} placeholder="Wrong day for Kavita" />
          <div className="formend"><Button kind="dark" type="submit">Unlock</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function Questions({ left }: { left: number }) {
  const s = useStore()
  const request = decemberRequest(s)
  return (
    <Card>
      <CardHead icon={CircleHelp} title="From the reader file">
        <span className="right">{left ? <Tag tone="amber">{left} left</Tag> : <Tag tone="green" icon={Check} pulse>All answered</Tag>}</span>
      </CardHead>
      <div className="rows enter">
        {PROBLEMS.map((q, i) => {
          const chosen = s.answers[q.id]
          return (
            <div className="row" key={q.id} style={{ '--i': i } as React.CSSProperties}>
              <Avatar name={findPerson(s, q.person).name} />
              <div className="grow"><b>{q.title}</b><p>{q.detail}</p></div>
              {chosen === undefined ? (
                <div className="actions">{q.options.map((o, n) => <Button key={o.label} onClick={() => answer(q.id, n)}>{o.label}</Button>)}</div>
              ) : (
                <div className="actions" style={{ alignItems: 'center' }}><Tag tone="green" icon={Check} pulse>{q.options[chosen]!.label}</Tag><button className="link" onClick={() => undoAnswer(q.id)}>Undo</button></div>
              )}
            </div>
          )
        })}
        {request && (
          <div className="row" style={{ '--i': 4 } as React.CSSProperties}>
            <Avatar name="Harish Iyer" />
            <div className="grow"><b>Harish Iyer was absent on 30 December</b><p>{request.state === 'waiting' ? 'Their leave request for that day is still waiting.' : 'Their leave request has been answered.'}</p></div>
            {request.state === 'waiting' ? <Button onClick={() => go('leave')}>See request</Button> : <LeaveTag state={request.state} />}
          </div>
        )}
      </div>
    </Card>
  )
}

const Key = ({ colour, children }: { colour: string; children: React.ReactNode }) => <span><i style={{ background: colour }} />{children}</span>

function ByDay() {
  const s = useStore()
  const people = onPayroll(s)
  const branch = s.branches[0]!
  const days: DayCount[] = DAYS.map((day) => {
    const marks = people.map((p) => s.attendance[p.id]![day - 1]!)
    const n = (...l: DayStatus[]) => marks.filter((m) => l.includes(m)).length
    const date = dateOf(day)
    return { day, weekday: weekday(date), office: n('P', 'HD', 'Q'), elsewhere: n('WH', 'OD'), away: n('A', 'L'), closed: isOff(date, branch) ? (branch.holidays.find((h) => h.date === date)?.name ?? 'Weekly off') : '' }
  })
  return (
    <Card>
      <CardHead icon={CalendarDays} title="Who came in">
        <span className="legend right"><Key colour="#2563eb">In office</Key><Key colour="#93b6f8">Home or on duty</Key><Key colour="#3a3a3f">Away</Key></span>
      </CardHead>
      <div style={{ padding: '8px 24px 20px' }}><DayBars days={days} people={people.length} /></div>
    </Card>
  )
}

function Summary() {
  const s = useStore()
  const all = onPayroll(s).flatMap((p) => s.attendance[p.id]!).filter((d) => !'WO H X'.split(' ').includes(d))
  const n = (...l: DayStatus[]) => all.filter((d) => l.includes(d)).length
  const worked = n('P', 'WH', 'OD', 'Q') + n('HD') / 2
  return (
    <Card className="deep pad">
      <div className="cardhead"><span className="chip glass"><Icon of={CalendarCheck} /></span><h3>Attendance</h3></div>
      <p className="key">{((worked / all.length) * 100).toFixed(1)}%</p>
      <p className="soft small" style={{ margin: '8px 0 24px' }}>of {all.length} working days</p>
      <Split light parts={[
        { name: 'Worked', value: n('P', 'WH', 'OD', 'Q'), shown: n('P', 'WH', 'OD', 'Q'), colour: '#fff' },
        { name: 'Half-days', value: n('HD') * 3, shown: n('HD'), colour: '#ffffffa6' },
        { name: 'Leave', value: n('L') * 3, shown: n('L'), colour: '#ffffff70' },
        { name: 'Absent', value: n('A') * 3, shown: n('A'), colour: '#ffffff45' },
      ]} />
    </Card>
  )
}

function HalfDays() {
  const s = useStore()
  const list = onPayroll(s).map((p) => ({ p, n: s.attendance[p.id]!.filter((d) => d === 'HD').length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
  const free = s.rules.freeHalfDays
  return (
    <Card>
      <CardHead icon={Clock3} title="Half-days"><span className="right soft small">{free} free each month</span></CardHead>
      <div className="rows">
        {list.map(({ p, n }) => (
          <div className="row" key={p.id} style={{ flexWrap: 'nowrap' }}>
            <Avatar name={p.name} />
            <div className="grow"><b>{p.name}</b><p>{n > free ? `${n - free} over the free number` : `${free - n} free left`}</p></div>
            <Dots on={n} of={Math.max(free, n)} limit={free} />
          </div>
        ))}
        {!list.length && <p className="empty">Nobody took a half-day.</p>}
      </div>
    </Card>
  )
}

function Sheet() {
  const s = useStore()
  return (
    <Card>
      <CardHead title={`${PERIOD.name}, day by day`} />
      <div className="sheetwrap" tabIndex={0} role="region" aria-label="Attendance sheet">
        <table className="sheet">
          <thead><tr><th className="who">Name</th>{DAYS.map((d) => <th key={d}>{weekday(dateOf(d))[0]}<br />{d}</th>)}</tr></thead>
          <tbody>{onPayroll(s).map((p) => <SheetRow key={p.id} person={p} days={s.attendance[p.id]!} corrections={s.corrections} locked={s.attendanceLocked} />)}</tbody>
        </table>
      </div>
      <div className="legend" style={{ padding: '4px 24px 20px' }}>
        {(['P', 'HD', 'A', 'L', 'WH', 'OD', 'WO', 'H'] as DayStatus[]).map((k) => <span key={k}><span className={`cell ${k}`} aria-hidden>{LETTER[k]}</span>{STATUS[k]}</span>)}
        <span><span className="cell fixed" aria-hidden />Corrected</span>
      </div>
    </Card>
  )
}

const SheetRow = memo(function SheetRow({ person, days, corrections, locked }: { person: Person; days: DayStatus[]; corrections: Record<string, string>; locked: boolean }) {
  return (
    <tr>
      <th className="who" scope="row"><span><Avatar name={person.name} size="s" />{person.name}</span></th>
      {days.map((v, i) => (
        <td key={i}>
          {v !== 'X' && (locked || !EDITABLE.includes(v)
            ? <span className={`cell ${v} ${corrections[`${person.id}-${i + 1}`] ? 'fixed' : ''}`} role="img" aria-label={`${i + 1} ${PERIOD.name}, ${STATUS[v]}`}>{LETTER[v]}</span>
            : <Day person={person} day={i + 1} status={v} why={corrections[`${person.id}-${i + 1}`]} />)}
        </td>
      ))}
    </tr>
  )
})

function Day({ person, day, status, why = '' }: { person: Person; day: number; status: DayStatus; why?: string }) {
  const [open, setOpen] = useState(false)
  const button = <button className={`cell ${status} ${why ? 'fixed' : ''}`} aria-label={`${person.name}, ${day} ${PERIOD.name}, ${STATUS[status]}`} onClick={open ? undefined : () => setOpen(true)}>{LETTER[status]}</button>
  // 744 cells: the pop-up is only built for the one that was clicked.
  return open ? <DayForm {...{ button, person, day, status, why, onDone: () => setOpen(false) }} /> : button
}

function DayForm({ button, person, day, status, why, onDone }: { button: React.ReactNode; person: Person; day: number; status: DayStatus; why: string; onDone: () => void }) {
  const [open, setOpen] = useState(true)
  const [pick, setPick] = useState(status)
  const [text, setText] = useState(why)
  const m = useMistake()
  useEffect(() => {
    if (open) return
    const t = setTimeout(onDone, 180)
    return () => clearTimeout(t)
  }, [open, onDone])
  return (
    <Pop open={open} onOpen={setOpen} align="center" title={`${person.name}, ${day} ${PERIOD.name}`} trigger={button}>
      <Form onSend={() => { if (!text.trim()) return m.fail('why', 'Add a few words, so the record explains itself.'); correctDay(person.id, day, pick, text.trim()); setOpen(false); say('Day corrected') }}>
        <div role="radiogroup" aria-label="Status" className="statuses">
          {EDITABLE.map((k) => <button key={k} type="button" role="radio" aria-checked={pick === k} className="option" onClick={() => setPick(k)}><span className={`cell ${k}`} aria-hidden>{LETTER[k]}</span>{STATUS[k]}</button>)}
        </div>
        <Field label="Why" name="why" value={text} onChange={setText} mistake={m.mistake} placeholder="Forgot to punch in" />
        <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
      </Form>
    </Pop>
  )
}
