import { ArrowLeft, Check, Hourglass, LogOut, MessageSquareWarning, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { REAL } from '@/clock'
import { findCompany, fixJoin, join, signOut, signUp, useCloud, type CodeInfo } from '@/cloud'
import { TODAY } from '@/data/seed'
import { checkDob, checkEmail, checkIfsc, checkName, checkUnique, clean, NO_UAN, youngNote } from '@/lib/checks'
import { fullDate } from '@/lib/dates'
import { first, normalise } from '@/lib/format'
import { joiner, known, sendJoin, update, useStore, type JoinForm } from '@/store'
import type { Details, Joiner } from '@/types'
import { DateField } from '@/ui/calendar'
import { Button, Card, Field, Form, Icon, Pan, say, Select, Switch, useMistake } from '@/ui/kit'

const STEPS = ['Company code', 'About you', 'Your job', 'Your ID numbers', 'Bank account and password']
const BLANK: JoinForm = { name: '', role: '', department: '', since: '', details: { dob: '', mobile: '', email: '', pan: '', aadhaar: '', uan: '', account: '', ifsc: '' } }

/** A new employee fills in their own details, one short step at a time. HR adds the pay later. */
export function Join({ before, onBack }: { before?: Joiner; onBack: () => void }) {
  const s = useStore()
  const start = before ? 1 : 0
  const [{ step, way }, move] = useState({ step: start, way: 1 })
  const [f, set] = useState<JoinForm>(before ?? BLANK)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [later, setLater] = useState(!!before && !before.details.account)
  // For a real company, the code is checked by the server, which answers with the lists to choose from.
  const [found, setFound] = useState<CodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const hasLogin = useCloud((c) => c.stage === 'alone')
  const company = found ?? s.company
  const m = useMistake()
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef(step)
  // Screen readers and the keyboard follow the new step.
  useEffect(() => {
    if (seen.current === step) return
    seen.current = step
    const all = box.current?.querySelectorAll('h1')
    all?.[all.length - 1]?.focus({ preventScroll: true })
    scrollTo({ top: 0 })
  }, [step])

  const d = f.details
  const others = known(s, before?.id)
  const put = (k: 'name' | 'role' | 'department' | 'since') => (v: string) => set({ ...f, [k]: v })
  const detail = (k: keyof Details) => ({ name: k, value: d[k], onChange: (v: string) => set({ ...f, details: { ...d, [k]: v } }), mistake: m.mistake })
  const free = (k: 'mobile' | 'pan' | 'aadhaar' | 'uan' | 'account', v = d[k]) => checkUnique(k, v, others, undefined, true)
  const unique = (k: 'mobile' | 'pan' | 'aadhaar' | 'uan' | 'account') => ({ ...detail(k), clean: clean[k], check: (v: string) => free(k, v) })
  const list = (l: string[]) => l.map((v) => ({ value: v, name: v }))

  const checks: [string, string][][] = [
    [['code', !code ? 'Enter the code HR gave you.' : !REAL && code !== s.joinCode ? 'This code doesn’t work. Ask HR for the latest one.' : '']],
    [['name', checkName(f.name)], ['dob', checkDob(d.dob, f.since || TODAY, TODAY)], ['mobile', free('mobile')], ['email', checkEmail(d.email)]],
    [['department', f.department ? '' : 'Choose your department.'], ['role', f.role ? '' : 'Choose your designation.'], ['since', !f.since ? 'Choose your first day.' : checkDob(d.dob, f.since, TODAY) && 'You would be under 14 on this day, which the law doesn’t allow.']],
    [['pan', free('pan')], ['aadhaar', free('aadhaar')], ['uan', d.uan === NO_UAN ? '' : d.uan ? free('uan') : 'Enter your UAN, or switch on “I don’t have one”.']],
    [['account', later ? '' : free('account')], ['ifsc', later ? '' : checkIfsc(d.ifsc)], ['password', before || hasLogin || password.length >= 8 ? '' : 'Use at least 8 characters.']],
  ]
  const next = async () => {
    if (busy) return
    const bad = checks[step]!.find(([, text]) => text)
    if (bad) return m.fail(...bad)
    m.clear()
    if (REAL && step === 0) {
      setBusy(true)
      const answer = await findCompany(code)
      setBusy(false)
      if (typeof answer === 'string') return m.fail('code', answer)
      setFound(answer)
    }
    if (step < STEPS.length - 1) return move({ step: step + 1, way: 1 })
    const form: JoinForm = { name: f.name.trim(), role: f.role, department: f.department, since: f.since, details: { ...d, email: d.email.trim(), pan: normalise(d.pan), ...(later ? { account: '', ifsc: '' } : {}) } }
    if (REAL) {
      setBusy(true)
      const wrong = before ? await fixJoin(form) : ((!hasLogin && await signUp(d.mobile, password)) || await join(code, form))
      setBusy(false)
      if (wrong) return m.fail(before || hasLogin ? 'account' : 'password', wrong)
    } else sendJoin(form, before?.id)
    say('Sent to HR')
    if (before) onBack()
  }
  const back = () => { m.clear(); if (step === start) onBack(); else move({ step: step - 1, way: -1 }) }

  return (
    <main className="sign">
      <Card className="signcard" style={{ width: 'min(520px, 100%)' }}>
        <div className="signpad" ref={box}>
          <div className="stephead">
            <Button icon={ArrowLeft} aria-label={step === start ? 'Leave' : 'Back'} onClick={back} />
            <div className="steps" role="img" aria-label={`Step ${step + 1} of ${STEPS.length}`}>{STEPS.map((t, i) => <i key={t} className={i <= step ? 'on' : ''} />)}</div>
            <span className="small soft num" aria-hidden>{step + 1} of {STEPS.length}</span>
          </div>
          <div className="stage"><Pan id={String(step)} direction={way}>
            <Form onSend={next}>
              <h1 tabIndex={-1}>{step ? STEPS[step] : 'Join your company'}</h1>
              {step === 0 && <>
                <p className="soft">HR has the code. It looks like {REAL ? 'AB12CD34' : 'AB1234'}.</p>
                <Field label="Company code" name="code" value={code} onChange={setCode} clean={(v) => clean.pan(v).slice(0, REAL ? 8 : 6)} placeholder={REAL ? 'AB12CD34' : 'AB1234'} autoCapitalize="characters" mistake={m.mistake} hint={s.sample ? `In this sample, use ${s.joinCode}.` : undefined} />
              </>}
              {step === 1 && <>
                <p className="soft">For {company.name}.{!REAL && ' This is a sample, so use made-up details only.'}</p>
                <Field label="Full name, as on PAN and Aadhaar" name="name" value={f.name} onChange={put('name')} check={checkName} autoComplete="name" mistake={m.mistake} />
                <DateField label="Date of birth" {...detail('dob')} years={[1940, Number(TODAY.slice(0, 4)) - 14]} start="2000-01-01" />
                <Field label="Mobile" inputMode="tel" placeholder="98765 43210" {...unique('mobile')} hint="You’ll sign in with this." />
                <Field label="Email, if you have one" inputMode="email" check={checkEmail} {...detail('email')} />
              </>}
              {step === 2 && <>
                <p className="soft">Not sure? Choose the closest. HR checks it.</p>
                <Select label="Department" name="department" value={f.department} onChange={put('department')} placeholder="Choose" options={list(company.departments)} mistake={m.mistake} />
                <Select label="Designation" name="role" value={f.role} onChange={put('role')} placeholder="Choose" options={list(company.designations)} mistake={m.mistake} />
                <DateField label="First day at work" name="since" value={f.since} onChange={put('since')} years={[1980, Number(TODAY.slice(0, 4)) + 1]} start={TODAY} mistake={m.mistake} hint={youngNote(d.dob, f.since) && 'You’ll be under 18 on this day. HR will check which work the law allows.'} />
              </>}
              {step === 3 && <>
                <p className="soft">Needed for your salary, PF and tax. Only you and HR see them.</p>
                <Field label="PAN" placeholder="ABCPE1234F" autoCapitalize="characters" {...unique('pan')} />
                <Field label="Aadhaar" inputMode="numeric" placeholder="12 digits" {...unique('aadhaar')} />
                {d.uan !== NO_UAN && <Field label="UAN for PF" inputMode="numeric" placeholder="12 digits" {...unique('uan')} hint="It’s on an old payslip, if you’ve had PF before." />}
                <div className="line" style={{ marginTop: 8 }}><span>I don’t have a UAN</span><Switch label="I don’t have a UAN" on={d.uan === NO_UAN} onChange={(on) => { m.clear(); detail('uan').onChange(on ? NO_UAN : '') }} /></div>
              </>}
              {step === 4 && <>
                <p className="soft">Your salary goes to this account.</p>
                {!later && <>
                  <Field label="Bank account" inputMode="numeric" placeholder="9 to 18 digits" {...unique('account')} />
                  <Field label="IFSC code" placeholder="HDFC0001234" autoCapitalize="characters" clean={clean.ifsc} check={checkIfsc} {...detail('ifsc')} hint="It’s in your bank’s app and on a cheque." />
                </>}
                <div className="line" style={{ marginTop: 8 }}><span>Add the bank account later</span><Switch label="Add the bank account later" on={later} onChange={(on) => { m.clear(); setLater(on) }} /></div>
                {!before && !hasLogin && <Field label="Choose a password" name="password" type="password" autoComplete="new-password" value={password} onChange={setPassword} mistake={m.mistake} hint={REAL ? 'At least 8 characters.' : 'At least 8 characters. The sample doesn’t keep it.'} />}
              </>}
              <Button kind="main" type="submit" wide disabled={busy} style={{ marginTop: 28 }}>{busy ? 'One moment' : step < STEPS.length - 1 ? 'Continue' : 'Send to HR'}</Button>
            </Form>
          </Pan></div>
        </div>
      </Card>
    </main>
  )
}

/** What a joiner sees until HR answers. */
export function Waiting() {
  const s = useStore()
  const [fixing, setFixing] = useState(false)
  const j = joiner(s)!
  if (fixing) return <Join before={j} onBack={() => setFixing(false)} />
  return (
    <main className="sign">
      <Card className="signcard" style={{ width: 'min(440px, 100%)' }}>
        <div className="signpad enter" key={j.note ?? ''}>
          <span className={`chip big ${j.note ? 'amber' : 'blue'}`}><Icon of={j.note ? MessageSquareWarning : Hourglass} /></span>
          <h1>{j.note ? `One thing to fix, ${first(j.name)}` : `Sent to HR, ${first(j.name)}`}</h1>
          {j.note ? <p className="soft">HR at {s.company.name} said: “{j.note}”</p> : (
            <ul className="todo">
              <li><span className="chip green"><Icon of={Check} /></span><div><b>Your details are in</b><p>{fullDate(j.sent)}</p></div></li>
              <li><span className="chip blue"><Icon of={Hourglass} /></span><div><b>HR checks them and sets your pay</b><p>Sign in with your mobile number to see the answer.</p></div></li>
            </ul>
          )}
          <div className="stack" style={{ marginTop: 28, gap: 8 }}>
            <Button kind={j.note ? 'main' : 'plain'} wide icon={Pencil} onClick={() => setFixing(true)}>{j.note ? 'Fix and send again' : 'Change my details'}</Button>
            <Button wide icon={LogOut} style={{ background: 'none' }} onClick={() => (REAL ? void signOut() : update((d) => void (d.signedIn = false)))}>Sign out</Button>
          </div>
        </div>
      </Card>
    </main>
  )
}
