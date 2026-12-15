import { describe, expect, it, vi } from "vitest";
import { SolverHttpAdapter, SolverHttpError, validateExplicitBatchSamples } from "./mathEngineV1Adapter";

function response(body: unknown, init: Partial<Response> = {}) {
  return new Response(JSON.stringify(body), { status: 200, ...init });
}

describe("SolverHttpAdapter", () => {
  it("rejects provably invalid explicit samples before HTTP", () => {
    expect(() => validateExplicitBatchSamples('board = "Qs Jh 2h 3c 4d"\noop_range = "AsAc,AhAd"\nip_range = "KsKc,KhKc"', [
      { oop_cards: ["As", "Ac"], ip_cards: ["Qh", "Qd"] },
    ])).toThrow("outside explicit configured range");
    expect(() => validateExplicitBatchSamples('board = "Qs Jh 2h 3c 4d"\noop_range = "AsAc"\nip_range = "KsKc"', [
      { oop_cards: ["Qs", "Ac"], ip_cards: ["Ks", "Kc"] },
    ])).toThrow("conflicts with board");
  });

  it("leaves standard range notation to the Rust parser", () => {
    expect(() => validateExplicitBatchSamples('board = "Qs Jh 2h 3c 4d"\noop_range = "AA,AKs"\nip_range = "KK+"', [
      { oop_cards: ["As", "Ac"], ip_cards: ["Ks", "Kc"] },
    ])).not.toThrow();
  });

  it("preflights and rejects a tree over the local RAM budget", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response({ estimated_peak_bytes: 900, solver_storage_bytes: 100, nodes: { total: 1, decision: 1, chance: 0, fold: 0, showdown: 0 } }));
    const adapter = new SolverHttpAdapter({ fetchImpl, timeoutMs: 1000 });
    await expect(adapter.assertBudget("[tree]", { availableRamBytes: 1000, reserveBytes: 200, estimatedPeakBytes: 0 })).rejects.toThrow("memory budget");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("sends a batch only after a successful preflight", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ estimated_peak_bytes: 100, solver_storage_bytes: 10, nodes: { total: 1, decision: 1, chance: 0, fold: 0, showdown: 0 } }))
      .mockResolvedValueOnce(response({ hands: [], iterations: 1 }));
    const adapter = new SolverHttpAdapter({ fetchImpl });
    await expect(adapter.batch({ config_toml: "[tree]", samples: [] }, { availableRamBytes: 1000, reserveBytes: 100, estimatedPeakBytes: 0 })).resolves.toEqual({ hands: [], iterations: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("preserves solver HTTP errors without exposing request bodies", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response({ error: "bad config" }, { status: 400 }));
    const adapter = new SolverHttpAdapter({ fetchImpl });
    await expect(adapter.preflight("secret-like config")).rejects.toEqual(expect.objectContaining({ status: 400 } satisfies Partial<SolverHttpError>));
  });

  it("canonicalizes one returned solver hand", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response({ hands: [{ events: [{ type: "decision", street: "river", player: 0, combo: "AsAc", actions: [{ kind: "check" }], action_evs: [1.5] }], error: null }] }));
    const adapter = new SolverHttpAdapter({ fetchImpl });
    const result = await adapter.batchCanonical({ config_toml: "[tree]", samples: [] }, {
      treeKey: "v1-control", solverName: "test", solverVersion: "1", model: "dcfr", kind: "solver", unit: "chips", simulations: null, errorBoundBb: null, assumptions: ["fixed tree"],
    });
    expect(result.actions[0].ev).toBe(1.5);
  });

  it("canonicalizes a multi-hand batch independently", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response({ hands: [
      { events: [{ type: "decision", player: 0, actions: [{ kind: "check" }], action_evs: [1] }] },
      { events: [{ type: "decision", player: 0, actions: [{ kind: "bet" }], action_evs: [2] }] },
    ] }));
    const adapter = new SolverHttpAdapter({ fetchImpl });
    const results = await adapter.batchCanonicalMany({ config_toml: "[tree]", samples: [] }, { ...{
      treeKey: "v1-batch", solverName: "test", solverVersion: "1", model: "dcfr", kind: "solver", unit: "chips", simulations: null, errorBoundBb: null, assumptions: ["fixed tree"],
    }});
    expect(results).toHaveLength(2);
  });
});
