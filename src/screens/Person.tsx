import { ArrowLeft, ArrowRightLeft, BadgeCheck, Banknote, Briefcase, ChevronRight, DoorOpen, History, IdCard, KeyRound, Landmark, LogIn, Mail, Pencil, Phone, TrendingUp, Undo2, UserRoundPen, Wallet, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Ring } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { checkDetails, checkEmail, checkIfsc, checkUnique, clean, NO_UAN } from '@/lib/checks'
import { ageOn, dayMonth, fullDate } from '@/lib/dates'
import { groups, mask, mobileText, normalise, parseMoney, rupees } from '@/lib/format'
import { go, useRoute } from '@/router'
import { canWithdraw, currentPay, finalPaid, firstPassword, giveAdvance, joinsLater, recordChange, resetLogin, saveDetails, useStore, type Change } from '@/store'
import type { Details, Person as TPerson } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Field, Form, Icon, Pair, Pop, say, Select, Switch, Tag, useMistake } from '@/ui/kit'
import { personTag, tenure } from './People'
import { EducationCard, WorkCard } from './PersonLists'

/** The full record: a page of its own, or beside the list with what to see first passed in. */
export function Person({ id, beside }: { id: string; beside?: ReactNode }) {
  const s = useStore()
  const fromPay = useRoute((r) => r.route.extra) === 'bank'
  const [editing, setEditing] = useState(fromPay)
  const p = s.people.find((x) => x.id === id)
  if (!p) return <div className="stack"><p className="empty">Nobody has the ID {id}.</p><div className="actions" style={{ justifyContent: 'center' }}><Button onClick={() => go('people')}>See everyone</Button></div></div>
  const history = s.history.filter((h) => h.person === id)
  const back = () => (fromPay ? go('month', s.locked ? 'pay' : 'check', '', -1) : go('people', '', '', -1))
  return (
    <div className="stack">
      {!beside && <div><Button kind="white" icon={ArrowLeft} onClick={back}>{fromPay ? PERIOD.label : 'People'}</Button></div>}
      <Card className="iris profile">
        <Avatar name={p.name} size="l" />
        <div className="grow">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>{beside ? <h2>{p.name}</h2> : <><h1 tabIndex={-1}>{p.name}</h1>{personTag(p)}</>}</div>
          <p className="soft">{p.role}{!beside && `, ${p.department}. ${p.id}`}</p>
          <div className="contact"><span><Icon of={Phone} />{mobileText(p.details.mobile)}</span>{p.details.email && <span><Icon of={Mail} />{p.details.email}</span>}</div>
        </div>
        <RecordChange person={p} main={!beside} />
      </Card>
      {beside}
      {/* In one column, history and the advance come after the cards on the right. */}
      <div className="facing">
        <div className="facingin">
          <div>
            <Card className="pad">
              <CardHead icon={IdCard} title="Details">{!editing && <span className="right"><Button icon={Pencil} onClick={() => setEditing(true)}>Edit</Button></span>}</CardHead>
              {editing ? <EditDetails person={p} toBank={fromPay} onCancel={() => (fromPay ? back() : setEditing(false))} onSaved={() => { say('Saved'); if (fromPay) back(); else setEditing(false) }} />
                : (
                  <>
                    <Pair name="Date of birth">{p.details.dob ? `${fullDate(p.details.dob)}, age ${ageOn(p.details.dob, TODAY)}` : <Tag tone="amber">Missing</Tag>}</Pair>
                    <Pair name="PAN">{mask(p.details.pan)}</Pair>
                    <Pair name="Aadhaar">{mask(p.details.aadhaar)}</Pair>
                    <Pair name="UAN for PF">{p.details.uan === NO_UAN ? 'Doesn’t have one yet' : groups(p.details.uan) || <Tag tone="amber">Missing</Tag>}</Pair>
                    <Pair name="Bank account">{mask(p.details.account) || <Tag tone="red">Missing</Tag>}</Pair>
                    <Pair name="IFSC code">{p.details.ifsc || <Tag tone="red">Missing</Tag>}</Pair>
                    {!p.details.email && <Pair name="Email"><span className="soft">Not given</span></Pair>}
                  </>
                )}
            </Card>
            <Card className="then">
              <CardHead icon={History} title="History"><span className="right soft small">Can’t be edited or deleted</span></CardHead>
              <ul className="timeline">
                {history.map((h) => (
                  <li key={h.id}><Chip icon={iconFor(h.title)} /><div className="grow"><b>{h.title}</b><p>{h.remark}</p><p className="small">{fullDate(h.when)}, {h.by}</p></div></li>
                ))}
              </ul>
            </Card>
            <div className="then"><Advance person={p} /></div>
          </div>
          <div>
            <Card className="deep pad">
              <div className="cardhead"><span className="chip glass"><Icon of={Briefcase} /></span><h3>Monthly pay</h3></div>
              <p className="key">{rupees(currentPay(p))}</p>
              <p className="soft small" style={{ marginTop: 8 }}>{p.payLater ? `${rupees(p.payLater.pay)} from ${dayMonth(p.payLater.from)}` : p.raise ? `Was ${rupees(p.pay)} until ${p.raise.fromDay - 1} ${PERIOD.name}` : joinsLater(p) ? `Joins ${fullDate(p.since)}` : beside ? '' : `Joined ${fullDate(p.since)}. ${tenure(p)}`}</p>
              {s.branches.length > 1 && <p className="soft small" style={{ marginTop: 16 }}>{p.branch}</p>}
            </Card>
            <WorkCard person={p} />
            <EducationCard person={p} />
            <Card className="pad">
              <CardHead icon={KeyRound} title="Login"><span className="right"><ResetLogin person={p} /></span></CardHead>
              <p className="soft">Signs in with {p.id} or their mobile number.</p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}

const iconFor = (t: string): LucideIcon =>
  /^Raise|^Yearly/.test(t) ? TrendingUp : /^Promo/.test(t) ? BadgeCheck : /^Confirmed/.test(t) ? BadgeCheck : /^Transfer/.test(t) ? ArrowRightLeft : /^Resignation withdrawn/.test(t) ? Undo2 : /^Resignation/.test(t) ? DoorOpen : /^Joined/.test(t) ? LogIn : /^Advance/.test(t) ? Wallet : /^Login/.test(t) ? KeyRound : /bank|IFSC/.test(t) ? Landmark : UserRoundPen

function EditDetails({ person: p, toBank, onCancel, onSaved }: { person: TPerson; toBank: boolean; onCancel: () => void; onSaved: () => void }) {
  const people = useStore((s) => s.people)
  const [d, set] = useState<Details>(p.details)
  const m = useMistake()
  const field = (k: keyof Details, label: string, more: object = {}) => <Field label={label} name={k} value={d[k]} onChange={(v) => set({ ...d, [k]: v })} mistake={m.mistake} {...more} />
  const send = () => {
    if (toBank && !d.account) return m.fail('account', 'Enter the account number.')
    const bad = checkDetails(d, people, TODAY, p.since, p.details, p.id)
    if (bad) return m.fail(bad.field, bad.text)
    saveDetails(p.id, { ...d, email: d.email.trim() })
    onSaved()
  }
  const same = (k: keyof Details, v: string) => normalise(v) === normalise(p.details[k])
  const unique = (k: 'mobile' | 'pan' | 'aadhaar' | 'uan' | 'account') => ({ clean: clean[k], check: (v: string) => (same(k, v) ? '' : checkUnique(k, v, people, p.id)) })
  const contact = <><div className="two">{field('mobile', 'Mobile', { inputMode: 'tel', ...unique('mobile') })}{field('email', 'Email', { inputMode: 'email', check: checkEmail })}</div><div className="two"><DateField label="Date of birth" name="dob" value={d.dob} onChange={(dob) => set({ ...d, dob })} years={[1940, Number(TODAY.slice(0, 4)) - 14]} start="1998-01-01" mistake={m.mistake} />{field('pan', 'PAN', unique('pan'))}</div><div className="two">{field('aadhaar', 'Aadhaar', { inputMode: 'numeric', ...unique('aadhaar') })}{d.uan === NO_UAN ? <div className="field"><span className="label">UAN for PF</span><p className="input soft">Doesn’t have one yet</p></div> : field('uan', 'UAN for PF', { inputMode: 'numeric', placeholder: '12 digits', ...unique('uan') })}</div><div className="line" style={{ marginTop: 8 }}><span>Doesn’t have a UAN yet</span><Switch label="Doesn’t have a UAN yet" on={d.uan === NO_UAN} onChange={(on) => set({ ...d, uan: on ? NO_UAN : '' })} /></div></>
  const bank = <div className="two">{field('account', 'Bank account', { inputMode: 'numeric', placeholder: '9 to 18 digits', autoFocus: toBank, ...unique('account') })}{field('ifsc', 'IFSC code', { placeholder: 'HDFC0001234', clean: clean.ifsc, check: checkIfsc })}</div>
  return (
    <Form onSend={send}>
      <div style={{ marginTop: -16 }}>{toBank ? <>{bank}{contact}</> : <>{contact}{bank}</>}</div>
      <div className="formend"><Button onClick={onCancel}>Cancel</Button><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

const KINDS: { kind: Change['kind']; name: string; icon: LucideIcon }[] = [
  { kind: 'raise', name: 'Raise', icon: TrendingUp }, { kind: 'confirmation', name: 'Confirmation', icon: BadgeCheck }, { kind: 'promotion', name: 'Promotion', icon: Briefcase },
  { kind: 'transfer', name: 'Transfer', icon: ArrowRightLeft }, { kind: 'exit', name: 'Resignation or exit', icon: DoorOpen }, { kind: 'withdraw', name: 'Withdraw resignation', icon: Undo2 },
]

/** Beside the list, Add people is the one blue button. */
function RecordChange({ person: p, main }: { person: TPerson; main: boolean }) {
  const s = useStore()
  const [kind, setKind] = useState<Change['kind'] | null>(null)
  const [f, set] = useState({ pay: '', role: '', branch: '', department: '', date: TODAY, remark: '' })
  const m = useMistake()
  const { departments, designations } = s.company
  const kinds = KINDS.filter((k) => (k.kind !== 'transfer' || s.branches.length > 1 || departments.length > 1) && (k.kind !== 'exit' || !p.lastDay) && (k.kind !== 'withdraw' || canWithdraw(s, p)))
  const current = KINDS.find((k) => k.kind === kind)
  const choose = (k: Change['kind']) => { setKind(k); set({ pay: '', role: '', branch: p.branch, department: p.department, date: k === 'exit' ? '2027-01-15' : TODAY, remark: '' }) }
  const send = (close: () => void) => {
    const pay = parseMoney(f.pay)
    if (kind === 'promotion' && !f.role) return m.fail('role', 'Choose the new designation.')
    if (kind === 'transfer' && f.branch === p.branch && f.department === p.department) return m.fail('department', 'Choose a different department or branch.')
    if ((kind === 'raise' || (kind === 'promotion' && f.pay.trim())) && !pay) return m.fail('pay', 'Enter the new pay, such as 34,000 or 34k.')
    if (kind === 'exit' && f.date < TODAY) return m.fail('date', 'Choose today or a later day.')
    if (kind === 'withdraw' && f.date > p.lastDay!) return m.fail('date', `Choose a day up to ${dayMonth(p.lastDay!)}, their last day.`)
    if (!f.remark.trim()) return m.fail('remark', 'Add a remark, so the history explains itself.')
    const c: Change = kind === 'raise' ? { kind, pay } : kind === 'promotion' ? { kind, role: f.role, pay: pay || undefined } : kind === 'transfer' ? { kind, branch: f.branch, department: f.department } : { kind: kind as 'confirmation' | 'exit' | 'withdraw' }
    close()
    recordChange(p.id, c, f.date, f.remark.trim())
    say('Recorded')
  }
  return (
    <Pop title={current?.name ?? 'What changed?'} onOpen={(o) => { if (o) { setKind(null); m.clear() } }} trigger={<Button kind={main ? 'main' : 'dark'} icon={UserRoundPen}>Record a change</Button>}>
      {(close) => !kind ? (
        <div style={{ margin: '8px -8px -8px' }}>{kinds.map((k) => <button key={k.kind} className="option" onClick={() => choose(k.kind)}><Icon of={k.icon} />{k.name}<Icon of={ChevronRight} /></button>)}{p.lastDay && !canWithdraw(s, p) && <p className="small soft" style={{ padding: '8px 14px' }}>{finalPaid(s, p.id) ? 'Final pay is saved' : 'The last day has passed'}, so the resignation can’t be withdrawn.</p>}</div>
      ) : (
        <Form onSend={() => send(close)}>
          <div className="enter">
            {kind === 'promotion' && <Select label="New designation" name="role" value={f.role} onChange={(role) => set({ ...f, role })} placeholder="Choose" options={designations.filter((d) => d !== p.role).map((d) => ({ value: d, name: d }))} mistake={m.mistake} />}
            {(kind === 'raise' || kind === 'promotion') && <Field label={kind === 'raise' ? 'New monthly pay' : 'New monthly pay, if it changes'} name="pay" value={f.pay} onChange={(pay) => set({ ...f, pay })} inputMode="decimal" placeholder={(currentPay(p) + 2000).toLocaleString('en-IN')} mistake={m.mistake} autoFocus={kind === 'raise'} />}
            {kind === 'transfer' && <Select label="Department" name="department" value={f.department} onChange={(department) => set({ ...f, department })} options={departments.map((d) => ({ value: d, name: d }))} mistake={m.mistake} />}
            {kind === 'transfer' && s.branches.length > 1 && <Select label="Branch" name="branch" value={f.branch} onChange={(branch) => set({ ...f, branch })} options={s.branches.map((b) => ({ value: b.name, name: b.name }))} />}
            <DateField label={kind === 'exit' ? 'Last working day' : kind === 'withdraw' ? 'Withdrawn on' : 'From'} name="date" value={f.date} onChange={(date) => set({ ...f, date })} mistake={m.mistake} />
            <Field label="Remark" name="remark" value={f.remark} onChange={(remark) => set({ ...f, remark })} placeholder={kind === 'withdraw' ? 'Why they are staying' : 'Kept in the history'} mistake={m.mistake} />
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
