/**
 * Logins. Supabase's own sign-up needs a working email service, so people are signed up here instead.
 * Someone without an email signs in with their mobile. It is kept as an address that can never receive mail.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const url = Deno.env.get('SUPABASE_URL')!
// Newer projects name their secret keys. The service role key is the older kind.
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class Wrong extends Error {}

const address = (login: unknown) => {
  const v = String(login ?? '').trim().toLowerCase()
  const mobile = v.replace(/\D/g, '').slice(-10)
  if (/^[+\d\s-]+$/.test(v) && /^[6-9]\d{9}$/.test(mobile)) return `${mobile}@mobile.invalid`
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length < 200 && !v.endsWith('.invalid')) return v
  throw new Wrong('Enter an email or a 10-digit mobile number.')
}
const strong = (p: unknown) => {
  if (typeof p !== 'string' || p.length < 8 || p.length > 72) throw new Wrong('Use 8 to 72 characters for the password.')
  return p
}
const limit = async (who: string, max: number) => {
  const { data, error } = await admin.rpc('may_try', { p_who: who, p_max: max })
  if (error) throw error
  if (!data) throw new Wrong('Too many tries. Wait an hour, then try again.')
}
const create = async (login: unknown, password: unknown, first: boolean) => {
  const { data, error } = await admin.auth.admin.createUser({ email: address(login), password: strong(password), email_confirm: true, user_metadata: { first } })
  if (error?.code === 'email_exists') throw new Wrong(first ? 'This mobile already has a login. Ask them to use “Join your company” instead.' : 'This already has a login. Sign in instead.')
  if (error?.code === 'weak_password') throw new Wrong('That password is too easy to guess. Choose another.')
  if (error) throw error
  return data.user.id
}

/** HR gives a person their first login, or a new first password. */
async function give(req: Request, person: string, password: unknown) {
  const { data: who } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''))
  if (!who.user) throw new Wrong('Sign in again.')
  const { data: hr } = await admin.from('members').select('company_id').eq('user_id', who.user.id).eq('role', 'hr').maybeSingle()
  if (!hr) throw new Wrong('Only HR can do this.')
  const company_id = hr.company_id
  const { data: p } = await admin.from('people').select('data').match({ company_id, id: person }).maybeSingle()
  if (!p) throw new Wrong('This person isn’t saved yet. Try again in a moment.')
  const { data: has } = await admin.from('members').select('user_id').match({ company_id, person_id: person }).maybeSingle()
  if (has?.user_id === who.user.id) throw new Wrong('Change your own password from your picture at the top.')
  if (has) {
    const { data, error } = await admin.auth.admin.updateUserById(has.user_id, { password: strong(password), user_metadata: { first: true } })
    if (error) throw error
    return { login: data.user.email!.replace('@mobile.invalid', '') }
  }
  const login = p.data.details?.mobile
  const user_id = await create(login, password, true)
  const { error } = await admin.from('members').insert({ user_id, company_id, person_id: person, role: 'employee', name: p.data.name })
  if (error) { await admin.auth.admin.deleteUser(user_id); throw error }
  return { login }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const b = await req.json()
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim() || 'unknown'
    if (b.do === 'code') {
      await limit('code ' + ip, 40)
      const { data, error } = await admin.rpc('company_by_code', { p_code: String(b.code ?? '') })
      if (error) throw error
      return answer({ company: data })
    }
    if (b.do === 'signup') {
      const email = address(b.login); strong(b.password)
      await limit('signup ' + ip, 40)
      await create(email.endsWith('@mobile.invalid') ? email.slice(0, 10) : email, b.password, false)
      return answer({ ok: true })
    }
    if (b.do === 'give') return answer(await give(req, String(b.person ?? ''), b.password))
    throw new Wrong('Unknown request.')
  } catch (e) {
    if (e instanceof Wrong) return answer({ wrong: e.message }) // expected, shown to the person as it is
    console.error(e)
    return answer({ wrong: 'Something went wrong on our side. Try again.' }, 500)
  }
})
