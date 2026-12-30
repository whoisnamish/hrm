import { ArrowLeft, ArrowRightLeft, BadgeCheck, Banknote, Briefcase, ChevronRight, DoorOpen, History, IdCard, KeyRound, Landmark, LogIn, Mail, Pencil, Phone, TrendingUp, UserRoundPen, Wallet, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Ring } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { checkBank, checkUnique } from '@/lib/checks'
import { dayMonth, fullDate } from '@/lib/dates'
import { mask, normalise, parseMoney, rupees } from '@/lib/format'
import { go, useRoute } from '@/router'
import { currentPay, firstPassword, giveAdvance, recordChange, resetLogin, saveDetails, useStore, type Change } from '@/store'
import type { Details, Person as TPerson } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Field, Form, Icon, Pair, Pop, say, Select, Tag, useMistake } from '@/ui/kit'
import { personTag } from './People'

export function Person({ id }: { id: string }) {
  const s = useStore()
  const fromPay = useRoute((r) => r.route.extra) === 'bank'
  const [editing, setEditing] = useState(fromPay)
  const p = s.people.find((x) => x.id === id)
  if (!p) return <div className="stack"><p className="empty">Nobody has the ID {id}.</p><div className="actions" style={{ justifyContent: 'center' }}><Button onClick={() => go('people')}>See everyone</Button></div></div>
  const history = s.history.filter((h) => h.person === id)
  const years = (Date.parse(TODAY) - Date.parse(p.since)) / 31557600000
  const back = () => (fromPay ? go('month', s.locked ? 'pay' : 'check', '', -1) : go('people', '', '', -1))
  return (
    <div className="stack">
      <div><Button kind="white" icon={ArrowLeft} onClick={back}>{fromPay ? PERIOD.label : 'People'}</Button></div>
      <Card className="iris profile">
        <Avatar name={p.name} size="l" />
        <div className="grow">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}><h1 tabIndex={-1}>{p.name}</h1>{personTag(p)}</div>
          <p className="soft">{p.role}, {p.id}</p>
          <div className="contact"><span><Icon of={Phone} />{p.details.mobile}</span>{p.details.email && <span><Icon of={Mail} />{p.details.email}</span>}</div>
        </div>
        <RecordChange person={p} />
      </Card>
      <div className="cols">
        <div className="stack">
          <Card className="pad">
            <CardHead icon={IdCard} title="Details">{!editing && <span className="right"><Button icon={Pencil} onClick={() => setEditing(true)}>Edit</Button></span>}</CardHead>
            {editing ? <EditDetails person={p} toBank={fromPay} onCancel={() => (fromPay ? back() : setEditing(false))} onSaved={() => { say('Saved'); if (fromPay) back(); else setEditing(false) }} />
              : (
                <>
                  <Pair name="PAN">{mask(p.details.pan)}</Pair>
                  <Pair name="Aadhaar">{mask(p.details.aadhaar)}</Pair>
                  <Pair name="Bank account">{mask(p.details.account) || <Tag tone="red">Missing</Tag>}</Pair>
                  <Pair name="IFSC code">{p.details.ifsc || <Tag tone="red">Missing</Tag>}</Pair>
                  {!p.details.email && <Pair name="Email"><span className="soft">Not given</span></Pair>}
                </>
              )}
          </Card>
          <Card>
            <CardHead icon={History} title="History"><span className="right soft small">Can’t be edited or deleted</span></CardHead>
            <ul className="timeline">
              {history.map((h) => (
                <li key={h.id}><Chip icon={iconFor(h.title)} /><div className="grow"><b>{h.title}</b><p>{h.remark}</p><p className="small">{fullDate(h.when)}, {h.by}</p></div></li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="stack">
          <Card className="deep pad">
            <div className="cardhead"><span className="chip glass"><Icon of={Briefcase} /></span><h3>Monthly pay</h3></div>
            <p className="key">{rupees(currentPay(p))}</p>
            <p className="soft small" style={{ marginTop: 8 }}>{p.payLater ? `${rupees(p.payLater.pay)} from ${dayMonth(p.payLater.from)}` : p.raise ? `Was ${rupees(p.pay)} until ${p.raise.fromDay - 1} ${PERIOD.name}` : p.isNew ? `Joins ${fullDate(p.since)}` : years < 1 ? `Joined ${fullDate(p.since)}` : `With you for ${years.toFixed(1)} years`}</p>
            {s.branches.length > 1 && <p className="soft small" style={{ marginTop: 16 }}>{p.branch}</p>}
          </Card>
          <Advance person={p} />
          <Card className="pad">
            <CardHead icon={KeyRound} title="Login"><span className="right"><ResetLogin person={p} /></span></CardHead>
            <p className="soft">Signs in with {p.id} or their mobile number.</p>
          </Card>
        </div>
      </div>
    </div>
  )
}

const iconFor = (t: string): LucideIcon =>
  /^Raise|^Yearly/.test(t) ? TrendingUp : /^Promo/.test(t) ? BadgeCheck : /^Confirmed/.test(t) ? BadgeCheck : /^Transfer/.test(t) ? ArrowRightLeft : /^Exit/.test(t) ? DoorOpen : /^Joined/.test(t) ? LogIn : /^Advance/.test(t) ? Wallet : /^Login/.test(t) ? KeyRound : /bank|IFSC/.test(t) ? Landmark : UserRoundPen

function EditDetails({ person: p, toBank, onCancel, onSaved }: { person: TPerson; toBank: boolean; onCancel: () => void; onSaved: () => void }) {
  const people = useStore((s) => s.people)
  const [d, set] = useState<Details>(p.details)
  const m = useMistake()
  const field = (k: keyof Details, label: string, more: object = {}) => <Field label={label} name={k} value={d[k]} onChange={(v) => set({ ...d, [k]: v })} mistake={m.mistake} {...more} />
  const send = () => {
    for (const k of ['mobile', 'pan', 'aadhaar'] as const) {
      const bad = checkUnique(k, d[k], people, p.id)
      if (bad) return m.fail(k, bad)
    }
    if (d.email && !/^\S+@\S+\.\S+$/.test(d.email.trim())) return m.fail('email', 'An email looks like name@example.com.')
    if (d.account || d.ifsc || p.details.account || toBank) {
      const bad = checkBank(d)
      if (bad) return m.fail(bad.field, bad.text)
    }
    saveDetails(p.id, { mobile: d.mobile.trim(), email: d.email.trim(), pan: normalise(d.pan), aadhaar: d.aadhaar.trim(), account: d.account.trim(), ifsc: normalise(d.ifsc) })
    onSaved()
  }
  const contact = <><div className="two">{field('mobile', 'Mobile', { inputMode: 'tel' })}{field('email', 'Email', { inputMode: 'email' })}</div><div className="two">{field('pan', 'PAN')}{field('aadhaar', 'Aadhaar', { inputMode: 'numeric' })}</div></>
  const bank = <div className="two">{field('account', 'Bank account', { inputMode: 'numeric', placeholder: 'Spaces are fine', autoFocus: toBank })}{field('ifsc', 'IFSC code', { placeholder: 'HDFC0001234' })}</div>
  return (
    <Form onSend={send}>
      <div style={{ marginTop: -16 }}>{toBank ? <>{bank}{contact}</> : <>{contact}{bank}</>}</div>
      <div className="formend"><Button onClick={onCancel}>Cancel</Button><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

const KINDS: { kind: Change['kind']; name: string; icon: LucideIcon }[] = [
  { kind: 'raise', name: 'Raise', icon: TrendingUp }, { kind: 'confirmation', name: 'Confirmation', icon: BadgeCheck }, { kind: 'promotion', name: 'Promotion', icon: Briefcase },
  { kind: 'transfer', name: 'Transfer', icon: ArrowRightLeft }, { kind: 'exit', name: 'Exit', icon: DoorOpen },
]

function RecordChange({ person: p }: { person: TPerson }) {
  const s = useStore()
  const [kind, setKind] = useState<Change['kind'] | null>(null)
  const [f, set] = useState({ pay: '', role: '', branch: '', date: TODAY, remark: '' })
  const m = useMistake()
  const others = s.branches.filter((b) => b.name !== p.branch)
  const kinds = KINDS.filter((k) => (k.kind !== 'transfer' || others.length) && (k.kind !== 'exit' || !p.lastDay))
  const current = KINDS.find((k) => k.kind === kind)
  const choose = (k: Change['kind']) => { setKind(k); set({ pay: '', role: '', branch: others[0]?.name ?? '', date: k === 'exit' ? '2027-01-15' : TODAY, remark: '' }) }
  const send = (close: () => void) => {
    const pay = parseMoney(f.pay)
    if (kind === 'promotion' && !f.role.trim()) return m.fail('role', 'Enter the new job title.')
    if ((kind === 'raise' || (kind === 'promotion' && f.pay.trim())) && !pay) return m.fail('pay', 'Enter the new pay, such as 34,000 or 34k.')
    if (kind === 'exit' && f.date < TODAY) return m.fail('date', 'Choose today or a later day.')
    if (!f.remark.trim()) return m.fail('remark', 'Add a remark, so the history explains itself.')
    const c: Change = kind === 'raise' ? { kind, pay } : kind === 'promotion' ? { kind, role: f.role.trim(), pay: pay || undefined } : kind === 'transfer' ? { kind, branch: f.branch } : { kind: kind as 'confirmation' | 'exit' }
    close()
    recordChange(p.id, c, f.date, f.remark.trim())
    say('Recorded')
  }
  return (
    <Pop title={current?.name ?? 'What changed?'} onOpen={(o) => { if (o) { setKind(null); m.clear() } }} trigger={<Button kind="main" icon={UserRoundPen}>Record a change</Button>}>
      {(close) => !kind ? (
        <div style={{ margin: '8px -8px -8px' }}>{kinds.map((k) => <button key={k.kind} className="option" onClick={() => choose(k.kind)}><Icon of={k.icon} />{k.name}<Icon of={ChevronRight} /></button>)}</div>
      ) : (
        <Form onSend={() => send(close)}>
          <div className="enter">
            {kind === 'promotion' && <Field label="New job title" name="role" value={f.role} onChange={(role) => set({ ...f, role })} placeholder="Senior technician" mistake={m.mistake} autoFocus />}
            {(kind === 'raise' || kind === 'promotion') && <Field label={kind === 'raise' ? 'New monthly pay' : 'New monthly pay, if it changes'} name="pay" value={f.pay} onChange={(pay) => set({ ...f, pay })} inputMode="decimal" placeholder={(currentPay(p) + 2000).toLocaleString('en-IN')} mistake={m.mistake} autoFocus={kind === 'raise'} />}
            {kind === 'transfer' && <Select label="To branch" name="branch" value={f.branch} onChange={(branch) => set({ ...f, branch })} options={others.map((b) => ({ value: b.name, name: b.name }))} />}
            <DateField label={kind === 'exit' ? 'Last working day' : 'From'} name="date" value={f.date} onChange={(date) => set({ ...f, date })} mistake={m.mistake} />
            <Field label="Remark" name="remark" value={f.remark} onChange={(remark) => set({ ...f, remark })} placeholder="Kept in the history" mistake={m.mistake} />
          </div>
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function Advance({ person: p }: { person: TPerson }) {
  const extras = useStore((s) => s.extras)
  const [f, set] = useState({ amount: '', monthly: '' })
  const m = useMistake()
  const a = p.advance?.owed ? p.advance : null
  const taken = extras.find((e) => e.person === p.id && e.owed)
  return (
    <Card className="pad">
      <CardHead icon={Banknote} title="Advance">
        <span className="right">
          <Pop title="Give an advance" onOpen={(o) => { if (o) { set({ amount: '', monthly: '' }); m.clear() } }} trigger={<Button>Give advance</Button>}>
            {(close) => (
              <Form onSend={() => {
                const amount = parseMoney(f.amount), monthly = parseMoney(f.monthly)
                if (!amount) return m.fail('amount', 'Enter an amount, such as 10,000.')
                if (!monthly || monthly > amount) return m.fail('monthly', 'Enter a monthly amount, up to the advance itself.')
                close(); giveAdvance(p.id, amount, monthly); say('Advance saved')
              }}>
                <Field label="Amount" name="amount" value={f.amount} onChange={(amount) => set({ ...f, amount })} inputMode="decimal" placeholder="10,000" mistake={m.mistake} />
                <Field label="Take back each month" name="monthly" value={f.monthly} onChange={(monthly) => set({ ...f, monthly })} inputMode="decimal" placeholder="2,000" mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      {a ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Ring part={a.monthly / a.owed}><span className="small num">{Math.ceil(a.owed / a.monthly)} mo</span></Ring>
          <div><b className="num" style={{ fontSize: 20 }}>{rupees(a.owed)}</b><p className="soft small">Still to recover, {rupees(taken?.amount ?? a.monthly)} a month</p></div>
        </div>
      ) : <p className="soft">Nothing owed.</p>}
    </Card>
  )
}

function ResetLogin({ person: p }: { person: TPerson }) {
  const [password, setPassword] = useState('')
  return (
    <Pop title="New first password" trigger={<Button>Reset login</Button>} onOpen={(o) => { if (o) { setPassword(firstPassword()); resetLogin(p.id) } }}>
      <p className="password">{password}</p>
      <p className="soft">Pass it on. They’ll choose their own when they sign in.</p>
    </Pop>
  )
}
