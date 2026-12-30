import { CalendarRange, Check, Hourglass, Plus, Scale, ScrollText, X } from 'lucide-react'
import { useState } from 'react'
import { Dots } from '@/charts/charts'
import { HR_ID, OWNER_NAME, TODAY } from '@/data/seed'
import { addDays, dayOf, isOff, MONTHS, parse, range, spanText, WEEKDAYS, workingDays } from '@/lib/dates'
import { capital, count, days, first } from '@/lib/format'
import { go, useRoute } from '@/router'
import {
  alsoAway, approve, balance, branchOf, cancelLeave, clashes, findPerson, leaveEffect, leaveName, reject, requestLeave, requestLine, setBalance, useStore, waitingForHr, type NewLeave,
} from '@/store'
import type { LeaveRequest, LeaveState, Person } from '@/types'
import { Calendar } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Drawer, Field, Form, PageHead, Pan, Pop, Reveal, say, Select, Switch, Tabs, Tag, Tip, useMistake } from '@/ui/kit'

export const LeaveTag = ({ state, pulse }: { state: LeaveState; pulse?: boolean }) =>
  state === 'approved' ? <Tag tone="green" icon={Check} pulse={pulse}>Approved</Tag>
    : state === 'rejected' ? <Tag tone="red" icon={X} pulse={pulse}>Rejected</Tag>
    : state === 'cancelled' ? <Tag>Cancelled</Tag>
    : <Tag tone="amber" icon={Hourglass}>Waiting</Tag>

export function Leave() {
  const s = useStore()
  const { route, direction } = useRoute()
  const tab = route.part === 'balances' ? 'balances' : 'requests'
  const n = waitingForHr(s).length
  // Requests answered on this visit stay in place, so the list doesn't jump.
  const [answered, setAnswered] = useState<number[]>([])
  const done = (id: number) => setAnswered((a) => [...a, id])
  return (
    <div className="stack">
      <PageHead title="Leave" text={n ? `${count(n, 'request')} waiting for you.` : 'Nothing is waiting for you.'}><NewLeaveButton onSaved={done} /></PageHead>
      <Tabs label="Leave" value={tab} items={[{ key: 'requests', name: 'Requests' }, { key: 'balances', name: 'Balances' }]} onChange={(t) => go('leave', t === 'balances' ? t : '', '', t === 'balances' ? 1 : -1)} />
      <div className="stage"><Pan id={tab} direction={direction}>{tab === 'balances' ? <Balances /> : <Requests answered={answered} done={done} />}</Pan></div>
    </div>
  )
}

function Requests({ answered, done }: { answered: number[]; done: (id: number) => void }) {
  const s = useStore()
  const top = s.requests.filter((r) => r.state === 'waiting' || answered.includes(r.id))
  const old = s.requests.filter((r) => !top.includes(r))
  return (
    <div className="cols">
      <div className="stack">
        <Card>
          <CardHead icon={Hourglass} title="Waiting" />
          <div className="rows enter">
            {top.map((r, i) => <Request key={r.id} request={r} index={i} done={done} />)}
            {!top.length && <p className="empty">All answered.</p>}
          </div>
        </Card>
        <Card>
          <CardHead icon={ScrollText} title="Answered" />
          <div className="rows">{old.map((r) => <OldRequest key={r.id} request={r} />)}</div>
        </Card>
      </div>
      <WhoIsAway />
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
        : r.person === HR_ID ? <span><Tag tone="amber" icon={Hourglass}>With {OWNER_NAME}</Tag></span>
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
      <button className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={p.name} /><span className="grow"><b>{p.name}</b><p>{requestLine(s, r)}</p></span><LeaveTag state={r.state} /></button>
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

/** Three weeks at a glance. Faded faces are still waiting for an answer. */
function WhoIsAway() {
  const s = useStore()
  const start = addDays(TODAY, -parse(TODAY).getUTCDay())
  const shown = range(start, addDays(start, 27))
  const live = s.requests.filter((r) => r.state === 'approved' || r.state === 'waiting').map((r) => ({ r, p: findPerson(s, r.person), days: new Set(workingDays(r, branchOf(s, findPerson(s, r.person)))) }))
  return (
    <Card>
      <CardHead icon={CalendarRange} title="Who’s away" />
      <div style={{ padding: '4px 20px 20px' }}>
        <div className="away">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
          {shown.map((d) => {
            const here = live.filter((x) => x.days.has(d))
            const label = here.map((x) => `${x.p.name}${x.r.state === 'waiting' ? ', not answered yet' : ''}`).join('. ')
            const box = (
              <div key={d} className={`aday ${isOff(d, s.branches[0]!) ? 'off' : ''} ${d === TODAY ? 'now' : ''}`} tabIndex={here.length ? 0 : undefined} aria-label={here.length ? `${dayOf(d)}: ${label}` : undefined}>
                {dayOf(d) === 1 ? `${dayOf(d)} ${MONTHS[parse(d).getUTCMonth()]!.slice(0, 3)}` : dayOf(d)}
                <span className="faces">{here.slice(0, 2).map((x) => <span key={x.r.id} className={x.r.state === 'waiting' ? 'maybe' : ''}><Avatar name={x.p.name} size="s" /></span>)}</span>
              </div>
            )
            return here.length ? <Tip key={d} text={label}>{box}</Tip> : box
          })}
        </div>
        <p className="small soft" style={{ marginTop: 12 }}>Faded faces are still waiting for an answer.</p>
      </div>
    </Card>
  )
}

// ---- Balances

function Balances() {
  const s = useStore()
  return (
    <Card>
      <CardHead icon={Scale} title="Days left"><span className="right soft small">Click a number to correct it</span></CardHead>
      <div className="sheetwrap" tabIndex={0} role="region" aria-label="Leave balances">
        <table className="bal">
          <thead><tr><th>Name</th>{s.leaveTypes.map((t) => <th key={t.key}>{t.name}</th>)}</tr></thead>
          <tbody>
            {s.people.map((p) => (
              <tr key={p.id}>
                <th scope="row"><span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Avatar name={p.name} size="s" />{p.name}</span></th>
                {s.leaveTypes.map((t) => <td key={t.key}><BalanceCell person={p} type={t.key} yearly={t.days} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function BalanceCell({ person: p, type, yearly }: { person: Person; type: string; yearly: number }) {
  const s = useStore()
  const now = balance(s, p.id, type)
  const [f, set] = useState({ value: '', why: '' })
  const m = useMistake()
  return (
    <Pop title={p.name} text={leaveName(s, type)} align="start" onOpen={(o) => { if (o) { set({ value: String(now), why: '' }); m.clear() } }}
      trigger={<button className="balbtn press" aria-label={`${p.name}, ${leaveName(s, type)}, ${days(now)} left`}><b>{now}</b><Dots of={10} on={Math.round((now / yearly) * 10)} /></button>}>
      {(close) => (
        <Form onSend={() => {
          const v = Number(f.value)
          if (!/^\d+(\.5|\.0)?$/.test(f.value.trim()) || v > 365) return m.fail('value', 'Use whole or half days, such as 7 or 7.5.')
          if (!f.why.trim()) return m.fail('why', 'Say why, for the record.')
          close(); setBalance(p.id, type, v, f.why.trim()); say('Balance saved')
        }}>
          <Field label="Days left" name="value" value={f.value} onChange={(value) => set({ ...f, value })} inputMode="decimal" mistake={m.mistake} />
          <Field label="Why" name="why" value={f.why} onChange={(why) => set({ ...f, why })} placeholder="Worked on a holiday" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

// ---- Asking for leave. The same form serves HR and the employee's phone.

function NewLeaveButton({ onSaved }: { onSaved: (id: number) => void }) {
  return (
    <Drawer title="New leave" trigger={<Button kind="main" icon={Plus}>New leave</Button>}>
      {(close) => <LeaveForm choosePerson person={HR_ID} send={(l) => {
        const mine = l.person === HR_ID
        close(); onSaved(requestLeave(l, !mine)); go('leave', '', '', -1); say(mine ? `Sent to ${OWNER_NAME}` : 'Leave added')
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
    if (!leaveEffect(s, l).size) return m.fail('days', 'These days are already off.')
    if (clashes(s, l)) return m.fail('days', 'There is already leave on one of these days.')
    if (!l.reason) return m.fail('reason', 'Add a short reason.')
    send(l)
  }
  return (
    <Form onSend={go}>
      {choosePerson && <Select label="Person" name="person" value={person} onChange={setPerson} options={s.people.filter((p) => !p.isNew).map((p) => ({ value: p.id, name: p.id === HR_ID ? `Me, ${p.name}` : p.name }))} />}
      <Select label="Type" name="type" value={type} onChange={setType} options={[...s.leaveTypes.map((t) => ({ value: t.key, name: t.name })), { value: 'UL', name: 'Unpaid leave' }]} />
      <Calendar from={from} to={l.to} onPick={pick} branch={branch} start={TODAY} />
      <Reveal open={m.mistake?.field === 'days'}><p className="error" role="alert">{m.mistake?.text}</p></Reveal>
      <p className="calc" role="status">{line()}</p>
      <div className="line" style={{ marginTop: 8 }}><span>Half day only</span><Switch label="Half day only" on={half} onChange={(v) => { setHalf(v); setTo('') }} /></div>
      <Field label="Reason" name="reason" value={reason} onChange={setReason} placeholder="Family function" mistake={m.mistake} />
      <div className="formend"><Button kind="dark" type="submit" wide>{choosePerson && person !== HR_ID ? 'Add leave' : 'Send'}</Button></div>
    </Form>
  )
}
