import { Check, Download, FileText, Landmark, Lock, Pause, Play, Plus, Receipt, Search, ShieldCheck, Table2, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { REAL } from '@/clock'
import { startNextMonth } from '@/cloud'
import { PERIOD } from '@/data/seed'
import { dayMonth, monthName } from '@/lib/dates'
import { bankFile, csv, fileName, firmOf, payLines, payslips, pfEsiFile, salaryRows, save, saveCsv, savedText } from '@/lib/files'
import { count, parseMoney, rupees } from '@/lib/format'
import { go } from '@/router'
import { addPayment, allFiles, finalPay, findPerson, isHeld, joinsLater, lastSalary, markDownloaded, missingBank, onPayroll, paidOnLeaving, salary, toggleHold, toPay, useStore, type FileKind } from '@/store'
import type { PayResult, Person } from '@/types'
import { Working } from '@/ui/payslip'
import { Avatar, Button, Card, CardHead, Chip, Field, Form, Icon, PageHead, Pair, Pop, say, Select, Tag, useMistake } from '@/ui/kit'

const MONTH_END = `${PERIOD.key}-${PERIOD.days}`

export function Pay() {
  const s = useStore()
  const [find, setFind] = useState('')
  const [opening, setOpening] = useState(false)
  const people = onPayroll(s)
  if (!s.locked)
    return (
      <div className="stack">
        <PageHead title="Pay" text="The files appear here once payroll is locked." />
        <div className="cols">
          <Card className="iris drop"><div className="paper" aria-hidden><i /><i /><i><Icon of={Lock} /></i></div><h2>Not locked yet</h2><p className="soft">Once payroll is locked, the bank file, payslips and PF files are made for you. Until then, every salary has a draft payslip under Check.</p><Button kind="main" style={{ marginTop: 12 }} onClick={() => go('payroll', 'check')}>Go to Check</Button></Card>
          <Fixes />
        </div>
      </div>
    )
  const paid = toPay(s)
  const held = people.filter((p) => isHeld(s, p)).length
  const amount = paid.reduce((n, p) => n + salary(s, p).net, 0)
  const shown = people.filter((p) => p.name.toLowerCase().includes(find.trim().toLowerCase()))
  const name = (t: string) => fileName(t, PERIOD.label)
  return (
    <div className="stack">
      {allFiles(s) ? (
        <section className="card iris finish enter">
          <div className="tick"><Icon of={Check} /></div>
          <h1 tabIndex={-1}>{PERIOD.name} is done</h1>
          <p className="soft">{paid.length} people, {rupees(amount)}.{held > 0 && ` ${held} on hold.`} {REAL ? `Open ${PERIOD.next} when you’re ready.` : `Nothing left to do until ${PERIOD.next} closes.`}</p>
          {REAL && <Button kind="main" disabled={opening} style={{ marginTop: 16 }} onClick={async () => { setOpening(true); const wrong = await startNextMonth(); setOpening(false); if (wrong) say(wrong) }}>Open {PERIOD.next}</Button>}
        </section>
      ) : <PageHead title="Pay" text={`Payroll is locked. ${rupees(amount)} to ${paid.length} people, due by ${s.payDay} ${PERIOD.next}.`} />}
      <div className="thirds">
        <FileCard kind="bank" icon={Landmark} title="Bank file" text={`${count(paid.length, 'payment')}, ${rupees(amount)}`} main onSave={() => save(name('bank file') + '.csv', bankFile(s), 'text/csv')} />
        <FileCard kind="slips" icon={FileText} title="Payslips" text={`${people.length} pages in one PDF`} onSave={() => save(name('payslips') + '.pdf', payslips(firmOf(s), PERIOD.label, people.map((p) => [p, salary(s, p)])), 'application/pdf')} />
        <FileCard kind="pf" icon={ShieldCheck} title="PF and ESI file" text={`Due by 15 ${PERIOD.next}`} onSave={() => save(name('pf and esi') + '.csv', pfEsiFile(s), 'text/csv')} />
      </div>
      <div className="cols">
        <Card>
          <CardHead icon={Users} title="Everyone"><div className="search right" style={{ maxWidth: 220 }}><Icon of={Search} /><input className="input" aria-label="Find a person" placeholder="Find a person" value={find} onChange={(e) => setFind(e.target.value)} style={{ background: 'var(--fill-soft)' }} /></div></CardHead>
          <div className="rows">
            {shown.map((p) => <PayRow key={p.id} person={p} />)}
            {!shown.length && <p className="empty">Nobody by that name.</p>}
          </div>
        </Card>
        <Fixes />
      </div>
    </div>
  )
}

function FileCard({ kind, icon, title, text, main, onSave }: { kind: FileKind; icon: LucideIcon; title: string; text: string; main?: boolean; onSave: () => void }) {
  const done = useStore((s) => !!s.files[kind])
  return (
    <Card className="pad">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Chip icon={icon} tone={done ? 'green' : 'blue'} /><div><h3>{title}</h3><p className="small soft num">{text}</p></div></div>
      <Button wide kind={main && !done ? 'main' : 'plain'} icon={done ? Check : Download} style={{ marginTop: 20 }} onClick={() => { onSave(); markDownloaded(kind); say(savedText(title)) }}>{done ? 'Downloaded' : 'Download'}</Button>
    </Card>
  )
}

function PayRow({ person: p }: { person: Person }) {
  const s = useStore()
  const held = s.held.includes(p.id)
  const m = salary(s, p)
  const gone = paidOnLeaving(s, p)
  return (
    <div className="row">
      <Avatar name={p.name} />
      <div className="grow"><b>{p.name}</b><p className={isHeld(s, p) ? 'bad' : ''}>{gone ? 'Paid on its own, as final pay.' : missingBank(p) ? 'On hold. No bank account.' : held ? 'On hold. Left out of the bank file.' : p.role}</p></div>
      <div className="amount num" style={{ minWidth: 72 }}><b>{rupees(m.net)}</b></div>
      <div className="actions">
        {gone ? null : missingBank(p) ? <Button onClick={() => go('people', p.id, 'bank')}>Add bank details</Button> : <Button icon={held ? Play : Pause} onClick={() => { toggleHold(p.id); say(held ? `${p.name} released` : `${p.name} is on hold`) }}>{held ? 'Release' : 'Hold'}</Button>}
        <Working person={p} pay={m} download trigger={<Button aria-label={`${p.name}’s payslip`}>Payslip</Button>} />
      </div>
    </div>
  )
}

function Fixes() {
  const s = useStore()
  const leaving = s.people.filter((p) => p.lastDay && (s.locked ? p.lastDay > MONTH_END : p.lastDay >= PERIOD.key) && !joinsLater(p) && !s.otherPayments.some((o) => o.final && o.person === p.id))
  return (
    <Card>
      <CardHead icon={Receipt} title="Fix a payment" />
      <div className="rows">
        {s.otherPayments.map((o) => (
          <div className="row" key={o.id} style={{ flexWrap: 'wrap' }}><Avatar name={findPerson(s, o.person).name} /><div className="grow"><b>{findPerson(s, o.person).name}</b><p>{o.why}</p></div><b className="num">{rupees(o.amount)}</b>
            <div className="actions" style={{ width: '100%', justifyContent: 'flex-end' }}>
            {o.slip && o.month && <Working person={findPerson(s, o.person)} pay={o.slip} month={monthName(o.month)} download trigger={<Button>Payslip</Button>} />}
            {missingBank(findPerson(s, o.person)) ? <Button onClick={() => go('people', o.person, 'bank')}>Add bank details</Button> : <Button icon={Download} aria-label="Download its bank file" onClick={() => { const p = findPerson(s, o.person); save(fileName('payment', p.name) + '.csv', csv([['Name', 'Account number', 'IFSC code', 'Amount', 'Note'], [p.name, p.details.account.replace(/\s/g, ''), p.details.ifsc, o.amount, o.why]]), 'text/csv'); say(savedText('Bank file')) }} />}
            </div>
          </div>
        ))}
        {leaving.map((p) => <div className="row" key={p.id}><Avatar name={p.name} /><div className="grow"><b>{p.name}</b><p>Last day {dayMonth(p.lastDay!)}. Final wages are due within two working days.</p></div><FinalPay person={p} /></div>)}
      </div>
      <div style={{ padding: '4px 24px 24px' }}><Correction /></div>
    </Card>
  )
}

function FinalPay({ person: p }: { person: Person }) {
  const s = useStore()
  const day = p.lastDay!
  const { slip, left } = finalPay(s, p)
  return (
    <Pop title={`Pay ${p.name}`} text="Days nobody marked count as worked. Unused leave isn’t included, so add it as a correction if you pay it out." trigger={<Button>Pay a leaver</Button>}>
      {(close) => (
        <div style={{ marginTop: 12 }}>
          <Pair name={`Pay for ${slip.paidDays} days, up to ${dayMonth(day)}`}>{rupees(slip.wages)}</Pair>
          {payLines(slip).deductions.map(([name, v]) => <Pair key={name} name={name}>−{rupees(v)}</Pair>)}
          {slip.reimbursement > 0 && <Pair name="Reimbursement">{rupees(slip.reimbursement)}</Pair>}
          <Pair total name="Final pay">{rupees(slip.net)}</Pair>
          {left > 0 && <p className="bad small">{rupees(left)} of the advance is still owed. Deductions can take at most half of wages.</p>}
          <div className="formend"><Button kind="dark" onClick={() => { close(); addPayment({ person: p.id, amount: slip.net, why: `Final pay, last day ${dayMonth(day)}`, final: true, month: day.slice(0, 7), slip }); say('Final pay saved') }}>Save</Button></div>
        </div>
      )}
    </Pop>
  )
}

function Correction() {
  const s = useStore()
  const [f, set] = useState({ person: '', amount: '', why: '' })
  const m = useMistake()
  return (
    <Pop title="Pay a correction" text="Paid on its own, outside the locked month." trigger={<Button wide icon={Plus}>Pay a correction</Button>} onOpen={(o) => { if (o) { set({ person: '', amount: '', why: '' }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const n = parseMoney(f.amount)
          if (!f.person) return m.fail('person', 'Choose a person.')
          if (!n) return m.fail('amount', 'Enter an amount, such as 1,500.')
          if (!f.why.trim()) return m.fail('why', 'Say why, for the record.')
          close(); addPayment({ person: f.person, amount: n, why: 'Correction: ' + f.why.trim() }); say('Correction saved')
        }}>
          <Select label="Person" name="person" value={f.person} onChange={(person) => set({ ...f, person })} placeholder="Choose a person" options={onPayroll(s).filter((p) => !missingBank(p)).map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
          <Field label="Amount" name="amount" value={f.amount} onChange={(amount) => set({ ...f, amount })} inputMode="decimal" placeholder="1,500" mistake={m.mistake} />
          <Field label="Why" name="why" value={f.why} onChange={(why) => set({ ...f, why })} placeholder="Missed one day of pay" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

/** Earlier months can be read and downloaded, never changed. */
export function PastMonth({ label, paidOn, month }: { label: string; paidOn?: string; month?: string }) {
  const s = useStore()
  const name = label.split(' ')[0]!
  const list = month
    ? s.people.flatMap((p): [Person, PayResult][] => { const m = s.past[month]?.[p.id]; return m ? [[p, m]] : [] })
    : onPayroll(s).map((p) => [p, lastSalary(p, name === 'October' ? '2026-10' : undefined)] as const).filter((x): x is [Person, PayResult] => !!x[1] && x[0].since < (name === 'October' ? '2026-10' : '2026-11-30'))
  const net = list.reduce((n, [, m]) => n + m.net, 0)
  const files: [string, string, LucideIcon, () => void][] = [
    // The bank file was for sending the money once, so it isn't offered again.
    ['Salary breakup', `${list.length} people, ${rupees(net)}`, Table2, () => saveCsv(fileName('salaries', label), salaryRows(list))],
    ['Payslips', `${list.length} pages in one PDF`, FileText, () => save(fileName('payslips', label) + '.pdf', payslips(firmOf(s), label, list), 'application/pdf')],
    ['PF and ESI file', 'As filed', ShieldCheck, () => save(fileName('pf and esi', label) + '.csv', pfEsiFile(s, list), 'text/csv')],
  ]
  return (
    <div className="stack">
      <PageHead title={`${name} is done`} text={`${list.length} people${paidOn ? ` paid on ${paidOn}` : ''}. Locked, so nothing here can change.`}><Tag icon={Lock}>Locked</Tag></PageHead>
      <div className="thirds">
        {files.map(([title, text, icon, onSave]) => (
          <Card className="pad" key={title}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Chip icon={icon} /><div><h3>{title}</h3><p className="small soft num">{text}</p></div></div>
            <Button wide icon={Download} style={{ marginTop: 20 }} onClick={() => { onSave(); say(savedText(title)) }}>Download</Button>
          </Card>
        ))}
      </div>
    </div>
  )
}
