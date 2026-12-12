import { describe, expect, it } from "vitest";
import { EngineEvent, PAPER_EVENT_KINDS, WsMessage } from "../schemas";
import fixture from "./fixtures/paper_event.v1.json";

// The fixture is a byte-identical copy of stock-market tests/contracts/paper_event.v1.json,
// produced from real paper-engine scenarios (stock-market tests/sim/test_paper_events.py checks
// the copy matches).
describe("paper-event.v1 contract", () => {
  it("parses every real event as the WebSocket delivers it", () => {
    for (const e of fixture) {
      const msg = WsMessage.parse({ ch: "account", data: e });
      expect("ch" in msg && msg.ch).toBe("account");
      expect(EngineEvent.parse(e).schema_version).toBe("paper-event.v1");
    }
  });

  it("knows every kind the engine sends", () => {
    const known = new Set<string>(PAPER_EVENT_KINDS);
    expect(fixture.map((e) => e.kind).filter((k) => !known.has(k))).toEqual([]);
  });

  it("accepts an event sent before the contract and rejects a broken one", () => {
    const old = { kind: "fill", ts: "2026-12-01T10:00:00+05:30", account_id: "u1", data: {} };
    expect(EngineEvent.safeParse(old).success).toBe(true);
    expect(EngineEvent.safeParse({ ...old, account_id: "" }).success).toBe(false);
    expect(EngineEvent.safeParse({ ...old, schema_version: "paper-event.v9" }).success).toBe(false);
    expect(WsMessage.safeParse({ ch: "account", data: { kind: "fill" } }).success).toBe(false);
  });
});
