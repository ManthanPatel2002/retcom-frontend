import { describe, expect, it } from 'vitest'
import { ciTxt, pctTxt, reproView, rTxt } from '../hub'
import { BtLineage } from '../schemas'

describe('paper hub formatting', () => {
  it('formats rates, R multiples and ranges', () => {
    expect(pctTxt(0.4567)).toBe('45.7%')
    expect(pctTxt(0)).toBe('0.0%')
    expect(pctTxt(null)).toBe('–')
    expect(rTxt(0.2)).toBe('+0.20R')
    expect(rTxt(-0.125)).toBe('-0.13R')
    expect(rTxt(undefined)).toBe('–')
    expect(ciTxt([0.36, 0.54])).toBe('95% range 36%–54%')
    expect(ciTxt(null)).toBe('not enough trades for a range')
  })
})

describe("backtest reproducibility view (backtest-lineage.v2)", () => {
  const lineage = {
    reproducibility: { complete: false, missing: ["bars not pinned to a dataset snapshot (backtest --snapshot)"], caveats: ["universe: 5 of 20 sessions outside the point-in-time history used the static list (survivorship bias)"] },
    universe: { source: "universe_history", survivorship_biased: true, point_in_time: { days: 20, days_point_in_time: 15, days_static_fallback: 5, sha256: "sha256:ab" } },
    bars: { snapshot: null },
    execution: { volume_cap: { max_participation: "0.05", on_short: "partial", missing_volume: "reject" }, position_value: "500000", liquidity_events: { entry_capped: 2 } },
    extra_block_the_hub_ignores: { x: 1 },
  };

  it("parses a manifest and says what is not pinned", () => {
    const l = BtLineage.parse(lineage);
    const v = reproView(l);
    expect(v.complete).toBe(false);
    expect(v.headline).toContain("1 input not pinned");
    expect(v.points).toContain("Universe: point-in-time on 15 of 20 sessions (5 used today's list).");
    expect(v.points).toContain("Fills capped at 5.0% of bar volume.");
    expect(v.points.some((p) => p.startsWith("Missing: bars not pinned"))).toBe(true);
  });

  it("handles reports from before the manifest", () => {
    expect(reproView(undefined).complete).toBeNull();
    const old = BtLineage.parse({ reproducibility: { complete: true, missing: [], caveats: [] } });
    expect(reproView(old).points).toEqual(["Bars not pinned to a dataset snapshot."]);
    expect(BtLineage.safeParse({ reproducibility: { complete: "yes", missing: [], caveats: [] } }).success).toBe(false);
  });
});
