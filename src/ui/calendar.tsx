import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { TODAY } from '@/data/seed'
import { addDays, dayOf, fullDate, isOff, MONTHS, parse, range, WEEKDAYS } from '@/lib/dates'
import type { Branch } from '@/types'
import { Button, Pop, type Mistake } from './kit'

interface Props {
  from: string
  to: string
  onPick: (day: string) => void
  /** Greys out the days this branch is closed. */
  branch?: Branch
  start?: string
  /** First and last year to choose from, for dates long ago. */
  years?: [number, number]
}

export function Calendar({ from, to, onPick, branch, start, years }: Props) {
  const [month, setMonth] = useState((from || start || TODAY).slice(0, 7))
  const firstDay = month + '-01'
  const year = Number(month.slice(0, 4))
  const m = Number(month.slice(5)) - 1
  const last = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
  const shift = (n: number) => setMonth(new Date(Date.UTC(year, m + n, 1)).toISOString().slice(0, 7))
  return (
    <div className="cal">
      <div className="calhead">
        <Button icon={ChevronLeft} aria-label="Earlier month" onClick={() => shift(-1)} style={{ background: 'none' }} />
        {years ? (
          <span className="calpick">
            <select aria-label="Month" value={m} onChange={(e) => shift(Number(e.target.value) - m)}>{MONTHS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
            <select aria-label="Year" value={year} onChange={(e) => shift((Number(e.target.value) - year) * 12)}>{Array.from({ length: years[1] - years[0] + 1 }, (_, i) => years[1] - i).map((y) => <option key={y}>{y}</option>)}</select>
          </span>
        ) : <span aria-live="polite">{MONTHS[m]} {year}</span>}
        <Button icon={ChevronRight} aria-label="Later month" onClick={() => shift(1)} style={{ background: 'none' }} />
      </div>
      <div className="calgrid">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        {range(firstDay, addDays(firstDay, last - 1)).map((d, i) => {
          const end = d === from || d === to
          const cls = [branch && isOff(d, branch) && 'off', end && 'end', d === from && 'start', d === (to || from) && 'last', from && to && d > from && d < to && 'mid']
          return (
            <button type="button" key={d} className={cls.filter(Boolean).join(' ')} style={i ? undefined : { gridColumnStart: parse(d).getUTCDay() + 1 }} aria-label={fullDate(d)} aria-pressed={end} onClick={() => onPick(d)}>
              {dayOf(d)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DateField({ label, name, value, onChange, mistake, years, start, hint }: { label: string; name: string; value: string; onChange: (v: string) => void; mistake?: Mistake | null; years?: [number, number]; start?: string; hint?: string }) {
  const bad = mistake?.field === name
  return (
    <div className="field">
      <span className="label">{label}</span>
      <Pop align="start" trigger={<button type="button" className={`input date ${bad ? 'bad' : ''}`} aria-label={`${label}, ${value ? fullDate(value) : 'not chosen'}`}>{value ? fullDate(value) : 'Choose'}<CalendarDays className="icon" aria-hidden /></button>}>
        {(close) => <div style={{ marginTop: -16 }}><Calendar from={value} to={value} years={years} start={start} onPick={(d) => { onChange(d); close() }} /></div>}
      </Pop>
      {bad ? <p className="error" role="alert">{mistake!.text}</p> : hint ? <p className="small soft">{hint}</p> : null}
    </div>
  )
}
