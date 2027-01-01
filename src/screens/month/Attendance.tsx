import { CalendarCheck, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Download, Hourglass, Lock, LockOpen, LogIn, Table2 } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { DayBars, Dots, Split, type DayCount } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { dayMonth, dayOf, isOff, monthDays, monthName, shiftMonth, weekday } from '@/lib/dates'
import { attendanceRows, fileName, saveCsv, savedText, TOTALS } from '@/lib/files'
import { count } from '@/lib/format'
import { go, useRoute } from '@/router'
import {
  attendanceRate, attendanceTodo, canLock, clearDay, isLate, lockAttendance, markAllPresent, markDay, needsReason, onPayroll, openRequests, peopleIn, row, today, unlockAttendance, useStore,
} from '@/store'
import type { DayStatus, Mark, Person } from '@/types'
import { Avatar, Button, Card, Field, Form, Icon, PageHead, Pan, Pop, say, Tabs, Tag, useMistake, CardHead } from '@/ui/kit'

export const STATUS: Record<DayStatus, string> = {
  P: 'Present', HD: 'Half-day', A: 'Absent', WH: 'Work from home', OD: 'On duty', L: 'Leave', UL: 'Unpaid leave', UH: 'Leave, half unpaid', WO: 'Weekly off', H: 'Holiday', Q: 'Not marked', X: 'Before joining or after leaving',
}
export const LETTER: Record<DayStatus, string> = { P: 'P', HD: '½', A: 'A', WH: 'W', OD: 'D', L: 'L', UL: 'U', UH: 'U', WO: '–', H: 'H', Q: '', X: '' }
const EDITABLE: DayStatus[] = ['P', 'HD', 'A', 'WH', 'OD']
const DAYS = monthDays(PERIOD.key)
const VIEWS = [{ key: 'register', name: 'Register' }, { key: 'today', name: 'Check-in today' }, { key: 'summary', name: 'Summary' }]

export function Attendance() {
  const s = useStore()
  const { route, direction } = useRoute()
  const [month, setMonth] = useState(PERIOD.key)
  const view = VIEWS.find((v) => v.key === route.part)?.key ?? 'register'
  const at = (k: string) => VIEWS.findIndex((v) => v.key === k)
  if (!s.people.length)
    return (
      <div className="stack">
        <PageHead title="Attendance" text="The register fills up once there are people." />
        <Card className="iris drop"><div className="paper" aria-hidden><i /><i /><i><Icon of={Table2} /></i></div><h2>Nobody to mark yet</h2><p className="soft">Add your people first. Each one gets a row here.</p><Button kind="main" onClick={() => go('people')}>Go to People</Button></Card>
      </div>
    )
  const waiting = openRequests(s)
  const todo = attendanceTodo(s)
  return (
    <div className="stack board">
      <PageHead title="Attendance" text={s.locked ? `Payroll is locked, so ${PERIOD.name} can’t change.` : s.attendanceLocked ? `${PERIOD.name} is locked. Nobody can change it.` : todo ? `${todo} before ${PERIOD.name} can be locked.` : `${PERIOD.name} is complete. Lock it to finish salaries.`}>
        {!s.attendanceLocked ? <Button kind="main" icon={Lock} disabled={!canLock(s)} onClick={() => { lockAttendance(); say('Attendance locked'); go('payroll', 'extras') }}>Lock {PERIOD.name}</Button> : !s.locked && <Unlock />}
      </PageHead>
      <div className="tools">
        <Tabs label="Attendance" value={view} items={VIEWS} onChange={(k) => go('attendance', k === 'register' ? '' : k, '', at(k) > at(view) ? 1 : -1)} />
        {waiting.length > 0 && <Button kind="white" icon={Hourglass} onClick={() => go('leave')}>{count(waiting.length, 'leave request')} waiting</Button>}
        {view === 'register' && <SheetTools month={month} setMonth={setMonth} />}
      </div>
      {!s.attendanceLocked && s.unlockReason && <p className="pnote blue"><Icon of={LockOpen} />Unlocked by {s.hr.name}. Reason: “{s.unlockReason}”</p>}
      <div className="stage"><Pan id={view} direction={direction}>{view === 'today' ? <Today /> : view === 'summary' ? <Overview /> : <Sheet key={month} month={month} />}</Pan></div>
    </div>
  )
}

const Overview = () => <div className="stack"><div className="halves"><Summary /><HalfDays /></div><ByDay /></div>

function Unlock() {
  const [why, setWhy] = useState('')
  const m = useMistake()
  return (
    <Pop title={`Unlock ${PERIOD.name}?`} text="Salaries will be worked out again." trigger={<Button icon={LockOpen}>Unlock</Button>}>
      {(close) => (
        <Form onSend={() => { if (!why.trim()) return m.fail('why', 'Give a reason. It’s kept in the history.'); close(); unlockAttendance(why.trim()); say('Attendance unlocked') }}>
          <Field label="Reason" name="why" value={why} onChange={setWhy} mistake={m.mistake} placeholder="Wrong day for Kavita" />
          <div className="formend"><Button kind="dark" type="submit">Unlock</Button></div>
        </Form>
      )}
    </Pop>
  )
}

// ---- Today

/** The only place where today is marked. From tomorrow, the register can correct it. */
function Today() {
  const s = useStore()
  const { working, here, waiting, away } = today(s)
  const late = here.filter((x) => isLate(s, x.status, x.mark?.time)).length
  if (!working.length) return <Card><p className="empty">{dayMonth(TODAY)} is a day off.</p></Card>
  const line = ({ p, status, mark }: (typeof working)[number]) => (
    <div className="row" key={p.id} style={{ flexWrap: 'nowrap' }}>
      <Avatar name={p.name} />
      <div className="grow"><b>{p.name}</b><p>{status === 'Q' ? p.role : [status === 'P' ? '' : STATUS[status], mark?.time && `In at ${mark.time}`].filter(Boolean).join('. ') || STATUS[status]}</p></div>
      {isLate(s, status, mark?.time) && <Tag tone="amber">Late</Tag>}
      {(EDITABLE.includes(status) || status === 'Q') && <CheckIn person={p} status={status} mark={mark} />}
    </div>
  )
  return (
    <div className="thirds full lists">
      <Card>
        <CardHead icon={LogIn} title="Not marked yet"><span className="right">{waiting.length ? <Tag tone="amber">{waiting.length}</Tag> : <Tag tone="green" icon={Check}>Everyone</Tag>}</span></CardHead>
        <div className="rows" {...scrolls('Not marked yet')}>{waiting.map(line)}{!waiting.length && <p className="empty">Everyone is marked for {dayMonth(TODAY)}.</p>}</div>
      </Card>
      <Card>
        <CardHead icon={Check} title="Checked in"><span className="right"><Tag>{here.length}</Tag></span></CardHead>
        <div className="rows" {...scrolls('Checked in')}>{here.map(line)}{!here.length && <p className="empty">Nobody yet.</p>}</div>
      </Card>
      <div className="stack">
        <Card className="deep pad">
          <div className="cardhead"><span className="chip glass"><Icon of={CalendarCheck} /></span><h3>{weekday(TODAY)}, {dayMonth(TODAY)}</h3></div>
          <p className="key">{here.length} of {working.length}</p>
          <p className="soft small" style={{ marginTop: 8 }}>checked in{late > 0 && `, ${late} late`}. {count(away.length, 'person', 'people')} away.</p>
        </Card>
        {away.length > 0 && <Card><CardHead icon={CalendarDays} title="Away" /><div className="rows" {...scrolls('Away')}>{away.map(line)}</div></Card>}
      </div>
    </div>
  )
}

const scrolls = (label: string) => ({ tabIndex: 0, role: 'region', 'aria-label': label })
const clock = () => new Date().toTimeString().slice(0, 5)

function CheckIn({ person: p, status, mark }: { person: Person; status: DayStatus; mark?: Mark }) {
  const [pick, setPick] = useState<DayStatus>('P')
  const [time, setTime] = useState('')
  const m = useMistake()
  return (
    <Pop title={p.name} onOpen={(o) => { if (o) { setPick(mark ? status : 'P'); setTime(mark ? (mark.time ?? '') : clock()); m.clear() } }} trigger={<Button>{mark ? 'Change' : 'Check in'}</Button>}>
      {(close) => (
        <Form onSend={() => {
          if (pick !== 'A' && time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return m.fail('time', 'Enter a time, such as 09:15.')
          close(); markDay(p.id, TODAY, pick, '', pick === 'A' ? '' : time); say(pick === 'A' ? 'Marked absent' : 'Checked in')
        }}>
          <Statuses value={pick} onPick={setPick} />
          {pick !== 'A' && <Field label="Arrival time" name="time" type="time" value={time} onChange={setTime} mistake={m.mistake} />}
          <div className="formend">{mark && <Button onClick={() => { close(); clearDay(p.id, TODAY); say('Cleared') }}>Clear</Button>}<Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

const Statuses = ({ value, onPick }: { value?: DayStatus; onPick: (k: DayStatus) => void }) => (
  <div role="radiogroup" aria-label="Status" className="statuses">
    {EDITABLE.map((k) => <button key={k} type="button" role="radio" aria-checked={value === k} className="option" onClick={() => onPick(k)}><span className={`cell ${k}`} aria-hidden>{LETTER[k]}</span>{STATUS[k]}</button>)}
  </div>
)

// ---- The month at a glance

const Key = ({ colour, children }: { colour: string; children: React.ReactNode }) => <span><i style={{ background: colour }} />{children}</span>

export function ByDay() {
  const s = useStore()
  const people = onPayroll(s)
  const branch = s.branches[0]!
  const sheets = people.map((p) => row(s, p, DAYS))
  const days: DayCount[] = DAYS.map((date, i) => {
    const marks = sheets.map((r) => r[i]!)
    const n = (...l: DayStatus[]) => marks.filter((m) => l.includes(m)).length
    return { day: i + 1, weekday: weekday(date), office: n('P', 'HD'), elsewhere: n('WH', 'OD'), away: n('A', 'L', 'UL', 'UH'), closed: isOff(date, branch) ? (branch.holidays.find((h) => h.date === date)?.name ?? 'Weekly off') : '' }
  })
  return (
    <Card>
      <CardHead icon={CalendarDays} title={`Who came in, ${PERIOD.name}`}>
        <span className="legend right"><Key colour="#2563eb">In office</Key><Key colour="#93b6f8">Home or on duty</Key><Key colour="#3a3a3f">Away</Key></span>
      </CardHead>
      <div style={{ padding: '8px 24px 20px' }}><DayBars days={days} people={people.length} /></div>
    </Card>
  )
}

function Summary() {
  const s = useStore()
  const { all, rate } = attendanceRate(s)
  const n = (...l: DayStatus[]) => all.filter((d) => l.includes(d)).length
  return (
    <Card className="deep pad">
      <div className="cardhead"><span className="chip glass"><Icon of={CalendarCheck} /></span><h3>Attendance</h3></div>
      <p className="key">{rate}%</p>
      <p className="soft small" style={{ margin: '8px 0 24px' }}>of {all.length} marked days in {PERIOD.name}</p>
      <Split light parts={[
        { name: 'Worked', value: n('P', 'WH', 'OD'), shown: n('P', 'WH', 'OD'), colour: '#fff' },
        { name: 'Half-days', value: n('HD') * 3, shown: n('HD'), colour: '#ffffffa6' },
        { name: 'Leave', value: n('L', 'UL', 'UH') * 3, shown: n('L', 'UL', 'UH'), colour: '#ffffff70' },
        { name: 'Absent', value: n('A') * 3, shown: n('A'), colour: '#ffffff45' },
      ]} />
    </Card>
  )
}

function HalfDays() {
  const s = useStore()
  const list = onPayroll(s).map((p) => ({ p, n: row(s, p, DAYS).filter((d) => d === 'HD').length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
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

// ---- The register

function SheetTools({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const s = useStore()
  const dates = monthDays(month)
  return (
    <span className="actions right">
      <Button kind="white" icon={ChevronLeft} aria-label="Earlier month" disabled={month <= PERIOD.key} onClick={() => setMonth(shiftMonth(month, -1))} />
      <span className="monthname">{monthName(month)}</span>
      <Button kind="white" icon={ChevronRight} aria-label="Later month" disabled={month >= TODAY.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))} />
      <Button kind="white" icon={Download} onClick={() => { saveCsv(fileName('attendance', monthName(month)), attendanceRows(s, peopleIn(s, dates), dates)); say(savedText('Attendance')) }}>Export CSV</Button>
    </span>
  )
}

function Sheet({ month }: { month: string }) {
  const s = useStore()
  const dates = monthDays(month)
  const people = peopleIn(s, dates)
  const rows = people.map((p) => row(s, p, dates))
  const locked = s.attendanceLocked && month === PERIOD.key
  const branch = s.branches[0]!
  // Half a month at a time leaves room to read it. It opens on the half with more left to mark.
  const HALF = 15
  const open = (from: number, to: number) => (locked ? 0 : rows.reduce((n, r) => n + r.slice(from, to).filter((v, i) => v === 'Q' && dates[from + i]! < TODAY).length, 0))
  const left = [open(0, HALF), open(HALF, dates.length)]
  const [half, setHalf] = useState(() => (left[1]! > left[0]! ? 1 : 0))
  const from = half * HALF
  const shown = half ? dates.slice(HALF) : dates.slice(0, HALF)
  const halves = [['0', `1 to ${HALF}`], ['1', `${HALF + 1} to ${dates.length}`]].map(([key, name], i) => ({ key: key!, name: left[i] ? `${name}, ${left[i]} to mark` : name }))
  return (
    <Card className="full register">
      <div className="sheethead">
        <p className="soft grow">{locked ? 'Locked. Nothing here can change.' : `Click a box to mark it, or a blue date to mark everyone left as present.${month === TODAY.slice(0, 7) ? ' Today is marked under Check-in.' : ''}`}</p>
        <Tabs label="Days" value={String(half)} items={halves} onChange={(k) => setHalf(Number(k))} />
      </div>
      <div className="sheetwrap" tabIndex={0} role="region" aria-label="Attendance register">
        <table className="sheet">
          <thead>
            <tr>
              <th className="who" rowSpan={2}>Employee</th>
              {shown.map((d, i) => {
                const open = rows.filter((r) => r[from + i] === 'Q').length
                const label = <>{weekday(d).slice(0, 2)}<b>{dayOf(d)}</b></>
                return <th key={d} rowSpan={2} className={isOff(d, branch) ? 'off' : ''}>{open && !locked && d < TODAY ? <DayHead date={d} open={open}>{label}</DayHead> : label}</th>
              })}
              <th className="sum all" colSpan={TOTALS.length}>Whole month</th>
            </tr>
            <tr>{TOTALS.map((t) => <th key={t.name} className="sum" title={t.key === 'P' ? 'Present, with on duty' : t.name}><span aria-hidden>{LETTER[t.key]}</span><span className="sr">{t.name}</span></th>)}</tr>
          </thead>
          <tbody>{people.map((p, i) => <SheetRow key={p.id} person={p} dates={shown} from={from} row={rows[i]!} marks={s.attendance[p.id]} locked={locked} />)}</tbody>
        </table>
      </div>
      <div className="legend sheetkey">
        {(['P', 'HD', 'A', 'L', 'UL', 'WH', 'OD', 'WO', 'H', 'Q'] as DayStatus[]).map((k) => <span key={k}><span className={`cell ${k}`} aria-hidden>{LETTER[k]}</span>{STATUS[k]}</span>)}
        <span><span className="cell fixed" aria-hidden />Corrected</span>
      </div>
    </Card>
  )
}

function DayHead({ date, open, children }: { date: string; open: number; children: React.ReactNode }) {
  return (
    <Pop align="center" title={`${weekday(date)}, ${dayMonth(date)}`} text={`${count(open, 'person isn’t', 'people aren’t')} marked. Boxes already marked stay as they are.`} trigger={<button className="dayhead press" aria-label={`${dayMonth(date)}, ${open} not marked`}>{children}</button>}>
      {(close) => <div className="formend"><Button kind="dark" icon={Check} onClick={() => { close(); markAllPresent(date); say(`${open} marked present`) }}>Mark {open} present</Button></div>}
    </Pop>
  )
}

type RowProps = { person: Person; /** The days on screen, which start at `from` in the month's row. */ dates: string[]; from: number; row: DayStatus[]; marks?: Record<string, Mark>; locked: boolean }
const SheetRow = memo(function SheetRow({ person, dates, from, row, marks, locked }: RowProps) {
  return (
    <tr>
      <th className="who" scope="row"><span><Avatar name={person.name} /><span><b>{person.name}</b><small>{person.role}</small></span></span></th>
      {dates.map((date, i) => {
        const v = row[from + i]!, mark = marks?.[date]
        const fixed = mark?.changes ? 'fixed' : ''
        if (v === 'X') return <td key={date} />
        const open = !locked && date < TODAY && (EDITABLE.includes(v) || v === 'Q')
        return (
          <td key={date} className={v === 'WO' || v === 'H' ? 'off' : ''}>
            {open ? <Day person={person} date={date} status={v} mark={mark} />
              : date > TODAY && v === 'Q' ? null
              : <span className={`cell ${v} ${fixed}`} role="img" aria-label={`${dayMonth(date)}, ${STATUS[v]}`}>{LETTER[v]}</span>}
          </td>
        )
      })}
      {TOTALS.map((t) => <td key={t.name} className="sum"><span className={`cell ${t.key}`}>{t.count(row)}</span></td>)}
    </tr>
  )
}, (a, b) => a.person === b.person && a.marks === b.marks && a.locked === b.locked && a.row.length === b.row.length && a.dates[0] === b.dates[0] && a.row.every((v, i) => v === b.row[i]))

function Day({ person, date, status, mark }: { person: Person; date: string; status: DayStatus; mark?: Mark }) {
  const [open, setOpen] = useState(false)
  const button = <button className={`cell ${status} ${mark?.changes ? 'fixed' : ''}`} aria-label={`${person.name}, ${dayMonth(date)}, ${STATUS[status]}`} onClick={open ? undefined : () => setOpen(true)}>{LETTER[status]}</button>
  // Hundreds of cells: the pop-up is only built for the one that was clicked.
  return open ? <DayForm {...{ button, person, date, status, mark, onDone: () => setOpen(false) }} /> : button
}

function DayForm({ button, person, date, status, mark, onDone }: { button: React.ReactNode; person: Person; date: string; status: DayStatus; mark?: Mark; onDone: () => void }) {
  const [open, setOpen] = useState(true)
  const [pick, setPick] = useState(status)
  const [text, setText] = useState('')
  const m = useMistake()
  const strict = needsReason(mark)
  useEffect(() => {
    if (open) return
    const t = setTimeout(onDone, 180)
    return () => clearTimeout(t)
  }, [open, onDone])
  const save = (k: DayStatus, why = '') => { setOpen(false); if (k !== status) markDay(person.id, date, k, why, mark?.time) }
  return (
    <Pop open={open} onOpen={setOpen} align="center" title={`${person.name}, ${dayMonth(date)}`} trigger={button}>
      {mark?.changes?.map((c, i) => <p className="small soft" key={i} style={{ marginTop: 4 }}>Was {STATUS[c.from].toLowerCase()} until {dayMonth(c.when)}. {c.by}: “{c.why}”</p>)}
      {strict ? (
        <Form onSend={() => { if (pick === status) return setOpen(false); if (!text.trim()) return m.fail('why', 'Add a few words, so the record explains itself.'); save(pick, text.trim()); say('Day corrected') }}>
          <Statuses value={pick} onPick={setPick} />
          <Field label="Why it changes" name="why" value={text} onChange={setText} mistake={m.mistake} placeholder="Forgot to tell HR" />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      ) : (
        <>
          <Statuses value={mark && status} onPick={(k) => save(k)} />
          {mark && <div className="formend"><Button onClick={() => { setOpen(false); clearDay(person.id, date) }}>Clear</Button></div>}
        </>
      )}
    </Pop>
  )
}
