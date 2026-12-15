import { describe, expect, it } from "vitest";
import { MathQueue } from "./mathEngineV1";
import { createJsonCheckpointStore } from "./mathEngineV1JsonStore";

describe("JSON checkpoint persistence", () => {
  it("survives recreation and requeues an interrupted job", () => {
    let text: string | null = null;
    const store = createJsonCheckpointStore(() => text, (next) => { text = next; });
    const first = new MathQueue(store);
    const job = first.enqueue("v3-persist", 1);
    first.next();
    const restarted = new MathQueue(store);
    const recovered = restarted.snapshot().jobs.find((item) => item.id === job.id);
    expect(recovered?.status).toBe("queued");
    expect(recovered?.error).toContain("Recovered");
  });

  it("rejects malformed persisted state without crashing the queue", () => {
    const store = createJsonCheckpointStore(() => "not-json", () => undefined);
    expect(new MathQueue(store).snapshot().jobs).toEqual([]);
  });

  it("rejects structurally invalid jobs before queue recovery", () => {
    const store = createJsonCheckpointStore(() => JSON.stringify({
      jobs: [{ id: "job", treeKey: "tree", priority: 0, status: "stuck", attempts: 0, updatedAt: new Date().toISOString() }],
      results: [],
    }), () => undefined);
    expect(store.load()).toBeNull();
  });

  it("rejects persisted results that fail the math provenance contract", () => {
    const store = createJsonCheckpointStore(() => JSON.stringify({
      jobs: [],
      results: [{ treeKey: "tree", actions: [{ action: "check", ev: 1 }] }],
    }), () => undefined);
    expect(store.load()).toBeNull();
  });
});
