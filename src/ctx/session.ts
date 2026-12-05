import { createContext, useContext } from 'react'
import type { Account, User } from '../lib/schemas'

export interface Session {
  user: User | null
  loading: boolean
  accounts: Account[]
  account: Account | null
  setAccountId: (id: string) => void
  refreshAccounts: () => void
  signOut: () => Promise<void>
}

export const SessionCtx = createContext<Session | null>(null)

export function useSession(): Session {
  const s = useContext(SessionCtx)
  if (!s) throw new Error('SessionProvider missing')
  return s
}

/** Selected account id; components under the shell can rely on it. */
export function useAccountId(): string {
  const { account } = useSession()
  if (!account) throw new Error('no account selected')
  return account.id
}
