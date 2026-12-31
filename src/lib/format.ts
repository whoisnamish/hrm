export const rupees = (n: number) => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN')

/** ₹8.1L style, for chart labels only. Salaries are always shown in full. */
export const shortRupees = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)}L` : rupees(n)

/** Reads 5000, 5,000, ₹5,000, Rs 5,000 or 5k. Gives 0 when it isn't an amount. */
export function parseMoney(text: string): number {
  const m = text.replace(/rs\.?|[₹,\s]/gi, '').match(/^(\d+(?:\.\d+)?)(k?)$/i)
  return m ? Math.round(Number(m[1]) * (m[2] ? 1000 : 1)) : 0
}

export const normalise = (s: string) =>
  s
    .replace(/[\s-]/g, '')
    .toUpperCase()
    .replace(/^\+91(?=\d{10}$)/, '')

export const mask = (s: string) => (s ? '•••• ' + s.replace(/\s/g, '').slice(-4) : '')

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .join('')
    .toUpperCase()

export const first = (name: string) => name.split(' ')[0]

export const days = (n: number) => (n === 0.5 ? 'half a day' : n + (n === 1 ? ' day' : ' days'))

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** 98200 10001 */
export const mobileText = (s: string) => normalise(s).replace(/^(\d{5})(\d{5})$/, '$1 $2')
/** 1000 1234 5678. The spaces also stop spreadsheets from rounding long numbers. */
export const groups = (s: string) => normalise(s).replace(/(.{4})(?=.)/g, '$1 ')
