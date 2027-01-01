/** What the company's own numbers say, in sentences. Every line is worked out by a rule here, so it can be checked. */
import { EARLIER_MONTHS, PERIOD, TODAY } from '@/data/seed'
import { dayMonth, monthDays, monthsBetween, parse } from '@/lib/dates'
import { count, first, rupees } from '@/lib/format'
import type { Place } from '@/router'
import { attendanceRate, balance, currentPay, explain, hasLeft, joinsLater, onPayroll, row, salary, total, type State } from '@/store'
import type { DayStatus } from '@/types'

export type InsightKind = 'act' | 'watch' | 'good'
export interface Insight {
  key: string
  kind: InsightKind
  /** What was found. */
  title: string
  /** The numbers behind it. */
  why: string
  /** What to do about it, when there is something to do. */
  next?: string
  /** Where something can be done about it. The numbers behind it are in insight-detail.ts. */
  to: [Place, string?]
}

export const DAYNAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS = monthDays(PERIOD.key)
export const AWAY: DayStatus[] = ['L', 'UL', 'UH', 'A']
const list = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`)
const most = <T,>(l: T[], size: (x: T) => number) => l.reduce<T | undefined>((a, b) => (a === undefined || size(b) > size(a) ? b : a), undefined)

/** Everyone working here today. */
export const staff = (s: State) => s.people.filter((p) => !hasLeft(p) && !joinsLater(p))

export function insights(s: State): Insight[] {
  const paid = onPayroll(s)
  if (!paid.length) return []
  const found: (Insight | false | undefined)[] = []
  const here = staff(s)
  const staying = here.filter((p) => !p.lastDay)
  const sheets = paid.map((p) => ({ p, days: row(s, p, DAYS) }))
  const teams = s.company.departments.map((name) => ({ name, all: here.filter((p) => p.department === name), left: staying.filter((p) => p.department === name) })).filter((t) => t.all.length)

  // Half-days that keep falling on the same weekday
  for (const { p, days } of sheets) {
    const dates = DAYS.filter((_, i) => days[i] === 'HD')
    const by = DAYNAMES.map((name, i) => ({ name, n: dates.filter((d) => parse(d).getUTCDay() === i).length }))
    const top = most(by, (x) => x.n)!
    if (dates.length > s.rules.freeHalfDays && top.n >= 3 && top.n / dates.length > 0.5)
      found.push({ key: 'weekday-' + p.id, kind: 'act', title: `${p.name} takes half-days on ${top.name}s`, why: `${top.n} of ${count(dates.length, 'half-day')} in ${PERIOD.name} fell on a ${top.name}.`, next: `Ask ${first(p.name)} if something regular comes up that day. A fixed arrangement may suit both of you.`, to: ['people', p.id] })
  }
  // Teams that shrink
  for (const t of teams) {
    const going = t.all.filter((p) => p.lastDay)
    if (!going.length) continue
    const last = going.map((p) => p.lastDay!).sort().at(-1)!
    found.push({
      key: 'leaving-' + t.name, kind: 'act', title: `${t.name} goes from ${count(t.all.length, 'person', 'people')} to ${t.left.length || 'nobody'}`,
      why: `${list(going.map((p) => p.name))} ${going.length === 1 ? 'leaves' : 'leave'}${going.length === 1 ? ' on' : ' by'} ${dayMonth(last)}.`,
      next: 'Decide now whether to hire or share out the work, while there is still time to hand over.', to: ['people', going[0]!.id],
    })
  }
  // Work only one person does
  const alone = here.length >= 5 ? teams.filter((t) => t.left.length === 1 && t.all.length === 1) : []
  if (alone.length)
    found.push({
      key: 'alone', kind: 'act', title: alone.length === 1 ? `${alone[0]!.name} depends on one person` : `${count(alone.length, 'department')} depend on one person each`,
      why: `${list(alone.map((t) => `${t.left[0]!.name} is the only one in ${t.name}`))}.`,
      next: 'Teach a second person the basics, so work goes on when someone is away.', to: ['people', alone[0]!.left[0]!.id],
    })

  // Pay against last month
  const looks = paid.map((p) => explain(s, p))
  const now = total(s), before = looks.reduce((n, l) => n + (l.last?.net ?? 0), 0)
  if (before) {
    const diff = now - before
    const cause = looks.map((l) => ({ name: l.person.name, by: l.pay.net - (l.last?.net ?? 0), isNew: !l.last })).filter((c) => c.by).sort((a, b) => Math.abs(b.by) - Math.abs(a.by)).slice(0, 3)
    if (diff && cause.length)
      found.push({
        key: 'pay-change', kind: 'watch', title: `Pay is ${rupees(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than in ${PERIOD.previous}`,
        why: `The biggest changes: ${list(cause.map((c) => `${c.name} (${c.isNew ? 'new, ' : c.by > 0 ? 'up ' : 'down '}${rupees(Math.abs(c.by))})`))}.`, to: ['month', 'check'],
      })
  }
  if (s.sample) {
    const start = EARLIER_MONTHS[0]!, up = Math.round((now / start.net - 1) * 100), more = Math.round((paid.length / start.people - 1) * 100)
    if (up > 0) found.push({ key: 'pay-year', kind: 'watch', title: `Pay grew ${up}% since January`, why: `The number of people grew ${more}%, from ${start.people} to ${paid.length}. ${up > more ? 'So pay per person went up too.' : 'Pay per person did not go up.'}`, to: ['month', 'check'] })
  }
  // The biggest part of pay
  const cost = teams.map((t) => { const l = paid.filter((p) => p.department === t.name); return { name: t.name, n: l.length, net: l.reduce((n, p) => n + salary(s, p).net, 0) } })
  const big = most(cost, (c) => c.net)
  if (big && cost.length > 1 && now > 0)
    found.push({ key: 'biggest-team', kind: 'watch', title: `${big.name} is ${Math.round((big.net / now) * 100)}% of pay`, why: `It has ${Math.round((big.n / paid.length) * 100)}% of the people: ${big.n} of ${paid.length}.`, to: ['month', 'check'] })
  // The day most people were away
  const away = most(DAYS.map((date, i) => ({ date, n: sheets.filter((x) => AWAY.includes(x.days[i]!)).length })), (d) => d.n)!
  if (away.n >= 3 && away.n / paid.length >= 0.1)
    found.push({ key: 'away-day', kind: 'watch', title: `${dayMonth(away.date)} had the most people away`, why: `${away.n} of ${paid.length} were on leave or absent that day.`, next: 'Agree early on who covers the same week next year.', to: ['attendance', 'summary'] })
  // Earned leave nobody has used
  const earned = s.leaveTypes.find((t) => t.key === 'EL')
  if (earned && staying.length) {
    const left = staying.map((p) => ({ p, n: balance(s, p.id, 'EL') })), sum = left.reduce((n, x) => n + x.n, 0)
    if (sum) found.push({ key: 'leave-left', kind: 'watch', title: `${count(sum, 'day')} of earned leave are still unused`, why: `At today’s pay that is about ${rupees(left.reduce((n, x) => n + (x.n * currentPay(x.p)) / PERIOD.days, 0))} of paid time off.`, next: 'Spread it over the coming months, so it isn’t all taken at once.', to: ['leave', 'balances'] })
  }

  // Going well
  const rate = attendanceRate(s)
  if (rate.all.length && Number(rate.rate) >= 95) found.push({ key: 'attendance', kind: 'good', title: `Attendance is ${rate.rate}%`, why: `Out of ${rate.all.length} marked working days in ${PERIOD.name}.`, to: ['attendance', 'summary'] })
  const full = sheets.filter((x) => x.days.some((d) => ['P', 'WH', 'OD'].includes(d)) && !x.days.some((d) => d === 'HD' || AWAY.includes(d))).length
  if (full) found.push({ key: 'full', kind: 'good', title: `${count(full, 'person', 'people')} worked every marked day`, why: `No leave, absence or half-day in ${PERIOD.name}.`, to: ['attendance'] })
  const old = here.filter((p) => monthsBetween(p.since, TODAY) >= 36)
  if (old.length && old.length / here.length >= 0.4) found.push({ key: 'stay', kind: 'good', title: 'People stay', why: `${old.length} of ${here.length} have been here for three years or more.`, to: ['people'] })

  const order: InsightKind[] = ['act', 'watch', 'good']
  return found.filter((x): x is Insight => !!x).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
}
