// Display-only formatting. Amounts stay strings; Intl formats them without float math.
export function formatMoney(amount: string, currency: string): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(
    amount as Intl.StringNumericLiteral,
  )
}

// Backend sends UTC; convert to the viewer's local time zone only here.
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}
