import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { type Session, SessionCtx } from '../ctx/session'
import { api } from './http'

const KEY = 'retcom.account' // only the selected account id (not a secret) is remembered

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const me = useQuery({ queryKey: ['me'], queryFn: api.me, retry: false })
  const user = me.data ?? null
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: api.accounts, enabled: !!user })
  const [accountId, setAccountId] = useState<string | null>(() => sessionStorage.getItem(KEY))
  const list = useMemo(() => accounts.data ?? [], [accounts.data])
  const account = list.find((a) => a.id === accountId) ?? list[0] ?? null

  useEffect(() => {
    if (account) sessionStorage.setItem(KEY, account.id)
  }, [account])

  const value: Session = {
    user,
    loading: me.isLoading,
    accounts: list,
    account,
    setAccountId,
    refreshAccounts: () => void qc.invalidateQueries({ queryKey: ['accounts'] }),
    signOut: async () => {
      await api.logout().catch(() => undefined)
      sessionStorage.removeItem(KEY)
      setAccountId(null)
      await qc.cancelQueries()
      // Set, not cleared: this tells the open page that nobody is signed in, so it shows the login
      // form. Everything else the user has loaded is then dropped.
      qc.setQueryData(['me'], null)
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    },
  }
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}
