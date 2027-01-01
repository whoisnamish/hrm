import { beforeEach, expect, it } from 'vitest'
import { detail } from './insight-detail'
import { insights } from './insights'
import * as store from './store'

const now = () => store.useStore.getState()
const get = (key: string) => insights(now()).find((i) => i.key === key)
beforeEach(() => store.useStore.setState(store.useStore.getInitialState(), true))

it('finds the patterns in the sample', () => {
  expect(get('weekday-EMP019')).toMatchObject({ kind: 'act', title: 'Ravi Kumar takes half-days on Tuesdays', why: '4 of 5 half-days in December fell on a Tuesday.' })
  expect(get('leaving-Support')?.title).toBe('Support goes from 3 people to 2')
  expect(get('alone')?.why).toBe('Kavita Reddy is the only one in Accounts.')
})

it('gives the same change in pay as the salaries', () => {
  expect(get('pay-change')?.title).toContain((store.total(now()) - store.lastTotal(now())).toLocaleString('en-IN'))
})

it('drops an insight once it stops being true', () => {
  store.recordChange('EMP007', { kind: 'withdraw' }, '2027-01-01', 'Staying')
  expect(get('leaving-Support')).toBeUndefined()
})

it('says nothing for a company with nobody in it', () => {
  store.createCompany({ name: 'Mine', hr: 'Someone', mobile: '9820010001', city: 'Pune', state: 'Maharashtra', weeklyOff: ['Sun'], departments: ['Sales'], designations: ['Manager'] })
  expect(insights(now())).toEqual([])
})

it('opens the numbers behind every insight', () => {
  const found = insights(now())
  expect(found.length).toBeGreaterThan(8)
  for (const i of found) {
    const d = detail(now(), i)
    expect(d, i.key).toBeDefined()
    expect(d!.facts.length, i.key).toBeGreaterThan(0)
    for (const t of d!.tables) {
      expect(t.lines.length, `${i.key}: ${t.title}`).toBeGreaterThan(0)
      for (const l of [...t.lines.map((x) => x.cells), ...(t.foot ? [t.foot] : [])]) expect(l, t.title).toHaveLength(t.heads.length - 1)
    }
    expect(JSON.stringify(d), i.key).not.toMatch(/NaN|undefined|Infinity/)
  }
})

it('says the same in the detail as in the headline', () => {
  // The sample has no day with three people away, so make one.
  store.markDay('EMP003', '2026-12-24', 'A', 'Called in')
  const s = now(), of = (key: string) => detail(s, { key })!
  const change = of('pay-change').tables[0]!
  expect(change.foot![0]!.replace(/[^\d]/g, '')).toBe(get('pay-change')!.title.match(/₹([\d,]+)/)![1]!.replace(/,/g, ''))
  expect(of('leave-left').tables[0]!.foot!.at(-1)).toBe(get('leave-left')!.title.match(/\d+/)![0])
  expect(`${of('away-day').tables[0]!.lines.length} of`).toBe(get('away-day')!.why.match(/^\d+ of/)![0])
  expect(of('full').tables[0]!.lines).toHaveLength(Number(get('full')!.title.match(/\d+/)![0]))
  expect(of('weekday-EMP019').tables[0]!.lines.filter((l) => l.cells[0] === 'Tuesday')).toHaveLength(4)
  expect(of('leaving-Support').tables[0]!.lines.map((l) => l.cells[2])).toContain('Wants to join on 4 January, to be approved')
})
