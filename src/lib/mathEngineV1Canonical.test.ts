import { describe, expect, it } from "vitest";
import { makeTreeKey } from "./mathEngineV1";
import { canonicalizeBatchHand, canonicalizeBatchMany } from "./mathEngineV1Canonical";

const metadata = {
  treeKey: "v1-control",
  solverName: "konor-mtt-solver-service",
  solverVersion: "local-test",
  model: "dcfr-action-ev",
  kind: "solver" as const,
  unit: "chips" as const,
  simulations: null,
  errorBoundBb: null,
  assumptions: ["fixed tree", "solver action EVs only"],
  player: 0,
};

describe("canonicalizeBatchHand", () => {
  it("rebases zero-sum values after a bet and raise without charging sunk chips twice", () => {
    const meta = { ...metadata, zeroSumChipRoot: { startingPot: 6, effectiveStack: 20 } };
    const event = { type: "decision", player: 0, stacks: [18, 14], pot: 14,
      actions: [{ kind: "fold" }, { kind: "call" }], action_evs: [-5, -9] };
    const solve = (e: typeof event) => canonicalizeBatchHand({ events: [e] }, meta);
    expect(solve(event).decisionNodes?.[0].actionEvs).toEqual({ fold: 0, call: -4 });
    expect(solve({ ...event, action_evs: [-5, 9] }).actions[1].ev).toBe(14);
    expect(() => solve({ ...event, pot: 13 })).toThrow("ledger");
    expect(() => solve({ ...event, action_evs: [0, 0] })).toThrow("baseline");
  });
  it("isolates repeated river decisions and rejects duplicate sizes within one", () => {
    const event = { type: "decision", street: "river", player: 0, combo: "AsAc",
      actions: [{ kind: "raise", amount_to: 9 }], action_evs: [1] };
    const result = canonicalizeBatchHand({ events: [event, { ...event, action_evs: [2] }] }, metadata);
    expect(result.decisionNodes?.map(n => n.actionEvs["raise:9"])).toEqual([1, 2]);
    expect(() => canonicalizeBatchHand({ events: [{ ...event,
      actions: [...event.actions, ...event.actions], action_evs: [1, 2] }] }, metadata)).toThrow("Duplicate solver");
  });
  it("keeps every numeric legal alternative with provenance", () => {
    const result = canonicalizeBatchHand({
      events: [{ type: "decision", street: "river", player: 0, combo: "AsAc", actions: [{ kind: "check" }, { kind: "bet", amount_to: 3 }], action_evs: [1, 2.5], frequencies: [0.25, 0.75] }],
    }, metadata);
    expect(result.actions.map((action) => action.ev)).toEqual([1, 2.5]);
    expect(result.decisionNodes?.[0].actionEvs).toEqual({ check: 1, "bet:3": 2.5 });
    expect(result.decisionNodes?.[0].actionFrequencies).toEqual({ check: 0.25, "bet:3": 0.75 });
    expect(result.actions.every((action) => action.kind === "solver")).toBe(true);
    expect(result.actions.map((action) => action.frequency)).toEqual([0.25, 0.75]);
  });

  it("rejects missing or mismatched action EVs", () => {
    expect(() => canonicalizeBatchHand({ events: [{ type: "decision", actions: [{ kind: "check" }], action_evs: null }] }, metadata)).toThrow();
    expect(() => canonicalizeBatchHand({ events: [{ type: "decision", actions: [{ kind: "check" }], action_evs: [Number.NaN] }] }, metadata)).toThrow();
  });

  it("can isolate a complete hero seat from an opponent event without EV", () => {
    const result = canonicalizeBatchHand({ events: [
      { type: "decision", player: 0, actions: [{ kind: "check" }], action_evs: [1] },
      { type: "decision", player: 1, actions: [{ kind: "call" }], action_evs: null },
    ] }, metadata);
    expect(result.actions).toHaveLength(1);
  });

  it("canonicalizes several complete hands without sharing tree keys", () => {
    const results = canonicalizeBatchMany([
      { events: [{ type: "decision", player: 0, actions: [{ kind: "check" }], action_evs: [1] }] },
      { events: [{ type: "decision", player: 0, actions: [{ kind: "bet" }], action_evs: [2] }] },
    ], metadata);
    expect(results.map((item) => item.treeKey)).toEqual([
      makeTreeKey({ parentTreeKey: "v1-control", sampleIndex: 0 }),
      makeTreeKey({ parentTreeKey: "v1-control", sampleIndex: 1 }),
    ]);
  });

  it("normalizes node-local frequencies and keeps the compatibility view unambiguous", () => {
    const result = canonicalizeBatchHand({ events: [
      { type: "decision", player: 0, combo: "AsAc", actions: [{ kind: "check" }, { kind: "bet" }], action_evs: [1, 2], frequencies: [2, 6] },
      { type: "decision", player: 0, combo: "KsKc", actions: [{ kind: "check" }, { kind: "bet" }], action_evs: [3, 4], frequencies: [1, 1] },
    ] }, metadata);
    expect(result.decisionNodes?.[0].actionFrequencies).toEqual({ check: 0.25, bet: 0.75 });
    expect(result.decisionNodes?.[1].actionFrequencies).toEqual({ check: 0.5, bet: 0.5 });
    expect(result.actions.every((action) => action.frequency === null)).toBe(true);
  });

  it("rejects non-positive frequency totals", () => {
    expect(() => canonicalizeBatchHand({ events: [{ type: "decision", player: 0, actions: [{ kind: "check" }], action_evs: [1], frequencies: [0] }] }, metadata)).toThrow("positive finite sum");
  });
});
