import type { DayStatus, Extra, ExtraType, PayResult, PayRules, SalaryStructure } from '@/types'

/**
 * Works out one person's salary for one month.
 *
 * Nothing here knows about screens, storage or the sample company, so it can move to the server as it is.
 * The legal rates are inputs (PayRules). An accountant still has to confirm them before real use.
 */
export interface PayInput {
  monthly: number
  raise?: { to: number; fromDay: number }
  /** One entry per day of the month. */
  days: DayStatus[]
  extras: Pick<Extra, 'type' | 'amount'>[]
  rules: PayRules
  structure: SalaryStructure
  /** Earned leave left, used only when half-days are taken from leave. */
  earnedLeave: number
  /** ESI started in this half-year, so it goes on until the half-year ends, even above the limit. */
  esiStays?: boolean
  february?: boolean
  noTax?: boolean
}

/** The company's share of ESI, in percent. Its share of PF is the same as the employee's. An accountant still has to confirm both. */
export const EMPLOYER_ESI = 3.25

export function calculatePay({ monthly, raise, days, extras, rules, structure, earnedLeave, esiStays, february, noTax }: PayInput): PayResult {
  const daysInMonth = days.length
  const countOf = (s: DayStatus) => days.filter((d) => d === s).length
  const extra = (t: ExtraType) => extras.filter((e) => e.type === t).reduce((sum, e) => sum + e.amount, 0)

  const absent = countOf('A')
  const halfDays = countOf('HD')
  const notEmployed = countOf('X')
  const unpaidLeave = countOf('UL') + countOf('UH') / 2

  const chargedHalfDays = Math.max(0, halfDays - rules.freeHalfDays)
  // Leave only covers half-days when there is enough for all of them. Otherwise pay is cut.
  const fromLeave = rules.halfDayFrom === 'leave' && chargedHalfDays > 0 && earnedLeave >= chargedHalfDays / 2
  const leaveUsed = fromLeave ? chargedHalfDays / 2 : 0
  const unpaid = absent + unpaidLeave + notEmployed + (fromLeave ? 0 : chargedHalfDays * rules.halfDayCost)
  const paidDays = daysInMonth - unpaid

  // A raise inside the month splits it: old pay before the date, new pay from it.
  const gross = raise
    ? (monthly * (raise.fromDay - 1) + raise.to * (daysInMonth - raise.fromDay + 1)) / daysInMonth
    : monthly
  const earned = Math.round((gross * paidDays) / daysInMonth)

  // Special allowance takes the rest, so rounding can never lose a rupee.
  const split = (total: number) => {
    const basic = Math.round((total * structure.basic) / 100)
    const hra = Math.min(total - basic, Math.round((total * structure.hra) / 100))
    return { basic, hra, special: total - basic - hra, total }
  }
  const { basic, hra, special } = split(earned)

  const incentive = extra('Incentive')
  const arrears = extra('Arrears')
  const reimbursement = extra('Reimbursement')
  const tds = extra('TDS')
  const recovery = extra('Advance recovery')
  const overpaid = extra('Overpaid earlier')

  // PF counts at least half of pay as basic, even when the structure says less.
  const pfWage = (earned * Math.max(structure.basic, 50)) / 100
  const pf = Math.round((Math.min(pfWage, rules.pfCap) * rules.pfRate) / 100)
  // ESI is rounded up to the next rupee.
  const inEsi = rules.esiRate > 0 && (monthly <= rules.esiLimit || !!esiStays)
  const esi = inEsi ? roundUp((earned * rules.esiRate) / 100) : 0

  const wages = earned + incentive + arrears
  // Nobody pays it for a month without wages.
  const professionalTax = noTax || wages <= 0 ? 0 : (february && rules.februaryTax) || rules.professionalTax
  const deductions = pf + esi + professionalTax + tds + recovery + overpaid

  return {
    monthly, raise, daysInMonth, paidDays, halfDays, chargedHalfDays, leaveUsed, absent, unpaidLeave, notEmployed,
    earned, basic, hra, special, incentive, arrears, reimbursement, pf, esi, professionalTax, tds, recovery, overpaid, wages, deductions,
    full: split(Math.round(gross)),
    employer: { pf, esi: inEsi ? roundUp((earned * EMPLOYER_ESI) / 100) : 0 },
    net: wages + reimbursement - deductions,
    deductionShare: wages > 0 ? deductions / wages : 0,
  }
}

/** Up to the next whole rupee. Tiny errors of computer arithmetic are dropped first, so exactly 150 stays 150. */
const roundUp = (n: number) => Math.ceil(Number(n.toFixed(6)))

/** Final pay for someone who leaves. An advance takes what it can, as long as all deductions stay within half of wages. */
export function calculateFinalPay(input: PayInput, owed: number): PayResult {
  const before = calculatePay(input)
  const recovery = Math.max(0, Math.min(owed, Math.floor(before.wages / 2) - before.deductions))
  return recovery ? calculatePay({ ...input, extras: [...input.extras, { type: 'Advance recovery', amount: recovery }] }) : before
}
