import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from 'radix-ui'
import { EMPLOYEE_ID, HR_ID } from '@/data/seed'
import { findPerson, update, useStore } from '@/store'
import { Avatar, Button, Card, Field, Form, Icon, Menu, MenuItem, say, useMistake } from '@/ui/kit'

export function AccountMenu({ id }: { id: string }) {
  const p = useStore((s) => findPerson(s, id))
  const [password, setPassword] = useState(false)
  return (
    <>
      <Menu trigger={<button className="press" style={{ borderRadius: '50%', padding: 2 }} aria-label={`${p.name}, your account`}><Avatar name={p.name} /></button>}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}><Avatar name={p.name} /><div><b>{p.name}</b><p className="soft small">{p.id}</p></div></div>
        <MenuItem onSelect={() => setPassword(true)}><Icon of={KeyRound} />Change password</MenuItem>
        <MenuItem onSelect={() => update((s) => void (s.signedIn = false))}><Icon of={LogOut} />Sign out</MenuItem>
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
  return (
    <Form onSend={() => { if (!f.old) return m.fail('old', 'Enter your current password.'); if (f.next.length < 8) return m.fail('next', 'Use at least 8 characters.'); onDone() }}>
      <Field label="Current password" name="old" type="password" autoComplete="current-password" value={f.old} onChange={(old) => set({ ...f, old })} mistake={m.mistake} />
      <Field label="New password" name="next" type="password" autoComplete="new-password" value={f.next} onChange={(next) => set({ ...f, next })} mistake={m.mistake} />
      <div className="formend"><Button onClick={onCancel}>Cancel</Button><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

/** Not real security yet: the sample accepts any password. Real sign-in comes with the server. */
export function SignIn() {
  const s = useStore()
  const [id, setId] = useState(s.viewer === 'employee' ? EMPLOYEE_ID : HR_ID)
  const [password, setPassword] = useState('')
  const m = useMistake()
  const send = () => {
    const who = id.replace(/\s/g, '').toUpperCase()
    const p = s.people.find((x) => x.id === who || x.details.mobile.replace(/\s/g, '') === who)
    if (!p) return m.fail('id', 'No one has this ID or mobile number.')
    if (!password) return m.fail('password', 'Enter your password.')
    if (p.id !== HR_ID && p.id !== EMPLOYEE_ID) return m.fail('id', `In this sample, use ${HR_ID} for HR or ${EMPLOYEE_ID} for an employee.`)
    update((d) => { d.signedIn = true; d.viewer = p.id === HR_ID ? 'hr' : 'employee' })
  }
  return (
    <main className="sign">
      <Card style={{ borderRadius: 32, width: 'min(408px, 100%)' }}>
        <Form onSend={send}>
          <div style={{ padding: '36px 32px' }}>
            <span className="mark big">{s.company.name[0]}</span>
            <h1 style={{ marginTop: 24 }}>Sign in to {s.company.name}</h1>
            <Field label="Employee ID or mobile number" name="id" value={id} onChange={setId} autoComplete="username" mistake={m.mistake} />
            <Field label="Password" name="password" type="password" value={password} onChange={setPassword} autoComplete="current-password" mistake={m.mistake} hint="Any password works in this sample." />
            <Button kind="main" type="submit" wide style={{ margin: '24px 0 16px' }}>Sign in</Button>
            <p className="soft small">Forgot it? Ask HR to reset your login.</p>
          </div>
        </Form>
      </Card>
    </main>
  )
}
