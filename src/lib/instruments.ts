import type { Instrument } from './schemas'

type Idea = { symbol: string; exchange: string; segment: string }

/**
 * The share an advisor idea is about. Ideas use the plain symbol (RELIANCE); the NSE list has
 * RELIANCE-EQ. Same rule as `find_token` in the backend. Options and futures ideas carry only the
 * underlying's name, so they never match here: a wrong instrument would be worse than none.
 */
export function shareOf(idea: Idea, found: Instrument[]): Instrument | undefined {
  if (idea.segment !== 'delivery' && idea.segment !== 'intraday') return undefined
  const shares = found.filter((i) => i.kind === 'EQ' && i.exchange === idea.exchange)
  return shares.find((i) => i.symbol === `${idea.symbol}-EQ`) ?? shares.find((i) => i.symbol === idea.symbol)
}
