// Contract test: fixtures are real backend outputs (retcom.agents_api.service on a backtest DB),
// so a backend shape change fails here instead of as "Unexpected response" in the app.
import { describe, expect, it } from 'vitest'
import * as S from '../schemas'
import agents from './fixtures/agents-agents.json'
import factory from './fixtures/agents-factory.json'
import leaderboard from './fixtures/agents-leaderboard.json'
import skills from './fixtures/agents-skills.json'
import workspace from './fixtures/agents-workspace.json'

describe('agent API schemas', () => {
  it('parse the backend payloads', () => {
    const a = S.Agents.parse(agents)
    expect(a.items.map((x) => x.agent)).toEqual([...S.AGENT_IDS])
    const w = S.Workspace.parse(workspace)
    expect(w.strategies.length).toBeGreaterThan(0)
    const f = S.Factory.parse(factory)
    expect(f.matrix).toHaveLength(5)
    expect(Object.keys(f.split)).toEqual(['develop', 'validate', 'test'])
    expect(S.Skills.parse(skills).total).toBeGreaterThan(20)
    expect(S.AgentLeaderboard.parse(leaderboard).items).toHaveLength(5)
  })

  it('parses a consensus decision and rejects an unknown agent id', () => {
    const c = S.Consensus.parse({
      run_id: 'r1',
      items: [
        {
          decision_id: 'd1', symbol: 'ABC', horizon: 'swing',
          votes: [{ agent: 'technical-trader', signed: '0.72', weight: '0.2', source: 'candidate' }],
          score: '0.144', threshold: '0.35', final: 'no_trade', size_mult: '0', tranches: 1,
          rule: 'BELOW_THRESHOLD', reason: 'score below the swing bar', candidate_id: null, status: 'proposed', rec_id: null,
        },
      ],
    })
    expect(c.items[0]?.rule).toBe('BELOW_THRESHOLD')
    expect(S.AgentId.safeParse('risk-manager').success).toBe(false)
  })
})
