import { Download } from 'lucide-react'
import type { ReactNode } from 'react'
import { PERIOD } from '@/data/seed'
import { DRAFT, firmOf, payLines, savedText, savePayslip, slipFacts, slipNotes, type Firm } from '@/lib/files'
import { inWords, rupees } from '@/lib/format'
import { useStore } from '@/store'
import type { PayResult, Person } from '@/types'
import { Button, Drawer, Mark, Pair, say } from './kit'

/** A payslip on screen. It shows the same lines as the PDF. */
export function Slip({ firm, month, name, facts, pay, draft }: { firm: Firm; month: string; name: string; facts: [string, string][]; pay: PayResult; draft?: boolean }) {
  const { earnings, deductions } = payLines(pay)
  return (
    <div className="slippage">
      <div className="slipfirm"><Mark name={firm.name} logo={firm.logo} /><div><b>{firm.name || 'Company name'}</b><p className="soft small">{firm.address}</p></div></div>
      <div className="slipwho"><h3>{draft ? 'Draft payslip' : 'Payslip'}, {month}</h3><p className="soft">{name}</p></div>
      {facts.length > 0 && <dl className="slipfacts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="sliptable">
        <table>
          <thead><tr><th scope="col">Earnings</th><th scope="col">Full month</th><th scope="col">Earned</th></tr></thead>
          <tbody>{earnings.map(([n, v, full]) => <tr key={n}><th scope="row">{n}</th><td className="soft">{full === undefined ? '' : rupees(full)}</td><td>{rupees(v)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Gross pay</th><td>{pay.full ? rupees(pay.full.total) : ''}</td><td>{rupees(pay.wages)}</td></tr></tfoot>
        </table>
        <table>
          <thead><tr><th scope="col">Deductions</th><th scope="col">Amount</th></tr></thead>
          <tbody>{deductions.map(([n, v]) => <tr key={n}><th scope="row">{n}</th><td>{rupees(v)}</td></tr>)}{!deductions.length && <tr><th scope="row">None</th><td /></tr>}</tbody>
          <tfoot><tr><th scope="row">Total deductions</th><td>{rupees(pay.deductions)}</td></tr></tfoot>
        </table>
        {pay.reimbursement > 0 && <Pair name="Reimbursement, added to net pay">{rupees(pay.reimbursement)}</Pair>}
      </div>
      <div className="slipnet"><span>Net pay</span><b className="num">{rupees(pay.net)}</b><p className="soft small">{inWords(pay.net)}</p></div>
    </div>
  )
}

/** One person's payslip, and how its days were counted. */
export function Working({ trigger, person: p, pay, month = PERIOD.label, draft, download }: { trigger: ReactNode; person: Person; pay: PayResult; month?: string; /** Payroll isn't locked yet. */ draft?: boolean; download?: boolean }) {
  const s = useStore()
  const who = pay.who ?? p
  const days: [string, string][] = []
  if (pay.halfDays) days.push(['Half-days', `${pay.halfDays}, ${pay.chargedHalfDays} charged`])
  if (pay.leaveUsed) days.push(['Earned leave used for half-days', String(pay.leaveUsed)])
  if (pay.absent) days.push(['Absent', String(pay.absent)])
  if (pay.unpaidLeave) days.push(['Unpaid leave', String(pay.unpaidLeave)])
  if (pay.notEmployed) days.push(['Before joining or after leaving', String(pay.notEmployed)])
  const notes = [...slipNotes(pay), ...(draft ? [DRAFT] : [])]
  return (
    <Drawer trigger={trigger} title={who.name} text={`${p.id}, ${who.role}`} face={who.name}>
      <Slip firm={firmOf(s)} month={month} name={who.name} facts={slipFacts(p, pay, month)} pay={pay} draft={draft} />
      {download && <Button wide kind="dark" icon={Download} style={{ marginTop: 16 }} onClick={() => { savePayslip(s, month, p, pay, draft); say(savedText(draft ? 'Draft payslip' : 'Payslip')) }}>{draft ? 'Download draft' : 'Download'}</Button>}
      {days.length > 0 && <><h3>How the days were counted</h3>{days.map(([n, v]) => <Pair key={n} name={n}>{v}</Pair>)}</>}
      {notes.map((n) => <p className="soft small" key={n} style={{ marginTop: 12 }}>{n}</p>)}
    </Drawer>
  )
}
