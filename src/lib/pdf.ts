/** A very small PDF writer: one page per payslip, text and lines only, with fonts every PDF reader has. */
type Item = { text: string; x: number; y: number; size?: number; bold?: boolean; right?: boolean } | { rule: number } | { /** A square JPEG, as a data address. */ image: string; x: number; y: number; side: number }
export type Page = Item[]

/** The width and height of a logo, in dots. */
export const LOGO = 160

// Widths of Helvetica, in thousandths of the size, for right-aligned amounts.
const width = (s: string, size: number) =>
  [...s].reduce((n, c) => n + (/[\d₹]/.test(c) ? 556 : /[.,\s]/.test(c) ? 278 : c === '-' ? 333 : 600), 0) * (size / 1000)
const safe = (s: string) =>
  s.replace(/₹/g, 'Rs ').replace(/−/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1')

export function makePdf(pages: Page[]): string {
  const objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>']
  const kids: number[] = []
  const images = new Map<string, number>()
  // Written as hex, so the file stays plain text.
  const place = (url: string) => {
    if (!images.has(url)) {
      const hex = [...atob(url.slice(url.indexOf(',') + 1))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '>'
      objects.push(`<< /Type /XObject /Subtype /Image /Width ${LOGO} /Height ${LOGO} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${hex.length} >>\nstream\n${hex}\nendstream`)
      images.set(url, objects.length)
    }
    return images.get(url)!
  }
  for (const page of pages) {
    const body = page.map((i) => {
      if ('rule' in i) return `0.85 G 0.5 w 56 ${i.rule} m 539 ${i.rule} l S`
      if ('image' in i) return `q ${i.side} 0 0 ${i.side} ${i.x} ${i.y} cm /I${place(i.image)} Do Q`
      const size = i.size ?? 11
      const t = safe(i.text)
      const x = i.right ? i.x - width(t, size) : i.x
      return `BT /${i.bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${i.y} Td (${t}) Tj ET`
    }).join('\n')
    objects.push(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${images.size ? ` /XObject << ${[...images.values()].map((n) => `/I${n} ${n} 0 R`).join(' ')} >>` : ''} >> /Contents ${objects.length} 0 R >>`)
    kids.push(objects.length)
  }
  objects[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`
  let out = '%PDF-1.4\n'
  const at = objects.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p })
  const start = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}`
  return out + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`
}
