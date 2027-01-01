import { CalendarCheck, IndianRupee, LayoutDashboard, LogIn, Palmtree, RotateCcw, Settings, Smartphone, SquareUser, Target, Users } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { openMode, REAL } from '@/clock'
import { EMPLOYEE_ID } from '@/data/seed'
import { useCloud } from '@/cloud'
import { go, MY_PLACES, useRoute } from '@/router'
import { SignIn } from '@/screens/Account'
import { Door } from '@/screens/Door'
import { Employee } from '@/screens/Employee'
import { Frame } from '@/screens/Frame'
import { Waiting } from '@/screens/Join'
import { Attendance } from '@/screens/month/Attendance'
import { Leave } from '@/screens/Leave'
import { Month, Payroll, PayrollTop } from '@/screens/month/Month'
import { People } from '@/screens/People'
import { Person } from '@/screens/Person'
import { Reporting } from '@/screens/Reporting'
import { Sales } from '@/screens/Sales'
import { Setup } from '@/screens/Setup'
import { employee, joiner, joinersForHr, reset, sellers, sells, update, useStore, waitingForHr } from '@/store'
import { Button, say, Toast } from '@/ui/kit'

export function App() {
  const signedIn = useStore((s) => s.signedIn)
  const viewer = useStore((s) => s.viewer)
  const joining = useStore((s) => !!joiner(s))
  const ready = useCloud((c) => !REAL || c.stage === 'in')
  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={400}>
      {!ready ? <Door /> : !signedIn ? <SignIn /> : viewer === 'employee' ? (joining ? <Waiting /> : <Employee />) : <Office />}
      {!REAL && <SampleSwitch />}
      <Toast />
    </Tooltip.Provider>
  )
}

function Office() {
  const asked = useRoute((r) => r.route)
  // An address from the employee's side means nothing here.
  const route = (MY_PLACES as string[]).includes(asked.place) ? { ...asked, place: 'month' as const, part: '' } : asked
  const hr = useStore((s) => s.hr)
  const list = route.place === 'people' && !route.part
  const leave = useStore((s) => waitingForHr(s).length)
  const joining = useStore((s) => joinersForHr(s).length)
  const selling = useStore((s) => s.company.departments.some(sells) || s.sales.length > 0)
  return (
    <Frame
      place={route.place} id={route.place === 'people' && !list ? route.part : route.place} name={hr.name} note={hr.id || 'HR manager'} top={route.place === 'payroll' && <PayrollTop />} fill={['people', 'attendance', 'leave', 'setup'].includes(route.place)}
      nav={[
        { place: 'month', name: 'Overview', icon: LayoutDashboard }, { place: 'payroll', name: 'Payroll', icon: IndianRupee }, { place: 'attendance', name: 'Attendance', icon: CalendarCheck }, { place: 'people', name: 'People', icon: Users, badge: joining, badgeText: `${joining} waiting to join` },
        { place: 'leave', name: 'Leave', icon: Palmtree, badge: leave, badgeText: `${leave} waiting` }, ...(selling ? [{ place: 'sales' as const, name: 'Sales', icon: Target }] : []), { place: 'setup', name: 'Setup', icon: Settings },
      ]}
    >
      {route.place === 'month' ? <Month /> : route.place === 'payroll' ? <Payroll /> : route.place === 'attendance' ? <Attendance /> : route.place === 'people' ? (list ? <People /> : route.part === 'reporting' ? <Reporting /> : <Person id={route.part} />) : route.place === 'leave' ? <Leave /> : route.place === 'sales' ? <Sales /> : <Setup />}
    </Frame>
  )
}

/** Only for the sample. */
function SampleSwitch() {
  const viewer = useStore((s) => s.viewer)
  const sample = useStore((s) => s.sample)
  const someone = useStore((s) => !!(joiner(s) ?? employee(s)))
  const seller = useStore((s) => (s.sample ? sellers(s)[1]?.id : undefined))
  const inSales = useStore((s) => s.me === seller)
  const other = viewer === 'hr' ? 'employee' : 'hr'
  return (
    <div className="sample">
      <span className="soft">{sample ? 'Made-up data' : 'Test company'}</span>
      <Button icon={other === 'hr' ? SquareUser : Smartphone} onClick={() => { if (other === 'employee' && !someone) return say('Add a person first'); update((s) => { s.viewer = other; s.signedIn = true }); go(other === 'hr' ? 'month' : 'my-home', '', '', 1) }}>{other === 'hr' ? 'See as HR' : 'See as employee'}</Button>
      {viewer === 'employee' && seller && <Button icon={Target} onClick={() => { update((s) => { s.me = inSales ? EMPLOYEE_ID : seller }); go(inSales ? 'my-home' : 'my-sales', '', '', 1) }}>{inSales ? 'Not in Sales' : 'In Sales'}</Button>}
      {!import.meta.env.VITE_SAMPLE && <Button icon={LogIn} onClick={() => openMode('real')}>Sign in</Button>}
      <Button icon={RotateCcw} aria-label="Start the sample again" onClick={() => { reset(); go(viewer === 'hr' ? 'month' : 'my-home', '', '', -1); say('Sample started again') }} style={{ width: 40, padding: 0 }} />
    </div>
  )
}
