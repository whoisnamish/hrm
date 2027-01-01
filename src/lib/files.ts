import { PERIOD, TODAY } from '@/data/seed'
import { managerOf, onPayroll, row, salary, standing, toPay, whoOf, type Standing, type State } from '@/store'
import type { DayStatus, PayResult, Person } from '@/types'
import { NO_UAN } from './checks'
import { dayOf, fullDate, lengthText, MONTHS, monthsBetween } from './dates'
import { groups, inWords, mobileText, normalise, rupees } from './format'
import { makePdf, wrap, type Page } from './pdf'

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
  { name: 'Incentive', of: (m) => m.incentive }, { name: 'Arrears', of: (m) => m.arrears },
  { name: 'Gross pay', of: (m) => m.wages },
  { name: 'PF', of: (m) => m.pf }, { name: 'ESI', of: (m) => m.esi }, { name: 'Professional tax', of: (m) => m.professionalTax }, { name: 'TDS', of: (m) => m.tds }, { name: 'Advance recovery', of: (m) => m.recovery }, { name: 'Overpaid earlier', of: (m) => m.overpaid ?? 0 },
  { name: 'Total deductions', of: (m) => m.deductions }, { name: 'Reimbursement', of: (m) => m.reimbursement }, { name: 'Net pay', of: (m) => m.net },
]
type Paid = [Person, PayResult][]
const everyone = (s: State): Paid => onPayroll(s).map((p) => [p, salary(s, p)])
export const salaryRows = (list: Paid) => [
  ['Employee ID', 'Name', 'Department', ...PAY_COLUMNS.map((c) => c.name)],
  ...list.map(([p, m]) => [p.id, p.name, (m.who ?? p).department, ...PAY_COLUMNS.map((c) => c.of(m))]),
]

const digits = (s: string) => s.replace(/\s/g, '')

/** A plain layout. Each bank has its own, so this gets matched to the company's bank later. */
export const bankFile = (s: State) =>
  csv([
    ['Employee ID', 'Name', 'Account number', 'IFSC code', 'Amount', 'Note'],
    ...toPay(s).map((p) => [p.id, p.name, digits(p.details.account), p.details.ifsc, salary(s, p).net, `Salary ${PERIOD.label}`]),
  ])

/** Both shares, because the company pays them together. */
export const pfEsiFile = (s: State, list: Paid = everyone(s)) =>
  csv([
    ['Employee ID', 'Name', 'UAN', 'Paid days', 'Pay earned', 'PF, employee share', 'PF, company share', 'ESI, employee share', 'ESI, company share'],
    ...list.map(([p, m]) => [p.id, p.name, uanText(p), m.paidDays, m.earned, m.pf, m.employer?.pf ?? m.pf, m.esi, m.employer?.esi ?? 0]),
  ])

// ---- Payslips. The one on screen and the PDF are made from the same lines.

export const payLines = (m: PayResult) => ({
  earnings: ([['Basic', m.basic, m.full?.basic], ['HRA', m.hra, m.full?.hra], ['Special allowance', m.special, m.full?.special], ['Incentive', m.incentive], ['Arrears', m.arrears]] as [string, number, number?][]).filter((l) => l[1] || l[2]),
  deductions: ([['Provident fund (PF)', m.pf], ['State insurance (ESI)', m.esi], ['Professional tax', m.professionalTax], ['Income tax (TDS)', m.tds], ['Advance recovery', m.recovery], ['Overpaid earlier', m.overpaid ?? 0]] as [string, number][]).filter((l) => l[1]),
})

export type Firm = { name: string; address: string; logo: string }
/** Who was paid, for which days, and where to. The label is the month's name, such as December 2026. */
export function slipFacts(p: Person, m: PayResult, label: string): [string, string][] {
  const now = whoOf(p), who = m.who ?? now
  const [name, year] = label.split(' ')
  const unpaid = m.daysInMonth - m.paidDays
  return [
    ['Employee ID', p.id], ['Pay period', MONTHS.includes(name!) ? `1 to ${m.daysInMonth} ${name} ${year}` : label],
    ['Designation', who.role], ['Days in the month', String(m.daysInMonth)],
    ['Department', who.department], ['Days paid', String(m.paidDays)],
    ['Date of joining', who.since && fullDate(who.since)], ['Days not paid', String(unpaid)],
    ['UAN', groups(who.uan || now.uan) || 'Not added yet'], ['Bank account', who.account || now.account ? `XXXX ${who.account || now.account}` : 'Not added yet'],
    ['PAN', who.pan || now.pan ? `XXXX ${who.pan || now.pan}` : 'Not added yet'], ['Monthly pay', rupees(m.raise ? m.raise.to : m.monthly)],
  ]
}
/** What a reader of the payslip can't work out from the lines alone. */
export function slipNotes(m: PayResult): string[] {
  return [
    m.raise && `Monthly pay changed from ${rupees(m.monthly)} to ${rupees(m.raise.to)} on day ${m.raise.fromDay}, so this month is split.`,
    m.employer && m.employer.pf + m.employer.esi > 0 && `On top of this salary the company pays ${[m.employer.pf && `${rupees(m.employer.pf)} to PF`, m.employer.esi && `${rupees(m.employer.esi)} to ESI`].filter(Boolean).join(' and ')}.`,
  ].filter((x): x is string => !!x)
}
export const DRAFT = 'Draft. Payroll isn’t locked, so amounts can still change.'

function slipPage(company: Firm, month: string, p: Person, m: PayResult, draft: boolean): Page {
  const out: Page = []
  const put = (text: string, x: number, y: number, more: { size?: number; bold?: boolean; right?: boolean; soft?: boolean } = {}) => out.push({ text, x, y, size: 10, ...more })
  const left = company.logo ? 108 : 56
  if (company.logo) out.push({ image: company.logo, x: 56, y: 750, side: 40 })
  put(company.name, left, 774, { size: 16, bold: true })
  put(draft ? 'Draft payslip' : 'Payslip', 539, 774, { size: 14, bold: true, right: true })
  put(month, 539, 757, { right: true, soft: true })
  const address = company.address ? wrap(company.address, 330 - (left - 56), 10) : []
  address.forEach((l, i) => put(l, left, 757 - i * 14, { soft: true }))
  let y = Math.min(732, 757 - address.length * 14)
  out.push({ rule: y })
  y -= 26
  put((m.who ?? p).name, 56, y, { size: 14, bold: true })
  y -= 24
  let tall = 1
  slipFacts(p, m, month).forEach(([name, value], i) => {
    const x = i % 2 ? 312 : 56
    // A long value goes on a second line instead of into the next column.
    const lines = wrap(value, 138, 10)
    put(name, x, y, { soft: true })
    lines.forEach((l, n) => put(l, x + 92, y - n * 12))
    tall = Math.max(tall, lines.length)
    if (i % 2) { y -= 6 + tall * 12; tall = 1 }
  })
  y -= 10
  // Earnings on the left, deductions on the right
  const { earnings, deductions } = payLines(m)
  out.push({ box: y - 7, x: 56, width: 483, height: 22 })
  put('Earnings', 64, y, { bold: true }); put('Full month', 226, y, { right: true, soft: true }); put('Earned', 296, y, { right: true, soft: true })
  put('Deductions', 320, y, { bold: true }); put('Amount', 531, y, { right: true, soft: true })
  const top = y - 24
  earnings.forEach(([name, v, full], i) => { put(name, 64, top - i * 19); if (full !== undefined) put(rupees(full), 226, top - i * 19, { right: true, soft: true }); put(rupees(v), 296, top - i * 19, { right: true }) })
  deductions.forEach(([name, v], i) => { put(name, 320, top - i * 19); put(rupees(v), 531, top - i * 19, { right: true }) })
  if (!deductions.length) put('None', 320, top, { soft: true })
  y = top - Math.max(earnings.length, deductions.length, 1) * 19
  out.push({ rule: y + 8 })
  y -= 8
  put('Gross pay', 64, y, { bold: true }); if (m.full) put(rupees(m.full.total), 226, y, { right: true, soft: true }); put(rupees(m.wages), 296, y, { right: true, bold: true })
  put('Total deductions', 320, y, { bold: true }); put(rupees(m.deductions), 531, y, { right: true, bold: true })
  y -= 24
  if (m.reimbursement) { put('Reimbursement, added to net pay', 64, y); put(rupees(m.reimbursement), 531, y, { right: true }); y -= 24 }
  const words = wrap(inWords(m.net), 467, 10)
  const height = 42 + words.length * 14
  out.push({ box: y - height + 14, x: 56, width: 483, height })
  put('Net pay', 64, y - 10, { size: 14, bold: true }); put(rupees(m.net), 531, y - 10, { size: 14, bold: true, right: true })
  words.forEach((l, i) => put(l, 64, y - 30 - i * 14, { soft: true }))
  y -= height + 8
  for (const n of [...slipNotes(m), draft ? DRAFT : 'Made by computer, so it needs no signature.']) for (const l of [...wrap(n, 483, 9)]) { put(l, 56, y, { size: 9, soft: true }); y -= 13 }
  return out
}
export const payslips = (company: Firm, month: string, list: Paid, draft = false) => makePdf(list.map(([p, m]) => slipPage(company, month, p, m, draft)))
/** Registered office, or the first branch when nobody has added one. A payslip needs an address. */
export const firmOf = (s: State): Firm => ({ ...s.company, address: s.company.address || (s.branches[0] ? `${s.branches[0].city}, ${s.branches[0].state}` : '') })
export const savePayslip = (s: State, month: string, p: Person, m: PayResult, draft = false) => save(fileName(draft ? 'draft payslip' : 'payslip', p.name, month) + '.pdf', payslips(firmOf(s), month, [[p, m]], draft), 'application/pdf')

export const fileName = (...parts: string[]) => parts.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-')
