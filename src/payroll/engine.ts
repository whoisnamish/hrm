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
}

export function calculatePay({ monthly, raise, days, extras, rules, structure, earnedLeave }: PayInput): PayResult {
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
  const basic = Math.round((earned * structure.basic) / 100)
  const hra = Math.min(earned - basic, Math.round((earned * structure.hra) / 100))
  const special = earned - basic - hra

  const incentive = extra('Incentive')
  const arrears = extra('Arrears')
  const reimbursement = extra('Reimbursement')
  const tds = extra('TDS')
  const recovery = extra('Advance recovery')

  // PF counts at least half of pay as basic, even when the structure says less.
  const pfWage = (earned * Math.max(structure.basic, 50)) / 100
  const pf = Math.round((Math.min(pfWage, rules.pfCap) * rules.pfRate) / 100)
  // ESI is rounded up to the next rupee.
  const esi = monthly <= rules.esiLimit ? Math.ceil((earned * rules.esiRate) / 100) : 0
  const professionalTax = rules.professionalTax

  const wages = earned + incentive + arrears
  const deductions = pf + esi + professionalTax + tds + recovery

  return {
    monthly, raise, daysInMonth, paidDays, halfDays, chargedHalfDays, leaveUsed, absent, unpaidLeave, notEmployed,
    earned, basic, hra, special, incentive, arrears, reimbursement, pf, esi, professionalTax, tds, recovery, wages, deductions,
    net: wages + reimbursement - deductions,
    deductionShare: wages > 0 ? deductions / wages : 0,
  }
}

/** Final pay for someone who leaves part-way through a month. At most half goes to an advance. */
export function calculateFinalPay(monthly: number, daysWorked: number, daysInMonth: number, owed: number) {
  const earned = Math.round((monthly / daysInMonth) * daysWorked)
  const recovered = Math.min(owed, Math.floor(earned / 2))
  return { earned, recovered, net: earned - recovered }
}
