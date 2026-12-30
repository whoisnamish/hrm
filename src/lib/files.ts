import { PERIOD } from '@/data/seed'
import { isHeld, onPayroll, salary, type State } from '@/store'
import type { PayResult, Person } from '@/types'
import { rupees } from './format'
import { makePdf, type Page } from './pdf'

/** Embedded previews block downloads. Say so, instead of claiming a file was saved. */
const framed = typeof window !== 'undefined' && window.self !== window.top
export const savedText = (what: string) => (framed ? `${what} is ready. This preview can’t save files.` : `${what} downloaded`)

export function save(name: string, text: string, type: string) {
  if (framed) return
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Quotes a value, and stops spreadsheets from reading typed text as a formula. */
const cell = (v: string | number) => {
  const s = typeof v === 'string' && /^[=+\-@\t]/.test(v) ? "'" + v : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const csv = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n')

const digits = (s: string) => s.replace(/\s/g, '')

/** A plain layout. Each bank has its own, so this gets matched to the company's bank later. */
export const bankFile = (s: State) =>
  csv([
    ['Employee ID', 'Name', 'Account number', 'IFSC code', 'Amount', 'Note'],
    ...onPayroll(s).filter((p) => !isHeld(s, p)).map((p) => [p.id, p.name, digits(p.details.account), p.details.ifsc, salary(s, p).net, `Salary ${PERIOD.label}`]),
  ])

export const pfEsiFile = (s: State) =>
  csv([
    ['Employee ID', 'Name', 'Paid days', 'Pay earned', 'PF, employee share', 'ESI, employee share'],
    ...onPayroll(s).map((p) => { const m = salary(s, p); return [p.id, p.name, m.paidDays, m.earned, m.pf, m.esi] }),
  ])

export const payLines = (m: PayResult) => ({
  earnings: ([['Pay for ' + m.paidDays + ' days', m.earned], ['Incentive', m.incentive], ['Arrears', m.arrears], ['Reimbursement', m.reimbursement]] as [string, number][]).filter((l) => l[1]),
  deductions: ([['PF', m.pf], ['ESI', m.esi], ['Professional tax', m.professionalTax], ['TDS', m.tds], ['Advance recovery', m.recovery]] as [string, number][]).filter((l) => l[1]),
})

function slipPage(company: string, month: string, p: Person, m: PayResult): Page {
  const out: Page = [
    { text: company, x: 56, y: 770, size: 18, bold: true }, { text: `Payslip, ${month}`, x: 56, y: 748, size: 12 }, { rule: 728 },
    { text: p.name, x: 56, y: 700, size: 14, bold: true }, { text: `${p.id}, ${p.role}`, x: 56, y: 682 },
    { text: `${m.paidDays} of ${m.daysInMonth} days paid`, x: 56, y: 664 }, { rule: 644 },
  ]
  let y = 618
  const block = (title: string, lines: [string, number][]) => {
    out.push({ text: title, x: 56, y, bold: true, size: 12 })
    y -= 24
    for (const [name, v] of lines) { out.push({ text: name, x: 56, y }, { text: rupees(v), x: 539, y, right: true }); y -= 20 }
    y -= 12
  }
  const l = payLines(m)
  block('Earnings', l.earnings)
  block('Deductions', l.deductions)
  out.push({ rule: y + 8 }, { text: 'Net pay', x: 56, y: y - 16, size: 14, bold: true }, { text: rupees(m.net), x: 539, y: y - 16, size: 14, bold: true, right: true })
  return out
}
export const payslips = (company: string, month: string, list: [Person, PayResult][]) => makePdf(list.map(([p, m]) => slipPage(company, month, p, m)))

export const fileName = (...parts: string[]) => parts.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-')
