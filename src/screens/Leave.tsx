import { CalendarRange, ChartColumn, Check, ChevronDown, Hourglass, Plus, Scale, ScrollText, X } from 'lucide-react'
import { useState } from 'react'
import { PERIOD, TODAY } from '@/data/seed'
import { addDays, dayMonth, dayOf, isOff, monthName, MONTHS, parse, range, spanText, WEEKDAYS, workingDays } from '@/lib/dates'
import { capital, count, days, first } from '@/lib/format'
import { go, useRoute } from '@/router'
import {
  alsoAway, approve, balance, branchOf, cancelLeave, clashes, findPerson, hasLeft, joinsLater, leaveDays, leaveEffect, leaveName, ownerName, reject, requestLeave, requestLine, setBalance, useStore, waitingForHr, type NewLeave,
} from '@/store'
import type { LeaveRequest, LeaveState, Person } from '@/types'
import { Calendar } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Drawer, Field, Form, Icon, Menu, MenuItem, PageHead, Pair, Pan, Pop, Reveal, say, Select, Switch, Tabs, Tag, Tip, useMistake } from '@/ui/kit'

export const LeaveTag = ({ state, pulse }: { state: LeaveState; pulse?: boolean }) =>
  state === 'approved' ? <Tag tone="green" icon={Check} pulse={pulse}>Approved</Tag>
    : state === 'rejected' ? <Tag tone="red" icon={X} pulse={pulse}>Rejected</Tag>
    : state === 'cancelled' ? <Tag>Cancelled</Tag>
    : <Tag tone="amber" icon={Hourglass}>Waiting</Tag>

const TABS = [{ key: 'requests', name: 'Requests' }, { key: 'balances', name: 'Balances' }, { key: 'report', name: 'Report' }]

export function Leave() {
  const s = useStore()
  const { route, direction } = useRoute()
  const tab = TABS.find((t) => t.key === route.part)?.key ?? 'requests'
  const at = (k: string) => TABS.findIndex((t) => t.key === k)
  const n = waitingForHr(s).length
  // Requests answered on this visit stay in place, so the list doesn't jump.
  const [answered, setAnswered] = useState<number[]>([])
  const done = (id: number) => setAnswered((a) => [...a, id])
  return (
    <div className="stack">
      <PageHead title="Leave" text={n ? `${count(n, 'request')} waiting for you.` : 'Nothing is waiting for you.'}><NewLeaveButton onSaved={done} /></PageHead>
      <Tabs label="Leave" value={tab} items={TABS} onChange={(t) => go('leave', t === 'requests' ? '' : t, '', at(t) > at(tab) ? 1 : -1)} />
      <div className="stage"><Pan id={tab} direction={direction}>{tab === 'balances' ? <Balances /> : tab === 'report' ? <Report /> : <Requests answered={answered} done={done} />}</Pan></div>
    </div>
  )
}

/** How many answered requests show before asking for the rest. */
const SHORT = 8

function Requests({ answered, done }: { answered: number[]; done: (id: number) => void }) {
  const s = useStore()
  const top = s.requests.filter((r) => r.state === 'waiting' || answered.includes(r.id))
  const old = s.requests.filter((r) => !top.includes(r))
  const n = top.filter((r) => r.state === 'waiting').length
  const [all, setAll] = useState(false)
  return (
    <div className="stack">
      <div className="leavetop">
        <WhoIsAway />
        <Card className="waitside">
          <CardHead icon={Hourglass} title="Waiting">{n > 0 && <span className="right"><Tag tone="amber">{n}</Tag></span>}</CardHead>
          <div className="rows enter" tabIndex={0} role="region" aria-label="Waiting">
            {top.map((r, i) => <Request key={r.id} request={r} index={i} done={done} />)}
            {!top.length && <p className="empty">All answered.</p>}
          </div>
        </Card>
      </div>
      {old.length > 0 && (
        <Card>
          <CardHead icon={ScrollText} title="Answered">{old.length > SHORT && <span className="right"><Button aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${old.length}`}</Button></span>}</CardHead>
          <div className="answered">{(all ? old : old.slice(0, SHORT)).map((r) => <OldRequest key={r.id} request={r} />)}</div>
        </Card>
      )}
    </div>
  )
}

function Request({ request: r, index, done }: { request: LeaveRequest; index: number; done: (id: number) => void }) {
  const s = useStore()
  const p = findPerson(s, r.person)
  const { size, left } = leaveEffect(s, r)
  const also = alsoAway(s, r)
  return (
    <div className="request" style={{ '--i': index } as React.CSSProperties}>
      <Avatar name={p.name} />
      <div className="grow">
        <b>{p.name}</b>
        <p className="quote">“{r.reason}”</p>
        <div className="facts">
          <Tag tone="blue">{requestLine(s, r)}</Tag>
          <Tag>{capital(days(size))}</Tag>
          {r.state === 'waiting' && left !== null && <Tag tone={left < 0 ? 'red' : ''}>{left < 0 ? `${capital(days(-left))} over the balance, unpaid` : `${capital(days(left))} left after`}</Tag>}
          {r.state === 'waiting' && also.map((a) => <Tag key={a.person.id + a.days[0]} tone="amber">{first(a.person.name)} {a.state === 'waiting' ? 'asked for' : 'is away'} {spanText(a.days[0]!, a.days.at(-1)!)}</Tag>)}
        </div>
        {r.state !== 'waiting' && (r.note || r.remark) && <p className="small soft" style={{ marginTop: 8 }}>{r.remark ? `You said: “${r.remark}”` : r.note}</p>}
      </div>
      {r.state !== 'waiting' ? <span><LeaveTag state={r.state} pulse /></span>
        : r.person === s.hr.id ? <span><Tag tone="amber" icon={Hourglass}>With {ownerName(s)}</Tag></span>
        : (
          <div className="actions">
            <Button kind="dark" icon={Check} onClick={() => { approve(r.id); done(r.id); say('Approved') }}>Approve</Button>
            <RejectButton onReject={(t) => { reject(r.id, t); done(r.id); say('Rejected') }} />
          </div>
        )}
    </div>
  )
}

function RejectButton({ onReject }: { onReject: (t: string) => void }) {
  const [text, setText] = useState('')
  const m = useMistake()
  return (
    <Pop title="Reject this leave?" trigger={<Button icon={X}>Reject</Button>}>
      {(close) => (
        <Form onSend={() => { if (!text.trim()) return m.fail('why', 'Say why. They will see this.'); close(); onReject(text.trim()) }}>
          <Field label="Reason they will see" name="why" value={text} onChange={setText} placeholder="Stock count that day" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Reject</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function OldRequest({ request: r }: { request: LeaveRequest }) {
  const s = useStore()
  const p = findPerson(s, r.person)
  return (
    <Pop title={p.name} text={`${requestLine(s, r)}, ${days(leaveEffect(s, r).size)}`} trigger={
      <button className="oldone press"><Avatar name={p.name} size="s" /><b>{p.name}</b><LeaveTag state={r.state} /><p>{requestLine(s, r)}</p></button>
    }>
      {(close) => (
        <>
          <p style={{ marginTop: 12 }}>“{r.reason}”</p>
          {(r.remark || r.note) && <p className="soft" style={{ marginTop: 8 }}>{r.remark ? `You said: “${r.remark}”` : r.note}</p>}
          {r.state === 'approved' && <div className="formend"><Button onClick={() => { close(); cancelLeave(r.id); say('Cancelled. The days are back in the balance.') }}>Cancel leave</Button></div>}
        </>
      )}
    </Pop>
  )
}

/** Four weeks at a glance. Dashed names are still waiting for an answer. */
function WhoIsAway() {
  const s = useStore()
  const start = addDays(TODAY, -parse(TODAY).getUTCDay())
  const shown = range(start, addDays(start, 27))
  const live = s.requests.filter((r) => r.state === 'approved' || r.state === 'waiting').map((r) => ({ r, p: findPerson(s, r.person), days: new Set(workingDays(r, branchOf(s, findPerson(s, r.person)))) }))
  return (
    <Card className="whoaway">
      <CardHead icon={CalendarRange} title="Who’s away"><span className="right soft small">Dashed means not answered yet</span></CardHead>
      <div className="awaybox">
        <div className="away">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
          {shown.map((d) => {
            const here = live.filter((x) => x.days.has(d))
            const label = here.map((x) => `${x.p.name}${x.r.state === 'waiting' ? ', not answered yet' : ''}`).join('. ')
            const box = (
              <div key={d} className={`aday ${isOff(d, s.branches[0]!) ? 'off' : ''} ${d === TODAY ? 'now' : ''}`} tabIndex={here.length ? 0 : undefined} aria-label={here.length ? `${dayOf(d)}: ${label}` : undefined}>
                {dayOf(d) === 1 ? `${dayOf(d)} ${MONTHS[parse(d).getUTCMonth()]!.slice(0, 3)}` : dayOf(d)}
                <span className="faces">{here.slice(0, 2).map((x) => <span key={x.r.id} className={x.r.state === 'waiting' ? 'maybe' : ''}><Avatar name={x.p.name} size="s" /><i>{first(x.p.name)}</i></span>)}{here.length > 2 && <small>{here.length - 2} more</small>}</span>
              </div>
            )
            return here.length ? <Tip key={d} text={label}>{box}</Tip> : box
          })}
        </div>
      </div>
    </Card>
  )
}

// ---- Balances

/** One number for each person. The kinds of leave behind it show on a click. */
function Balances() {
  const s = useStore()
  const people = [...s.people].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Card>
      <CardHead icon={Scale} title="Days of leave left"><span className="right soft small">Click a name for details</span></CardHead>
      <div className="ballist">{people.map((p) => <BalanceRow key={p.id} person={p} />)}</div>
    </Card>
  )
}

function BalanceRow({ person: p }: { person: Person }) {
  const s = useStore()
  const now = s.leaveTypes.map((t) => ({ ...t, left: balance(s, p.id, t.key) }))
  const all = now.reduce((n, t) => n + t.left, 0)
  const [editing, setEditing] = useState(false)
  const [f, set] = useState<Record<string, string>>({})
  const [why, setWhy] = useState('')
  const m = useMistake()
  const start = () => { set(Object.fromEntries(now.map((t) => [t.key, String(t.left)]))); setWhy(''); m.clear(); setEditing(true) }
  return (
    <Pop title={p.name} text={editing ? 'Days left' : undefined} onOpen={(o) => { if (o) setEditing(false) }}
      trigger={<button className="prow" aria-label={`${p.name}, ${days(all)} left`}><Avatar name={p.name} /><b className="grow">{p.name}</b><span className="ballall">{all}</span></button>}>
      {(close) => !editing ? (
        <>
          <div style={{ marginTop: 8 }}>{now.map((t) => <Pair key={t.key} name={t.name}>{days(t.left)}</Pair>)}</div>
          <div className="formend"><Button onClick={start}>Correct</Button></div>
        </>
      ) : (
        <Form onSend={() => {
          const bad = now.find((t) => !/^\d+(\.5|\.0)?$/.test(f[t.key]!.trim()) || Number(f[t.key]) > 365)
          if (bad) return m.fail(bad.key, 'Use whole or half days, such as 7 or 7.5.')
          const changed = now.filter((t) => Number(f[t.key]) !== t.left)
          if (!changed.length) return close()
          if (!why.trim()) return m.fail('why', 'Say why, for the record.')
          close(); changed.forEach((t) => setBalance(p.id, t.key, Number(f[t.key]), why.trim())); say('Balance saved')
        }}>
          {now.map((t) => <Field key={t.key} label={t.name} name={t.key} value={f[t.key]!} onChange={(v) => set({ ...f, [t.key]: v })} inputMode="decimal" mistake={m.mistake} />)}
          <Field label="Why" name="why" value={why} onChange={setWhy} placeholder="Worked on a holiday" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

// ---- Report

/** Leave taken or booked, by person and type. Only approved leave counts. */
function Report() {
  const s = useStore()
  const [month, setMonth] = useState('')
  const [dept, setDept] = useState('')
  const taken = s.requests.filter((r) => r.state === 'approved').flatMap((r) => leaveDays(s, r).map((d) => ({ ...d, person: r.person, type: r.type })))
  const months = [...new Set([PERIOD.key, ...taken.map((d) => d.date.slice(0, 7))])].sort().reverse()
  const inMonth = taken.filter((d) => d.date.startsWith(month))
  const types = s.leaveTypes
  const rows = s.people
    .filter((p) => !dept || p.department === dept)
    .map((p) => {
      const mine = inMonth.filter((d) => d.person === p.id)
      const paid = (type: string) => mine.filter((d) => d.type === type).reduce((n, d) => n + d.size - d.unpaid, 0)
      return { p, types: types.map((t) => paid(t.key)), unpaid: mine.reduce((n, d) => n + d.unpaid, 0), total: mine.reduce((n, d) => n + d.size, 0) }
    })
    .sort((a, b) => b.total - a.total || a.p.name.localeCompare(b.p.name))
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0)
  const show = (n: number) => n || '–'
  return (
    <div className="stack">
      <div className="tools">
        <Choice label="Month" value={month} all="All months" options={months.map((m) => ({ value: m, name: monthName(m) }))} onChange={setMonth} />
        <Choice label="Department" value={dept} all="All departments" options={s.company.departments.map((d) => ({ value: d, name: d }))} onChange={setDept} />
      </div>
      <Card>
        <CardHead icon={ChartColumn} title={month ? `Leave in ${monthName(month)}` : 'All approved leave'}><span className="right soft small">{capital(days(sum((r) => r.total)))}, {count(rows.filter((r) => r.total).length, 'person', 'people')}</span></CardHead>
        <div className="sheetwrap" tabIndex={0} role="region" aria-label="Leave report">
          <table className="bal money">
            <thead><tr><th>Name</th><th className="text">Department</th>{types.map((t) => <th key={t.key}>{t.name}</th>)}<th>Unpaid</th><th>Total days</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.p.id}><th scope="row">{r.p.name}</th><td className="text">{r.p.department}</td>{r.types.map((n, i) => <td key={types[i]!.key}>{show(n)}</td>)}<td>{show(r.unpaid)}</td><td><b>{show(r.total)}</b></td></tr>)}</tbody>
            {rows.length > 0 && <tfoot><tr><th scope="row">Everyone</th><td />{types.map((t, i) => <td key={t.key}>{show(sum((r) => r.types[i]!))}</td>)}<td>{show(sum((r) => r.unpaid))}</td><td>{show(sum((r) => r.total))}</td></tr></tfoot>}
          </table>
          {!rows.length && <p className="empty">Nobody here yet.</p>}
        </div>
      </Card>
    </div>
  )
}

/** A filter as a white button that opens a short list. */
export function Choice({ label, value, all, options, onChange }: { label: string; value: string; all: string; options: { value: string; name: string }[]; onChange: (v: string) => void }) {
  return (
    <Menu align="start" trigger={<Button kind="white" className={value ? 'on' : ''} aria-label={`${label}: ${options.find((o) => o.value === value)?.name ?? all}`}>{options.find((o) => o.value === value)?.name ?? all}<Icon of={ChevronDown} /></Button>}>
      {[{ value: '', name: all }, ...options].map((o) => <MenuItem key={o.value} onSelect={() => onChange(o.value)}>{o.name}{o.value === value && <Icon of={Check} />}</MenuItem>)}
    </Menu>
  )
}

// ---- Asking for leave. The same form serves HR and the employee's phone.

function NewLeaveButton({ onSaved }: { onSaved: (id: number) => void }) {
  const s = useStore()
  const start = s.hr.id || s.people.find((p) => !hasLeft(p))?.id
  if (!start) return null
  return (
    <Drawer title="New leave" trigger={<Button kind="main" icon={Plus}>New leave</Button>}>
      {(close) => <LeaveForm choosePerson person={start} send={(l) => {
        const mine = l.person === s.hr.id
        close(); onSaved(requestLeave(l, !mine)); go('leave', '', '', -1); say(mine ? `Sent to ${ownerName(s)}` : 'Leave added')
      }} />}
    </Drawer>
  )
}

export function LeaveForm({ person: start, choosePerson, send }: { person: string; choosePerson?: boolean; send: (l: NewLeave) => void }) {
  const s = useStore()
  const [person, setPerson] = useState(start)
  const [type, setType] = useState(s.leaveTypes[0]!.key)
  const [half, setHalf] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const m = useMistake()
  const branch = branchOf(s, findPerson(s, person))
  const l: NewLeave = { person, type, from, to: half ? from : to || from, half, reason: reason.trim() }

  const pick = (d: string) => {
    m.clear()
    if (half || !from || to || d < from) { setFrom(d); setTo('') } else setTo(d)
  }
  const line = () => {
    if (!from) return half ? 'Choose the day.' : 'Choose the first day, then the last.'
    const { size, left } = leaveEffect(s, l)
    if (!size) return 'These days are already off.'
    const skipped = range(l.from, l.to).length - workingDays(l, branch).length
    return [
      `${spanText(l.from, l.to)}, ${days(size)}.`,
      left === null ? 'Unpaid.' : left >= 0 ? `Leaves ${days(left)} of ${leaveName(s, type).toLowerCase()}.` : `${capital(days(-left))} over the balance, so unpaid.`,
      skipped ? `${count(skipped, 'day')} off not counted.` : '',
    ].join(' ')
  }
  const go = () => {
    if (!from) return m.fail('days', half ? 'Choose the day.' : 'Choose the first day.')
    const who = findPerson(s, person)
    if (l.from < who.since) return m.fail('days', `This is before the joining date, ${dayMonth(who.since)}.`)
    if (who.lastDay && l.to > who.lastDay) return m.fail('days', `This is after the last day, ${dayMonth(who.lastDay)}.`)
    if (!leaveEffect(s, l).size) return m.fail('days', 'These days are already off.')
    if (clashes(s, l)) return m.fail('days', 'There is already leave on one of these days.')
    if (!l.reason) return m.fail('reason', 'Add a short reason.')
    send(l)
  }
  return (
    <Form onSend={go}>
      {choosePerson && <Select label="Person" name="person" value={person} onChange={setPerson} options={s.people.filter((p) => !joinsLater(p) && !hasLeft(p)).map((p) => ({ value: p.id, name: p.id === s.hr.id ? `Me, ${p.name}` : p.name }))} />}
      <Select label="Type" name="type" value={type} onChange={setType} options={[...s.leaveTypes.map((t) => ({ value: t.key, name: t.name })), { value: 'UL', name: 'Unpaid leave' }]} />
      <Calendar from={from} to={l.to} onPick={pick} branch={branch} start={TODAY} />
      <Reveal open={m.mistake?.field === 'days'}><p className="error" role="alert">{m.mistake?.text}</p></Reveal>
      <p className="calc" role="status">{line()}</p>
      <div className="line" style={{ marginTop: 8 }}><span>Half day only</span><Switch label="Half day only" on={half} onChange={(v) => { setHalf(v); setTo('') }} /></div>
      <Field label="Reason" name="reason" value={reason} onChange={setReason} placeholder="Family function" mistake={m.mistake} />
      <div className="formend"><Button kind="dark" type="submit" wide>{choosePerson && person !== s.hr.id ? 'Add leave' : 'Send'}</Button></div>
    </Form>
  )
}
