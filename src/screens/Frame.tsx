import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { go, useRoute, type Place } from '@/router'
import { useStore } from '@/store'
import { Icon, Knob, Pan } from '@/ui/kit'
import { AccountMenu } from './Account'

export interface NavItem { place: Place; name: string; icon: LucideIcon; badge?: number; badgeText?: string }

/** The menu, the account button and the sliding page. HR and employees share it. */
export function Frame({ nav, place, id, name, note, top, fill, children }: { nav: NavItem[]; place: Place; id: string; name: string; note: string; top?: ReactNode; /** The screen fills the window and scrolls inside itself. */ fill?: boolean; children: ReactNode }) {
  const company = useStore((s) => s.company.name)
  const direction = useRoute((r) => r.direction)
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
        <div className="brand"><span className="mark" aria-hidden>{company[0]}</span><span className="clamp">{company}</span></div>
        <nav className="nav" aria-label="Main" style={{ '--n': nav.length } as CSSProperties}>
          <Knob vertical index={nav.findIndex((n) => n.place === place)} />
          {nav.map((n) => (
            <button key={n.place} className="press" aria-current={n.place === place ? 'page' : undefined} onClick={() => go(n.place)}>
              <Icon of={n.icon} />{n.name}
              {!!n.badge && <span className="badge" aria-label={n.badgeText}>{n.badge}</span>}
            </button>
          ))}
        </nav>
      </aside>
      <main className="page" ref={main}>
        <div className={fill ? 'wrap fill' : 'wrap'}>
          <div className="top">{top}<span className="right"><AccountMenu name={name} note={note} /></span></div>
          <div className="stage"><Pan id={id} direction={direction}>{children}</Pan></div>
        </div>
      </main>
    </div>
  )
}
