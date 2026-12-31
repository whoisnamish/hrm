import { describe, expect, it } from 'vitest'
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from '@/data/seed'
import type { DayStatus } from '@/types'
import { calculateFinalPay, calculatePay, type PayInput } from './engine'

const month = (marks: Partial<Record<DayStatus, number>> = {}, length = 31): DayStatus[] => {
  const out = Object.entries(marks).flatMap(([s, n]) => Array<DayStatus>(n!).fill(s as DayStatus))
  return [...out, ...Array<DayStatus>(length - out.length).fill('P')]
}
const pay = (over: Partial<PayInput>) =>
  calculatePay({ monthly: 30000, days: month(), extras: [], rules: DEFAULT_RULES, structure: DEFAULT_STRUCTURE, earnedLeave: 0, ...over })

describe('half-days', () => {
  it('costs nothing up to the free number', () => {
    expect(pay({ days: month({ HD: 3 }) }).earned).toBe(30000)
  })
  it('cuts half a day for each one after that', () => {
    const p = pay({ days: month({ HD: 5 }) })
    expect(p.paidDays).toBe(30)
    expect(p.earned).toBe(29032)
    expect(p.net).toBe(27090)
  })
  it('can cost a quarter of a day', () => {
    expect(pay({ days: month({ HD: 5 }), rules: { ...DEFAULT_RULES, halfDayCost: 0.25 } }).paidDays).toBe(30.5)
  })
  it('uses earned leave first when the company chooses that', () => {
    const p = pay({ days: month({ HD: 5 }), rules: { ...DEFAULT_RULES, halfDayFrom: 'leave' }, earnedLeave: 1 })
    expect(p.paidDays).toBe(31)
    expect(p.leaveUsed).toBe(1)
  })
  it('falls back to pay when there is not enough leave', () => {
    const p = pay({ days: month({ HD: 5 }), rules: { ...DEFAULT_RULES, halfDayFrom: 'leave' }, earnedLeave: 0.5 })
    expect(p.paidDays).toBe(30)
    expect(p.leaveUsed).toBe(0)
  })
})

describe('part months', () => {
  it('pays a joiner from the joining day', () => {
    const p = pay({ monthly: 21500, days: month({ X: 4 }) })
    expect(p.earned).toBe(18726)
    expect(p.net).toBe(17402)
  })
  it('splits a month with a raise', () => {
    const p = pay({ monthly: 40000, raise: { to: 48000, fromDay: 16 } })
    expect(p.earned).toBe(44129)
    expect(p.pf).toBe(2648)
    expect(p.net).toBe(41281)
  })
  it('cuts a full day for an absence', () => {
    expect(pay({ monthly: 31000, days: month({ A: 1 }) }).earned).toBe(30000)
  })
  it('does not cut paid leave, home working, duty, holidays or weekly offs', () => {
    expect(pay({ days: month({ L: 3, WH: 2, OD: 2, H: 1, WO: 4 }) }).earned).toBe(30000)
  })
})

describe('deductions', () => {
  it('caps the wage PF is counted on', () => {
    expect(pay({ monthly: 68000 }).pf).toBe(3000)
  })
  it('counts at least half of pay for PF', () => {
    expect(pay({ structure: { basic: 30, hra: 20 } }).pf).toBe(1800)
  })
  it('takes ESI only up to the limit, rounded up', () => {
    expect(pay({ monthly: 21000 }).esi).toBe(158)
    expect(pay({ monthly: 21001 }).esi).toBe(0)
  })
  it('leaves reimbursements out of wages but adds them to net pay', () => {
    const p = pay({ extras: [{ type: 'Reimbursement', amount: 1000 }] })
    expect(p.wages).toBe(30000)
    expect(p.net).toBe(pay({}).net + 1000)
  })
  it('shows when deductions pass half of wages', () => {
    expect(pay({ monthly: 19000, extras: [{ type: 'Advance recovery', amount: 8500 }] }).deductionShare).toBeGreaterThan(0.5)
  })
})

it('takes at most half of final pay for an advance', () => {
  expect(calculateFinalPay(24000, 4, 31, 10000)).toEqual({ earned: 3097, recovered: 1548, net: 1549 })
})

it('splits pay into parts that always add up', () => {
  for (const monthly of [16500, 21501, 33333, 47999])
    for (const [basic, hra] of [[50, 20], [33, 33], [55, 45], [100, 0]]) {
      const r = calculatePay({ monthly: monthly!, days: [...Array(29).fill('P'), 'A', 'UH'], extras: [], rules: DEFAULT_RULES, structure: { basic: basic!, hra: hra! }, earnedLeave: 0 })
      expect(r.basic + r.hra + r.special).toBe(r.earned)
      expect(Math.min(r.basic, r.hra, r.special)).toBeGreaterThanOrEqual(0)
      expect(r.paidDays).toBe(29.5)
    }
})
