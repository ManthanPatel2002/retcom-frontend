import { describe, expect, it } from "vitest";
import { AdvisorUiEvent, WsMessage } from "../schemas";
import fixture from "./fixtures/ui_event.v1.json";

// The fixture is a byte-identical copy of stock-market tests/contracts/ui_event.v1.json, produced
// from the real publishers (stock-market tests/advisor/test_ui_events.py checks the copy matches).
const LABEL: Record<string, "agent" | "recs"> = {
  "ui:agent": "agent",
  "ui:recs": "recs",
};

describe("ui-event.v1 contract", () => {
  it("parses every real event as the WebSocket delivers it", () => {
    for (const e of fixture) {
      const msg = WsMessage.parse({
        ch: LABEL[e.ch],
        ts: e.data.at,
        data: e.data,
      });
      expect("ch" in msg && msg.ch).toBe(LABEL[e.ch]);
    }
    const rec = fixture.find((e) => e.data.kind === "rec_proposed");
    expect(rec && AdvisorUiEvent.parse(rec.data).side).toBe("BUY");
  });

  it("knows every field the stock-market sends", () => {
    const known = new Set(Object.keys(AdvisorUiEvent.shape));
    const unknown = fixture
      .flatMap((e) => Object.keys(e.data))
      .filter((k) => !known.has(k));
    expect(unknown).toEqual([]);
  });

  it("accepts an event sent before the contract (no schema_version)", () => {
    const old = {
      at: "2026-12-01T10:00:00+00:00",
      type: "run",
      kind: "run_ok",
      text: "eod run ok",
    };
    expect(AdvisorUiEvent.parse(old).schema_version).toBeUndefined();
  });

  it("rejects a malformed event", () => {
    expect(() =>
      AdvisorUiEvent.parse({ at: "x", type: "trade", kind: "k" }),
    ).toThrow();
    expect(() =>
      AdvisorUiEvent.parse({
        at: "x",
        type: "rec",
        kind: "rec_proposed",
        side: "buy",
      }),
    ).toThrow();
  });
});
