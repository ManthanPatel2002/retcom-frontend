import { describe, expect, it } from "vitest";
import { FUNDS_FIELDS, Funds, WsMessage } from "../schemas";
import fixture from "./fixtures/paper_funds.v1.json";

// Byte-identical copy of backend tests/contracts/paper_funds.v1.json, produced from a real
// PaperCore scenario (backend tests/paper/test_paper_funds_contract.py checks the copy).
describe("paper-funds.v1 contract", () => {
  it("parses every real view, over REST and the WebSocket", () => {
    for (const f of fixture) {
      expect(Funds.parse(f).schema_version).toBe("paper-funds.v1");
      expect(WsMessage.safeParse({ ch: "funds", account_id: "u1-main", data: f }).success).toBe(true);
    }
  });

  it("knows every field the backend sends", () => {
    const known = new Set(FUNDS_FIELDS);
    expect(fixture.flatMap((f) => Object.keys(f)).filter((k) => !known.has(k))).toEqual([]);
  });

  it("accepts a pre-contract view and rejects broken ones", () => {
    expect(Funds.safeParse({ currency: "INR", cash: "100", stale: "1" }).success).toBe(true);
    expect(Funds.safeParse({ currency: "INR", cash: "1,000" }).success).toBe(false);
    expect(Funds.safeParse({ currency: "INR", cash: "1", kill_switch: "yes" }).success).toBe(false);
    expect(Funds.safeParse({ currency: "INR", cash: "1", schema_version: "paper-funds.v9" }).success).toBe(false);
  });
});
