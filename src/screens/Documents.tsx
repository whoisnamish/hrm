import { Check, Download, FileText, Files, Paperclip, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { addFile, readFile } from '@/cloud'
import { fullDate } from '@/lib/dates'
import { save, savedText } from '@/lib/files'
import { makePdf } from '@/lib/pdf'
import { addDocument, agreeTo, removeDocument, useStore } from '@/store'
import type { Doc, Person } from '@/types'
import { Button, Card, CardHead, Chip, Field, Form, Icon, Pop, say, Switch, Tag, useMistake } from '@/ui/kit'

/** The kinds of file that can be added, and what each one is sent as. */
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
const LARGEST = 10 * 1024 * 1024
const ending = (name: string) => name.split('.').pop()!.toLowerCase()

/** HR's view of one person's documents, or of the company's when there is no person. */
export function DocumentsCard({ person }: { person?: Person }) {
  const all = useStore((s) => s.documents)
  const list = all.filter((d) => d.person === (person?.id ?? ''))
  return (
    <Card>
      <CardHead icon={Files} title="Documents"><span className="right"><AddDocument person={person} /></span></CardHead>
      <div className="rows">
        {list.map((d) => (
          <Row key={d.id} doc={d} note={<>Added {fullDate(d.added)}{d.agreed && `. Agreed ${fullDate(d.agreed)}`}</>} tag={d.ask && !d.agreed && <Tag tone="amber">Not agreed yet</Tag>}>
            <Pop title={`Remove “${d.title}”?`} text={person ? `${person.name.split(' ')[0]} can’t open it any more. The file is deleted.` : 'Nobody can open it any more. The file is deleted.'} trigger={<Button icon={Trash2} aria-label={`Remove ${d.title}`} />}>
              {(close) => <div className="formend"><Button onClick={close}>Keep it</Button><Button kind="dark" onClick={() => { close(); removeDocument(d.id); say('Removed') }}>Remove</Button></div>}
            </Pop>
          </Row>
        ))}
        {!list.length && <p className="empty">{person ? `Offer letters and agreements go here. Only HR and ${person.name.split(' ')[0]} can open them.` : 'Rules and policies go here. Everyone in the company can open them.'}</p>}
      </div>
    </Card>
  )
}

/** What someone sees of their own: their documents first, then the company's. */
export function MyDocuments({ person }: { person: Person }) {
  const all = useStore((s) => s.documents)
  const list = [...all.filter((d) => d.person === person.id), ...all.filter((d) => !d.person)]
  return (
    <Card>
      <CardHead icon={Files} title="Documents" />
      <div className="rows">
        {list.map((d) => (
          <Row key={d.id} doc={d} note={!d.person ? 'For everyone in the company' : d.agreed ? `You agreed on ${fullDate(d.agreed)}` : `Added ${fullDate(d.added)}`}>
            {d.ask && !d.agreed && (
              <Pop title={`Agree to “${d.title}”?`} text="Read it first. HR sees that you agreed, and the date." trigger={<Button kind="dark">Agree</Button>}>
                {(close) => <div className="formend"><Button onClick={close}>Not now</Button><Button kind="dark" icon={Check} onClick={() => { close(); agreeTo(d.id); say('Agreed') }}>I agree</Button></div>}
              </Pop>
            )}
          </Row>
        ))}
        {!list.length && <p className="empty">Your offer letter and agreements appear here once HR adds them.</p>}
      </div>
    </Card>
  )
}

function Row({ doc: d, note, tag, children }: { doc: Doc; note: React.ReactNode; tag?: React.ReactNode; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false)
  const open = async () => {
    setBusy(true)
    let file: Blob | string = await readFile(d.path)
    setBusy(false)
    if (typeof file === 'string') {
      if (file) return say(file)
      // Only in the sample: its documents have no file behind them.
      if (ending(d.file) !== 'pdf') return say('The sample keeps files only until the page is opened again.')
      file = new Blob([makePdf([[{ text: d.title, x: 56, y: 770, size: 18, bold: true }, { text: 'A made-up document from the sample company.', x: 56, y: 740 }]])], { type: TYPES.pdf })
    }
    save(d.file, file, file.type)
    say(savedText('Document'))
  }
  return (
    <div className="row docrow">
      <Chip icon={FileText} />
      <div className="grow"><b>{d.title}</b><p>{note}</p>{tag}</div>
      <div className="docacts">{children}<Button icon={Download} aria-label={`Download ${d.title}`} disabled={busy} onClick={open} /></div>
    </div>
  )
}

function AddDocument({ person }: { person?: Person }) {
  const [f, set] = useState<{ title: string; file: File | null; ask: boolean }>({ title: '', file: null, ask: false })
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const m = useMistake()
  const send = async (close: () => void) => {
    if (!f.file) return m.fail('file', 'Choose a file.')
    if (!TYPES[ending(f.file.name)]) return m.fail('file', 'Choose a PDF, a Word file, or a JPG or PNG picture.')
    if (f.file.size > LARGEST) return m.fail('file', 'This file is over 10 MB. Choose a smaller one.')
    if (!f.file.size) return m.fail('file', 'This file is empty.')
    if (!f.title.trim()) return m.fail('title', 'Give it a name, such as Offer letter.')
    setBusy(true)
    const got = await addFile(person?.id ?? '', ending(f.file.name), f.file, TYPES[ending(f.file.name)]!)
    setBusy(false)
    if ('wrong' in got) return m.fail('file', got.wrong)
    close()
    addDocument({ person: person?.id ?? '', title: f.title.trim().slice(0, 120), file: f.file.name.slice(-200), size: f.file.size, path: got.path, ask: f.ask })
    say('Document added')
  }
  const wrong = m.mistake?.field === 'file' ? m.mistake : null
  return (
    <Pop title="Add a document" text={person ? `Only HR and ${person.name} can open it.` : 'Everyone in the company can open it.'} trigger={<Button icon={Plus}>Add</Button>} onOpen={(o) => { if (o) { set({ title: '', file: null, ask: false }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => { if (!busy) void send(close) }}>
          <div className="field">
            <span className="label">File</span>
            <button type="button" className={`input ${wrong ? 'bad' : ''}`} onClick={() => picker.current?.click()}><span className="clamp">{f.file?.name ?? 'Choose a file'}</span><Icon of={Paperclip} /></button>
            <input ref={picker} type="file" hidden aria-label="File" accept={Object.keys(TYPES).map((t) => '.' + t).join(',')} onChange={(e) => { const file = e.target.files?.[0]; if (file) { m.clear(); set({ ...f, file, title: f.title || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }) } }} />
            {wrong ? <p className="error" role="alert" key={wrong.n}>{wrong.text}</p> : <p className="small soft">PDF, Word, JPG or PNG, up to 10 MB.</p>}
          </div>
          <Field label="Name" name="title" value={f.title} onChange={(title) => set({ ...f, title })} placeholder={person ? 'Offer letter' : 'Leave rules'} maxLength={120} mistake={m.mistake} />
          {person && <div className="line" style={{ marginTop: 12 }}><span>Ask {person.name.split(' ')[0]} to agree to it</span><Switch label="Ask them to agree to it" on={f.ask} onChange={(ask) => set({ ...f, ask })} /></div>}
          <div className="formend"><Button kind="dark" type="submit" disabled={busy}>{busy ? 'Adding' : 'Add'}</Button></div>
        </Form>
      )}
    </Pop>
  )
}
