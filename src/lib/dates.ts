import type { Branch, LeaveRequest } from '@/types'

/** Dates are plain YYYY-MM-DD strings, worked out in UTC so no time zone can move a day. */
export const MONTHS = 'January February March April May June July August September October November December'.split(' ')
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d))
}
export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (s: string, n: number) => {
  const d = parse(s)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
export const dayOf = (s: string) => Number(s.slice(8))
export const weekday = (s: string) => WEEKDAYS[parse(s).getUTCDay()]!

/** 4 January */
export const dayMonth = (s: string) => `${dayOf(s)} ${MONTHS[parse(s).getUTCMonth()]}`
export const fullDate = (s: string) => `${dayMonth(s)} ${s.slice(0, 4)}`
/** 11 to 13 January */
export const spanText = (a: string, b: string) =>
  a === b ? dayMonth(a) : a.slice(0, 7) === b.slice(0, 7) ? `${dayOf(a)} to ${dayMonth(b)}` : `${dayMonth(a)} to ${dayMonth(b)}`

export function range(a: string, b: string): string[] {
  const out: string[] = []
  for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

export const isOff = (day: string, branch: Branch) =>
  branch.weeklyOff.includes(weekday(day)) || branch.holidays.some((h) => h.date === day)

type Span = Pick<LeaveRequest, 'from' | 'to' | 'half'>
export const workingDays = (r: Span, branch: Branch) => range(r.from, r.to).filter((d) => !isOff(d, branch))
export const leaveSize = (r: Span, branch: Branch) => workingDays(r, branch).length * (r.half ? 0.5 : 1)
