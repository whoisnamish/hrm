import { CalendarCheck, Palmtree, RotateCcw, Settings, Smartphone, SquareUser, Users } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { go, MY_PLACES, useRoute } from '@/router'
import { SignIn } from '@/screens/Account'
import { Employee } from '@/screens/Employee'
import { Frame } from '@/screens/Frame'
import { Waiting } from '@/screens/Join'
import { Leave } from '@/screens/Leave'
import { Month, MonthTop } from '@/screens/month/Month'
import { People } from '@/screens/People'
import { Person } from '@/screens/Person'
import { Setup } from '@/screens/Setup'
import { employee, joiner, joinersForHr, reset, update, useStore, waitingForHr } from '@/store'
import { Button, say, Toast } from '@/ui/kit'

export function App() {
  const signedIn = useStore((s) => s.signedIn)
  const viewer = useStore((s) => s.viewer)
  const joining = useStore((s) => !!joiner(s))
  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={400}>
      {!signedIn ? <SignIn /> : viewer === 'employee' ? (joining ? <Waiting /> : <Employee />) : <Office />}
      <SampleSwitch />
      <Toast />
    </Tooltip.Provider>
  )
}

function Office() {
  const asked = useRoute((r) => r.route)
  // An address from the employee's side means nothing here.
  const route = (MY_PLACES as string[]).includes(asked.place) ? { ...asked, place: 'month' as const, part: '' } : asked
  const hr = useStore((s) => s.hr)
  const leave = useStore((s) => waitingForHr(s).length)
  const joining = useStore((s) => joinersForHr(s).length)
  return (
    <Frame
      place={route.place} id={route.place === 'people' && route.part ? route.part : route.place} name={hr.name} note={hr.id || 'HR manager'} top={route.place === 'month' && <MonthTop />}
      nav={[
        { place: 'month', name: 'This month', icon: CalendarCheck }, { place: 'people', name: 'People', icon: Users, badge: joining, badgeText: `${joining} waiting to join` },
        { place: 'leave', name: 'Leave', icon: Palmtree, badge: leave, badgeText: `${leave} waiting` }, { place: 'setup', name: 'Setup', icon: Settings },
      ]}
    >
      {route.place === 'month' ? <Month /> : route.place === 'people' ? (route.part ? <Person id={route.part} /> : <People />) : route.place === 'leave' ? <Leave /> : <Setup />}
    </Frame>
  )
}

/** Only for the sample. Goes away once people sign in for real. */
function SampleSwitch() {
  const viewer = useStore((s) => s.viewer)
  const sample = useStore((s) => s.sample)
  const someone = useStore((s) => !!(joiner(s) ?? employee(s)))
  const other = viewer === 'hr' ? 'employee' : 'hr'
  return (
    <div className="sample">
      <span className="soft">{sample ? 'Made-up data' : 'Test company'}</span>
      <Button icon={other === 'hr' ? SquareUser : Smartphone} onClick={() => { if (other === 'employee' && !someone) return say('Add a person first'); update((s) => { s.viewer = other; s.signedIn = true }); go(other === 'hr' ? 'month' : 'my-leave', '', '', 1) }}>{other === 'hr' ? 'See as HR' : 'See as employee'}</Button>
      <Button icon={RotateCcw} aria-label="Start the sample again" onClick={() => { reset(); go(viewer === 'hr' ? 'month' : 'my-leave', '', '', -1); say('Sample started again') }} style={{ width: 40, padding: 0 }} />
    </div>
  )
}
