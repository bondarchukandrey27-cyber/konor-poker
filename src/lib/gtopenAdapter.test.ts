import { describe, expect, it } from "vitest";
import { importGTOpenExport } from "./gtopenAdapter";
import { makeTreeKey } from "./mathEngineV1";

const treeKey = makeTreeKey({ source: "gtopen-test", node: "root" });

describe("GTOpen normalized import boundary", () => {
  it("converts chip uncertainty to BB only with a known scale", () => {
    const payload = { format: "gtopen-normalized-v1", solverVersion: "test", model: "cfr",
      unit: "chips", errorBound: 5, nodes: [{ nodeKey: "root", actions: [{ action: "call", ev: 120 }] }] };
    expect(() => importGTOpenExport(payload, treeKey)).toThrow("chipsPerBb");
    const result = importGTOpenExport({ ...payload, chipsPerBb: 100 }, treeKey);
    expect(result.errorBoundBb).toBe(0.05);
    expect(result.actions[0].ev).toBe(120);
    expect(result.unit).toBe("chips");
  });
  it("preserves numeric EV and node-level frequencies", () => {
    const result = importGTOpenExport({
      format: "gtopen-normalized-v1", solverVersion: "local-test", unit: "bb", model: "cfr",
      nodes: [{ nodeKey: "root", actions: [
        { action: "fold", ev: 0, frequency: 0.2 },
        { action: "call", ev: 1.1, frequency: 0.8 },
      ]}],
    }, treeKey);
    expect(result.kind).toBe("solver");
    expect(result.actions).toEqual(expect.arrayContaining([expect.objectContaining({ action: "call", ev: 1.1 })]));
    expect(result.decisionNodes?.[0].actionFrequencies.call).toBe(0.8);
  });

  it("rejects incomplete or non-normalized strategy frequencies", () => {
    expect(() => importGTOpenExport({
      format: "gtopen-normalized-v1", solverVersion: "x", unit: "bb", model: "cfr",
      nodes: [{ nodeKey: "root", actions: [{ action: "call", ev: 1, frequency: 0.2 }] }],
    }, treeKey)).toThrow("sum to one");
  });

  it("rejects duplicate nodes and negative uncertainty", () => {
    const node = { nodeKey: "root", actions: [{ action: "call", ev: 1 }] };
    expect(() => importGTOpenExport({ format: "gtopen-normalized-v1", solverVersion: "x", unit: "bb", model: "cfr", nodes: [node, node] }, treeKey)).toThrow("Duplicate");
    expect(() => importGTOpenExport({ format: "gtopen-normalized-v1", solverVersion: "x", unit: "bb", model: "cfr", errorBound: -1, nodes: [node] }, treeKey)).toThrow("error bound");
  });

  it("rejects a malformed v3 tree key before import", () => {
    expect(() => importGTOpenExport({
      format: "gtopen-normalized-v1", solverVersion: "x", unit: "bb", model: "cfr",
      nodes: [{ nodeKey: "root", actions: [{ action: "call", ev: 1 }] }],
    }, "v3-not-a-digest")).toThrow("SHA-256 tree key");
  });
});
