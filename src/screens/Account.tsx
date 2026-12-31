import { ArrowLeft, Building2, Check, KeyRound, LogOut, Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { REAL } from '@/clock'
import { changePassword, signOut, signUp, startCompany, useCloud } from '@/cloud'
import { Dialog } from 'radix-ui'
import { COMMON_DEPARTMENTS, COMMON_DESIGNATIONS, STATES, TODAY } from '@/data/seed'
import { checkName, clean } from '@/lib/checks'
import { monthName, shiftMonth, WEEKDAYS } from '@/lib/dates'
import { normalise } from '@/lib/format'
import { go } from '@/router'
import { createCompany, employee, joiner, update, useStore } from '@/store'
import { Avatar, Button, Card, Field, Form, Icon, Menu, MenuItem, say, Select, useMistake, type Mistake } from '@/ui/kit'
import { Join } from './Join'

export function AccountMenu({ name, note }: { name: string; note: string }) {
  const [password, setPassword] = useState(false)
  return (
    <>
      <Menu trigger={<button className="press" style={{ borderRadius: '50%', padding: 2 }} aria-label={`${name}, your account`}><Avatar name={name} /></button>}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}><Avatar name={name} /><div><b>{name}</b><p className="soft small">{note}</p></div></div>
        <MenuItem onSelect={() => setPassword(true)}><Icon of={KeyRound} />Change password</MenuItem>
        <MenuItem onSelect={() => (REAL ? void signOut() : update((s) => void (s.signedIn = false)))}><Icon of={LogOut} />Sign out</MenuItem>
      </Menu>
      <ChangePassword open={password} onOpen={setPassword} />
    </>
  )
}

function ChangePassword({ open, onOpen }: { open: boolean; onOpen: (o: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className="dialog" aria-describedby={undefined}>
          <Dialog.Title>Change password</Dialog.Title>
          <PasswordForm onDone={() => { onOpen(false); say('Password changed') }} onCancel={() => onOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [f, set] = useState({ old: '', next: '' })
  const m = useMistake()
  const send = async () => {
    if (!f.old) return m.fail('old', 'Enter your current password.')
    if (f.next.length < 8) return m.fail('next', 'Use at least 8 characters.')
    const wrong = REAL ? await changePassword(f.old, f.next) : ''
    if (wrong) return m.fail(wrong.includes('current') ? 'old' : 'next', wrong)
    onDone()
  }
  return (
    <Form onSend={send}>
      <Field label="Current password" name="old" type="password" autoComplete="current-password" value={f.old} onChange={(old) => set({ ...f, old })} mistake={m.mistake} />
      <Field label="New password" name="next" type="password" autoComplete="new-password" value={f.next} onChange={(next) => set({ ...f, next })} mistake={m.mistake} />
      <div className="formend"><Button onClick={onCancel}>Cancel</Button><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

/** Only for the sample, which accepts any password. The real one is in Door.tsx. */
export function SignIn() {
  const s = useStore()
  const [id, setId] = useState(s.viewer === 'employee' ? (joiner(s)?.details.mobile ?? employee(s)?.id ?? '') : s.hr.id || s.hr.mobile)
  const [making, setMaking] = useState<'' | 'company' | 'joining'>('')
  const [password, setPassword] = useState('')
  const m = useMistake()
  const send = () => {
    const who = id.replace(/\s/g, '').toUpperCase()
    const p = [...s.people, ...s.joiners].find((x) => x.id === who || normalise(x.details.mobile) === who)
    const isHr = !!who && (who === s.hr.id || who === s.hr.mobile || (!!p && p.id === s.hr.id))
    if (!p && !isHr) return m.fail('id', 'No one has this ID or mobile number.')
    if (!password) return m.fail('password', 'Enter your password.')
    update((d) => { d.signedIn = true; d.viewer = isHr ? 'hr' : 'employee'; if (!isHr) d.me = p!.id })
    go(isHr ? 'month' : 'my-leave')
  }
  if (making === 'company') return <CreateCompany onBack={() => setMaking('')} />
  if (making === 'joining') return <Join onBack={() => setMaking('')} />
  return (
    <main className="sign">
      <Card style={{ borderRadius: 32, width: 'min(408px, 100%)' }}>
        <Form onSend={send}>
          <div style={{ padding: '40px 36px' }}>
            <span className="mark big">{s.company.name[0]}</span>
            <h1 style={{ marginTop: 24 }}>Sign in to {s.company.name}</h1>
            <Field label="Employee ID or mobile number" name="id" value={id} onChange={setId} autoComplete="username" mistake={m.mistake} />
            <Field label="Password" name="password" type="password" value={password} onChange={setPassword} autoComplete="current-password" mistake={m.mistake} hint="Any password works in this sample." />
            <Button kind="main" type="submit" wide style={{ margin: '24px 0 16px' }}>Sign in</Button>
            <p className="soft small">Forgot it? Ask HR to reset your login.</p>
            <h3 style={{ marginTop: 28 }}>New here?</h3>
            <div className="stack" style={{ gap: 8, marginTop: 12 }}>
              <Button wide icon={UserPlus} onClick={() => setMaking('joining')}>Join your company</Button>
              <Button wide icon={Building2} onClick={() => setMaking('company')}>Create a company</Button>
            </div>
          </div>
        </Form>
      </Card>
    </main>
  )
}

/** Everything a new company needs before the first person is added. */
export function CreateCompany({ onBack }: { onBack: () => void }) {
  const [f, set] = useState({ name: '', hr: '', mobile: '', city: '', state: '', login: '', password: '' })
  // Someone who already has a login only needs the company.
  const known = useCloud((c) => c.stage === 'alone')
  const thisMonth = TODAY.slice(0, 7)
  const [period, setPeriod] = useState(thisMonth)
  const [busy, setBusy] = useState(false)
  const [off, setOff] = useState(['Sun'])
  const [departments, setDepartments] = useState<string[]>([])
  const [designations, setDesignations] = useState<string[]>([])
  const m = useMistake()
  const put = (k: keyof typeof f) => (v: string) => set({ ...f, [k]: v })
  const mobile = (v: string) => (/^[6-9]\d{9}$/.test(v) ? '' : 'A mobile number has 10 digits and starts with 6, 7, 8 or 9.')
  const send = async () => {
    if (!f.name.trim()) return m.fail('name', 'Enter the company name.')
    if (checkName(f.hr)) return m.fail('hr', checkName(f.hr))
    if (!REAL && mobile(f.mobile)) return m.fail('mobile', mobile(f.mobile))
    if (REAL && !known && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.login.trim())) return m.fail('login', 'Enter your email.')
    if (REAL && !known && f.password.length < 8) return m.fail('password', 'Use at least 8 characters.')
    if (!f.city.trim()) return m.fail('city', 'Enter the city.')
    if (!f.state) return m.fail('state', 'Choose the state.')
    if (!departments.length) return m.fail('departments', 'Add at least one department.')
    if (!designations.length) return m.fail('designations', 'Add at least one designation.')
    const c = { name: f.name.trim(), hr: f.hr.trim(), mobile: f.mobile, city: f.city.trim(), state: f.state, weeklyOff: off, departments, designations }
    if (REAL) {
      setBusy(true)
      const noLogin = known ? '' : await signUp(f.login, f.password)
      if (noLogin) { setBusy(false); return m.fail('login', noLogin) }
      const wrong = await startCompany(c, period)
      setBusy(false)
      if (wrong) return m.fail('name', wrong)
    } else createCompany(c)
    go('people')
    say('Company created. Add your people next.')
  }
  return (
    <main className="sign">
      <Card style={{ borderRadius: 32, width: 'min(640px, 100%)' }}>
        <Form onSend={send}>
          <div style={{ padding: '32px 36px 36px' }}>
            <Button icon={ArrowLeft} onClick={onBack}>Sign in</Button>
            <h1 style={{ marginTop: 20 }}>Create a company</h1>
            <p className="soft">{REAL ? 'You become its HR manager. You can give others HR access later.' : 'For trying things out, with made-up people only. It replaces the sample in this browser.'}</p>
            <Field label="Company name" name="name" value={f.name} onChange={put('name')} placeholder="Kaveri Works" mistake={m.mistake} />
            <div className={REAL ? '' : 'two'}>
              <Field label="Your name" name="hr" value={f.hr} onChange={put('hr')} check={checkName} placeholder="Aarti Joshi" mistake={m.mistake} />
              {!REAL && <Field label="Your mobile" name="mobile" value={f.mobile} onChange={put('mobile')} clean={clean.mobile} check={mobile} inputMode="tel" placeholder="98765 43210" mistake={m.mistake} />}
            </div>
            {REAL && !known && <div className="two">
              <Field label="Your email" name="login" value={f.login} onChange={put('login')} inputMode="email" autoComplete="username" autoCapitalize="none" mistake={m.mistake} hint="You’ll sign in with this." />
              <Field label="Choose a password" name="password" type="password" autoComplete="new-password" value={f.password} onChange={put('password')} mistake={m.mistake} hint="At least 8 characters." />
            </div>}
            <div className="two">
              <Field label="City" name="city" value={f.city} onChange={put('city')} placeholder="Pune" mistake={m.mistake} />
              <Select label="State" name="state" value={f.state} onChange={put('state')} placeholder="Choose a state" options={STATES.map((v) => ({ value: v, name: v }))} mistake={m.mistake} />
            </div>
            {REAL && <Select label="First month to pay here" name="period" value={period} onChange={setPeriod} options={[thisMonth, shiftMonth(thisMonth, -1)].map((v) => ({ value: v, name: monthName(v) }))} />}
            <div className="field"><span className="label">Weekly offs</span><div className="dayrow">{WEEKDAYS.map((d) => <button type="button" key={d} className="press" aria-pressed={off.includes(d)} onClick={() => setOff(WEEKDAYS.filter((x) => (x === d ? !off.includes(d) : off.includes(x))))}>{d}</button>)}</div></div>
            <PickMany label="Departments" name="departments" common={COMMON_DEPARTMENTS} value={departments} onChange={setDepartments} mistake={m.mistake} />
            <PickMany label="Designations" name="designations" common={COMMON_DESIGNATIONS} value={designations} onChange={setDesignations} mistake={m.mistake} />
            <Button kind="main" type="submit" wide disabled={busy} style={{ marginTop: 28 }}>{busy ? 'Creating' : 'Create company'}</Button>
          </div>
        </Form>
      </Card>
    </main>
  )
}

/** Common names to tap, and a box for anything else. */
function PickMany({ label, name, common, value, onChange, mistake }: { label: string; name: string; common: string[]; value: string[]; onChange: (v: string[]) => void; mistake: Mistake | null }) {
  const [text, setText] = useState('')
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const add = () => {
    const v = text.trim().replace(/\s+/g, ' ')
    if (v && !value.some((x) => same(x, v))) onChange([...value, common.find((c) => same(c, v)) ?? v])
    setText('')
  }
  return (
    <div>
      <div className="field"><span className="label">{label}</span>
        <div className="picks" role="group" aria-label={label}>
          {[...new Set([...common, ...value])].map((c) => {
            const on = value.includes(c)
            return <button type="button" key={c} className={`pick press ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c])}><Icon of={on ? Check : Plus} />{c}</button>
          })}
        </div>
      </div>
      <div className="addown">
        <Field label={`Another ${name.slice(0, -1)}`} name={name} value={text} onChange={setText} mistake={mistake} onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { e.preventDefault(); add() } }} />
        <Button icon={Plus} onClick={add}>Add</Button>
      </div>
    </div>
  )
}
