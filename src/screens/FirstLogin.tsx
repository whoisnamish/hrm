import { useEffect, useRef, useState } from 'react'
import { REAL } from '@/clock'
import { giveLogin } from '@/cloud'
import { mobileText } from '@/lib/format'
import { firstPassword } from '@/store'
import type { Person } from '@/types'

/** Gives someone a first password, or a new one, and shows it once. */
export function FirstLogin({ person }: { person: Person }) {
  const [password] = useState(firstPassword)
  const [got, setGot] = useState<{ login: string } | { wrong: string } | null>(REAL ? null : { login: person.id })
  const asked = useRef(false)
  useEffect(() => {
    if (!REAL || asked.current) return
    asked.current = true
    void giveLogin(person.id, password).then(setGot)
  }, [person.id, password])
  if (!got) return <p className="soft" role="status">Making the login</p>
  if ('wrong' in got) return <p className="bad" role="alert">{got.wrong}</p>
  return (
    <>
      <p className="soft">They sign in with {/^\d{10}$/.test(got.login) ? mobileText(got.login) : got.login}. First password:</p>
      <p className="password">{password}</p>
      <p className="soft">Pass it on. They’ll choose their own when they sign in.</p>
    </>
  )
}
