/** The numbers behind each insight: what it was worked out from, line by line. Opened by clicking the insight. */
import type { TrendPoint } from '@/charts/charts'
import { PERIOD, TODAY } from '@/data/seed'
import { dayMonth, fullDate, lengthText, monthDays, monthsBetween, MONTHS, parse } from '@/lib/dates'
import { count, days as daysText, rupees } from '@/lib/format'
import { AWAY, DAYNAMES, staff, type Insight } from '@/insights'
import { attendanceRate, balance, currentPay, earlierMonths, explain, joinsLater, leaveName, onPayroll, row, salary, total, type State } from '@/store'
import type { DayStatus, Person } from '@/types'

export interface Fact { name: string; value: string; note?: string }
export interface Line {
  name: string
  /** Opens this person's page. */
  person?: string
  cells: string[]
}
export interface Table {
  title: string
  /** The first is the name of each line. Words go left, numbers right. */
  heads: { name: string; words?: boolean }[]
  lines: Line[]
  foot?: string[]
}
export interface Detail {
  facts: Fact[]
  /** days is who came in, day by day. */
  chart?: 'days' | { title: string; points: TrendPoint[] }
  bars?: { title: string; list: { name: string; note?: string; value: number; shown: string }[] }
  tables: Table[]
  /** The rule, in words, so anyone can check it. */
  how: string
  /** The page where something can be done about it. */
  open: string
}

const DAYS = monthDays(PERIOD.key)
const WORKED: DayStatus[] = ['P', 'WH', 'OD']
const words = (name: string) => ({ name, words: true })
const num = (name: string) => ({ name })
const percent = (part: number, whole: number) => `${Math.round((part / (whole || 1)) * 100)}%`
const signed = (n: number) => (n > 0 ? '+' : '') + rupees(n)
const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0)
const here = (p: Person) => lengthText(monthsBetween(p.since, TODAY))

export function detail(s: State, { key }: Pick<Insight, 'key'>): Detail | undefined {
  const kind = key.startsWith('weekday-') ? 'weekday' : key.startsWith('leaving-') ? 'leaving' : key
  return DETAILS[kind]?.(s, key.slice(kind.length + 1))
}

/** Each person's month, counted. */
const months = (s: State) => onPayroll(s).map((p) => {
  const days = row(s, p, DAYS)
  const n = (...l: DayStatus[]) => days.filter((d) => l.includes(d)).length
  const marked = n(...WORKED, 'HD', ...AWAY)
  const worked = n(...WORKED) + n('HD') / 2
  return { p, days, marked, worked, half: n('HD'), leave: n('L', 'UL', 'UH'), absent: n('A'), elsewhere: n('WH', 'OD') }
})
const departments = (s: State, people: Person[]) =>
  s.company.departments.map((name) => ({ name, people: people.filter((p) => p.department === name) })).filter((d) => d.people.length)

const DETAILS: Record<string, (s: State, of: string) => Detail | undefined> = {
  weekday: (s, id) => {
    const p = s.people.find((x) => x.id === id)
    if (!p) return
    const days = row(s, p, DAYS), dates = DAYS.filter((_, i) => days[i] === 'HD')
    const m = salary(s, p), free = s.rules.freeHalfDays
    const each = m.paidDays ? (m.earned / m.paidDays) * s.rules.halfDayCost : 0
    const by = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ name: DAYNAMES[d]!, value: dates.filter((x) => parse(x).getUTCDay() === d).length })).filter((x) => x.value || !s.branches[0]!.weeklyOff.includes(x.name.slice(0, 3)))
    const others = months(s).filter((x) => x.half && x.p.id !== id).sort((a, b) => b.half - a.half)
    return {
      facts: [
        { name: 'Half-days', value: String(dates.length), note: `in ${PERIOD.name}` },
        { name: 'Free each month', value: String(free), note: `${count(m.chargedHalfDays, 'half-day')} over that` },
        m.leaveUsed ? { name: 'Taken from earned leave', value: daysText(m.leaveUsed), note: 'No pay is cut' } : { name: 'Cut from pay', value: rupees(each * m.chargedHalfDays), note: `About ${rupees(each)} for each one over, before deductions` },
      ],
      bars: { title: 'Half-days by weekday', list: by.map((x) => ({ ...x, shown: String(x.value) })) },
      tables: [
        { title: `${p.name}’s half-days`, heads: [words('Day'), words('Weekday'), num('Cost')], lines: dates.map((d, i) => ({ name: dayMonth(d), cells: [DAYNAMES[parse(d).getUTCDay()]!, i < free ? 'Free' : m.leaveUsed ? 'Half a day of leave' : rupees(each)] })) },
        ...(others.length ? [{ title: 'Others who took half-days', heads: [words('Name'), words('Department'), num('Half-days')], lines: others.map((x) => ({ name: x.p.name, person: x.p.id, cells: [x.p.department, String(x.half)] })) }] : []),
      ],
      how: 'Shown when someone takes more half-days than are free, at least three fall on the same weekday, and that weekday has more than half of them.',
      open: 'Open their page',
    }
  },

  leaving: (s, name) => {
    const all = staff(s).filter((p) => p.department === name)
    const going = all.filter((p) => p.lastDay).sort((a, b) => a.lastDay!.localeCompare(b.lastDay!))
    if (!going.length) return
    const later = s.people.filter((p) => joinsLater(p) && p.department === name), asking = s.joiners.filter((j) => j.department === name)
    const coming = later.length + asking.length
    return {
      facts: [
        { name: 'People now', value: String(all.length), note: name },
        { name: 'Leaving', value: String(going.length), note: `Next last day is ${dayMonth(going[0]!.lastDay!)}` },
        { name: 'Joining', value: String(coming), note: coming ? `${asking.length} still to approve` : 'Nobody lined up' },
        { name: 'After that', value: String(all.length - going.length + coming), note: coming ? 'If everyone joins' : 'Without a new person' },
      ],
      tables: [{
        title: `Everyone in ${name}`, heads: [words('Name'), words('Designation'), words('Here for'), words('What happens')],
        lines: [
          ...going.map((p) => ({ name: p.name, person: p.id, cells: [p.role, here(p), `Leaves on ${dayMonth(p.lastDay!)}`] })),
          ...all.filter((p) => !p.lastDay).map((p) => ({ name: p.name, person: p.id, cells: [p.role, here(p), 'Stays'] })),
          ...later.map((p) => ({ name: p.name, person: p.id, cells: [p.role, 'Not started', `Joins on ${dayMonth(p.since)}`] })),
          ...asking.map((j) => ({ name: j.name, cells: [j.role, 'Not started', `Wants to join on ${dayMonth(j.since)}, to be approved`] })),
        ],
      }],
      how: 'Counts everyone in the department today, less those with a last day on record. People still to join are not in the headline number.',
      open: going.length === 1 ? 'Open their page' : `Open ${going[0]!.name}’s page`,
    }
  },

  alone: (s) => {
    const all = staff(s), teams = departments(s, all), sheets = months(s)
    const one = teams.filter((t) => t.people.length === 1 && !t.people[0]!.lastDay).map((t) => t.people[0]!)
    const next = (p: Person) => s.requests.filter((r) => r.person === p.id && r.state === 'approved' && r.to >= TODAY).sort((a, b) => a.from.localeCompare(b.from))[0]
    const away = (p: Person) => { const x = sheets.find((m) => m.p.id === p.id); return x ? x.leave + x.absent : 0 }
    return {
      facts: [
        { name: 'Departments with one person', value: String(one.length), note: `of ${teams.length}` },
        { name: `Days away in ${PERIOD.name}`, value: String(sum(one, away)), note: 'With nobody else in the department' },
      ],
      bars: { title: 'People in each department', list: teams.map((t) => ({ name: t.name, value: t.people.length, shown: String(t.people.length) })).sort((a, b) => a.value - b.value) },
      tables: [{
        title: 'Who the work depends on', heads: [words('Name'), words('Department'), words('Designation'), words('Here for'), num(`Days away in ${PERIOD.name}`), words('Next leave')],
        lines: one.map((p) => ({ name: p.name, person: p.id, cells: [p.department, p.role, here(p), String(away(p)), next(p) ? dayMonth(next(p)!.from) : 'None approved'] })),
      }],
      how: 'Shown for departments with exactly one person who isn’t leaving, once the company has five people or more.',
      open: one.length === 1 ? 'Open their page' : `Open ${one[0]?.name}’s page`,
    }
  },

  'pay-change': (s) => {
    const looks = onPayroll(s).map((p) => explain(s, p))
    const now = total(s), before = sum(looks, (l) => l.last?.net ?? 0)
    const by = (l: (typeof looks)[number]) => l.pay.net - (l.last?.net ?? 0)
    const changed = looks.filter(by).sort((a, b) => Math.abs(by(b)) - Math.abs(by(a)))
    // A recovery that is too big is listed as a problem, not a reason, so it is added here.
    const why = (l: (typeof looks)[number]) =>
      [...l.reasons, ...(l.pay.recovery && l.pay.deductionShare > 0.5 ? [`Advance recovery of ${rupees(l.pay.recovery)}.`] : []), ...l.problems.filter((x) => x.to === 'extras').map((x) => x.text)].join(' ')
      || (l.last ? 'Pay or deductions changed.' : 'New on the payroll.')
    const up = changed.filter((l) => by(l) > 0), down = changed.filter((l) => by(l) < 0)
    return {
      facts: [
        { name: PERIOD.previous, value: rupees(before) },
        { name: PERIOD.name, value: rupees(now), note: `${signed(now - before)}, ${before ? ((Math.abs(now - before) / before) * 100).toFixed(1) : 0}%` },
        { name: 'Went up', value: signed(sum(up, by)), note: count(up.length, 'person', 'people') },
        { name: 'Went down', value: signed(sum(down, by)), note: count(down.length, 'person', 'people') },
      ],
      tables: [{
        title: 'Every salary that changed', heads: [words('Name'), num('Change'), words('Why'), num(PERIOD.previous), num(PERIOD.name)],
        lines: changed.map((l) => ({ name: l.person.name, person: l.person.id, cells: [signed(by(l)), why(l), l.last ? rupees(l.last.net) : '–', rupees(l.pay.net)] })),
        foot: [signed(now - before), '', rupees(sum(changed, (l) => l.last?.net ?? 0)), rupees(sum(changed, (l) => l.pay.net))],
      }],
      how: `Pay after deductions for everyone on ${PERIOD.name}’s payroll, less what the same people got in ${PERIOD.previous}. ${count(looks.length - changed.length, 'salary', 'salaries')} stayed the same.`,
      open: 'Check salaries',
    }
  },

  'pay-year': (s) => {
    const list = [...earlierMonths(s), { month: PERIOD.key, net: total(s), people: onPayroll(s).length }]
    const first = list[0]!, last = list.at(-1)!
    const name = (key: string) => MONTHS[Number(key.slice(5)) - 1]!
    const each = (m: typeof last) => m.net / (m.people || 1)
    return {
      facts: [
        { name: name(first.month), value: rupees(first.net), note: count(first.people, 'person', 'people') },
        { name: name(last.month), value: rupees(last.net), note: count(last.people, 'person', 'people') },
        { name: 'Pay for each person', value: rupees(each(last)), note: `${rupees(each(first))} in ${name(first.month)}` },
      ],
      chart: { title: 'Pay, month by month', points: list.map((m) => ({ label: name(m.month).slice(0, 3), name: name(m.month), value: m.net, note: `${m.people} people` })) },
      tables: [{
        title: 'Each month', heads: [words('Month'), num('People'), num('For each person'), num('Change'), num('Pay')],
        lines: list.map((m, i) => ({ name: name(m.month), cells: [String(m.people), rupees(each(m)), i ? signed(m.net - list[i - 1]!.net) : '–', rupees(m.net)] })).reverse(),
      }],
      how: `Pay after deductions in ${PERIOD.name} against ${name(first.month)}, beside the growth in people on the payroll.`,
      open: 'Check salaries',
    }
  },

  'biggest-team': (s) => {
    const paid = onPayroll(s), now = total(s)
    const teams = departments(s, paid).map((t) => ({ ...t, net: total(s, t.people) })).sort((a, b) => b.net - a.net)
    const big = teams[0]
    if (!big) return
    const inside = big.people.map((p) => ({ p, net: salary(s, p).net })).sort((a, b) => b.net - a.net)
    return {
      facts: [
        { name: `Pay in ${big.name}`, value: rupees(big.net), note: `${percent(big.net, now)} of ${rupees(now)}` },
        { name: 'People', value: String(big.people.length), note: `${percent(big.people.length, paid.length)} of ${paid.length}` },
        { name: 'For each person', value: rupees(big.net / big.people.length), note: `${rupees(now / paid.length)} across the company` },
      ],
      bars: { title: 'Pay by department', list: teams.map((t) => ({ name: t.name, note: String(t.people.length), value: t.net, shown: rupees(t.net) })) },
      tables: [
        { title: 'Departments side by side', heads: [words('Department'), num('People'), num('% of people'), num('Per person'), num('% of pay')], lines: teams.map((t) => ({ name: t.name, cells: [String(t.people.length), percent(t.people.length, paid.length), rupees(t.net / t.people.length), percent(t.net, now)] })) },
        { title: `Everyone in ${big.name}`, heads: [words('Name'), words('Designation'), num('% of this'), num('Pay')], lines: inside.map(({ p, net }) => ({ name: p.name, person: p.id, cells: [p.role, percent(net, big.net), rupees(net)] })), foot: ['', '', rupees(big.net)] },
      ],
      how: `Pay after deductions for ${PERIOD.name}, added up by department.`,
      open: 'Check salaries',
    }
  },

  'away-day': (s) => {
    const sheets = months(s)
    const by = DAYS.map((date, i) => ({ date, who: sheets.filter((x) => AWAY.includes(x.days[i]!)) }))
    const top = by.reduce((a, b) => (b.who.length > a.who.length ? b : a))
    const request = (p: Person) => s.requests.find((r) => r.person === p.id && r.state === 'approved' && r.from <= top.date && r.to >= top.date)
    const all = sum(by, (d) => d.who.length), worked = by.filter((d) => sheets.some((x) => !['WO', 'H', 'X', 'Q'].includes(x.days[DAYS.indexOf(d.date)]!))).length
    return {
      facts: [
        { name: `Away on ${dayMonth(top.date)}`, value: String(top.who.length), note: `${percent(top.who.length, sheets.length)} of ${sheets.length} people, a ${DAYNAMES[parse(top.date).getUTCDay()]}` },
        { name: 'On a usual day', value: (all / (worked || 1)).toFixed(1), note: `Average of ${count(worked, 'marked day')}` },
      ],
      chart: 'days',
      tables: [{
        title: `Who was away on ${dayMonth(top.date)}`, heads: [words('Name'), words('Department'), words('Away for'), words('Reason')],
        lines: top.who.map(({ p, days }) => { const r = request(p); return { name: p.name, person: p.id, cells: [p.department, days[DAYS.indexOf(top.date)] === 'A' ? 'Absent' : r ? leaveName(s, r.type) : 'Leave', r?.reason || '–'] } }),
      }],
      how: 'The day with the most people on leave or absent. Shown when that is at least three people and a tenth of everyone.',
      open: 'Open attendance summary',
    }
  },

  'leave-left': (s) => {
    const left = staff(s).filter((p) => !p.lastDay).map((p) => { const n = balance(s, p.id, 'EL'); return { p, n, worth: (n * currentPay(p)) / PERIOD.days } }).filter((x) => x.n).sort((a, b) => b.n - a.n)
    const all = sum(left, (x) => x.n), worth = sum(left, (x) => x.worth)
    const teams = departments(s, left.map((x) => x.p)).map((t) => ({ name: t.name, n: sum(left.filter((x) => x.p.department === t.name), (x) => x.n) })).sort((a, b) => b.n - a.n)
    return {
      facts: [
        { name: 'Days left', value: String(all), note: `Across ${count(left.length, 'person', 'people')}` },
        { name: 'Worth about', value: rupees(worth), note: 'At today’s pay' },
        { name: 'For each person', value: (all / (left.length || 1)).toFixed(1), note: 'days on average' },
      ],
      bars: { title: 'Days left by department', list: teams.map((t) => ({ name: t.name, value: t.n, shown: String(t.n) })) },
      tables: [{
        title: 'Who has the most left', heads: [words('Name'), words('Department'), num('Worth about'), num('Days left')],
        lines: left.map((x) => ({ name: x.p.name, person: x.p.id, cells: [x.p.department, rupees(x.worth), String(x.n)] })), foot: ['', rupees(worth), String(all)],
      }],
      how: `Earned leave not yet taken by people who aren’t leaving. A day is worth monthly pay divided by ${PERIOD.days}.`,
      open: 'Open leave balances',
    }
  },

  attendance: (s) => {
    const sheets = months(s), { all, rate } = attendanceRate(s)
    const rateOf = (l: typeof sheets) => `${((sum(l, (x) => x.worked) / (sum(l, (x) => x.marked) || 1)) * 100).toFixed(1)}%`
    const teams = departments(s, sheets.map((x) => x.p)).map((t) => { const l = sheets.filter((x) => x.p.department === t.name); return { name: t.name, l } }).sort((a, b) => parseFloat(rateOf(a.l)) - parseFloat(rateOf(b.l)))
    const missed = sheets.filter((x) => x.worked < x.marked).sort((a, b) => b.marked - b.worked - (a.marked - a.worked))
    return {
      facts: [
        { name: 'Attendance', value: `${rate}%`, note: `of ${all.length} marked days` },
        { name: 'On leave', value: String(sum(sheets, (x) => x.leave)), note: 'days' },
        { name: 'Half-days', value: String(sum(sheets, (x) => x.half)), note: 'Each counts as half worked' },
        { name: 'Absent', value: String(sum(sheets, (x) => x.absent)), note: 'days' },
      ],
      chart: 'days',
      tables: [
        { title: 'By department, lowest first', heads: [words('Department'), num('Marked days'), num('Worked'), num('Attendance')], lines: teams.map((t) => ({ name: t.name, cells: [String(sum(t.l, (x) => x.marked)), String(sum(t.l, (x) => x.worked)), rateOf(t.l)] })) },
        { title: 'Who missed the most', heads: [words('Name'), num('Leave'), num('Half-days'), num('Absent'), num('Attendance')], lines: missed.map((x) => ({ name: x.p.name, person: x.p.id, cells: [String(x.leave), String(x.half), String(x.absent), rateOf([x])] })) },
      ],
      how: 'Days worked out of the working days marked so far. Weekly offs, holidays and days nobody marked are left out. Shown from 95%.',
      open: 'Open attendance summary',
    }
  },

  full: (s) => {
    const sheets = months(s).filter((x) => x.marked)
    const full = sheets.filter((x) => x.worked === x.marked), rest = sheets.filter((x) => x.worked < x.marked).sort((a, b) => b.marked - b.worked - (a.marked - a.worked))
    return {
      facts: [
        { name: 'Worked every marked day', value: String(full.length), note: `${percent(full.length, sheets.length)} of ${sheets.length} people` },
        { name: 'Missed some', value: String(rest.length), note: 'Leave, absence or a half-day' },
      ],
      tables: [
        { title: 'Worked every marked day', heads: [words('Name'), words('Department'), num('From home or on duty'), num('Days worked')], lines: full.sort((a, b) => b.worked - a.worked).map((x) => ({ name: x.p.name, person: x.p.id, cells: [x.p.department, String(x.elsewhere), String(x.worked)] })) },
        ...(rest.length ? [{ title: 'Everyone else', heads: [words('Name'), num('Leave'), num('Half-days'), num('Absent'), num('Days worked')], lines: rest.map((x) => ({ name: x.p.name, person: x.p.id, cells: [String(x.leave), String(x.half), String(x.absent), String(x.worked)] })) }] : []),
      ],
      how: 'People with no leave, absence or half-day on any marked day. Working from home and on duty count as worked. Someone who joined part-way is counted from their first day.',
      open: 'Open the register',
    }
  },

  stay: (s) => {
    const all = staff(s).map((p) => ({ p, n: monthsBetween(p.since, TODAY) })).sort((a, b) => b.n - a.n)
    const bands = [['Under 1 year', 0, 12], ['1 to 3 years', 12, 36], ['3 to 5 years', 36, 60], ['5 years or more', 60, Infinity]] as const
    const long = all.filter((x) => x.n >= 36).length
    if (!all.length) return
    return {
      facts: [
        { name: 'Three years or more', value: String(long), note: `${percent(long, all.length)} of ${all.length} people` },
        { name: 'On average', value: lengthText(Math.round(sum(all, (x) => x.n) / all.length)), note: 'in the company' },
        { name: 'Longest', value: lengthText(all[0]!.n), note: all[0]!.p.name },
      ],
      bars: { title: 'How long people have been here', list: bands.map(([name, from, to]) => { const n = all.filter((x) => x.n >= from && x.n < to).length; return { name, value: n, shown: String(n) } }) },
      tables: [{ title: 'Everyone, longest first', heads: [words('Name'), words('Department'), words('Joined'), words('Here for')], lines: all.map(({ p }) => ({ name: p.name, person: p.id, cells: [p.department, fullDate(p.since), here(p)] })) }],
      how: 'Shown when at least four in ten people have been here for three years. People who have left are not counted.',
      open: 'Open People',
    }
  },
}
