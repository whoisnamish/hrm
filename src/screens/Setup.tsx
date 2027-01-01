import { Files, ArrowLeft, Briefcase, Building2, CalendarHeart, Check, ChevronRight, Clock3, Hourglass, Landmark, MapPin, Minus, Network, Palmtree, PieChart, Plus, ShieldCheck, Stethoscope, Trash2, Umbrella, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { DEFAULT_RULES, PERIOD, STATES } from '@/data/seed'
import { REAL } from '@/clock'
import { setHr } from '@/cloud'
import { dayMonth, dayOf, fullDate, shiftMonth, WEEKDAYS, weekday } from '@/lib/dates'
import { LOGO } from '@/lib/pdf'
import { calculatePay } from '@/payroll/engine'
import { count, days, normalise, parseMoney, rupees } from '@/lib/format'
import { go, swap, useRoute } from '@/router'
import { currentPay, hasLeft, inUse, onPayroll, saveRule, setNoTax, update, useStore, type RuleKind, type State } from '@/store'
import type { Branch, DayStatus, LeaveType } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Drawer, Field, Form, Icon, Mark, PageHead, Pair, Pop, Reveal, say, Select, Switch, Tag, useMistake } from '@/ui/kit'
import { Slip } from '@/ui/payslip'
import { DocumentsCard } from './Documents'
import { useWide } from './People'

const nth = (n: number) => n + ([11, 12, 13].includes(n) ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'))

/** Three groups, in the order a new company meets them. Company saves from the page's own button; the rest save as they change. */
const GROUPS: { name: string; parts: { key: string; name: string; icon: LucideIcon; n?: (s: State) => number; view: () => React.ReactNode }[] }[] = [
  { name: 'Organisation', parts: [
    { key: 'company', name: 'Company profile', icon: Building2, view: Company },
    { key: 'departments', name: 'Departments', icon: Network, n: (s) => s.company.departments.length, view: Departments },
    { key: 'branches', name: 'Branches', icon: MapPin, n: (s) => s.branches.length, view: Branches },
    { key: 'documents', name: 'Company documents', icon: Files, n: (s) => s.documents.filter((d) => !d.person).length, view: () => <DocumentsCard /> },
  ] },
  { name: 'Pay', parts: [
    { key: 'pay-rules', name: 'Pay rules', icon: Landmark, view: PayRules },
    { key: 'structure', name: 'Salary structure', icon: PieChart, view: Structure },
  ] },
  { name: 'Time and access', parts: [
    { key: 'hours', name: 'Working hours', icon: Clock3, view: Hours },
    { key: 'probation', name: 'Probation', icon: Hourglass, view: Probation },
    { key: 'leave-types', name: 'Leave types', icon: Palmtree, n: (s) => s.leaveTypes.length, view: LeaveTypes },
    { key: 'holidays', name: 'Holiday calendar', icon: CalendarHeart, view: Holidays },
    { key: 'access', name: 'Roles and access', icon: ShieldCheck, n: (s) => s.access.length, view: Access },
  ] },
]
const PARTS = GROUPS.flatMap((g) => g.parts)

/** Whether the company form has something to save. */
const useDirty = create(() => ({ dirty: false }))
const SaveChanges = () => <Button kind="main" icon={Check} type="submit" form="company" disabled={!useDirty((d) => d.dirty)}>Save changes</Button>

export function Setup() {
  const part = useRoute((r) => r.route.part)
  const s = useStore()
  const wide = useWide()
  const picked = PARTS.find((p) => p.key === part)
  const open = picked ?? (wide ? PARTS[0]! : undefined)
  const noTax = !s.sample && !s.rules.professionalTax
  // With no room beside the list, a setting opens on its own with a way back.
  if (!wide && open) return (
    <div className="stack">
      <div><Button kind="white" icon={ArrowLeft} onClick={() => go('setup', '', '', -1)}>Setup</Button></div>
      <h1 tabIndex={-1}>{open.name}</h1>
      <open.view />
    </div>
  )
  return (
    <div className="stack">
      <PageHead title="Setup" text={noTax ? 'Check Pay rules before the first payroll. Professional tax is off until you set it for your state.' : 'Your company’s details and rules.'}>{wide && open?.key === 'company' && <SaveChanges />}</PageHead>
      <div className="duo setup">
        <Card className="setlist" aria-label="Settings">
          {GROUPS.map((g) => (
            <div key={g.name} role="group" aria-label={g.name}>
              <p className="small soft">{g.name}</p>
              {g.parts.map((p) => (
                <button key={p.key} className="prow" aria-current={(wide && p === open) || undefined} onClick={() => (wide ? swap('setup', p.key) : go('setup', p.key, '', 1))}>
                  <Icon of={p.icon} /><span className="grow">{p.name}</span>{p.n && <span className="num soft">{p.n(s)}</span>}{!wide && <Icon of={ChevronRight} />}
                </button>
              ))}
            </div>
          ))}
        </Card>
        {open && <section className="pview" tabIndex={0} aria-label={open.name} key={open.key}><div className="stack"><open.view /></div></section>}
      </div>
    </div>
  )
}

/** The numbers a company gets when it registers. Each is checked for its shape only. */
const NUMBERS = [
  { key: 'pan', name: 'Company PAN', hint: 'AAACK1234F', bad: 'A PAN is 5 letters, 4 digits and a letter.', test: /^[A-Z]{5}\d{4}[A-Z]$/ },
  { key: 'tan', name: 'TAN, for income tax', hint: 'PNEK12345F', bad: 'A TAN is 4 letters, 5 digits and a letter.', test: /^[A-Z]{4}\d{5}[A-Z]$/ },
  { key: 'pfCode', name: 'PF code', hint: 'PUPUN1234567000', bad: 'A PF code is 5 letters and 10 digits.', test: /^[A-Z]{5}\d{10}$/ },
  { key: 'esiCode', name: 'ESI code', hint: '17 digits', bad: 'An ESI code has 17 digits.', test: /^\d{17}$/ },
] as const

/** A small square on white, so it prints the same everywhere. */
async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file)
  const canvas = Object.assign(document.createElement('canvas'), { width: LOGO, height: LOGO })
  const paint = canvas.getContext('2d')!
  const by = LOGO / Math.max(picture.width, picture.height)
  const [w, h] = [picture.width * by, picture.height * by]
  paint.fillStyle = '#fff'
  paint.fillRect(0, 0, LOGO, LOGO)
  paint.drawImage(picture, (LOGO - w) / 2, (LOGO - h) / 2, w, h)
  return canvas.toDataURL('image/jpeg', 0.9)
}

function Company() {
  const { company, branches, payDay, rules, plannedRules } = useStore()
  const { name, address, pan, tan, pfCode, esiCode, logo } = company
  const wide = useWide()
  // A change already waiting for its start date counts as set.
  const pf = plannedRules.pf ?? { rate: rules.pfRate, limit: rules.pfCap }
  const esi = plannedRules.esi ?? { rate: rules.esiRate, limit: rules.esiLimit }
  const saved = { name, address, pan, tan, pfCode, esiCode, logo, payDay: String(payDay), pf: pf.rate > 0, esi: esi.rate > 0 }
  const [f, set] = useState(saved)
  const m = useMistake()
  const picker = useRef<HTMLInputElement>(null)
  const put = (k: keyof typeof f) => (v: string | boolean) => set({ ...f, [k]: v })
  const dirty = Object.entries(saved).some(([k, v]) => { const now = f[k as keyof typeof f]; return (typeof now === 'string' ? now.trim() : now) !== v })
  useEffect(() => { useDirty.setState({ dirty }); return () => useDirty.setState({ dirty: false }) }, [dirty])
  // Turning one back on brings back the rate it had, or the legal one.
  const rate = { pf: f.pf ? pf.rate || rules.pfRate || DEFAULT_RULES.pfRate : 0, esi: f.esi ? esi.rate || rules.esiRate || DEFAULT_RULES.esiRate : 0 }
  const from = shiftMonth(PERIOD.key, 1) + '-01'
  const send = () => {
    if (!dirty) return
    if (!f.name.trim()) return m.fail('name', 'Enter the company name.')
    const next = { name: f.name.trim(), address: f.address.trim(), logo: f.logo, pan: normalise(f.pan), tan: normalise(f.tan), pfCode: normalise(f.pfCode), esiCode: normalise(f.esiCode) }
    const bad = NUMBERS.find((n) => next[n.key] && !n.test.test(next[n.key]))
    if (bad) return m.fail(bad.key, bad.bad)
    m.clear()
    update((s) => { Object.assign(s.company, next); s.payDay = Number(f.payDay) })
    if (f.pf !== saved.pf) saveRule('pf', rate.pf, pf.limit, from)
    if (f.esi !== saved.esi) saveRule('esi', rate.esi, esi.limit, from)
    set({ ...f, ...next })
    say('Saved')
  }
  const choose = async (file?: File) => {
    if (!file) return
    if (!/^image\/(png|jpeg)$/.test(file.type)) return m.fail('logo', 'Choose a JPG or PNG picture.')
    if (file.size > 2 * 1024 * 1024) return m.fail('logo', 'This picture is over 2 MB. Choose a smaller one.')
    try { const small = await shrink(file); m.clear(); set((x) => ({ ...x, logo: small })) } catch { m.fail('logo', 'This picture can’t be read. Try another one.') }
  }
  const law = (k: 'pf' | 'esi', title: string, text: string) => (
    <div className="line lawline"><div><b>{title}{rate[k] > 0 && `, ${rate[k]}%`}</b><p className="soft small">{f[k] !== saved[k] ? `Turns ${f[k] ? 'on' : 'off'} from ${dayMonth(from)}` : text}</p></div><Switch label={title} on={f[k]} onChange={put(k)} /></div>
  )
  return (
    <div className="setpair">
      <Card className="pad">
        <h3>Company details</h3>
        <form id="company" noValidate onSubmit={(e) => { e.preventDefault(); send() }}>
          <div className="logopick">
            <Mark name={f.name} logo={f.logo} big />
            <div className="actions"><Button onClick={() => picker.current?.click()}>{f.logo ? 'Change logo' : 'Add a logo'}</Button>{f.logo && <Button icon={Trash2} aria-label="Remove the logo" onClick={() => put('logo')('')} />}</div>
            {m.mistake?.field === 'logo' ? <p className="error" role="alert" key={m.mistake.n}>{m.mistake.text}</p> : <p className="soft small">JPG or PNG, up to 2 MB</p>}
            <input ref={picker} type="file" hidden accept="image/png,image/jpeg" aria-label="Logo" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
          </div>
          <Field label="Company name" name="name" value={f.name} onChange={put('name')} mistake={m.mistake} />
          <Field label="Registered office" name="address" value={f.address} onChange={put('address')} placeholder="Street, city and PIN code" mistake={m.mistake} />
          <Select label="Pay cycle, from the 1st to month end" name="payDay" value={f.payDay} onChange={put('payDay')} options={[4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), name: `Paid by the ${nth(n)}, next month` }))} />
          <h3 className="lawhead">Government deductions</h3>
          {law('pf', 'PF', 'Provident fund, from each person’s pay')}
          {law('esi', 'ESI', 'State insurance, for people under the pay limit')}
          <div className="two">{NUMBERS.slice(0, 2).map((n) => <Field key={n.key} label={n.name} name={n.key} value={f[n.key]} onChange={put(n.key)} placeholder={n.hint} mistake={m.mistake} />)}</div>
          <div className="two">{NUMBERS.slice(2).map((n) => <Field key={n.key} label={n.name} name={n.key} value={f[n.key]} onChange={put(n.key)} placeholder={n.hint} mistake={m.mistake} />)}</div>
        </form>
        {!wide && <div className="formend"><SaveChanges /></div>}
      </Card>
      <Preview name={f.name} logo={f.logo} address={f.address.trim() || `${branches[0]!.city}, ${branches[0]!.state}`} rates={rate} />
    </div>
  )
}

/** A real payslip for a full month, worked out by the same rules as payroll. It follows what is being typed. */
function Preview({ name, logo, address, rates }: { name?: string; logo?: string; address?: string; rates?: { pf: number; esi: number } }) {
  const s = useStore()
  const { rules, plannedRules: { pf, esi, pt }, structure, company, branches } = s
  const p = exampleOf(s)
  const next = {
    ...rules, ...(pf && { pfRate: pf.rate, pfCap: pf.limit }), ...(esi && { esiRate: esi.rate, esiLimit: esi.limit }), ...(pt && { professionalTax: pt.rate, februaryTax: pt.limit || undefined }),
    ...(rates && { pfRate: rates.pf, esiRate: rates.esi }),
  }
  const pay = calculatePay({ monthly: p.pay, days: Array<DayStatus>(PERIOD.days).fill('P'), extras: [], rules: next, structure, earnedLeave: 0, february: PERIOD.key.endsWith('-02') })
  const firm = { name: name?.trim() ?? company.name, logo: logo ?? company.logo, address: address ?? (company.address || `${branches[0]!.city}, ${branches[0]!.state}`) }
  const planned = [pf, esi, pt].some(Boolean) || (rates && (rates.pf !== rules.pfRate || rates.esi !== rules.esiRate))
  return (
    <Card className="pad preview" aria-label="Payslip preview">
      <h3>Payslip preview</h3>
      <p className="soft small">{planned ? 'A full month, with the rules that start next.' : 'A full month, with your rules as they are.'}</p>
      <Slip firm={firm} month={PERIOD.label} name={p.name + (p.role && `, ${p.role}`)} facts={[]} pay={pay} />
    </Card>
  )
}
/** Someone to show the rules with: ESI applies to them if it does to anyone. Without people, nobody in particular. */
const exampleOf = (s: State) => { const l = onPayroll(s), p = l.find((x) => currentPay(x) <= s.rules.esiLimit) ?? l[0]; return p ? { name: p.name, role: p.role, pay: currentPay(p) } : { name: 'Example person', role: '', pay: EXAMPLE } }

function Hours() {
  const h = useStore((s) => s.hours)
  const put = (c: Partial<typeof h>) => update((s) => void Object.assign(s.hours, c))
  const [start, end] = [h.start, h.end].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)))
  const time = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
  const times = (from: number, to: number) => Array.from({ length: (to - from) / 30 + 1 }, (_, i) => time(from + i * 30)).map((v) => ({ value: v, name: v }))
  const long = (end! - start!) / 60
  return (
    <Card className="pad">
      <CardHead icon={Clock3} title="Working hours" />
      <div className="two" style={{ marginTop: -16 }}>
        <Select label="Start" name="start" value={h.start} onChange={(v) => put({ start: v })} options={times(360, 720)} />
        <Select label="End" name="end" value={h.end} onChange={(v) => put({ end: v })} options={times(840, 1320)} />
      </div>
      <Select label="Late after" name="grace" value={String(h.grace)} onChange={(v) => put({ grace: Number(v) })} options={[0, 5, 10, 15, 30].map((n) => ({ value: String(n), name: n ? `${n} minutes` : 'Straight away' }))} />
      <div className="settile" style={{ marginTop: 24 }}><span className="soft">A day at work</span><span className="key">{long} hours</span><span className="soft small">Anyone who arrives after {time(start! + h.grace)} shows as late under Check-in today. Being late doesn’t change pay.</span></div>
    </Card>
  )
}

function Probation() {
  const probation = useStore((s) => s.probation)
  return (
    <Card className="pad">
      <CardHead icon={Hourglass} title="Probation" />
      <div style={{ marginTop: -16 }}>
        <Select label="How long it lasts" name="probation" value={String(probation)} onChange={(v) => update((s) => { s.probation = Number(v) })} options={[0, 1, 2, 3, 6, 9, 12].map((n) => ({ value: String(n), name: n ? count(n, 'month') : 'No probation' }))} />
      </div>
      <p className="calc">{probation ? 'Counted from the joining date. When it is over, their record shows that confirmation is due until you confirm them or give them longer.' : 'Everyone counts as confirmed from their first day.'}</p>
    </Card>
  )
}

function Departments() {
  return (
    <div className="setpair">
      <NameList list="departments" title="Departments" one="department" icon={Network} />
      <NameList list="designations" title="Designations" one="designation" icon={Briefcase} />
    </div>
  )
}

/** Departments or designations. One that people have can't be removed. */
function NameList({ list, title, one, icon }: { list: 'departments' | 'designations'; title: string; one: string; icon: typeof Plus }) {
  const s = useStore()
  const [name, setName] = useState('')
  const m = useMistake()
  const names = s.company[list]
  return (
    <Card className="pad">
      <CardHead icon={icon} title={title}>
        <span className="right">
          <Pop title={`Add a ${one}`} trigger={<Button icon={Plus}>Add</Button>} onOpen={(o) => { if (o) { setName(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => {
                const v = name.trim().replace(/\s+/g, ' ')
                if (!v) return m.fail('name', 'Enter a name.')
                if (names.some((d) => d.toLowerCase() === v.toLowerCase())) return m.fail('name', 'That one is already there.')
                close(); update((d) => void d.company[list].push(v)); say('Added')
              }}>
                <Field label="Name" name="name" value={name} onChange={setName} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="picks">
        {names.map((d) => {
          const n = inUse(s, list, d)
          return (
            <Pop key={d} title={d} align="start" text={n ? `${count(n, 'person has', 'people have')} this ${one}, so it can’t be removed.` : names.length < 2 ? `Keep at least one ${one}.` : 'Nobody has it.'} trigger={<button className="pick press">{d}<span className="soft num">{n}</span></button>}>
              {(close) => !n && names.length > 1 && <div className="formend"><Button icon={Trash2} onClick={() => { close(); update((x) => void (x.company[list] = x.company[list].filter((y) => y !== d))); say('Removed') }}>Remove</Button></div>}
            </Pop>
          )
        })}
      </div>
    </Card>
  )
}

function Branches() {
  const { branches, people } = useStore()
  const [f, set] = useState({ name: '', city: '', state: branches[0]!.state })
  const m = useMistake()
  return (
    <>
      <Card className="pad">
        <div className="cardhead" style={{ paddingBottom: 0 }}><Chip icon={MapPin} /><h3>{count(branches.length, 'branch', 'branches')}</h3>
        <span className="right">
          <Pop title="Add a branch" text="It starts with the same holidays as your first one." trigger={<Button kind="dark" icon={Plus}>Add branch</Button>} onOpen={(o) => { if (o) { set({ name: '', city: '', state: branches[0]!.state }); m.clear() } }}>
            {(close) => (
              <Form onSend={() => {
                if (!f.name.trim()) return m.fail('name', 'Enter a name.')
                if (branches.some((b) => b.name.toLowerCase() === f.name.trim().toLowerCase())) return m.fail('name', 'That one is already there.')
                if (!f.city.trim()) return m.fail('city', 'Enter the city.')
                close(); update((s) => void s.branches.push({ name: f.name.trim(), city: f.city.trim(), state: f.state, weeklyOff: ['Sun'], holidays: s.branches[0]!.holidays.map((h) => ({ ...h })) })); say('Branch added')
              }}>
                <Field label="Name" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Shop" mistake={m.mistake} />
                <Field label="City" name="city" value={f.city} onChange={(city) => set({ ...f, city })} mistake={m.mistake} />
                <Select label="State" name="state" value={f.state} onChange={(state) => set({ ...f, state })} options={STATES.map((v) => ({ value: v, name: v }))} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
        </div>
      </Card>
      <div className="setpair">
        {branches.map((b, i) => <BranchDrawer key={b.name} index={i} trigger={<BranchCard branch={b} people={people.filter((p) => p.branch === b.name).length} />} />)}
      </div>
    </>
  )
}

/** The week, readable without opening it. */
const BranchCard = ({ branch: b, people, ...rest }: { branch: Branch; people: number } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => {
  return (
    <button className="card pad branchcard press" {...rest}>
      <span className="cardhead"><Chip icon={Building2} /><span className="grow"><b>{b.name}</b><p className="soft small">{b.city}, {b.state}. {count(people, 'person', 'people')}.</p></span><Icon of={ChevronRight} /></span>
      <span className="soft small">Weekly offs</span>
      <span className="weekrow">{WEEKDAYS.map((d) => <span key={d} className={b.weeklyOff.includes(d) ? 'off' : ''}>{d}{b.weeklyOff.includes(d) && <span className="sr"> off</span>}</span>)}</span>
    </button>
  )
}

function BranchDrawer({ index, trigger }: { index: number; trigger: React.ReactNode }) {
  const b = useStore((s) => s.branches[index]!)
  const [off, setOff] = useState(b.weeklyOff)
  return (
    <Drawer trigger={trigger} title={b.name} text={`${b.city}, ${b.state}`} onOpen={(o) => { if (o) setOff(b.weeklyOff) }}>
      {(close) => (
        <>
          <h3>Weekly offs</h3>
          <div className="dayrow">{WEEKDAYS.map((d) => <button key={d} className="press" aria-pressed={off.includes(d)} onClick={() => setOff(WEEKDAYS.filter((x) => (x === d ? !off.includes(d) : off.includes(x))))}>{d}</button>)}</div>
          <div className="formend"><Button kind="dark" onClick={() => { close(); update((s) => void (s.branches[index]!.weeklyOff = off)); say('Saved') }}>Save</Button></div>
        </>
      )}
    </Drawer>
  )
}

function Holidays() {
  const n = useStore((s) => s.branches.length)
  return <div className="setpair">{Array.from({ length: n }, (_, i) => <HolidayList key={i} index={i} only={n === 1} />)}</div>
}

function HolidayList({ index, only }: { index: number; only: boolean }) {
  const b = useStore((s) => s.branches[index]!)
  const [f, set] = useState({ date: '', name: '' })
  const m = useMistake()
  const list = b.holidays.filter((h) => h.date >= PERIOD.key)
  return (
    <Card>
      <CardHead icon={CalendarHeart} title={only ? 'Holidays' : b.name}>
        <span className="right">
          <Pop title="Add a holiday" trigger={<Button icon={Plus}>Add</Button>} onOpen={(o) => { if (o) { set({ date: '', name: '' }); m.clear() } }}>
            {(close) => (
              <Form onSend={() => {
                if (!f.name.trim()) return m.fail('name', 'Name the holiday.')
                if (!f.date) return m.fail('date', 'Choose the day.')
                if (b.holidays.some((h) => h.date === f.date)) return m.fail('date', 'That day is already a holiday.')
                close(); update((s) => void (s.branches[index]!.holidays = [...s.branches[index]!.holidays, { date: f.date, name: f.name.trim() }].sort((x, y) => x.date.localeCompare(y.date)))); say('Holiday added')
              }}>
                <Field label="Holiday" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Diwali" mistake={m.mistake} />
                <DateField label="Date" name="date" value={f.date} onChange={(date) => set({ ...f, date })} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Add</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="rows">
        {list.map((h) => (
          <div className="row" key={h.date} style={{ flexWrap: 'nowrap' }}>
            <span className="when"><b>{dayOf(h.date)}</b>{dayMonth(h.date).split(' ')[1]!.slice(0, 3)}</span>
            <div className="grow"><b>{h.name}</b><p>{weekday(h.date)}, {fullDate(h.date)}</p></div>
            <Button icon={X} aria-label={`Remove ${h.name}`} onClick={() => { update((s) => { const x = s.branches[index]!; x.holidays = x.holidays.filter((y) => y.date !== h.date) }); say('Removed') }} />
          </div>
        ))}
        {!list.length && <p className="empty">None added yet.</p>}
      </div>
    </Card>
  )
}

/** The pay the examples on this page use. */
const EXAMPLE = 30000

function PayRules() {
  const { rules: r, plannedRules, branches } = useStore()
  const planned = (k: RuleKind) => { const n = plannedRules[k]; return n && `${k === 'pt' ? rupees(n.rate) : n.rate + '%'} from ${dayMonth(n.from)}` }
  return (
    <>
      <Card className="pad">
        <CardHead icon={Landmark} title="Government deductions" />
        <div className="settiles">
          <RuleForm kind="pf" trigger={<Tile name="PF" big={r.pfRate ? `${r.pfRate}%` : 'Off'} text={r.pfRate ? `of basic pay, counted up to ${rupees(r.pfCap)}` : ''} note={planned('pf')} />} />
          <RuleForm kind="esi" trigger={<Tile name="ESI" big={r.esiRate ? `${r.esiRate}%` : 'Off'} text={r.esiRate ? `for people earning up to ${rupees(r.esiLimit)}` : ''} note={planned('esi')} />} />
          <RuleForm kind="pt" trigger={<Tile name="Professional tax" big={r.professionalTax ? rupees(r.professionalTax) : 'Off'} text={r.professionalTax ? `a month, ${branches[0]!.state}${r.februaryTax ? `. ${rupees(r.februaryTax)} in February` : ''}` : ''} note={planned('pt')} />} />
        </div>
        {(r.professionalTax > 0 || !!plannedRules.pt) && <NoTax />}
      </Card>
      <div className="setpair">
        <HalfDayRule />
        <Preview />
      </div>
    </>
  )
}

/** Every state lets some people off. The app doesn't know who, so HR picks them. */
function NoTax() {
  const s = useStore()
  const [who, setWho] = useState('')
  const m = useMistake()
  const free = s.people.filter((p) => p.noTax && !hasLeft(p))
  const others = s.people.filter((p) => !p.noTax && !hasLeft(p))
  return (
    <div style={{ marginTop: 24 }}>
      <div className="cardhead" style={{ padding: 0 }}>
        <div><b>People who pay no professional tax</b><p className="soft small">In Maharashtra, for example, women earning up to ₹25,000 a month pay none.</p></div>
        <span className="right">
          <Pop title="Who pays no professional tax?" trigger={<Button icon={Plus}>Add a person</Button>} onOpen={(o) => { if (o) { setWho(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => { if (!who) return m.fail('who', 'Choose a person.'); close(); setNoTax(who, true); say('Saved') }}>
                <Select label="Person" name="who" value={who} onChange={setWho} placeholder="Choose a person" options={others.map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </div>
      {free.length > 0 && <div className="picks" style={{ marginTop: 12 }}>{free.map((p) => <button key={p.id} className="pick press" aria-label={`${p.name} pays professional tax again`} onClick={() => { setNoTax(p.id, false); say(`${p.name} pays professional tax`) }}>{p.name}<Icon of={X} /></button>)}</div>}
      {s.locked && <p className="small soft" style={{ marginTop: 12 }}>{PERIOD.name} is locked, so changes start with {PERIOD.next}.</p>}
    </div>
  )
}

function Structure() {
  const s = useStore()
  const t = s.structure
  const { pay } = exampleOf(s)
  const parts = [{ name: 'Basic', percent: t.basic, colour: '#fff' }, { name: 'HRA', percent: t.hra, colour: '#ffffffa6' }, { name: 'Special allowance', percent: 100 - t.basic - t.hra, colour: '#ffffff66' }]
  return (
    <div className="setpair top">
      <Card className="deep pad paysplit">
        <div className="cardhead"><Chip icon={PieChart} tone="glass" /><h3>How pay is split</h3><span className="right"><StructureForm /></span></div>
        <div className="split" aria-hidden>{parts.map((p) => p.percent > 0 && <i key={p.name} style={{ flexGrow: p.percent, background: p.colour }} />)}</div>
        <div className="splitrows">{parts.map((p) => <div className="kv" key={p.name}><span><i style={{ background: p.colour }} />{p.name}, {p.percent}%</span><span>{rupees((pay * p.percent) / 100)}</span></div>)}</div>
        <Pair name="Monthly pay in this example" total>{rupees(pay)}</Pair>
      </Card>
      <Preview />
    </div>
  )
}

/** One setting as a big figure. Click it to change it. */
const Tile = ({ name, big, text, note, icon, ...rest }: { name: string; big: string; text: string; note?: string; icon?: LucideIcon } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => (
  <button className="settile press" {...rest}>
    {icon && <Chip icon={icon} tone="blue" />}
    <span className="soft">{name}</span><span className="key">{big}</span>{text && <span className="soft small">{text}</span>}{note && <Tag tone="blue">{note}</Tag>}
  </button>
)

/** The rule changes in place, with a worked example that follows every tap. */
function HalfDayRule() {
  const { rules: r, locked } = useStore()
  const put = (c: Partial<typeof r>) => update((s) => void Object.assign(s.rules, c))
  const over = Math.max(0, 5 - r.freeHalfDays)
  const lost = r.halfDayFrom === 'leave' ? 0 : over * r.halfDayCost
  return (
    <Card className="pad">
      <CardHead icon={Clock3} title="Half-days" />
      <div className="line"><span>Free each month</span>
        <span className="stepper"><Button icon={Minus} aria-label="Fewer" disabled={!r.freeHalfDays} onClick={() => put({ freeHalfDays: r.freeHalfDays - 1 })} /><b aria-live="polite">{r.freeHalfDays}</b><Button icon={Plus} aria-label="More" disabled={r.freeHalfDays >= 10} onClick={() => put({ freeHalfDays: r.freeHalfDays + 1 })} /></span>
      </div>
      <div className="two">
        <Select label="After that, take from" name="from" value={r.halfDayFrom} onChange={(v) => put({ halfDayFrom: v as 'pay' | 'leave' })} options={[{ value: 'pay', name: 'Pay' }, { value: 'leave', name: 'Earned leave' }]} />
        <Reveal open={r.halfDayFrom === 'pay'}><Select label="Each one costs" name="cost" value={String(r.halfDayCost)} onChange={(v) => put({ halfDayCost: Number(v) })} options={[{ value: '0.5', name: 'Half a day' }, { value: '0.25', name: 'A quarter' }]} /></Reveal>
      </div>
      <div style={{ background: 'var(--fill-soft)', borderRadius: 20, padding: 16, marginTop: 24 }}>
        <p className="small soft" style={{ marginBottom: 12 }}>Someone on {rupees(EXAMPLE)} takes 5 half-days in a 30-day month</p>
        <div className="halfdots" aria-hidden>{[1, 2, 3, 4, 5].map((n) => <div key={n} className={n <= r.freeHalfDays ? 'free' : ''}><b>{n}</b>{n <= r.freeHalfDays ? 'Free' : r.halfDayFrom === 'leave' ? 'Leave' : r.halfDayCost === 0.5 ? '−½' : '−¼'}</div>)}</div>
        <p style={{ marginTop: 16 }}><b className="num" style={{ fontSize: 22 }}>{rupees((EXAMPLE * (30 - lost)) / 30)}</b> <span className="soft">{over === 0 ? 'nothing is cut' : r.halfDayFrom === 'leave' ? `${days(over / 2)} of leave used` : `${days(lost)} cut`}</span></p>
      </div>
      {locked && <p className="small soft" style={{ marginTop: 12 }}>{PERIOD.name} is locked, so this starts with {PERIOD.next}.</p>}
    </Card>
  )
}

function StructureForm() {
  const t = useStore((s) => s.structure)
  const [f, set] = useState({ basic: '', hra: '' })
  const m = useMistake()
  return (
    <Pop title="Salary structure" text="The rest is special allowance. PF always counts at least half of pay." trigger={<Button className="onblue">Change</Button>} onOpen={(o) => { if (o) { set({ basic: String(t.basic), hra: String(t.hra) }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const basic = Number(f.basic), hra = Number(f.hra)
          if (!(basic > 0 && basic <= 100)) return m.fail('basic', 'Enter a number from 1 to 100.')
          if (!(hra >= 0 && basic + hra <= 100)) return m.fail('hra', 'Basic and HRA together can’t pass 100%.')
          close(); update((s) => void (s.structure = { basic, hra })); say('Saved')
        }}>
          <div className="two"><Field label="Basic, %" name="basic" value={f.basic} onChange={(basic) => set({ ...f, basic })} inputMode="numeric" mistake={m.mistake} /><Field label="HRA, %" name="hra" value={f.hra} onChange={(hra) => set({ ...f, hra })} inputMode="numeric" mistake={m.mistake} /></div>
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function RuleForm({ kind, trigger }: { kind: RuleKind; trigger: React.ReactNode }) {
  const r = useStore((s) => s.rules)
  const [f, set] = useState({ rate: '', limit: '', from: shiftMonth(PERIOD.key, 1) + '-01' })
  const m = useMistake()
  const rate = { pf: r.pfRate, esi: r.esiRate, pt: r.professionalTax }[kind]
  const limit = { pf: r.pfCap, esi: r.esiLimit, pt: r.februaryTax ?? 0 }[kind]
  return (
    <Pop title={{ pf: 'PF', esi: 'ESI', pt: 'Professional tax' }[kind]} text="Earlier months keep the old rule. Enter 0 to turn it off." trigger={trigger} onOpen={(o) => { if (o) { set({ rate: String(rate), limit: limit ? limit.toLocaleString('en-IN') : '', from: shiftMonth(PERIOD.key, 1) + '-01' }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const n = Number(f.rate.replace(/[₹,%\s]/g, '')), l = parseMoney(f.limit)
          if (!f.rate.trim() || !(n >= 0) || (kind !== 'pt' && n > 100)) return m.fail('rate', 'Enter a number, or 0 to turn it off.')
          if (kind !== 'pt' && !l) return m.fail('limit', 'Enter an amount, such as 25,000.')
          if (kind === 'pt' && f.limit.trim() && !l) return m.fail('limit', 'Enter an amount, or leave it empty.')
          close(); saveRule(kind, n, n ? l : 0, f.from); say('Saved')
        }}>
          <Field label={kind === 'pt' ? 'Amount each month' : 'Employee’s share, %'} name="rate" value={f.rate} onChange={(v) => set({ ...f, rate: v })} inputMode="decimal" mistake={m.mistake} />
          <Field label={{ pf: 'Counted up to', esi: 'For pay up to', pt: 'In February, if it is different' }[kind]} placeholder={kind === 'pt' ? 'The same' : undefined} name="limit" value={f.limit} onChange={(v) => set({ ...f, limit: v })} inputMode="decimal" mistake={m.mistake} />
          <DateField label="Start date" name="from" value={f.from} onChange={(from) => set({ ...f, from })} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function LeaveTypes() {
  const types = useStore((s) => s.leaveTypes)
  const icon = (t: LeaveType) => (/sick/i.test(t.name) ? Stethoscope : /earned/i.test(t.name) ? Umbrella : Palmtree)
  return (
    <Card className="pad">
      <CardHead icon={Palmtree} title="Leave types"><span className="right"><TypeForm trigger={<Button kind="dark" icon={Plus}>Add type</Button>} /></span></CardHead>
      <div className="settiles">
        {types.map((t) => <TypeForm key={t.key} type={t} trigger={<Tile icon={icon(t)} name={t.name} big={String(t.days)} text="days a year" />} />)}
      </div>
      <p className="soft" style={{ marginTop: 20 }}>Unpaid leave is always there too. It is used when a balance runs out.</p>
    </Card>
  )
}

function TypeForm({ type, trigger }: { type?: LeaveType; trigger: React.ReactNode }) {
  const types = useStore((s) => s.leaveTypes)
  const [f, set] = useState({ name: '', days: '' })
  const m = useMistake()
  return (
    <Pop title={type ? 'Leave type' : 'Add a leave type'} trigger={trigger} onOpen={(o) => { if (o) { set({ name: type?.name ?? '', days: type ? String(type.days) : '' }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const name = f.name.trim(), n = Number(f.days)
          if (!name) return m.fail('name', 'Enter a name.')
          if (types.some((t) => t.key !== type?.key && t.name.toLowerCase() === name.toLowerCase())) return m.fail('name', 'That one is already there.')
          if (!Number.isInteger(n) || n < 1 || n > 365) return m.fail('days', 'Enter days from 1 to 365.')
          close()
          update((s) => { const t = s.leaveTypes.find((x) => x.key === type?.key); if (t) Object.assign(t, { name, days: n }); else s.leaveTypes.push({ key: 'T' + s.nextId++, name, days: n }) })
          say('Saved')
        }}>
          <Field label="Name" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Maternity leave" mistake={m.mistake} />
          <Field label="Days a year" name="days" value={f.days} onChange={(d) => set({ ...f, days: d })} inputMode="numeric" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function Access() {
  const s = useStore()
  const [who, setWho] = useState('')
  const m = useMistake()
  // Someone needs a login before they can get access.
  const others = REAL ? s.people.filter((p) => s.logins.some((l) => l.person === p.id && l.role !== 'hr')) : onPayroll(s).filter((p) => !s.access.some((a) => a.name === p.name))
  return (
    <>
    <Card>
      <CardHead icon={ShieldCheck} title="Full HR access">
        <span className="right">
          <Pop title="Give full HR access" text="They will see everyone’s pay and personal details." trigger={<Button kind="dark" icon={Plus}>Add person</Button>} onOpen={(o) => { if (o) { setWho(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => { const p = others.find((x) => x.id === who); if (!p) return m.fail('who', 'Choose a person.'); close(); if (REAL) return void setHr(s.logins.find((l) => l.person === p.id)!.user, true).then((wrong) => say(wrong || 'Access given')); update((d) => void d.access.push({ name: p.name, role: p.role })); say('Access given') }}>
                <Select label="Person" name="who" value={who} onChange={setWho} placeholder="Choose a person" options={others.map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="rows">
        {s.access.map((a, i) => (
          <div className="row" key={a.user ?? a.name} style={{ flexWrap: 'nowrap' }}><Avatar name={a.name} /><div className="grow"><b>{a.name}</b><p>{a.role}</p></div>
            {i === 0 ? <Tag>You</Tag> : s.access.length < 3 ? <Pop title="One more is needed first" text="Add someone else before removing this person, so your own leave can still be approved." trigger={<Button icon={Trash2}>Remove</Button>} />
              : <Button icon={Trash2} onClick={() => { if (REAL) return void setHr(a.user!, false).then((wrong) => say(wrong || 'Access removed')); update((d) => void d.access.splice(i, 1)); say('Access removed') }}>Remove</Button>}
          </div>
        ))}
      </div>
      <p className="small soft" style={{ padding: '4px 24px 20px' }}>Two people need full access, because nobody can approve their own leave.</p>
    </Card>
    <div className="setpair">
      <Can title="Full HR access can" list={['See everyone’s pay and personal details', 'Mark attendance and answer leave', 'Lock attendance and payroll', 'Change everything in Setup']} />
      <Can title="Everyone else can" list={['See only their own attendance and payslips', 'Ask for leave and see their balance', 'Change their own mobile and email', 'Take back a resignation before their last day']} />
    </div>
    </>
  )
}

const Can = ({ title, list }: { title: string; list: string[] }) => (
  <Card className="pad"><h3>{title}</h3><ul className="can">{list.map((x) => <li key={x}><Icon of={Check} />{x}</li>)}</ul></Card>
)
