// Display formatting for the Paper Trading area (statistics only; money uses lib/decimal).
export const pctTxt = (x: number | null | undefined, dp = 1): string =>
  x === null || x === undefined ? '–' : `${(x * 100).toFixed(dp)}%`
export const rTxt = (x: number | null | undefined): string =>
  x === null || x === undefined ? '–' : `${x >= 0 ? '+' : ''}${x.toFixed(2)}R`
export const ciTxt = (ci: readonly [number, number] | null | undefined): string =>
  ci ? `95% range ${pctTxt(ci[0], 0)}–${pctTxt(ci[1], 0)}` : 'not enough trades for a range'
