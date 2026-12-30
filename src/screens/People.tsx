import { FileSpreadsheet, Search, Upload, UserPlus, Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { UPLOAD_ROWS } from '@/data/seed'
import { checkUnique } from '@/lib/checks'
import { dayMonth } from '@/lib/dates'
import { count, normalise, parseMoney } from '@/lib/format'
import { go } from '@/router'
import { addPeople, firstPassword, missingBank, useStore } from '@/store'
import type { Person as TPerson } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Chip, Drawer, Field, Form, Icon, PageHead, say, Tag, useMistake } from '@/ui/kit'

const FILTERS: { name: string; test: (p: TPerson) => boolean }[] = [
  { name: 'All', test: () => true },
  { name: 'Leaving', test: (p) => !!p.lastDay },
  { name: 'Appraisal due', test: (p) => !!p.appraisalDue },
  { name: 'Missing details', test: missingBank },
]

export const personTag = (p: TPerson) =>
  p.lastDay ? <Tag tone="amber">Leaving {dayMonth(p.lastDay)}</Tag>
    : missingBank(p) ? <Tag tone="red">No bank account</Tag>
    : p.isNew ? <Tag tone="blue">Joins {dayMonth(p.since)}</Tag>
    : null

export function People() {
  const people = useStore((s) => s.people)
  const [find, setFind] = useState('')
  const [filter, setFilter] = useState(0)
  const q = find.trim().toLowerCase()
  const shown = [...people].sort((a, b) => a.name.localeCompare(b.name)).filter((p) => FILTERS[filter]!.test(p) && `${p.name} ${p.id} ${p.role}`.toLowerCase().includes(q))
  return (
    <div className="stack">
      <PageHead title="People" text={count(people.length, 'person', 'people')}><AddPeople /></PageHead>
      <div className="tools">
        <div className="search"><Icon of={Search} /><input className="input" aria-label="Search people" placeholder="Name, job or ID" value={find} onChange={(e) => setFind(e.target.value)} /></div>
        {FILTERS.map((f, i) => <Button key={f.name} kind="white" className={i === filter ? 'on' : ''} aria-pressed={i === filter} onClick={() => setFilter(i)}>{f.name}{i > 0 && <span className="num" style={{ opacity: 0.7 }}>{people.filter(f.test).length}</span>}</Button>)}
      </div>
      <div className="people enter" key={filter}>
        {shown.map((p, i) => (
          <button className="pcard" key={p.id} style={{ '--i': i } as React.CSSProperties} onClick={() => go('people', p.id)}>
            <Avatar name={p.name} />
            <span className="grow"><b>{p.name}</b><p>{p.role}</p>{personTag(p)}</span>
          </button>
        ))}
      </div>
      {!shown.length && <p className="empty">Nobody matches.</p>}
    </div>
  )
}

const BLANK = { name: '', mobile: '', role: '', pan: '', aadhaar: '', pay: '', since: '2027-01-04' }

function AddPeople() {
  const [view, setView] = useState<'form' | 'reading' | 'review' | 'done'>('form')
  return (
    <Drawer title={view === 'done' ? 'Added' : 'Add people'} text={view === 'review' ? 'new-joiners-january.xlsx' : undefined} onOpen={(o) => { if (o) setView('form') }} trigger={<Button kind="main" icon={UserPlus}>Add people</Button>}>
      {(close) => view === 'form' ? <OneOrMany onUpload={() => setView('reading')} onDone={() => setView('done')} />
        : view === 'done' ? <Added close={close} />
        : <Upload3 reading={view === 'reading'} onRead={() => setView('review')} onDone={close} />}
    </Drawer>
  )
}

function OneOrMany({ onUpload, onDone }: { onUpload: () => void; onDone: () => void }) {
  const people = useStore((s) => s.people)
  const [f, set] = useState(BLANK)
  const m = useMistake()
  const put = (k: keyof typeof BLANK) => (v: string) => set({ ...f, [k]: v })
  const send = () => {
    if (f.name.trim().split(/\s+/).length < 2) return m.fail('name', 'Enter the full name.')
    const mobile = checkUnique('mobile', f.mobile, people)
    if (mobile) return m.fail('mobile', mobile)
    if (!f.role.trim()) return m.fail('role', 'Enter a job title.')
    const pan = checkUnique('pan', f.pan, people)
    if (pan) return m.fail('pan', pan)
    const aadhaar = checkUnique('aadhaar', f.aadhaar, people)
    if (aadhaar) return m.fail('aadhaar', aadhaar)
    const pay = parseMoney(f.pay)
    if (!pay) return m.fail('pay', 'Enter monthly pay, such as 24,000.')
    addPeople([{ name: f.name.trim(), role: f.role.trim(), pay, since: f.since, mobile: f.mobile.trim(), pan: normalise(f.pan), aadhaar: f.aadhaar.trim() }], 'First record.')
    onDone()
  }
  return (
    <Form onSend={send}>
      <div className="card iris" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, marginTop: 20, borderRadius: 20 }}>
        <Chip icon={FileSpreadsheet} />
        <div className="grow"><b>Adding many?</b><p className="soft small">Excel, with leave balances and advances owed.</p></div>
        <Button kind="white" icon={Upload} onClick={onUpload}>Choose file</Button>
      </div>
      <h3>One person</h3>
      <Field label="Full name, as on PAN and Aadhaar" name="name" value={f.name} onChange={put('name')} placeholder="Meera Kulkarni" mistake={m.mistake} />
      <div className="two">
        <Field label="Mobile" name="mobile" value={f.mobile} onChange={put('mobile')} inputMode="tel" placeholder="98765 43210" mistake={m.mistake} />
        <Field label="Job title" name="role" value={f.role} onChange={put('role')} placeholder="Technician" mistake={m.mistake} />
      </div>
      <div className="two">
        <Field label="PAN" name="pan" value={f.pan} onChange={put('pan')} placeholder="ABCDE1234F" mistake={m.mistake} />
        <Field label="Aadhaar" name="aadhaar" value={f.aadhaar} onChange={put('aadhaar')} inputMode="numeric" placeholder="12 digits" mistake={m.mistake} />
      </div>
      <div className="two">
        <Field label="Monthly pay" name="pay" value={f.pay} onChange={put('pay')} inputMode="decimal" placeholder="24,000" mistake={m.mistake} />
        <DateField label="Joining date" name="since" value={f.since} onChange={put('since')} />
      </div>
      <p className="soft small" style={{ marginTop: 16 }}>Bank details can wait. The app reminds you before payday.</p>
      <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

function Added({ close }: { close: () => void }) {
  const p = useStore((s) => s.people.at(-1)!)
  const [password] = useState(firstPassword)
  return (
    <div className="finish enter">
      <Avatar name={p.name} size="l" />
      <h2 style={{ marginTop: 12 }}>{p.name}</h2>
      <p className="soft">Employee ID {p.id}. First password:</p>
      <p className="password" style={{ alignSelf: 'stretch', justifySelf: 'stretch' }}>{password}</p>
      <p className="soft">Pass it on. They’ll choose their own when they sign in.</p>
      <Button kind="dark" icon={Check} style={{ marginTop: 16 }} onClick={close}>Done</Button>
    </div>
  )
}

function Upload3({ reading, onRead, onDone }: { reading: boolean; onRead: () => void; onDone: () => void }) {
  const people = useStore((s) => s.people)
  const [pan, setPan] = useState('')
  const m = useMistake()
  useEffect(() => {
    if (!reading) return
    const t = setTimeout(onRead, 750)
    return () => clearTimeout(t)
  }, [reading, onRead])
  if (reading) return <div className="finish" aria-busy><Chip icon={FileSpreadsheet} tone="blue" /><h2>Reading 3 rows</h2><div className="loading"><i /></div></div>
  const send = () => {
    const bad = checkUnique('pan', pan, people)
    if (bad) return m.fail('pan', bad)
    const fresh = UPLOAD_ROWS.filter((r) => !people.some((p) => p.name === r.name))
    addPeople(fresh.map((r) => ({ ...r, pan: r.pan || normalise(pan), since: '2027-01-04' })), 'From an Excel upload.')
    onDone()
    say(`${count(fresh.length, 'person', 'people')} added`)
  }
  return (
    <Form onSend={send}>
      <div className="enter" style={{ marginTop: 16 }}>
        {UPLOAD_ROWS.map((r, i) => (
          <div className="row" key={r.name} style={{ padding: '12px 0', flexWrap: 'nowrap', '--i': i } as React.CSSProperties}>
            <Avatar name={r.name} /><div className="grow"><b>{r.name}</b><p>{r.role}</p></div>
            {r.pan ? <Tag tone="green" icon={Check}>Ready</Tag> : <Tag tone="red">PAN is missing</Tag>}
          </div>
        ))}
      </div>
      <Field label="PAN for Zoya Ansari" name="pan" value={pan} onChange={setPan} placeholder="ABCDE1234F" mistake={m.mistake} />
      <div className="formend"><Button kind="dark" type="submit">Save 3 people</Button></div>
    </Form>
  )
}
