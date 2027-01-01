import { PERIOD, TODAY } from '@/data/seed'
import { isHeld, managerOf, onPayroll, row, salary, standing, type Standing, type State } from '@/store'
import type { DayStatus, PayResult, Person } from '@/types'
import { NO_UAN } from './checks'
import { dayOf, lengthText, monthsBetween } from './dates'
import { groups, mobileText, normalise, rupees } from './format'
import { makePdf, type Page } from './pdf'

/** Embedded previews block downloads. Say so, instead of claiming a file was saved. */
const framed = typeof window !== 'undefined' && window.self !== window.top
export const savedText = (what: string) => (framed ? `${what} is ready. This preview can’t save files.` : `${what} downloaded`)

export function save(name: string, text: string | Blob, type: string) {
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

/** A CSV that Excel opens with every name intact. The mark at the start tells it the text is UTF-8. */
export const saveCsv = (name: string, rows: (string | number)[][]) => save(name + '.csv', '\ufeff' + csv(rows), 'text/csv')

const last4 = (s: string) => (s ? 'XXXX ' + normalise(s).slice(-4) : '')
export const uanText = (p: Person) => (p.details.uan === NO_UAN ? '' : groups(p.details.uan))

export const STANDING: Record<Standing['state'], string> = { later: 'Not started', probation: 'On probation', due: 'Confirmation due', confirmed: 'Confirmed', left: 'Not confirmed' }

export const peopleRows = (s: State, list: Person[]) => [
  ['Employee ID', 'Name', 'Designation', 'Department', 'Branch', 'Reports to', 'Joining date', 'Tenure', 'Confirmation', 'Confirmed on', 'Last day', 'Date of birth', 'Mobile', 'Email', 'PAN', 'Aadhaar', 'UAN', 'Bank account', 'IFSC code', 'Education', 'Previous work'],
  ...list.map((p) => [
    p.id, p.name, p.role, p.department, p.branch, managerOf(s, p)?.name ?? '', p.since, p.since > TODAY ? '' : lengthText(monthsBetween(p.since, p.lastDay && p.lastDay < TODAY ? p.lastDay : TODAY)),
    STANDING[standing(s, p).state], standing(s, p).state === 'confirmed' ? standing(s, p).date : '', p.lastDay ?? '',
    p.details.dob, mobileText(p.details.mobile), p.details.email, last4(p.details.pan), last4(p.details.aadhaar), uanText(p), last4(p.details.account), p.details.ifsc,
    p.education.map((e) => `${e.course}, ${e.place}, ${e.year}`).join('; '), p.work.map((w) => `${w.role} at ${w.company}, ${w.from} to ${w.to}`).join('; '),
  ]),
]

/** On duty counts as present. */
export const TOTALS: { key: DayStatus; name: string; count: (days: DayStatus[]) => number }[] = [
  { key: 'P', name: 'Present', count: (d) => d.filter((x) => x === 'P' || x === 'OD').length },
  { key: 'HD', name: 'Half-day', count: (d) => d.filter((x) => x === 'HD').length },
  { key: 'L', name: 'Leave', count: (d) => d.filter((x) => x === 'L' || x === 'UL' || x === 'UH').length },
  { key: 'A', name: 'Absent', count: (d) => d.filter((x) => x === 'A').length },
  { key: 'WH', name: 'Work from home', count: (d) => d.filter((x) => x === 'WH').length },
]
export const attendanceRows = (s: State, list: Person[], dates: string[]) => [
  ['Employee ID', 'Name', ...dates.map((d) => String(dayOf(d))), ...TOTALS.map((t) => t.name)],
  ...list.map((p) => { const r = row(s, p, dates); return [p.id, p.name, ...r.map((d) => (d === 'Q' || d === 'X' ? '' : d)), ...TOTALS.map((t) => t.count(r))] }),
]

/** Every part of every salary. The same columns are on screen and in the CSV. */
export const PAY_COLUMNS: { name: string; of: (m: PayResult) => number; money?: false }[] = [
  { name: 'Paid days', of: (m) => m.paidDays, money: false },
  { name: 'Basic', of: (m) => m.basic }, { name: 'HRA', of: (m) => m.hra }, { name: 'Special allowance', of: (m) => m.special },
  { name: 'Incentive', of: (m) => m.incentive }, { name: 'Arrears', of: (m) => m.arrears }, { name: 'Reimbursement', of: (m) => m.reimbursement },
  { name: 'Total earned', of: (m) => m.wages + m.reimbursement },
  { name: 'PF', of: (m) => m.pf }, { name: 'ESI', of: (m) => m.esi }, { name: 'Professional tax', of: (m) => m.professionalTax }, { name: 'TDS', of: (m) => m.tds }, { name: 'Advance recovery', of: (m) => m.recovery },
  { name: 'Total taken off', of: (m) => m.deductions }, { name: 'Net pay', of: (m) => m.net },
]
export const salaryRows = (s: State) => [
  ['Employee ID', 'Name', 'Department', ...PAY_COLUMNS.map((c) => c.name)],
  ...onPayroll(s).map((p) => { const m = salary(s, p); return [p.id, p.name, p.department, ...PAY_COLUMNS.map((c) => c.of(m))] }),
]

const digits = (s: string) => s.replace(/\s/g, '')

/** A plain layout. Each bank has its own, so this gets matched to the company's bank later. */
export const bankFile = (s: State) =>
  csv([
    ['Employee ID', 'Name', 'Account number', 'IFSC code', 'Amount', 'Note'],
    ...onPayroll(s).filter((p) => !isHeld(s, p)).map((p) => [p.id, p.name, digits(p.details.account), p.details.ifsc, salary(s, p).net, `Salary ${PERIOD.label}`]),
  ])

export const pfEsiFile = (s: State) =>
  csv([
    ['Employee ID', 'Name', 'UAN', 'Paid days', 'Pay earned', 'PF, employee share', 'ESI, employee share'],
    ...onPayroll(s).map((p) => { const m = salary(s, p); return [p.id, p.name, uanText(p), m.paidDays, m.earned, m.pf, m.esi] }),
  ])

export const payLines = (m: PayResult) => ({
  earnings: ([['Basic', m.basic], ['HRA', m.hra], ['Special allowance', m.special], ['Incentive', m.incentive], ['Arrears', m.arrears], ['Reimbursement', m.reimbursement]] as [string, number][]).filter((l) => l[1]),
  deductions: ([['PF', m.pf], ['ESI', m.esi], ['Professional tax', m.professionalTax], ['TDS', m.tds], ['Advance recovery', m.recovery]] as [string, number][]).filter((l) => l[1]),
})

type Firm = { name: string; address: string; logo: string }
function slipPage(company: Firm, month: string, p: Person, m: PayResult): Page {
  const left = company.logo ? 108 : 56
  const out: Page = [
    ...(company.logo ? [{ image: company.logo, x: 56, y: 744, side: 40 }] : []),
    { text: company.name, x: left, y: 770, size: 18, bold: true }, { text: company.address, x: left, y: 748 }, { text: `Payslip, ${month}`, x: 539, y: 770, size: 12, right: true }, { rule: 728 },
    { text: p.name, x: 56, y: 700, size: 14, bold: true }, { text: `${p.id}, ${p.role}, ${p.department}`, x: 56, y: 682 },
    { text: `${m.paidDays} of ${m.daysInMonth} days paid${uanText(p) ? `. UAN ${uanText(p)}` : ''}`, x: 56, y: 664 }, { rule: 644 },
  ]
  let y = 618
  const block = (title: string, lines: [string, number][]) => {
    out.push({ text: title, x: 56, y, bold: true, size: 12 })
    y -= 24
    for (const [name, v] of lines) { out.push({ text: name, x: 56, y }, { text: rupees(v), x: 539, y, right: true }); y -= 20 }
    y -= 12
  }
  const l = payLines(m)
  block('Earnings', [...l.earnings, ['Total earned', m.wages + m.reimbursement]])
  block('Deductions', [...l.deductions, ['Total taken off', m.deductions]])
  out.push({ rule: y + 8 }, { text: 'Net pay', x: 56, y: y - 16, size: 14, bold: true }, { text: rupees(m.net), x: 539, y: y - 16, size: 14, bold: true, right: true })
  return out
}
export const payslips = (company: Firm, month: string, list: [Person, PayResult][]) => makePdf(list.map(([p, m]) => slipPage(company, month, p, m)))

export const fileName = (...parts: string[]) => parts.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-')
