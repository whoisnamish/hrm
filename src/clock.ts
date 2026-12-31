/**
 * Two ways to run the app. The sample is a made-up company set on one fixed day, kept in this browser.
 * Real companies live in the shared database and use today's date in India.
 * The choice and the month being paid are read once, when the page opens. Changing either opens the page again.
 */
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }

export const REAL = typeof window !== 'undefined' && !import.meta.env.VITE_SAMPLE && read('hrm-mode') !== 'sample'
export const indiaToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
export const REAL_TODAY = REAL ? indiaToday() : ''
const saved = read('hrm-period') ?? ''
export const REAL_PERIOD = REAL ? (/^\d{4}-(0[1-9]|1[0-2])$/.test(saved) ? saved : REAL_TODAY.slice(0, 7)) : ''

export function openMode(mode: 'real' | 'sample') {
  try { localStorage.setItem('hrm-mode', mode) } catch { return false }
  location.hash = ''
  location.reload()
  return true
}
/** False when this browser doesn't allow saving, so the page is not opened over and over. */
export function openPeriod(key: string) {
  try { localStorage.setItem('hrm-period', key) } catch { return false }
  if (read('hrm-period') !== key) return false
  location.reload()
  return true
}
