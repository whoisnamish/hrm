import { Check, Copy, Hourglass, RefreshCw, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { REAL } from '@/clock'
import { freshCode } from '@/cloud'
import { checkPay, NO_UAN } from '@/lib/checks'
import { ageOn, dayMonth, fullDate } from '@/lib/dates'
import { first, groups, mobileText, parseMoney } from '@/lib/format'
import { approveJoiner, joinProblem, newCode, removeJoiner, sendBack, useStore } from '@/store'
import { TODAY } from '@/data/seed'
import type { Joiner } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Drawer, Field, Form, Pair, Pop, say, Select, Tag, useMistake } from '@/ui/kit'

/** The code new people type to join. It lives with the other ways to add people. */
export function JoinCode() {
  const code = useStore((s) => s.joinCode)
  const company = useStore((s) => s.company.name)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Join ${company}: open ${location.origin + location.pathname}, choose “Join your company” and enter ${code}.`)
      say('Invitation copied')
    } catch { say(`Copying is blocked here. The code is ${code}.`) }
  }
  return (
    <div className="card iris codecard">
      <b>Let them fill it in</b>
      <p className="soft small">Share this code. They enter their own details, then you approve them and set their pay.{!REAL && ' In the sample, this works only in this browser.'}</p>
      <p className="password num" key={code} aria-live="polite">{code}</p>
      <div className="actions">
        <Button kind="dark" icon={Copy} onClick={copy}>Copy invitation</Button>
        <Button kind="white" icon={RefreshCw} onClick={async () => { const wrong = REAL ? await freshCode() : void newCode(); say(wrong || 'New code. The old one no longer works.') }}>New code</Button>
      </div>
    </div>
  )
}

/** The ones HR has to answer come first. */
export const joinersFirst = (list: Joiner[]) => [...list].sort((a, b) => Number(!!a.note) - Number(!!b.note))

export const JoinerActions = ({ joiner: j, onIn }: { joiner: Joiner; onIn: (id: string) => void }) => (j.note ? <Remove joiner={j} /> : <Review joiner={j} onIn={onIn} />)

/** On a phone, where the list has no room beside it. */
export function JoinersCard() {
  const joiners = useStore((s) => s.joiners)
  if (!joiners.length) return null
  const list = joinersFirst(joiners)
  return (
    <Card>
      <CardHead icon={Hourglass} title="Waiting to join" />
      <div className="rows enter">
        {list.map((j, i) => (
          <div className="row" key={j.id} style={{ '--i': i } as React.CSSProperties}>
            <Avatar name={j.name} />
            <div className="grow"><b>{j.name}</b><p>{j.role}, {j.department}. {j.since > TODAY ? 'Joins' : 'Joined'} {dayMonth(j.since)}.</p>{j.note && <p>You said: “{j.note}”</p>}</div>
            {j.note ? <><Tag tone="amber">Sent back</Tag><Remove joiner={j} /></> : <div className="actions"><Review joiner={j} /></div>}
          </div>
        ))}
      </div>
    </Card>
  )
}

const Remove = ({ joiner: j, done }: { joiner: Joiner; done?: () => void }) => (
  <Pop title={`Remove ${j.name}?`} text="Use this if you don’t know them. Their details are deleted." trigger={<Button icon={Trash2} aria-label={`Remove ${j.name}`} />}>
    {(close) => <div className="formend"><Button kind="dark" icon={Trash2} onClick={() => { close(); done?.(); removeJoiner(j.id); say('Removed') }}>Remove</Button></div>}
  </Pop>
)

function Review({ joiner: j, onIn }: { joiner: Joiner; onIn?: (id: string) => void }) {
  return (
    <Drawer title={j.name} text={`Sent on ${dayMonth(j.sent)}`} face={j.name} trigger={<Button kind="dark">Review</Button>}>
      {(close) => <ReviewForm joiner={j} close={close} onIn={onIn} />}
    </Drawer>
  )
}

function ReviewForm({ joiner: j, close, onIn }: { joiner: Joiner; close: () => void; onIn?: (id: string) => void }) {
  const s = useStore()
  const [f, set] = useState({ department: j.department, role: j.role, branch: s.branches[0]!.name, since: j.since, pay: '' })
  const m = useMistake()
  const d = j.details
  const put = (k: keyof typeof f) => (v: string) => set({ ...f, [k]: v })
  const list = (l: string[]) => l.map((v) => ({ value: v, name: v }))
  const problem = joinProblem(s, j, f.since)
  const send = () => {
    const pay = parseMoney(f.pay)
    if (checkPay(pay)) return m.fail('pay', checkPay(pay))
    if (problem) return m.fail('problem', problem)
    const id = approveJoiner(j.id, { ...f, pay })
    close()
    onIn?.(id)
    say(`${first(j.name)} is in, as ${id}`)
  }
  return (
    <>
      <h3>Check against their documents</h3>
      <Pair name="Date of birth">{fullDate(d.dob)}, age {ageOn(d.dob, TODAY)}</Pair>
      <Pair name="Mobile">{mobileText(d.mobile)}</Pair>
      {d.email && <Pair name="Email">{d.email}</Pair>}
      <Pair name="PAN">{d.pan}</Pair>
      <Pair name="Aadhaar">{groups(d.aadhaar)}</Pair>
      <Pair name="UAN for PF">{d.uan === NO_UAN ? 'Doesn’t have one yet' : groups(d.uan)}</Pair>
      <Pair name="Bank account">{d.account || <Tag tone="amber">Adding it later</Tag>}</Pair>
      {d.ifsc && <Pair name="IFSC code">{d.ifsc}</Pair>}
      {problem && <p className="error" role="alert" style={{ marginTop: 12 }}>{problem} Send it back, or correct the other record.</p>}
      <h3>Their job</h3>
      <Form onSend={send}>
        <div className="two">
          <Select label="Department" name="department" value={f.department} onChange={put('department')} options={list(s.company.departments)} />
          <Select label="Designation" name="role" value={f.role} onChange={put('role')} options={list(s.company.designations)} />
        </div>
        {s.branches.length > 1 && <Select label="Branch" name="branch" value={f.branch} onChange={put('branch')} options={list(s.branches.map((b) => b.name))} />}
        <div className="two">
          <Field label="Monthly pay" name="pay" value={f.pay} onChange={put('pay')} check={(v) => checkPay(parseMoney(v))} inputMode="decimal" placeholder="24,000" mistake={m.mistake} />
          <DateField label="Joining date" name="since" value={f.since} onChange={put('since')} years={[1980, Number(TODAY.slice(0, 4)) + 1]} />
        </div>
        <div className="formend">
          <span style={{ marginRight: 'auto' }}><Remove joiner={j} done={close} /></span>
          <SendBack joiner={j} done={close} />
          <Button kind="dark" type="submit" icon={Check} disabled={!!problem}>Approve</Button>
        </div>
      </Form>
    </>
  )
}

function SendBack({ joiner: j, done }: { joiner: Joiner; done: () => void }) {
  const [text, setText] = useState('')
  const m = useMistake()
  return (
    <Pop title="What should they fix?" trigger={<Button icon={Undo2}>Send back</Button>}>
      {(close) => (
        <Form onSend={() => { if (!text.trim()) return m.fail('why', 'Say what to fix. They will see this.'); close(); done(); sendBack(j.id, text.trim()); say('Sent back') }}>
          <Field label="Message they will see" name="why" value={text} onChange={setText} placeholder="The name doesn’t match your PAN" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Send back</Button></div>
        </Form>
      )}
    </Pop>
  )
}
