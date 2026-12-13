import { describe, expect, it } from "vitest";
import { canStartSolve, MathQueue, MemoryCheckpointStore, makeTreeKey, validateMathResult } from "./mathEngineV1";

const result = (treeKey: string) => ({
  schemaVersion: "sharky-math-v1" as const,
  treeKey,
  solver: { name: "test-solver", version: "0.1" },
  kind: "exact" as const,
  unit: "bb" as const,
  model: "terminal-showdown-enumeration",
  simulations: null,
  errorBoundBb: 0,
  assumptions: ["fixed public state", "all legal alternatives enumerated"],
  actions: [
    { action: "fold", ev: 0, kind: "exact" as const, frequency: 0.1 },
    { action: "call", ev: 1.25, kind: "exact" as const, frequency: 0.4 },
    { action: "raise", ev: 2.5, kind: "exact" as const, frequency: 0.5 },
  ],
  completedAt: new Date(0).toISOString(),
});

describe("SHARKY Math Engine V1", () => {
  it("creates a stable key independent of object key order", () => {
    expect(makeTreeKey({ board: ["Ah"], pot: 4 })).toBe(makeTreeKey({ pot: 4, board: ["Ah"] }));
    expect(makeTreeKey({ config: { stack: 20, pot: 4 } })).toBe(makeTreeKey({ config: { pot: 4, stack: 20 } }));
  });

  it("uses versioned SHA-256 keys for distinct canonical trees", () => {
    const first = makeTreeKey({ board: ["Ah", "Kd"], pot: 4 });
    const second = makeTreeKey({ board: ["Ah", "Kd"], pot: 5 });
    expect(first).toMatch(/^v3-[0-9a-f]{64}$/);
    expect(second).toMatch(/^v3-[0-9a-f]{64}$/);
    expect(first).not.toBe(second);
  });

  it("rejects malformed current-version tree keys while retaining legacy reads", () => {
    expect(() => validateMathResult(result("v3-not-a-digest"))).toThrow("SHA-256");
    expect(() => validateMathResult(result("v2-legacy-key"))).not.toThrow();
  });

  it("validates provenance and every action EV", () => {
    expect(() => validateMathResult(result("v1-test"))).not.toThrow();
    expect(() => validateMathResult({ ...result("v1-test"), actions: [] })).toThrow();
    expect(() => validateMathResult({ ...result("v1-test"), actions: [{ action: "fold", ev: Number.NaN, kind: "exact", frequency: null }] })).toThrow();
  });

  it("deduplicates queued trees and resumes from a checkpoint", () => {
    const store = new MemoryCheckpointStore();
    const first = new MathQueue(store);
    const tree = makeTreeKey({ hand: ["As", "Kd"], pot: 3 });
    const queued = first.enqueue(tree, 5);
    expect(first.enqueue(tree, 1).id).toBe(queued.id);
    const running = first.next();
    expect(running?.status).toBe("running");
    first.complete(running!.id, result(tree));
    const resumed = new MathQueue(store);
    expect(resumed.getResult(tree)?.actions).toHaveLength(3);
    expect(resumed.metrics()).toMatchObject({ jobs: { completed: 1 }, results: { total: 1, actions: 3, exact: 1, bb: 1 } });
    expect(resumed.next()).toBeNull();
  });

  it("requeues interrupted running jobs after a worker restart", () => {
    const store = new MemoryCheckpointStore();
    const first = new MathQueue(store);
    const job = first.enqueue("v1-restart-recovery");
    expect(first.next()?.status).toBe("running");
    const resumed = new MathQueue(store);
    expect(resumed.metrics().jobs.queued).toBe(1);
    expect(resumed.next()?.id).toBe(job.id);
  });

  it("imports a reviewed queue plan without creating results", () => {
    const queue = new MathQueue(new MemoryCheckpointStore());
    const sharedTree = makeTreeKey({ plan: "shared" });
    const jobs = queue.enqueuePlan([
      { treeKey: makeTreeKey({ plan: "a" }), priority: 10 },
      { treeKey: makeTreeKey({ plan: "b" }), priority: 5 },
    ]);
    expect(jobs).toHaveLength(2);
    expect(queue.snapshot().results).toHaveLength(0);
    expect(queue.metrics().jobs.queued).toBe(2);
    expect(() => queue.enqueuePlan([{ treeKey: makeTreeKey({ plan: "invalid" }), priority: Number.NaN }])).toThrow("Invalid math queue plan");
    const duplicate = queue.enqueuePlan([{ treeKey: sharedTree }, { treeKey: sharedTree }]);
    expect(duplicate[0].id).toBe(duplicate[1].id);
    expect(queue.metrics().jobs.queued).toBe(3);
  });

  it("rejects a result whose action provenance does not match", () => {
    expect(() => validateMathResult({ ...result("v1-test"), actions: [{ action: "fold", ev: 0, kind: "model", frequency: null }] })).toThrow();
  });

  it("requires complete frequencies to sum to one", () => {
    expect(() => validateMathResult({ ...result("v1-frequency"), actions: [
      { action: "fold", ev: 0, kind: "exact", frequency: 0.2 },
      { action: "call", ev: 1, kind: "exact", frequency: 0.2 },
      { action: "raise", ev: 2, kind: "exact", frequency: 0.2 },
    ] })).toThrow("sum to one");
    expect(() => validateMathResult({ ...result("v1-frequency-ok"), actions: [
      { action: "fold", ev: 0, kind: "exact", frequency: 0.2 },
      { action: "call", ev: 1, kind: "exact", frequency: 0.3 },
      { action: "raise", ev: 2, kind: "exact", frequency: 0.5 },
    ] })).not.toThrow();
  });

  it("requires documented non-empty assumptions", () => {
    expect(() => validateMathResult({ ...result("v1-assumptions"), assumptions: [] })).toThrow("documented assumptions");
    expect(() => validateMathResult({ ...result("v1-assumptions-blank"), assumptions: [" "] })).toThrow("documented assumptions");
  });

  it("requires model EV to expose simulations and an error bound", () => {
    expect(() => validateMathResult({
      ...result("v1-model-missing"),
      kind: "model",
      simulations: null,
      errorBoundBb: null,
      actions: result("v1-model-missing").actions.map((action) => ({ ...action, kind: "model" as const })),
    })).toThrow("requires simulations");
  });

  it("requires a valid completion timestamp", () => {
    expect(() => validateMathResult({ ...result("v1-time"), completedAt: "not-a-date" })).toThrow("completion timestamp");
  });

  it("validates optional per-action uncertainty without mixing actions", () => {
    expect(() => validateMathResult({ ...result("v1-bounds"), actionErrorBounds: { fold: 0, call: 0.1, raise: 0.2 } })).not.toThrow();
    expect(() => validateMathResult({ ...result("v1-bounds-extra"), actionErrorBounds: { fold: 0, call: 0.1, raise: 0.2, bluff: 0.3 } })).toThrow("match result actions");
    expect(() => validateMathResult({ ...result("v1-bounds-negative"), actionErrorBounds: { fold: -1, call: 0.1, raise: 0.2 } })).toThrow("Invalid action error bound");
  });

  it("requeues a failed job without duplicating completed work", () => {
    const queue = new MathQueue(new MemoryCheckpointStore());
    const job = queue.enqueue("v1-retry", 1);
    queue.fail(job.id, "temporary solver failure");
    expect(queue.retry(job.id).status).toBe("queued");
    expect(queue.next()?.id).toBe(job.id);
  });

  it("processes one job and checkpoints success or failure", async () => {
    const store = new MemoryCheckpointStore();
    const queue = new MathQueue(store);
    const success = queue.enqueue("v1-worker-success");
    expect((await queue.processNext(async () => result("v1-worker-success")))?.status).toBe("completed");
    const failed = queue.enqueue("v1-worker-failed");
    expect((await queue.processNext(async () => { throw new Error("solver timeout"); }))?.status).toBe("failed");
    expect(queue.getResult(success.treeKey)?.treeKey).toBe(success.treeKey);
    expect(queue.getResult(failed.treeKey)).toBeNull();
  });

  it("keeps queue metrics separated by provenance kind and EV unit", () => {
    const queue = new MathQueue(new MemoryCheckpointStore());
    const solverTree = "v1-metrics-solver";
    const modelTree = "v1-metrics-model";
    queue.complete(queue.enqueue(solverTree).id, {
      ...result(solverTree),
      solver: { name: "rust", version: "test" },
      kind: "solver",
      unit: "chips",
      model: "dcfr-action-ev",
      actions: result(solverTree).actions.map((action) => ({ ...action, kind: "solver" as const })),
    });
    queue.complete(queue.enqueue(modelTree).id, {
      ...result(modelTree),
      kind: "model",
      unit: "bb",
      model: "single-node-chip-ev",
      simulations: 1000,
      errorBoundBb: 0.05,
      actions: result(modelTree).actions.map((action) => ({ ...action, kind: "model" as const })),
    });
    expect(queue.metrics()).toMatchObject({
      results: { total: 2, actions: 6, exact: 0, solver: 1, model: 1, bb: 1, chips: 1 },
    });
  });

  it("blocks a tree that would exceed the local RAM budget", () => {
    expect(canStartSolve({ availableRamBytes: 8_000, reserveBytes: 2_000, estimatedPeakBytes: 5_000 })).toBe(true);
    expect(canStartSolve({ availableRamBytes: 8_000, reserveBytes: 2_000, estimatedPeakBytes: 6_001 })).toBe(false);
    expect(canStartSolve({ availableRamBytes: 8_000, reserveBytes: 2_000, estimatedPeakBytes: Number.NaN })).toBe(false);
  });
});
