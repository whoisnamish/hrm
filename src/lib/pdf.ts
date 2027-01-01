/** A very small PDF writer: one page per payslip, text and lines only, with fonts every PDF reader has. */
type Item = { text: string; x: number; y: number; size?: number; bold?: boolean; right?: boolean; soft?: boolean } | { rule: number; from?: number; to?: number } | { /** A pale box. */ box: number; x: number; width: number; height: number } | { /** A square JPEG, as a data address. */ image: string; x: number; y: number; side: number }
export type Page = Item[]

/** The width and height of a logo, in dots. */
export const LOGO = 160

// The real widths of Helvetica and its bold, from space to ~, in thousandths of the size. Right-aligned text needs them.
const REGULAR = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number)
const BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number)
export const width = (s: string, size = 11, bold = false) => [...plain(s)].reduce((n, c) => n + (bold ? BOLD : REGULAR)[c.charCodeAt(0) - 32]!, 0) * (size / 1000)
/** Breaks text into lines that fit. */
export function wrap(s: string, room: number, size = 11): string[] {
  const lines = ['']
  for (const word of s.split(/\s+/)) {
    const longer = (lines.at(-1) + ' ' + word).trim()
    if (width(longer, size) <= room || !lines.at(-1)) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
/** These fonts only have plain letters, so accents are dropped and other alphabets show as question marks. */
const plain = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/₹/g, 'Rs ').replace(/−/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e]/g, '?')
const safe = (s: string) => plain(s).replace(/([\\()])/g, '\\$1')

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
      if ('rule' in i) return `0.85 G 0.5 w ${i.from ?? 56} ${i.rule} m ${i.to ?? 539} ${i.rule} l S`
      if ('box' in i) return `0.96 g ${i.x} ${i.box} ${i.width} ${i.height} re f`
      if ('image' in i) return `q ${i.side} 0 0 ${i.side} ${i.x} ${i.y} cm /I${place(i.image)} Do Q`
      const size = i.size ?? 11
      const t = safe(i.text)
      const x = i.right ? i.x - width(i.text, size, i.bold) : i.x
      return `${i.soft ? '0.38' : '0.11'} g BT /${i.bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${i.y} Td (${t}) Tj ET`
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
