/** The shared database. It loads a company into the store, saves every change, and looks for other people's changes. */
import { createClient, type User } from '@supabase/supabase-js'
import { create } from 'zustand'
import { openPeriod, REAL, indiaToday } from '@/clock'
import { PERIOD, TODAY } from '@/data/seed'
import { blank, newCompany, nextMonth, saveWith, useStore, type Hint, type JoinForm, type Line, type NewCompany, type Seller, type State } from '@/store'
import { shiftMonth } from '@/lib/dates'
import type { Doc, HistoryEntry, Joiner, LeaveRequest, Mark, PayResult, Person, Sale } from '@/types'
import { say } from '@/ui/kit'

// Both are meant for browsers. What a person may see and change is decided by the row rules in supabase/migrations.
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://jatwyrsriczquvutfxyy.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_Z57h0T3tP-GclKW-O3oDMA_UmQgakQD'
const db = createClient(URL, KEY, { auth: { storageKey: 'hrm-login' } })

/** out: signed out. first: has to choose their own password. alone: signed in, in no company yet. */
type Stage = 'loading' | 'out' | 'first' | 'alone' | 'in' | 'offline'
export const useCloud = create<{ stage: Stage; login: string }>()(() => ({ stage: 'loading', login: '' }))
const loginText = (u: User | null | undefined) => (u?.email ?? '').replace('@mobile.invalid', '')

// ---- Errors, in words

class Told extends Error {}
const offline = (m: string) => /fetch|network|load failed/i.test(m)
const words = (e: unknown, otherwise: string) => {
  const x = e as { code?: string; message?: string }
  if (e instanceof Told || x.code === 'P0001') return x.message!
  return offline(x.message ?? '') ? 'There is no connection. Check your internet and try again.' : otherwise
}
const ok = async <T,>(ask: PromiseLike<{ data: T; error: unknown }>): Promise<T> => {
  const { data, error } = await ask
  if (error) throw error
  return data
}
/** Runs something a person asked for. Gives back what went wrong, or nothing. */
const attempt = async (f: () => Promise<unknown>, otherwise = 'That didn’t work. Try again.') => {
  try { await f(); return '' } catch (e) { if (!(e instanceof Told)) console.error(e); return words(e, otherwise) }
}

// ---- Loading

const PAGE = 1000
/** The server sends at most 1,000 rows at a time. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (;;) {
    const got = (await ok(page(out.length, out.length + PAGE - 1))) ?? []
    out.push(...got)
    if (got.length < PAGE) return out
  }
}

type Settings = Pick<State, 'branches' | 'structure' | 'rules' | 'plannedRules' | 'leaveTypes' | 'hours' | 'payDay' | 'probation'> & { departments: string[]; designations: string[]; address: string; logo?: string; period: string }
const settingsOf = (s: State, period = PERIOD.key): Settings => ({
  branches: s.branches, structure: s.structure, rules: s.rules, plannedRules: s.plannedRules, leaveTypes: s.leaveTypes, hours: s.hours, payDay: s.payDay, probation: s.probation,
  departments: s.company.departments, designations: s.company.designations, address: s.company.address, logo: s.company.logo, period,
})
const privateOf = ({ company: { pan, tan, pfCode, esiCode }, otherPayments }: State) => ({ pan, tan, pfCode, esiCode, otherPayments })
const monthOf = (s: State) => ({ extras: s.extras, extrasChecked: s.extrasChecked, files: s.files, held: s.held, sheet: s.sheet, unlockReason: s.unlockReason })

interface MemberRow { user_id: string; company_id: string; person_id: string | null; role: 'hr' | 'employee'; name: string }
let company = ''
const dayInIndia = (at: string) => new Date(Date.parse(at) + 5.5 * 3600e3).toISOString().slice(0, 10)

type Loaded = { stage: Stage; state?: State }
async function fetchAll(user: User): Promise<Loaded | null> {
  const me = await ok(db.from('members').select('*').eq('user_id', user.id).maybeSingle<MemberRow>())
  if (!me) {
    const j = (await ok(db.rpc('my_join'))) as { data: JoinForm & { sent?: string }; note: string | null; name: string; departments: string[]; designations: string[] } | null
    if (!j) return { stage: 'alone' }
    const s = blank()
    return { stage: 'in', state: {
      ...s, signedIn: true, viewer: 'employee', me: user.id, company: { ...s.company, name: j.name, departments: j.departments ?? [], designations: j.designations ?? [] },
      joiners: [{ ...j.data, id: user.id, sent: j.data.sent ?? TODAY, ...(j.note ? { note: j.note } : {}) }],
    } }
  }
  company = me.company_id
  const hr = me.role === 'hr'
  const c = (await ok(db.from('companies').select('name, settings').eq('id', company).single())) as { name: string; settings: Settings }
  if (c.settings.period !== PERIOD.key) {
    if (openPeriod(c.settings.period)) return null
    throw new Told('This browser blocks saving, so the app can’t open here. Turn off private browsing.')
  }
  const table = <T,>(name: string, order: string[], columns = '*') => all<T>((a, b) => {
    let q = db.from(name).select(columns).eq('company_id', company)
    for (const o of order) q = q.order(o)
    return q.range(a, b) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>
  })
  const none = Promise.resolve(null)
  const [people, marks, requests, balances, slips, secret, month, history, joiners, members, sales, targets, documents, team, line] = await Promise.all([
    table<{ id: string; data: Person }>('people', ['id']),
    all<{ person_id: string; day: string; data: Mark }>((a, b) => db.from('attendance').select('person_id, day, data').eq('company_id', company).gte('day', PERIOD.key + '-01').order('person_id').order('day').range(a, b)),
    table<{ id: number; person_id: string; state: LeaveRequest['state']; data: Omit<LeaveRequest, 'id' | 'person' | 'state'> }>('leave_requests', ['id']),
    table<{ person_id: string; data: Record<string, number> }>('leave_balances', ['person_id']),
    table<{ month: string; person_id: string; data: PayResult }>('payslips', ['month', 'person_id']),
    hr ? ok(db.from('company_private').select('join_code, data').eq('company_id', company).single<{ join_code: string; data: ReturnType<typeof privateOf> }>()) : none,
    hr ? ok(db.from('months').select('*').eq('company_id', company).eq('month', PERIOD.key).maybeSingle<{ attendance_locked: boolean; payroll_locked: boolean; data: ReturnType<typeof monthOf> }>()) : none,
    hr ? table<{ id: number; person_id: string; at: string; data: Partial<HistoryEntry> }>('history', ['id']) : [],
    hr ? table<{ user_id: string; data: Joiner; note: string | null }>('joiners', ['sent_at', 'user_id']) : [],
    hr ? table<MemberRow>('members', ['user_id']) : [],
    all<Omit<Sale, 'person'> & { person_id: string }>((a, b) => db.from('sales').select('id, person_id, day, amount, customer, note').eq('company_id', company).gte('day', shiftMonth(TODAY.slice(0, 7), -5) + '-01').order('id').range(a, b)),
    table<{ month: string; person_id: string; amount: number }>('sales_targets', ['month', 'person_id']),
    table<{ id: number; person_id: string | null; title: string; file: string; size: number; path: string; ask: boolean; added_at: string; agreed_at: string | null }>('documents', ['id']),
    hr ? [] : ok(db.rpc('sales_team')).then((t) => t as Seller[]),
    hr ? null : ok(db.rpc('my_line')).then((l) => l as Line).catch((e) => { console.error(e); return null }), // Only names, so nobody is kept out without them.
  ])
  const s = blank()
  const by: Record<string, Record<string, PayResult>> = {}
  for (const x of slips) (by[x.month] ??= {})[x.person_id] = x.data
  const { [PERIOD.key]: locked, ...past } = by
  const attendance: State['attendance'] = {}
  for (const x of marks) (attendance[x.person_id] ??= {})[x.day] = x.data
  const goals: State['targets'] = {}
  for (const x of targets) (goals[x.month] ??= {})[x.person_id] = x.amount
  const nameOf = (id: string) => people.find((p) => p.id === id)?.data.name ?? ''
  const roleOf = (m: MemberRow) => people.find((p) => p.id === m.person_id)?.data.role ?? 'HR manager'
  const { period: _, departments, designations, address, logo = '', ...rest } = c.settings
  const { otherPayments = [], ...numbers } = secret?.data ?? {}
  return { stage: 'in', state: {
    ...s, ...rest, ...month?.data, past, otherPayments,
    signedIn: true, viewer: hr ? 'hr' : 'employee', me: me.person_id ?? '', hr: hr ? { id: me.person_id ?? '', name: me.name, mobile: '' } : { id: '', name: 'HR', mobile: '' },
    company: { ...s.company, ...numbers, name: c.name, departments, designations, address, logo },
    people: people.map((p) => ({ ...p.data, id: p.id })), attendance, locked: locked ?? null,
    attendanceLocked: month?.attendance_locked ?? false,
    requests: requests.map((r) => ({ ...r.data, id: r.id, person: r.person_id, state: r.state }) as LeaveRequest).reverse(),
    balances: Object.fromEntries(balances.map((b) => [b.person_id, b.data])),
    joinCode: secret?.join_code ?? '',
    joiners: joiners.map((j) => ({ ...j.data, id: j.user_id, ...(j.note ? { note: j.note } : {}) })),
    history: history.map((h) => ({ title: '', remark: '', by: nameOf(h.person_id), when: dayInIndia(h.at), ...h.data, id: h.id, person: h.person_id })).reverse(),
    team, line, targets: goals, sales: sales.map(({ person_id, ...x }) => ({ ...x, person: person_id })).reverse(),
    documents: documents.map(({ id, person_id, title, file, size, path, ask, added_at, agreed_at }): Doc => ({ id, person: person_id ?? '', title, file, size, path, ask, added: dayInIndia(added_at), ...(agreed_at ? { agreed: dayInIndia(agreed_at) } : {}) })).reverse(),
    logins: members.filter((m) => m.person_id).map((m) => ({ user: m.user_id, person: m.person_id!, role: m.role, name: m.name })),
    access: members.filter((m) => m.role === 'hr').sort((a, b) => Number(b.user_id === user.id) - Number(a.user_id === user.id)).map((m) => ({ name: m.name, role: roleOf(m), user: m.user_id })),
  } }
}

let waiting = 0
let changes = 0
let last = ''
/** Loads everything again. Never replaces something that is still being saved. */
export async function refresh(): Promise<void> {
  if (waiting) return
  const at = changes
  const { data: { session } } = await db.auth.getSession()
  if (!session) return void useCloud.setState({ stage: 'out', login: '' })
  const login = loginText(session.user)
  if (session.user.user_metadata.first) return void useCloud.setState({ stage: 'first', login })
  const got = await fetchAll(session.user)
  if (!got || waiting || at !== changes) return
  const text = JSON.stringify(got.state ?? null)
  if (got.state && text !== last) useStore.setState(got.state)
  last = text
  useCloud.setState({ stage: got.stage, login })
}
/** Loads, and says so when that fails. */
const open = async () => { const wrong = await attempt(refresh); if (wrong) { if (useCloud.getState().stage !== 'in') useCloud.setState({ stage: 'offline' }); say(wrong) } }

// ---- Saving

type Op = () => Promise<unknown>
const added = <T extends { id: string | number }>(a: T[], b: T[]) => b.filter((x) => !a.some((y) => y.id === x.id))
const changed = <T extends { id: string | number }>(a: T[], b: T[]) => b.filter((x) => { const old = a.find((y) => y.id === x.id); return old && old !== x })

/** What an HR change means for the tables. People come first, because the rest points at them. */
function hrOps(a: State, b: State, hint?: Hint): Op[] {
  const ops: Op[] = []
  const row = (x: object) => ({ company_id: company, ...x })
  const put = (table: string, rows: object[]) => { if (rows.length) ops.push(() => ok(db.from(table).upsert(rows.map(row)))) }
  // Locking comes before the balances and advances it uses up, so nothing is used up when it fails.
  if (!a.locked && b.locked) ops.push(() => ok(db.rpc('lock_payroll', { p_month: PERIOD.key, p_slips: b.locked })))
  const joined = hint?.joined ? hint.as : ''
  if (joined) ops.push(() => ok(db.rpc('approve_joiner', { p_user: hint!.joined, p_person: joined, p_data: b.people.find((p) => p.id === joined), p_balances: b.balances[joined] ?? {} })))
  // Inserted, not written over: two people adding someone at once must not share an ID.
  const fresh = added(a.people, b.people).filter((p) => p.id !== joined)
  if (fresh.length) ops.push(() => ok(db.from('people').insert(fresh.map((p) => row({ id: p.id, data: p })))))
  put('people', changed(a.people, b.people).map((p) => ({ id: p.id, data: p })))
  if (!a.hr.id && b.hr.id) ops.push(() => ok(db.rpc('link_me', { p_person: b.hr.id })))
  if (a.balances !== b.balances) put('leave_balances', Object.keys(b.balances).filter((id) => id !== joined && a.balances[id] !== b.balances[id]).map((id) => ({ person_id: id, data: b.balances[id] })))
  if (a.attendance !== b.attendance) {
    const marks: object[] = []
    for (const [person_id, days] of Object.entries(b.attendance)) {
      const old = a.attendance[person_id] ?? {}
      if (old === days) continue
      for (const [day, data] of Object.entries(days)) if (old[day] !== data) marks.push({ person_id, day, data })
      const gone = Object.keys(old).filter((d) => !days[d])
      if (gone.length) ops.push(() => ok(db.from('attendance').delete().eq('company_id', company).eq('person_id', person_id).in('day', gone)))
    }
    put('attendance', marks)
  }
  put('leave_requests', [...added(a.requests, b.requests), ...changed(a.requests, b.requests)].map(({ id, person, state, ...data }) => ({ id, person_id: person, state, data })))
  for (const r of added(b.requests, a.requests)) ops.push(() => ok(db.rpc('withdraw_leave', { p_id: r.id })))
  if (a.targets !== b.targets) for (const month of Object.keys(b.targets)) {
    const old = a.targets[month] ?? {}, next = b.targets[month]!
    put('sales_targets', Object.keys(next).filter((id) => old[id] !== next[id]).map((id) => ({ month, person_id: id, amount: next[id] })))
    const gone = Object.keys(old).filter((id) => !next[id])
    if (gone.length) ops.push(() => ok(db.from('sales_targets').delete().eq('company_id', company).eq('month', month).in('person_id', gone)))
  }
  for (const x of added(b.sales, a.sales)) ops.push(() => ok(db.from('sales').delete().eq('company_id', company).eq('id', x.id)))
  const files = added(a.documents, b.documents)
  if (files.length) ops.push(() => ok(db.from('documents').insert(files.map(({ id, person, title, file, size, path, ask }) => row({ id, person_id: person || null, title, file, size, path, ask })))))
  for (const d of added(b.documents, a.documents)) ops.push(() => ok(db.from('documents').delete().eq('company_id', company).eq('id', d.id)), () => ok(db.storage.from('documents').remove([d.path])))
  const [was, now] = [monthOf(a), monthOf(b)]
  if (a.attendanceLocked !== b.attendanceLocked || (Object.keys(now) as (keyof typeof now)[]).some((k) => was[k] !== now[k]))
    put('months', [{ month: PERIOD.key, attendance_locked: b.attendanceLocked, data: now }])
  if (a.company.name !== b.company.name || JSON.stringify(settingsOf(a)) !== JSON.stringify(settingsOf(b)))
    ops.push(() => ok(db.from('companies').update({ name: b.company.name, settings: settingsOf(b) }).eq('id', company)))
  if (JSON.stringify(privateOf(a)) !== JSON.stringify(privateOf(b))) ops.push(() => ok(db.from('company_private').update({ data: privateOf(b) }).eq('company_id', company)))
  for (const j of changed(a.joiners, b.joiners)) ops.push(() => ok(db.from('joiners').update({ note: j.note ?? null }).eq('user_id', j.id)))
  if (!joined) for (const j of added(b.joiners, a.joiners)) ops.push(() => ok(db.from('joiners').delete().eq('user_id', j.id)))
  const entries = added(a.history, b.history).reverse()
  if (entries.length) ops.push(() => ok(db.from('history').insert(entries.map(({ id: _, person, ...data }) => row({ person_id: person, data })))))
  return ops
}
/** What someone changed about themselves. The database checks each of these again. */
function myOps(a: State, b: State): Op[] {
  const ops: Op[] = []
  for (const r of added(a.requests, b.requests)) ops.push(() => ok(db.rpc('ask_leave', { p_type: r.type, p_from: r.from, p_to: r.to, p_half: !!r.half, p_reason: r.reason })))
  for (const r of added(b.requests, a.requests)) ops.push(() => ok(db.rpc('withdraw_leave', { p_id: r.id })))
  for (const x of added(a.sales, b.sales)) ops.push(() => ok(db.rpc('add_sale', { p_day: x.day, p_amount: x.amount, p_customer: x.customer, p_note: x.note })))
  for (const x of added(b.sales, a.sales)) ops.push(() => ok(db.rpc('remove_sale', { p_id: x.id })))
  for (const d of changed(a.documents, b.documents)) ops.push(() => ok(db.rpc('agree_document', { p_id: d.id })))
  const [was, now] = [a, b].map((s) => s.people.find((p) => p.id === s.me))
  if (!was || !now || was === now) return ops
  if (was.details !== now.details) ops.push(() => ok(db.rpc('save_my_details', { p: now.details })))
  if (was.education !== now.education || was.work !== now.work) ops.push(() => ok(db.rpc('save_my_lists', { p_education: now.education, p_work: now.work })))
  if (was.lastDay && !now.lastDay) ops.push(() => ok(db.rpc('take_back_resignation', { p_why: b.history[0]?.remark ?? '' })))
  return ops
}

let queue: Promise<void> = Promise.resolve()
let failed = false
/** One change after the other, in the order they were made. */
function save(ops: Op[], again: boolean) {
  if (!ops.length) return
  waiting++
  changes++
  last = '' // what was loaded is no longer what is shown
  queue = queue.then(async () => {
    // After a failure the screen no longer matches what is saved, so what was built on it is dropped too.
    if (!failed) {
      const wrong = await attempt(async () => { for (const op of ops) await op() }, 'That wasn’t saved. Try again.')
      if (wrong) { failed = true; say(offline(wrong) || wrong.startsWith('There is no') ? 'No connection. Your last change wasn’t saved.' : wrong) }
    }
    waiting--
    if (waiting) return
    if (failed || again) { failed = false; await attempt(refresh) }
  })
}
/** Waits until everything so far is saved. */
export const saved = () => queue

// ---- Files

/** The sample keeps files only while the page is open. */
const kept = new Map<string, Blob>()
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')
/** Stores a file. Gives back where it is, or what went wrong. */
export async function addFile(folder: string, ending: string, file: Blob, type: string): Promise<{ path: string } | { wrong: string }> {
  const path = `${REAL ? company : 'sample'}/${folder || 'company'}/${newId()}.${ending}`
  if (!REAL) { kept.set(path, file); return { path } }
  const wrong = await attempt(() => ok(db.storage.from('documents').upload(path, file, { contentType: type })), 'The file wasn’t added. Try again.')
  return wrong ? { wrong } : { path }
}
export async function readFile(path: string): Promise<Blob | string> {
  if (!REAL) return kept.get(path) ?? ''
  let file: Blob | null = null
  const wrong = await attempt(async () => { file = await ok(db.storage.from('documents').download(path)) }, 'The file couldn’t be opened. Try again.')
  return file ?? wrong
}

// ---- Signing in

/** Asks the login service, supabase/functions/account. */
async function account<T>(body: object): Promise<T> {
  const { data, error } = await db.functions.invoke('account', { body })
  if (error) throw error
  if (data.wrong) throw new Told(data.wrong)
  return data as T
}
const asEmail = (login: string) => (/^[+\d\s-]+$/.test(login) ? login.replace(/\D/g, '').slice(-10) + '@mobile.invalid' : login.trim().toLowerCase())
const enter = async (login: string, password: string) => {
  const { error } = await db.auth.signInWithPassword({ email: asEmail(login), password })
  if (error?.code === 'invalid_credentials') throw new Told('The login or the password is wrong.')
  if (error?.status === 429) throw new Told('Too many tries. Wait a few minutes.')
  if (error) throw error
}
export const signIn = (login: string, password: string) => attempt(async () => { await enter(login, password); await refresh() })
export const signUp = (login: string, password: string) => attempt(async () => { await account({ do: 'signup', login, password }); await enter(login, password) })
export const signOut = async () => {
  await queue
  await db.auth.signOut({ scope: 'local' })
  last = ''
  useStore.setState(blank())
  useCloud.setState({ stage: 'out', login: '' })
}
export const changePassword = (old: string, next: string) => attempt(async () => {
  const { error: no } = await db.auth.signInWithPassword({ email: asEmail(useCloud.getState().login), password: old })
  if (no) throw no.code === 'invalid_credentials' ? new Told('That isn’t your current password.') : no
  await choosePassword(next)
})
const choosePassword = async (password: string) => {
  const { error } = await db.auth.updateUser({ password, data: { first: false } })
  if (error) throw ['weak_password', 'same_password'].includes(error.code ?? '') ? new Told(error.code === 'same_password' ? 'Choose a password that is different from the old one.' : 'That password is too easy to guess. Choose another.') : error
}
export const firstOwnPassword = (password: string) => attempt(async () => { await choosePassword(password); await refresh() })

// ---- Companies and joining

export const startCompany = (c: NewCompany, period: string) => attempt(async () => {
  const s = newCompany(c)
  await ok(db.rpc('create_company', { p_name: c.name, p_hr: c.hr, p_settings: settingsOf(s, period), p_private: privateOf(s) }))
  await refresh()
})
export interface CodeInfo { name: string; departments: string[]; designations: string[] }
/** The company a code belongs to, or what is wrong. */
export async function findCompany(code: string): Promise<CodeInfo | string> {
  let found: CodeInfo | null = null
  const wrong = await attempt(async () => { found = (await account<{ company: CodeInfo | null }>({ do: 'code', code })).company })
  return wrong || (found ?? 'This code doesn’t work. Ask HR for the latest one.')
}
export const join = (code: string, form: JoinForm) => attempt(async () => {
  const name = await ok(db.rpc('send_join', { p_code: code, p_data: { ...form, sent: TODAY } }))
  if (!name) throw new Told('This code doesn’t work any more. Ask HR for the latest one.')
  await refresh()
})
export const fixJoin = ({ name, role, department, since, details }: JoinForm) => attempt(async () => {
  await ok(db.rpc('fix_join', { p_data: { name, role, department, since, details, sent: TODAY } }))
  await refresh()
})
export const freshCode = () => attempt(async () => { const joinCode = (await ok(db.rpc('new_join_code'))) as string; changes++; last = ''; useStore.setState({ joinCode }) })
/** Their first login, or a new first password. Gives back what they sign in with. */
export async function giveLogin(person: string, password: string): Promise<{ login: string } | { wrong: string }> {
  let login = ''
  const wrong = await attempt(async () => { await queue; login = (await account<{ login: string }>({ do: 'give', person, password })).login; await refresh() })
  return wrong ? { wrong } : { login }
}
export const setHr = (user: string, on: boolean) => attempt(async () => { await ok(db.rpc('set_hr', { p_user: user, p_on: on })); await refresh() })

/** Opens the next month. The company's month changes last, so stopping halfway loses nothing. */
export const startNextMonth = () => attempt(async () => {
  await queue
  const s = useStore.getState()
  const n = nextMonth(s)
  await ok(db.from('months').upsert({ company_id: company, month: n.month, data: { extras: n.extras, extrasChecked: false, files: {}, held: [], sheet: null, unlockReason: '' } }))
  await ok(db.from('people').upsert(n.people.map((p) => ({ company_id: company, id: p.id, data: p }))))
  await ok(db.from('company_private').update({ data: privateOf({ ...s, otherPayments: n.otherPayments }) }).eq('company_id', company))
  await ok(db.from('companies').update({ settings: { ...settingsOf(s, n.month), rules: n.rules, plannedRules: n.plannedRules } }).eq('id', company))
  if (!openPeriod(n.month)) throw new Told('This browser blocks saving, so the next month can’t open here.')
})

// ---- Staying up to date

const EVERY = 30_000
if (REAL) {
  saveWith((a, b, hint) => (b.viewer === 'hr' ? save(hrOps(a, b, hint), !!hint) : save(myOps(a, b), true)))
  void open()
  const look = () => {
    if (document.visibilityState !== 'visible' || waiting) return
    if (indiaToday() !== TODAY) return location.reload()
    if (useCloud.getState().stage === 'in') void attempt(refresh)
  }
  document.addEventListener('visibilitychange', look)
  setInterval(look, EVERY)
  addEventListener('beforeunload', (e) => { if (waiting) e.preventDefault() })
}
export const retry = () => { useCloud.setState({ stage: 'loading' }); void open() }
