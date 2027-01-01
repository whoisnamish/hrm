import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { AlarmClock, Banknote, BriefcaseBusiness, CalendarCheck, CalendarDays, CalendarHeart, Cake, ChevronLeft, ChevronRight, Check, Clock, Coffee, DoorOpen, Download, Hourglass, House, IdCard, IndianRupee, ListTodo, Palmtree, Pencil, Plus, ReceiptText, ScrollText, SquareUser, Target, FileText, Undo2, Wallet, type LucideIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, useSyncExternalStore } from 'react'
import { Ring } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { checkDetails, checkEmail, checkIfsc, checkUnique, clean, NO_UAN } from '@/lib/checks'
import { addDays, ageOn, dayMonth, dayOf, fullDate, MONTHS, monthDays, monthName, parse, range, shiftMonth, spanText, WEEKDAYS, weekday } from '@/lib/dates'
import { savedText, savePayslip } from '@/lib/files'
import { count, days, first, groups, mask, mobileText, normalise, rupees } from '@/lib/format'
import { go, MY_PLACES, swap, useRoute, type MyPlace } from '@/router'
import {
  balance, branchOf, canWithdraw, currentPay, employee, isLate, joinsLater, known, lastSalary, leaveEffect, leaveName, lineOf, mayChange, missingDetails, onPayroll, recordChange, requestLeave, row, salary, saveMine, sells, toAgree, useStore, withdraw, type NewLeave, type State,
} from '@/store'
import type { DayStatus, Details, PayResult, Person } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Drawer, Field, Form, Icon, PageHead, Pair, Pop, say, Switch, Tag, useMistake } from '@/ui/kit'
import { Working } from '@/ui/payslip'
import { Frame } from './Frame'
import { LeaveForm, LeaveTag } from './Leave'
import { MyDocuments } from './Documents'
import { Sales } from './Sales'
import { LETTER, STATUS } from './month/Attendance'
import { tenure } from './People'
import { JobFacts, StandingTag } from './Job'
import { EducationCard, WorkCard } from './PersonLists'

/** An employee's own side: their leave, attendance, pay and details. Nothing about anyone else. */
const useMe = () => useStore((s) => employee(s)!)

const VIEWS: Record<MyPlace, () => React.ReactNode> = { 'my-home': Home, 'my-sales': Sales, 'my-details': MyDetails }

export function Employee() {
  const me = useMe()
  const at = useRoute((r) => r.route.place)
  const selling = sells(me.department)
  const place = MY_PLACES.find((p) => p === at && (p !== 'my-sales' || selling)) ?? 'my-home'
  const left = missingDetails(me).length
  const agree = useStore((s) => toAgree(s, me.id).length)
  const View = VIEWS[place]
  return (
    <Frame place={place} id={place + me.id} name={me.name} note={me.id} nav={[
      { place: 'my-home', name: 'Home', icon: House }, ...(selling ? [{ place: 'my-sales' as const, name: 'Sales', icon: Target }] : []),
      { place: 'my-details', name: 'My details', icon: SquareUser, badge: left + agree, badgeText: [left && `${left} missing`, agree && `${count(agree, 'document')} to agree to`].filter(Boolean).join(', ') },
    ]}>
      <View />
    </Frame>
  )
}

// ---- Home: everything at a glance. A card slides open the full version.

function Home() {
  const s = useStore()
  const me = useMe()
  const part = useRoute((r) => r.route.part)
  const close = (o: boolean) => { if (!o) swap('my-home') }
  const [opens, last] = monthsOf(me)
  const month = opens > last ? '' : opens
  const all = month ? monthDays(month) : []
  const marks = month ? row(s, me, all) : []
  const worked = marks.reduce((n, m, i) => n + (all[i]! > TODAY ? 0 : ['P', 'WH', 'OD'].includes(m) ? 1 : m === 'HD' ? 0.5 : 0), 0)
  const latest = payslipsOf(s, me)[0]
  const branch = branchOf(s, me)
  const missing = missingDetails(me)
  const papers = toAgree(s, me.id)
  const waiting = s.requests.filter((r) => r.person === me.id && r.state === 'waiting')
  // Leave that is still ahead shows under Coming up.
  const answered = s.requests.filter((r) => r.person === me.id && r.state !== 'waiting' && !(r.state === 'approved' && r.to >= TODAY)).sort((a, b) => b.from.localeCompare(a.from)).slice(0, 3)
  const coming = comingUp(s, me)
  const came = arrivals(s, me)
  return (
    <div className="stack">
      <PageHead title={`Hello, ${first(me.name)}`} text={`${weekday(TODAY)}, ${fullDate(TODAY)}`}><Apply /></PageHead>
      <TodayCard />
      <Week />
      <div className="thirds homecards">
        <button className="card press stat" onClick={() => go('my-home', 'leave')}>
          <span className="cardhead"><Chip icon={Palmtree} /><h3>Leave left</h3><Icon of={ChevronRight} /></span>
          <span className="homerings">
            {s.leaveTypes.map((t) => { const n = balance(s, me.id, t.key); return <span key={t.key}><Ring part={Math.max(0, Math.min(1, n / t.days))} size={64}><b>{n}</b></Ring>{t.name.replace(' leave', '')}</span> })}
          </span>
        </button>
        <button className="card press stat" onClick={() => go('my-home', 'attendance')}>
          <span className="cardhead"><Chip icon={CalendarCheck} /><h3>Attendance</h3><Icon of={ChevronRight} /></span>
          <span className="minimonth" aria-hidden>
            {all.map((d, i) => <i key={d} className={`${marks[i]} ${d === TODAY ? 'now' : ''}`} style={i ? undefined : { gridColumnStart: parse(d).getUTCDay() + 1 }} />)}
          </span>
          <span className="small soft">{month ? `${days(worked)} worked in ${monthName(month).split(' ')[0]}` : `Starts on ${dayMonth(me.since)}`}</span>
        </button>
        <button className="card deep press stat" onClick={() => go('my-home', 'pay')}>
          <span className="cardhead"><span className="chip glass"><Icon of={IndianRupee} /></span><h3>Pay</h3><Icon of={ChevronRight} /></span>
          <span className="key">{rupees(latest ? latest.pay.net : currentPay(me))}</span>
          <span className="small soft">{latest ? `Net pay for ${latest.name}` : 'Monthly pay. No payslip yet.'}</span>
        </button>
      </div>
      <div className={came.length ? 'thirds' : 'halves'}>
        <Card className="pad homepad">
          <CardHead icon={ReceiptText} title={latest ? `Where ${latest.name.split(' ')[0]}’s pay went` : 'Where your pay goes'} />
          {latest ? <PaySplit pay={latest.pay} /> : <p className="soft">This fills in with your first payslip.</p>}
        </Card>
        {came.length > 0 && <Arrivals list={came} />}
        <Card>
          <CardHead icon={CalendarHeart} title="Coming up" />
          <div className="rows">
            {coming.map((c) => <div key={c.date + c.text} className="row" style={{ flexWrap: 'nowrap' }}><span className="when"><b>{dayOf(c.date)}</b>{MONTHS[parse(c.date).getUTCMonth()]!.slice(0, 3)}</span><span className="grow"><b>{c.text}</b><p>{c.note}</p></span><Icon of={c.icon} /></div>)}
            {!coming.length && <p className="empty">Nothing yet.</p>}
          </div>
        </Card>
      </div>
      <div className="halves">
        <Card>
          <CardHead icon={ListTodo} title="For you" />
          <div className="rows">
            {missing.length > 0 && <button className="row" style={{ flexWrap: 'nowrap' }} onClick={() => go('my-details')}><Chip icon={SquareUser} tone="amber" /><span className="grow"><b>Fill in your details</b><p>{missing.map((x, i) => (x === 'UAN' || !i ? x : x.toLowerCase())).join(', ')}</p></span><Icon of={ChevronRight} /></button>}
            {papers.map((d) => <button key={d.id} className="row" style={{ flexWrap: 'nowrap' }} onClick={() => go('my-details')}><Chip icon={FileText} tone="amber" /><span className="grow"><b>{d.title}</b><p>Read it and agree to it</p></span><Icon of={ChevronRight} /></button>)}
            {waiting.map((r) => <button key={r.id} className="row" style={{ flexWrap: 'nowrap' }} onClick={() => go('my-home', 'leave')}><Chip icon={Hourglass} tone="amber" /><span className="grow"><b>{spanText(r.from, r.to)}</b><p>{leaveName(s, r.type)}, waiting for HR</p></span><Icon of={ChevronRight} /></button>)}
            {answered.map((r) => <div key={r.id} className="row" style={{ flexWrap: 'nowrap' }}><Chip icon={Palmtree} /><span className="grow"><b>{spanText(r.from, r.to)}</b><p>{leaveName(s, r.type)}{r.remark && `. HR said: “${r.remark}”`}</p></span><LeaveTag state={r.state} /></div>)}
            {!missing.length && !papers.length && !waiting.length && !answered.length && <p className="empty">Nothing is waiting.</p>}
          </div>
        </Card>
        <Card>
          <CardHead icon={BriefcaseBusiness} title="At work" />
          <div style={{ padding: '0 24px 16px' }}>
            <Pair name="Working hours">{s.hours.start} to {s.hours.end}</Pair>
            <Pair name="Weekly off">{branch.weeklyOff.map((d) => DAY_NAMES[WEEKDAYS.indexOf(d)]).join(', ') || 'None'}</Pair>
            <Pair name="Office">{[...new Set([branch.name, branch.city])].filter(Boolean).join(', ')}</Pair>
            {!joinsLater(me) && <Pair name="Time here">{tenure(me)}</Pair>}
          </div>
        </Card>
      </div>
      <Panel title="Leave" open={part === 'leave'} onOpen={close}><MyLeave /></Panel>
      <Panel title="Attendance" open={part === 'attendance'} onOpen={close}><MyAttendance /></Panel>
      <Panel title="Pay" open={part === 'pay'} onOpen={close}><MyPay /></Panel>
    </div>
  )
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** This week, a box for each day. */
function Week() {
  const s = useStore()
  const me = useMe()
  const start = addDays(TODAY, -parse(TODAY).getUTCDay())
  const week = range(start, addDays(start, 6))
  // One month at a time: a locked month is read from its own sheet.
  const marks = new Map([...new Set(week.map((d) => d.slice(0, 7)))].flatMap((m) => { const all = monthDays(m); return row(s, me, all).map((k, i) => [all[i]!, k] as const) }))
  return (
    <Card>
      <CardHead icon={CalendarDays} title="This week" />
      <div className="week">
        {week.map((d) => {
          const m = marks.get(d)!
          const [tone, icon, word]: [string, LucideIcon | null, string] =
            m === 'P' ? ['green', Check, 'Worked'] : m === 'WH' || m === 'OD' ? ['blue', Check, STATUS[m]]
            : m === 'HD' ? ['amber', Check, 'Half-day']
            : m === 'L' ? ['purple', Palmtree, 'Leave']
            : m === 'A' || m === 'UL' || m === 'UH' ? ['red', null, m === 'A' ? 'Absent' : 'Unpaid']
            : m === 'WO' || m === 'H' ? ['off', Coffee, m === 'H' ? 'Holiday' : 'Off']
            // Marks from before the month being paid aren't loaded, so say nothing about them.
            : m === 'X' || (m === 'Q' && d < PERIOD.key) ? ['off', null, '']
            : ['', null, d === TODAY ? 'Today' : d < TODAY ? 'Not marked' : 'Work day']
          return <div key={d} className={`${tone} ${d === TODAY ? 'now' : ''}`} aria-current={d === TODAY ? 'date' : undefined}><span>{weekday(d)}</span><b>{dayOf(d)}</b><small>{icon && <Icon of={icon} />}{word}</small></div>
        })}
      </div>
    </Card>
  )
}

/** The latest days with an arrival time, oldest first. */
const arrivals = (s: State, p: Person) =>
  Object.entries(s.attendance[p.id] ?? {}).filter(([, m]) => m.status === 'P' && m.time).sort(([a], [b]) => a.localeCompare(b)).slice(-10)
    .map(([date, m]) => ({ date, time: m.time!, late: isLate(s, m.status, m.time) }))

function Arrivals({ list }: { list: ReturnType<typeof arrivals> }) {
  const start = useStore((s) => s.hours.start)
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const gap = (t: string) => at(t) - at(start)
  const far = Math.max(15, ...list.map((x) => Math.abs(gap(x.time))))
  const onTime = list.filter((x) => !x.late).length
  return (
    <Card className="pad homepad">
      <CardHead icon={AlarmClock} title="When you came in" />
      <div className="arrivals" role="img" aria-label={list.map((x) => `${dayMonth(x.date)}, ${x.time}${x.late ? ', late' : ''}`).join('. ')}>
        <span>{start}</span>
        {list.map((x) => <div key={x.date} title={`${dayMonth(x.date)}, ${x.time}`}><i className={x.late ? 'late' : ''} style={{ top: `${50 + (gap(x.time) / far) * 40}%` }} /><small>{dayOf(x.date)}</small></div>)}
      </div>
      <p className="small soft">{onTime === list.length ? `On time on ${list.length === 1 ? 'the last day' : `all of the last ${days(list.length)}`}` : `On time on ${onTime} of the last ${days(list.length)}`}</p>
    </Card>
  )
}

/** The latest payslip as one bar: what reached the bank and what was taken off. */
function PaySplit({ pay }: { pay: PayResult }) {
  const parts = [
    { name: 'To your bank', value: pay.net, colour: 'var(--blue)' }, { name: 'Provident fund', value: pay.pf, colour: 'var(--blue-mid)' }, { name: 'ESI', value: pay.esi, colour: '#5cb488' },
    { name: 'Income tax', value: pay.tds, colour: '#3a3a3f' }, { name: 'Professional tax', value: pay.professionalTax, colour: '#e2a33c' }, { name: 'Advance paid back', value: pay.recovery, colour: '#d9786f' }, { name: 'Overpaid earlier', value: pay.overpaid ?? 0, colour: '#9a8fd1' },
  ].filter((p) => p.value > 0)
  return (
    <div className="homesplit">
      <div className="split" aria-hidden>{parts.map((p) => <i key={p.name} style={{ flexGrow: p.value, background: p.colour }} />)}</div>
      <div className="splitrows">{parts.map((p) => <Pair key={p.name} name={<><i style={{ background: p.colour }} />{p.name}</>}>{rupees(p.value)}</Pair>)}<Pair total name="Earned">{rupees(pay.wages + pay.reimbursement)}</Pair></div>
    </div>
  )
}

/** Pay day, own days off, holidays and the work anniversary, soonest first. */
function comingUp(s: State, me: Person): { date: string; icon: LucideIcon; text: string; note: string }[] {
  const away = (d: string) => { const n = Math.round((parse(d).getTime() - parse(TODAY).getTime()) / 864e5); return n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days` }
  const payDay = `${shiftMonth(PERIOD.key, 1)}-${String(s.payDay).padStart(2, '0')}`
  const years = Number(TODAY.slice(0, 4)) - Number(me.since.slice(0, 4)) + (me.since.slice(5) < TODAY.slice(5) ? 1 : 0)
  const joined = `${Number(me.since.slice(0, 4)) + years}${me.since.slice(4)}`
  const stays = (d: string) => d >= TODAY && !(me.lastDay && d > me.lastDay)
  return [
    ...(onPayroll(s).includes(me) && payDay >= TODAY ? [{ date: payDay, icon: IndianRupee, text: `${PERIOD.name} pay`, note: `Due by this day. ${away(payDay)}` }] : []),
    ...s.requests.filter((r) => r.person === me.id && r.state === 'approved' && r.to >= TODAY).map((r) => ({ date: r.from, icon: Palmtree, text: leaveName(s, r.type), note: `${spanText(r.from, r.to)}. ${away(r.from)}` })),
    ...branchOf(s, me).holidays.filter((h) => stays(h.date)).map((h) => ({ date: h.date, icon: CalendarHeart, text: h.name, note: `${DAY_NAMES[parse(h.date).getUTCDay()]}. ${away(h.date)}` })),
    ...(years > 0 && stays(joined) ? [{ date: joined, icon: Cake, text: 'Work anniversary', note: `${count(years, 'year')} here. ${away(joined)}` }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
}

/** Where they stand today, in one line. */
function TodayCard() {
  const s = useStore()
  const me = useMe()
  if (joinsLater(me)) return <Card className="iris notice"><Chip icon={DoorOpen} tone="blue" /><p className="grow"><b>You start on {fullDate(me.since)}.</b></p></Card>
  if (me.lastDay && me.lastDay < TODAY) return <Card className="iris notice"><Chip icon={DoorOpen} /><p className="grow"><b>Your last day was {fullDate(me.lastDay)}.</b></p></Card>
  const now = row(s, me, [TODAY])[0]!
  const mark = s.attendance[me.id]?.[TODAY]
  const [icon, tone, title, text]: [LucideIcon, string, string, string] =
    now === 'Q' ? [Clock, 'amber', 'Not checked in yet', `HR marks it when you arrive. Work starts at ${s.hours.start}.`]
    : now === 'WO' ? [Coffee, 'blue', 'Day off today', 'Enjoy it.']
    : now === 'H' ? [Coffee, 'blue', 'Holiday today', branchOf(s, me).holidays.find((h) => h.date === TODAY)?.name ?? '']
    : ['L', 'UL', 'UH'].includes(now) ? [Palmtree, 'green', 'On leave today', STATUS[now]]
    : now === 'A' ? [Clock, 'red', 'Marked absent today', 'If that’s wrong, tell HR.']
    : [Check, 'green', mark?.time ? `Checked in at ${mark.time}` : 'Checked in today', now === 'P' ? (isLate(s, now, mark?.time) ? 'Marked as late.' : 'You’re all set.') : STATUS[now]]
  return <Card className="iris notice"><Chip icon={icon} tone={tone} /><div className="grow"><b>{title}</b><p className="soft">{text}</p></div></Card>
}

// ---- Leave

function MyLeave() {
  const me = useMe()
  const s = useStore()
  const mine = s.requests.filter((r) => r.person === me.id)
  return (
    <div className="stack">
      <Card className="balances">
        {s.leaveTypes.map((t) => { const n = balance(s, me.id, t.key); return <div key={t.key}><Ring part={Math.max(0, Math.min(1, n / t.days))} size={76}><b>{n}</b></Ring>{t.name.replace(' leave', '')}</div> })}
      </Card>
        <Card>
          <CardHead icon={ScrollText} title="My requests" />
          <div className="rows enter">
            {mine.map((r, i) => (
              <div className="row nowrap" key={r.id} style={{ '--i': i } as React.CSSProperties}>
                <div className="grow"><b>{spanText(r.from, r.to)}</b><p>{leaveName(s, r.type)}, {days(leaveEffect(s, r).size)}</p>{r.remark && <p>HR said: “{r.remark}”</p>}</div>
                {r.state === 'waiting' ? <div style={{ display: 'grid', justifyItems: 'end' }}><Tag tone="amber" pulse>Sent to HR</Tag><button className="link" onClick={() => { withdraw(r.id); say('Withdrawn') }}>Withdraw</button></div> : <LeaveTag state={r.state} />}
              </div>
            ))}
            {!mine.length && <p className="empty">No requests yet.</p>}
          </div>
        </Card>
    </div>
  )
}

const phone = typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 760px)')
const useIsPhone = () => useSyncExternalStore((f) => { phone?.addEventListener('change', f); return () => phone?.removeEventListener('change', f) }, () => !!phone?.matches)

/** A sheet to pull down on a phone, and the usual side panel on a computer. */
function Slide(p: { title: string; open: boolean; onOpen: (o: boolean) => void; children: React.ReactNode }) {
  return useIsPhone() ? <Sheet {...p} /> : <Drawer {...p} />
}
/** The full version of a card on Home. */
const Panel = ({ children, ...p }: React.ComponentProps<typeof Slide>) => <Slide {...p}><div className="panel">{children}</div></Slide>

function Apply() {
  const me = useMe()
  const [open, setOpen] = useState(false)
  const send = (l: NewLeave) => { requestLeave(l, false); setOpen(false); say('Sent to HR') }
  return (
    <>
      <Button kind="main" icon={Plus} onClick={() => setOpen(true)}>Apply for leave</Button>
      <Slide open={open} onOpen={setOpen} title="Apply for leave"><LeaveForm person={me.id} send={send} /></Slide>
    </>
  )
}

/** Follows the finger while held, resists being pulled up, and closes on a flick down. */
function Sheet({ open, onOpen, title, children }: { open: boolean; onOpen: (o: boolean) => void; title: string; children: React.ReactNode }) {
  const drag = useDragControls()
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount><motion.div className="veil" style={{ animation: 'none' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} /></Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div className="paper-sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%', transition: { duration: 0.2, ease: 'easeIn' } }} transition={{ duration: 0.25, ease: 'easeOut' }}
                drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.08, bottom: 1 }} dragMomentum={false}
                onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onOpen(false) }}>
                <div className="grab" onPointerDown={(e) => drag.start(e)}><i /></div>
                <div className="body"><Dialog.Title>{title}</Dialog.Title>{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}

// ---- Attendance: the same register HR fills in, for one person and read-only

const TONE: Partial<Record<DayStatus, 'purple' | 'amber' | 'red' | 'blue'>> = { HD: 'amber', A: 'red', UL: 'red', UH: 'red', L: 'purple', WH: 'blue', OD: 'blue' }
const NOTED: DayStatus[] = ['HD', 'A', 'L', 'UL', 'UH', 'WH', 'OD', 'H']

/** The first and last month to look at. It starts at the month being paid. */
const monthsOf = (p: Person) => [p.since.slice(0, 7) > PERIOD.key ? p.since.slice(0, 7) : PERIOD.key, TODAY.slice(0, 7)] as const

function MyAttendance() {
  const s = useStore()
  const me = useMe()
  const [first, last] = monthsOf(me)
  const [month, setMonth] = useState(first > last ? '' : first)
  if (!month) return <p className="soft">Starts on {fullDate(me.since)}, your first day.</p>
  const all = monthDays(month)
  const marks = row(s, me, all)
  const passed = (d: string) => d <= TODAY
  const at = (k: DayStatus) => all.filter((_, i) => marks[i] === k)
  const unmarked = at('Q').filter(passed).length
  const present = marks.filter((m) => m === 'P' || m === 'WH' || m === 'OD').length
  return (
    <div className="stack">
      <p className="soft">HR marks each day. If one looks wrong, tell them before the month is locked.</p>
      <div className="cols">
        <Card>
          <div className="cardhead monthhead">
            <Button icon={ChevronLeft} aria-label="Earlier month" disabled={month <= first} onClick={() => setMonth(shiftMonth(month, -1))} />
            <h3 aria-live="polite">{monthName(month)}</h3>
            <Button icon={ChevronRight} aria-label="Later month" disabled={month >= last} onClick={() => setMonth(shiftMonth(month, 1))} />
          </div>
          <div className="mydays enter" key={month}>
            {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
            {all.map((d, i) => {
              const m = marks[i]!
              return (
                <div key={d} role="img" className={`myday ${m} ${d === TODAY ? 'now' : ''}`} style={i ? undefined : { gridColumnStart: parse(d).getUTCDay() + 1 }} aria-label={`${dayMonth(d)}: ${m === 'Q' && !passed(d) ? 'Still to come' : STATUS[m]}`}>
                  {dayOf(d)}<small>{m === 'P' ? <Check className="icon" /> : LETTER[m]}</small>
                </div>
              )
            })}
          </div>
        </Card>
        <Card>
          <CardHead icon={CalendarCheck} title="This month so far">{s.attendanceLocked && month === PERIOD.key && <span className="right"><Tag>Locked</Tag></span>}</CardHead>
          <div style={{ padding: '0 24px 16px' }}>
            <Pair name="Days worked">{present}</Pair>
            {NOTED.map((k) => { const list = at(k); return !!list.length && <Pair key={k} name={<><Tag tone={TONE[k]}>{LETTER[k]}</Tag> {STATUS[k]}</>}>{list.map(dayOf).join(', ')}</Pair> })}
            {unmarked > 0 && <Pair name="Not marked yet">{count(unmarked, 'day')}</Pair>}
          </div>
        </Card>
      </div>
    </div>
  )
}

// ---- Pay

/** Every payslip so far, newest first. */
function payslipsOf(s: State, p: Person): { name: string; pay: PayResult }[] {
  const last = lastSalary(p)
  return [...(s.locked && onPayroll(s).includes(p) ? [{ name: PERIOD.label, pay: salary(s, p) }] : []), ...(s.sample ? (last ? [{ name: 'November 2026', pay: last }, { name: 'October 2026', pay: lastSalary(p, '2026-10')! }] : []) : Object.keys(s.past).sort().reverse().map((k) => ({ name: monthName(k), pay: s.past[k]![p.id]! })))]
}

function MyPay() {
  const s = useStore()
  const [got, setGot] = useState<string[]>([])
  const p = useMe()
  const months = payslipsOf(s, p)
  const top = months[0]
  const slip = (m: (typeof months)[number]) => { savePayslip(s, m.name, p, m.pay); setGot([...got, m.name]); say(savedText('Payslip')) }
  const soon = onPayroll(s).includes(p) && !s.locked ? `${PERIOD.name} appears once HR locks payroll.` : ''
  return (
    <div className="stack">
      {(soon || !top) && <p className="soft">{soon || 'Your first payslip appears here after your first month.'}</p>}
      <div className="cols">
        <div className="stack">
          {top && <Card className="deep pad">
            <p className="soft small">{top.name}</p>
            <p className="key" style={{ margin: '6px 0 16px' }}>{rupees(top.pay.net)}</p>
            <p className="soft small num">{rupees(top.pay.wages + top.pay.reimbursement)} earned, {rupees(top.pay.deductions)} taken off</p>
          </Card>}
          {top && <Card>
            <CardHead icon={ReceiptText} title="Payslips" />
            <div className="rows enter">
              {months.map((m, i) => (
                <div className="row nowrap" key={m.name} style={{ '--i': i } as React.CSSProperties}>
                  <Working person={p} pay={m.pay} month={m.name} trigger={<button className="grow opens"><span className="grow"><b>{m.name}</b><p className="num">{rupees(m.pay.net)}</p></span><Icon of={ChevronRight} /></button>} />
                  <Button icon={got.includes(m.name) ? Check : Download} aria-label={`Download the ${m.name} payslip`} onClick={() => slip(m)} />
                </div>
              ))}
            </div>
          </Card>}
        </div>
        <div className="stack">
          <Card className="pad">
            <CardHead icon={Wallet} title="My salary" />
            <Pair name="Monthly pay"><span className="num">{rupees(currentPay(p))}</span></Pair>
            {p.payLater && <Pair name={`From ${dayMonth(p.payLater.from)}`}>{rupees(p.payLater.pay)}</Pair>}
            <Pair name="Paid into">{mask(p.details.account) || <Tag tone="red">No bank account</Tag>}</Pair>
          </Card>
          {!!p.advance?.owed && <Card className="pad"><CardHead icon={Banknote} title="My advance" /><Pair name="Still to pay back">{rupees(p.advance.owed)}</Pair><Pair name="Taken each month">{rupees(p.advance.monthly)}</Pair></Card>}
        </div>
      </div>
    </div>
  )
}

// ---- Details

function MyDetails() {
  const s = useStore()
  const p = useMe()
  const [editing, setEditing] = useState(false)
  const missing = missingDetails(p)
  const d = p.details
  return (
    <div className="stack">
      <Card className="iris profile">
        <Avatar name={p.name} size="l" />
        <div className="grow">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}><h1 tabIndex={-1}>{p.name}</h1><StandingTag person={p} mine /></div>
          <p className="soft">{p.role}, {p.department}</p>
          <div className="contact"><span>{p.id}</span>{s.branches.length > 1 && <span>{p.branch}</span>}</div>
        </div>
      </Card>
      {p.lastDay && <LastDay />}
      <JobFacts person={p} line={lineOf(s, p)} mine />
      <div className="cols">
        <Card className="pad">
          <CardHead icon={IdCard} title="Details">{!editing && <span className="right"><Button icon={Pencil} onClick={() => setEditing(true)}>Edit</Button></span>}</CardHead>
          {editing ? <EditMine done={() => setEditing(false)} /> : <>
            {missing.length > 0 && <p className="calc" style={{ margin: '0 0 8px' }}>Still to add: {missing.map((x) => (x === 'UAN' ? x : x.toLowerCase())).join(', ')}.</p>}
            <Pair name="Mobile">{mobileText(d.mobile)}</Pair>
            <Pair name="Email">{d.email || <span className="soft">Not given</span>}</Pair>
            <Pair name="Date of birth">{d.dob ? `${fullDate(d.dob)}, age ${ageOn(d.dob, TODAY)}` : <Tag tone="amber">Missing</Tag>}</Pair>
            <Pair name="PAN">{mask(d.pan) || <Tag tone="amber">Missing</Tag>}</Pair>
            <Pair name="Aadhaar">{mask(d.aadhaar) || <Tag tone="amber">Missing</Tag>}</Pair>
            <Pair name="UAN for PF">{d.uan === NO_UAN ? 'Don’t have one yet' : groups(d.uan) || <Tag tone="amber">Missing</Tag>}</Pair>
            <Pair name="Bank account">{mask(d.account) || <Tag tone="red">Missing</Tag>}</Pair>
            <Pair name="IFSC code">{d.ifsc || <Tag tone="red">Missing</Tag>}</Pair>
          </>}
        </Card>
        <div className="stack"><MyDocuments person={p} /><EducationCard person={p} /><WorkCard person={p} /></div>
      </div>
    </div>
  )
}

/** Only what an employee may change is shown as a box. */
function EditMine({ done }: { done: () => void }) {
  const s = useStore()
  const p = useMe()
  const [d, set] = useState<Details>(p.details)
  const m = useMistake()
  const others = known(s, p.id)
  const may = (k: keyof Details) => mayChange(p, k)
  const same = (k: keyof Details, v: string) => normalise(v) === normalise(p.details[k])
  const field = (k: keyof Details, label: string, more: object = {}) => may(k) && <Field label={label} name={k} value={d[k]} onChange={(v) => set({ ...d, [k]: v })} mistake={m.mistake} {...more} />
  const unique = (k: 'mobile' | 'pan' | 'aadhaar' | 'uan' | 'account') => ({ clean: clean[k], check: (v: string) => (same(k, v) ? '' : checkUnique(k, v, others, p.id, true)) })
  const closed = (['dob', 'pan', 'aadhaar', 'uan', 'account'] as const).some((k) => !may(k))
  const send = () => {
    const bad = checkDetails(d, others, TODAY, p.since, p.details, p.id, true)
    if (bad) return m.fail(bad.field, bad.text)
    saveMine(p.id, { ...d, email: d.email.trim() })
    done()
    say('Saved')
  }
  return (
    <Form onSend={send}>
      <div style={{ marginTop: -16 }}>
        {field('mobile', 'Mobile', { inputMode: 'tel', ...unique('mobile') })}
        {field('email', 'Email', { inputMode: 'email', check: checkEmail })}
        {may('dob') && <DateField label="Date of birth" name="dob" value={d.dob} onChange={(dob) => set({ ...d, dob })} years={[1940, Number(TODAY.slice(0, 4)) - 14]} start="1998-01-01" mistake={m.mistake} />}
        {field('pan', 'PAN', unique('pan'))}
        {field('aadhaar', 'Aadhaar', { inputMode: 'numeric', ...unique('aadhaar') })}
        {may('uan') && <>
          {d.uan !== NO_UAN && field('uan', 'UAN for PF', { inputMode: 'numeric', placeholder: '12 digits', ...unique('uan') })}
          <div className="line" style={{ marginTop: 8 }}><span>I don’t have a UAN</span><Switch label="I don’t have a UAN" on={d.uan === NO_UAN} onChange={(on) => set({ ...d, uan: on ? NO_UAN : '' })} /></div>
        </>}
        {field('account', 'Bank account', { inputMode: 'numeric', placeholder: '9 to 18 digits', ...unique('account') })}
        {field('ifsc', 'IFSC code', { placeholder: 'HDFC0001234', clean: clean.ifsc, check: checkIfsc })}
      </div>
      {closed && <p className="soft small" style={{ marginTop: 16 }}>To change anything else, ask HR. It affects your pay.</p>}
      <div className="formend"><Button onClick={done}>Cancel</Button><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

/** Someone who resigned can take it back here, until the last day has passed or final pay is saved. */
function LastDay() {
  const s = useStore()
  const p = useMe()
  const [why, setWhy] = useState('')
  const m = useMistake()
  return (
    <Card className="notice">
      <Chip icon={DoorOpen} tone="amber" />
      <p className="grow">{p.lastDay! < TODAY ? 'Your last day was' : 'Your last day is'} <b>{fullDate(p.lastDay!)}</b>.</p>
      {canWithdraw(s, p) && (
        <Pop title="Take back your resignation?" text="HR sees this, with your reason." trigger={<Button icon={Undo2}>Take it back</Button>}>
          {(close) => (
            <Form onSend={() => { if (!why.trim()) return m.fail('why', 'Add a short reason.'); close(); recordChange(p.id, { kind: 'withdraw' }, TODAY, why.trim()); say('Resignation taken back') }}>
              <Field label="Reason" name="why" value={why} onChange={setWhy} placeholder="Staying after all" mistake={m.mistake} />
              <div className="formend"><Button kind="dark" type="submit">Take it back</Button></div>
            </Form>
          )}
        </Pop>
      )}
    </Card>
  )
}
