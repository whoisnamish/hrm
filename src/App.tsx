import { CalendarCheck, Palmtree, RotateCcw, Settings, Smartphone, SquareUser, Users } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { useEffect, useRef } from 'react'
import { go, useRoute, type Place } from '@/router'
import { AccountMenu, SignIn } from '@/screens/Account'
import { Employee } from '@/screens/Employee'
import { Leave } from '@/screens/Leave'
import { Month, MonthTop } from '@/screens/month/Month'
import { People } from '@/screens/People'
import { Person } from '@/screens/Person'
import { Setup } from '@/screens/Setup'
import { employee, reset, update, useStore, waitingForHr } from '@/store'
import { Button, Icon, Knob, Pan, say, Toast } from '@/ui/kit'

const NAV = [
  { place: 'month', name: 'This month', icon: CalendarCheck }, { place: 'people', name: 'People', icon: Users },
  { place: 'leave', name: 'Leave', icon: Palmtree }, { place: 'setup', name: 'Setup', icon: Settings },
] satisfies { place: Place; name: string; icon: typeof Users }[]

export function App() {
  const signedIn = useStore((s) => s.signedIn)
  const viewer = useStore((s) => s.viewer)
  return (
    <Tooltip.Provider delayDuration={500} skipDelayDuration={400}>
      {!signedIn ? <SignIn /> : viewer === 'employee' ? <Employee /> : <Office />}
      <SampleSwitch />
      <Toast />
    </Tooltip.Provider>
  )
}

function Office() {
  const { route, direction } = useRoute()
  const name = useStore((s) => s.company.name)
  const hr = useStore((s) => s.hr)
  const waiting = useStore((s) => waitingForHr(s).length)
  const id = route.place === 'people' && route.part ? route.part : route.place
  const main = useRef<HTMLElement>(null)
  const seen = useRef(id)
  // Screen readers and the keyboard follow the new screen.
  useEffect(() => {
    if (seen.current === id) return
    seen.current = id
    const headings = main.current?.querySelectorAll<HTMLElement>('h1[tabindex]')
    headings?.[headings.length - 1]?.focus({ preventScroll: true })
  }, [id])
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><span className="mark" aria-hidden>{name[0]}</span><span className="clamp">{name}</span></div>
        <nav className="nav" aria-label="Main">
          <Knob vertical index={NAV.findIndex((n) => n.place === route.place)} />
          {NAV.map((n) => (
            <button key={n.place} className="press" aria-current={n.place === route.place ? 'page' : undefined} onClick={() => go(n.place)}>
              <Icon of={n.icon} />{n.name}
              {n.place === 'leave' && waiting > 0 && <span className="badge" aria-label={`${waiting} waiting`}>{waiting}</span>}
            </button>
          ))}
        </nav>
      </aside>
      <main className="page" ref={main}>
        <div className="wrap">
          <div className="top">{route.place === 'month' && <MonthTop />}<span className="right"><AccountMenu name={hr.name} note={hr.id || 'HR manager'} /></span></div>
          <div className="stage">
            <Pan id={id} direction={direction}>
              {route.place === 'month' ? <Month /> : route.place === 'people' ? (route.part ? <Person id={route.part} /> : <People />) : route.place === 'leave' ? <Leave /> : <Setup />}
            </Pan>
          </div>
        </div>
      </main>
    </div>
  )
}

/** Only for the sample. Goes away once people sign in for real. */
function SampleSwitch() {
  const viewer = useStore((s) => s.viewer)
  const sample = useStore((s) => s.sample)
  const someone = useStore((s) => !!employee(s))
  const other = viewer === 'hr' ? 'employee' : 'hr'
  return (
    <div className="sample">
      <span className="soft">{sample ? 'Made-up data' : 'Test company'}</span>
      <Button icon={other === 'hr' ? SquareUser : Smartphone} onClick={() => { if (other === 'employee' && !someone) return say('Add a person first'); update((s) => { s.viewer = other; s.signedIn = true }); scrollTo(0, 0) }}>{other === 'hr' ? 'See as HR' : 'See as employee'}</Button>
      <Button icon={RotateCcw} aria-label="Start the sample again" onClick={() => { reset(); go('month', '', '', -1); say('Sample started again') }} style={{ width: 40, padding: 0 }} />
    </div>
  )
}
