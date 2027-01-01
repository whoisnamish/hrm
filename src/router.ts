import { create } from 'zustand'

/** Where you are, kept in the address so Back, Forward and Refresh work. */
export type Place = 'month' | 'payroll' | 'attendance' | 'people' | 'leave' | 'sales' | 'setup' | MyPlace
/** The employee's side. */
export type MyPlace = 'my-home' | 'my-sales' | 'my-details'
export interface Route {
  place: Place
  /** Step of payroll, tab of a place, or employee ID. */
  part: string
  extra: string
}

export const STEPS = ['extras', 'check', 'pay'] as const
export type Step = (typeof STEPS)[number]
export const MY_PLACES: MyPlace[] = ['my-home', 'my-sales', 'my-details']
const PLACES: Place[] = ['month', 'payroll', 'attendance', 'people', 'leave', 'sales', 'setup', ...MY_PLACES]

/** Payroll's steps used to sit under the overview. Anything that still points there ends up in Payroll. */
const settle = (r: Route): Route => (r.place === 'month' && (STEPS as readonly string[]).includes(r.part) ? { ...r, place: 'payroll' } : r)
/** A department's name can be in the address, with spaces or a slash. */
const plain = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }
const read = (hash: string): Route => {
  const [place, part = '', extra = ''] = hash.replace(/^#\/?/, '').split('/').map(plain)
  // Attendance used to be the first step of the month. Old links still find it.
  if (place === 'month' && part === 'attendance') return { place: 'attendance', part: extra, extra: '' }
  // Leave, attendance and pay used to be the employee's own pages. They open from Home now.
  if (['my-leave', 'my-attendance', 'my-pay'].includes(place!)) return { place: 'my-home', part: place!.slice(3), extra: '' }
  return PLACES.includes(place as Place) ? settle({ place: place as Place, part, extra }) : { place: 'month', part: '', extra: '' }
}
const text = (r: Route) => '#/' + [r.place, r.part, r.extra].filter(Boolean).map(encodeURIComponent).join('/')

/** Forward goes right, back goes left. */
const rank = (r: Route) =>
  PLACES.indexOf(r.place) * 100 + (r.place === 'payroll' ? STEPS.indexOf(r.part as Step) : r.place === 'people' && r.part ? 1 : 0)

const start = () => {
  try { return read(location.hash) } catch { return read('') }
}
export const useRoute = create<{ route: Route; direction: number }>()(() => ({ route: start(), direction: 1 }))

const move = (route: Route, direction?: number) =>
  useRoute.setState((s) => ({ route, direction: direction ?? (rank(route) >= rank(s.route) ? 1 : -1) }))

export function go(place: Place, part = '', extra = '', direction?: number) {
  const route = settle({ place, part, extra })
  // Some embedded previews don't allow address changes. The app still works without them.
  try { history.pushState(null, '', text(route)) } catch { /* stay on the same address */ }
  move(route, direction)
  scrollTo({ top: 0 })
}
/** Changes the address without a new step for Back, such as picking another person in the list. */
export function swap(place: Place, part = '') {
  const route = settle({ place, part, extra: '' })
  try { history.replaceState(null, '', text(route)) } catch { /* stay on the same address */ }
  move(route)
}
if (typeof window !== 'undefined') window.addEventListener('popstate', () => move(start()))
