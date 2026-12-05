// Provider for the single live WebSocket store (see ctx/live.ts).
import { type ReactNode, useEffect, useState } from 'react'
import { LiveCtx, LiveStore } from '../ctx/live'

export function LiveProvider({ account, children }: { account: string | null; children: ReactNode }) {
  const [store] = useState(() => new LiveStore())
  useEffect(() => {
    store.start()
    return () => store.stop()
  }, [store])
  useEffect(() => store.setAccount(account), [store, account])
  return <LiveCtx.Provider value={store}>{children}</LiveCtx.Provider>
}
