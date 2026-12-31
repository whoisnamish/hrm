import { Building2, CloudOff, LogOut, Sparkles, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { openMode } from '@/clock'
import { firstOwnPassword, retry, signIn, signOut, useCloud } from '@/cloud'
import { Button, Card, Field, Form, Icon, useMistake } from '@/ui/kit'
import { CreateCompany } from './Account'
import { Join } from './Join'

/** Everything a real company's people see before the app itself. */
export function Door() {
  const { stage, login } = useCloud()
  const [making, setMaking] = useState<'' | 'company' | 'joining'>('')
  if (stage === 'loading') return <main className="sign" aria-busy><div className="loading" style={{ width: 200 }} role="status" aria-label="Opening"><i /></div></main>
  if (stage === 'offline')
    return <Sheet><span className="chip big amber"><Icon of={CloudOff} /></span><h1>Can’t reach your data</h1><p className="soft">Check your internet connection, then try again.</p><Button kind="main" wide style={{ marginTop: 28 }} onClick={retry}>Try again</Button></Sheet>
  if (stage === 'first') return <FirstPassword />
  if (making === 'company') return <CreateCompany onBack={() => setMaking('')} />
  if (making === 'joining') return <Join onBack={() => setMaking('')} />
  const start = (
    <div className="stack" style={{ gap: 8, marginTop: 12 }}>
      <Button wide icon={UserPlus} onClick={() => setMaking('joining')}>Join your company</Button>
      <Button wide icon={Building2} onClick={() => setMaking('company')}>Create a company</Button>
    </div>
  )
  if (stage === 'alone')
    return (
      <Sheet>
        <h1 style={{ marginTop: 0 }}>You’re not in a company yet</h1>
        <p className="soft">Signed in as {login}.</p>
        <div style={{ marginTop: 24 }}>{start}</div>
        <Button wide icon={LogOut} style={{ background: 'none', marginTop: 8 }} onClick={signOut}>Sign out</Button>
      </Sheet>
    )
  return <SignInForm start={start} />
}

const Sheet = ({ children }: { children: React.ReactNode }) => (
  <main className="sign"><Card className="signcard" style={{ width: 'min(408px, 100%)' }}><div className="signpad">{children}</div></Card></main>
)

function SignInForm({ start }: { start: React.ReactNode }) {
  const [f, set] = useState({ login: '', password: '' })
  const [busy, setBusy] = useState(false)
  const m = useMistake()
  const send = async () => {
    if (!f.login.trim()) return m.fail('login', 'Enter your email or mobile number.')
    if (!f.password) return m.fail('password', 'Enter your password.')
    setBusy(true)
    const wrong = await signIn(f.login, f.password)
    setBusy(false)
    if (wrong) m.fail('password', wrong)
  }
  return (
    <Sheet>
      <Form onSend={send}>
        <h1 style={{ marginTop: 0 }}>Sign in</h1>
        <Field label="Email or mobile number" name="login" value={f.login} onChange={(login) => set({ ...f, login })} autoComplete="username" autoCapitalize="none" mistake={m.mistake} />
        <Field label="Password" name="password" type="password" value={f.password} onChange={(password) => set({ ...f, password })} autoComplete="current-password" mistake={m.mistake} />
        <Button kind="main" type="submit" wide disabled={busy} style={{ margin: '24px 0 16px' }}>{busy ? 'Signing in' : 'Sign in'}</Button>
        <p className="soft small">Forgot it? Ask HR to reset your login.</p>
        <h3 style={{ marginTop: 28 }}>New here?</h3>
        {start}
        <Button wide icon={Sparkles} style={{ background: 'none', marginTop: 8 }} onClick={() => openMode('sample')}>Look around with made-up data</Button>
      </Form>
    </Sheet>
  )
}

function FirstPassword() {
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const m = useMistake()
  const send = async () => {
    if (next.length < 8) return m.fail('next', 'Use at least 8 characters.')
    setBusy(true)
    const wrong = await firstOwnPassword(next)
    setBusy(false)
    if (wrong) m.fail('next', wrong)
  }
  return (
    <Sheet>
      <Form onSend={send}>
        <h1 style={{ marginTop: 0 }}>Choose your own password</h1>
        <p className="soft">Only you will know it. The one from HR stops working.</p>
        <Field label="New password" name="next" type="password" autoComplete="new-password" value={next} onChange={setNext} mistake={m.mistake} hint="At least 8 characters." />
        <Button kind="main" type="submit" wide disabled={busy} style={{ marginTop: 24 }}>Save</Button>
        <Button wide icon={LogOut} style={{ background: 'none', marginTop: 8 }} onClick={signOut}>Sign out</Button>
      </Form>
    </Sheet>
  )
}
