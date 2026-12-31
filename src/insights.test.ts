import { beforeEach, expect, it } from 'vitest'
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
