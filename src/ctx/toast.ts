import { createContext, useContext } from 'react'

export type Push = (text: string, kind?: 'ok' | 'bad') => void
export const ToastCtx = createContext<Push>(() => undefined)
export const useToast = (): Push => useContext(ToastCtx)

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.'
}
