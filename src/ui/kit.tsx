import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, X, type LucideIcon } from 'lucide-react'
import { Dialog as RDialog, DropdownMenu, Popover, Select as RSelect, Switch as RSwitch, Tooltip } from 'radix-ui'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { create } from 'zustand'
import { initials } from '@/lib/format'

export const Icon = ({ of: Shape }: { of: LucideIcon }) => <Shape className="icon" aria-hidden />

// ---- Buttons

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** main is blue: one on each screen. dark finishes something inside a card or a pop-up. */
  kind?: 'main' | 'dark' | 'plain' | 'white'
  icon?: LucideIcon
  wide?: boolean
  ref?: Ref<HTMLButtonElement>
}
export const Button = ({ kind = 'plain', icon, wide, className = '', children, ...rest }: ButtonProps) => (
  <button type="button" className={`btn ${kind} ${wide ? 'wide' : ''} ${children ? '' : 'square'} ${className}`} {...rest}>
    {icon && <Swap of={icon} />}
    {children}
  </button>
)

/** An icon that crossfades with a little blur when it changes. */
function Swap({ of }: { of: LucideIcon }) {
  const Shape = of
  return (
    <span style={{ display: 'grid', width: 18, height: 18 }}>
      <AnimatePresence initial={false}>
        <motion.span
          key={of.displayName}
          style={{ gridArea: '1/1', display: 'grid' }}
          initial={{ opacity: 0, filter: 'blur(3px)', scale: 0.9 }}
          animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
          exit={{ opacity: 0, filter: 'blur(3px)', scale: 0.9 }}
          transition={{ duration: 0.16 }}
        >
          <Shape className="icon" aria-hidden />
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

// ---- Cards

export const Card = ({ className = '', ...rest }: HTMLAttributes<HTMLElement>) => <section className={`card ${className}`} {...rest} />

export const Chip = ({ icon, tone = '' }: { icon: LucideIcon; tone?: string }) => (
  <span className={`chip ${tone}`}><Icon of={icon} /></span>
)
export const Tag = ({ tone = '', icon, pulse, children }: { tone?: '' | 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'glass'; icon?: LucideIcon; pulse?: boolean; children: ReactNode }) => (
  <span className={`tag ${tone} ${pulse ? 'pulse' : ''}`}>{icon && <Icon of={icon} />}{children}</span>
)
export const CardHead = ({ icon, title, tone, children }: { icon?: LucideIcon; title: string; tone?: string; children?: ReactNode }) => (
  <div className="cardhead">
    {icon && <Chip icon={icon} tone={tone} />}
    <h3>{title}</h3>
    {children}
  </div>
)
/** The company's logo, or its first letter until there is one. */
export const Mark = ({ name, logo, big }: { name: string; logo: string; big?: boolean }) => (
  <span className={`mark ${big ? 'big' : ''} ${logo ? 'logo' : ''}`} aria-hidden>{logo ? <img src={logo} alt="" /> : (name.trim()[0] ?? 'C')}</span>
)
export const PageHead = ({ title, text, children }: { title: ReactNode; text: ReactNode; children?: ReactNode }) => (
  <header className="pagehead">
    <div>
      <h1 tabIndex={-1} className="clamp">{title}</h1>
      <p>{text}</p>
    </div>
    {children && <div className="actions">{children}</div>}
  </header>
)
export const Pair = ({ name, children, total }: { name: ReactNode; children: ReactNode; total?: boolean }) => (
  <div className={`kv ${total ? 'total' : ''}`}><span>{name}</span><span>{children}</span></div>
)

const FACES = [
  ['#dbe7ff', '#a9c5ff', '#1b3f94'], ['#d9f2e4', '#a5dcbf', '#14583a'], ['#fde4df', '#f7b9ae', '#8c2a1f'], ['#efe3fd', '#cfb3f7', '#5a2c9c'],
  ['#fdeecb', '#f5d183', '#6d4300'], ['#d8f1f5', '#9fdbe5', '#0d5562'], ['#fce0ec', '#f3aecb', '#8a2454'], ['#e6e6ee', '#c3c4d3', '#3b3c4d'],
]
export function Avatar({ name, size = '' }: { name: string; size?: '' | 's' | 'l' }) {
  const [from, to, ink] = FACES[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % FACES.length]!
  return <span className={`avatar ${size}`} style={{ background: `linear-gradient(145deg, ${from}, ${to})`, color: ink }} aria-hidden>{initials(name)}</span>
}

// ---- Numbers that count to their new value

export function Rolling({ value, format }: { value: number; format: (n: number) => string }) {
  const calm = useReducedMotion()
  const node = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)
  useEffect(() => {
    if (shown.current === value) return
    const c = animate(shown.current, value, {
      duration: calm ? 0 : 0.4, ease: 'easeOut',
      onUpdate: (v) => { shown.current = v; if (node.current) node.current.textContent = format(v) },
      onComplete: () => { shown.current = value; if (node.current) node.current.textContent = format(value) },
    })
    return () => c.stop()
  }, [value, format, calm])
  // The text is owned by the animation after the first paint.
  const [initial] = useState(() => format(value))
  return <span ref={node} className="num">{initial}</span>
}

// ---- The part that slides behind the selected choice. It stretches a little while it moves.

export function Knob({ index, vertical }: { index: number; vertical?: boolean }) {
  const calm = useReducedMotion()
  const node = useRef<HTMLDivElement>(null)
  const was = useRef(index)
  const at = (i: number, stretch = 1) => {
    const phone = vertical && matchMedia('(max-width: 760px)').matches
    return vertical && !phone ? `translateY(${i * 52}px) scaleY(${stretch})` : `translateX(${i * 100}%) scaleX(${stretch})`
  }
  useEffect(() => {
    const from = was.current
    was.current = index
    if (from === index || calm || index < 0 || from < 0) return
    node.current?.animate([{ transform: at(from) }, { transform: at((from + index) / 2, 1.12), offset: 0.5 }, { transform: at(index) }], { duration: 250, easing: 'cubic-bezier(.4,0,.2,1)' })
  })
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!vertical) return
    const q = matchMedia('(max-width: 760px)')
    const f = () => redraw((n) => n + 1)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [vertical])
  return <div ref={node} className="knob" style={{ transform: at(Math.max(0, index)), opacity: index < 0 ? 0 : 1 }} aria-hidden />
}

export function Tabs<T extends string>({ label, value, items, onChange, className = '' }: { label: string; value: T; items: { key: T; name: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  // On a phone the row of tabs scrolls, so keep the chosen one in view.
  useEffect(() => {
    const b = box.current, t = b?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (b && t) b.scrollTo({ left: t.offsetLeft - (b.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' })
  }, [value])
  return (
    <div className="tabscroll" ref={box}>
      <div className={`tabs ${className}`} role="group" aria-label={label} style={{ '--n': items.length } as CSSProperties}>
        <Knob index={items.findIndex((i) => i.key === value)} />
        {items.map((i) => <button key={i.key} type="button" aria-pressed={i.key === value} onClick={() => i.key !== value && onChange(i.key)}>{i.name}</button>)}
      </div>
    </div>
  )
}

// ---- Forms

/** One mistake at a time, beside the box it's about. The box shakes and takes the cursor. */
export interface Mistake { field: string; text: string; n: number }
export function useMistake() {
  const [mistake, set] = useState<Mistake | null>(null)
  return {
    mistake,
    clear: () => set(null),
    /** Returns false, so a check can end with `return fail(...)`. */
    fail: (field: string, text: string) => { set((m) => ({ field, text, n: (m?.n ?? 0) + 1 })); return false as const },
  }
}

function useShake<T extends HTMLElement>(m: Mistake | null | undefined) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!m || !el) return
    el.classList.remove('shake')
    void el.offsetWidth
    el.classList.add('shake')
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest' })
  }, [m])
  return ref
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string; name: string; value: string; onChange: (v: string) => void; mistake?: Mistake | null; hint?: ReactNode
  /** Keeps out what can't belong here, on every key and paste. */
  clean?: (v: string) => string
  /** Looks at the value on leaving the box, so a mistake shows before Save. */
  check?: (v: string) => string
}
export function Field({ label, name, value, onChange, mistake, hint, clean, check, ...rest }: FieldProps) {
  const id = useId()
  const [left, setLeft] = useState(false)
  const sent = mistake?.field === name ? mistake : null
  const ref = useShake<HTMLInputElement>(sent)
  // After leaving the box, the message follows the value and goes away once it's right.
  const now = check && left && value.trim() ? check(value) : null
  const text = now === null ? sent?.text : now
  const mine = text ? { text, n: sent?.n ?? 0 } : null
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <input ref={ref} id={id} className={`input ${mine ? 'bad' : ''}`} value={value} autoComplete="off" onChange={(e) => onChange(clean ? clean(e.target.value) : e.target.value)} onBlur={() => setLeft(true)} aria-invalid={!!mine} aria-describedby={mine || hint ? id + 'h' : undefined} {...rest} />
      {mine ? <p className="error" id={id + 'h'} role="alert" key={mine.n}>{mine.text}</p> : hint ? <p className="small soft" id={id + 'h'}>{hint}</p> : null}
    </div>
  )
}

export interface Option { value: string; name: string; face?: boolean }
export function Select({ label, name, value, options, onChange, placeholder, mistake }: { label: string; name: string; value: string; options: Option[]; onChange: (v: string) => void; placeholder?: string; mistake?: Mistake | null }) {
  const id = useId()
  const mine = mistake?.field === name ? mistake : null
  const ref = useShake<HTMLButtonElement>(mine)
  return (
    <div className="field">
      <span className="label" id={id}>{label}</span>
      <RSelect.Root value={value} onValueChange={onChange}>
        <RSelect.Trigger ref={ref} className={`input ${mine ? 'bad' : ''}`} aria-labelledby={id} aria-invalid={!!mine}>
          <RSelect.Value placeholder={placeholder} />
          <RSelect.Icon asChild><ChevronDown className="icon" /></RSelect.Icon>
        </RSelect.Trigger>
        <RSelect.Portal>
          <RSelect.Content className="options" position="popper" sideOffset={6}>
            <RSelect.Viewport>
              {options.map((o) => (
                <RSelect.Item key={o.value} value={o.value} className="option">
                  {o.face && <Avatar name={o.name} size="s" />}
                  <RSelect.ItemText>{o.name}</RSelect.ItemText>
                  <RSelect.ItemIndicator className="right"><Check className="icon" /></RSelect.ItemIndicator>
                </RSelect.Item>
              ))}
            </RSelect.Viewport>
          </RSelect.Content>
        </RSelect.Portal>
      </RSelect.Root>
      {mine && <p className="error" role="alert" key={mine.n}>{mine.text}</p>}
    </div>
  )
}

export const Switch = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => (
  <RSwitch.Root className="switch" checked={on} onCheckedChange={onChange} aria-label={label}><RSwitch.Thumb /></RSwitch.Root>
)

/** Sends on Enter as well as on the button. */
export const Form = ({ onSend, children }: { onSend: () => void; children: ReactNode }) => (
  <form noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSend() }}>{children}</form>
)

// ---- Things that open

/** Grows out of the button that opened it, and goes back into it. */
export function Pop({ trigger, title, text, children, align = 'end', open, onOpen }: {
  trigger: ReactNode; title?: string; text?: ReactNode; children?: ReactNode | ((close: () => void) => ReactNode); align?: 'start' | 'center' | 'end'; open?: boolean; onOpen?: (o: boolean) => void
}) {
  const [own, setOwn] = useState(false)
  const set = (o: boolean) => { setOwn(o); onOpen?.(o) }
  return (
    <Popover.Root open={open ?? own} onOpenChange={set}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" sideOffset={8} collisionPadding={12} align={align} aria-label={title}>
          {title && <h3>{title}</h3>}
          {text && <p className="soft" style={{ marginTop: 4 }}>{text}</p>}
          {typeof children === 'function' ? children(() => set(false)) : children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function Menu({ trigger, children, align = 'end' }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'end' }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="pop menu" sideOffset={8} collisionPadding={12} align={align}>{children}</DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
export const MenuItem = ({ onSelect, children }: { onSelect: () => void; children: ReactNode }) => (
  <DropdownMenu.Item className="option" onSelect={onSelect}>{children}</DropdownMenu.Item>
)

export function Drawer({ trigger, title, text, face, children, open, onOpen }: {
  trigger?: ReactNode; title: string; text?: ReactNode; face?: string; children: ReactNode | ((close: () => void) => ReactNode); open?: boolean; onOpen?: (o: boolean) => void
}) {
  const [own, setOwn] = useState(false)
  const set = (o: boolean) => { setOwn(o); onOpen?.(o) }
  return (
    <RDialog.Root open={open ?? own} onOpenChange={set}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className="veil" />
        <RDialog.Content className="drawer" aria-describedby={undefined}>
          <div className="opentop">
            {face && <Avatar name={face} />}
            <div className="grow">
              <RDialog.Title>{title}</RDialog.Title>
              {text && <p className="soft">{text}</p>}
            </div>
            <RDialog.Close asChild><Button icon={X} aria-label="Close" /></RDialog.Close>
          </div>
          {typeof children === 'function' ? children(() => set(false)) : children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  )
}

export function Confirm({ trigger, icon, title, children, yes, no, onYes }: { trigger: ReactNode; icon: LucideIcon; title: string; children: ReactNode; yes: string; no: string; onYes: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <RDialog.Root open={open} onOpenChange={setOpen}>
      <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>
      <RDialog.Portal>
        <RDialog.Overlay className="veil" />
        <RDialog.Content className="dialog" aria-describedby={undefined}>
          <Chip icon={icon} tone="blue" />
          <RDialog.Title style={{ margin: '16px 0 8px' }}>{title}</RDialog.Title>
          {children}
          <div className="formend">
            <RDialog.Close asChild><Button>{no}</Button></RDialog.Close>
            <Button kind="dark" icon={icon} onClick={() => { setOpen(false); onYes() }}>{yes}</Button>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  )
}

/** The first tip waits half a second. After that, the next ones open at once. */
export const Tip = ({ text, children }: { text: ReactNode; children: ReactNode }) => (
  <Tooltip.Root>
    <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Content className="tip" sideOffset={6} collisionPadding={12}>{text}</Tooltip.Content></Tooltip.Portal>
  </Tooltip.Root>
)

export const Reveal = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <div className={`reveal ${open ? 'open' : ''}`}><div inert={!open}>{children}</div></div>
)

// ---- A short word that something worked

const useToast = create<{ text: string; n: number }>()(() => ({ text: '', n: 0 }))
export const say = (text: string) => useToast.setState((s) => ({ text, n: s.n + 1 }))
export function Toast() {
  const { text, n } = useToast()
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => useToast.setState({ text: '' }), 2200)
    return () => clearTimeout(t)
  }, [text, n])
  return (
    <>
      <div className="sr" role="status">{text}</div>
      <AnimatePresence>
        {text && (
          <motion.div key={n} className="toast" aria-hidden initial={{ opacity: 0, y: 12, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.16, ease: 'easeIn' } }} transition={{ duration: 0.2, ease: 'easeOut' }}>
            <Icon of={Check} />{text}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** Swaps one view for the next. Forward comes from the right, back from the left, and both overlap. */
export function Pan({ id, direction, children }: { id: string; direction: number; children: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false} custom={direction}>
      <motion.div
        key={id}
        custom={direction}
        variants={{ in: (d: number) => ({ opacity: 0, x: 24 * d }), here: { opacity: 1, x: 0 }, out: (d: number) => ({ opacity: 0, x: -24 * d, transition: { duration: 0.2, ease: 'easeIn' } }) }}
        initial="in" animate="here" exit="out"
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
