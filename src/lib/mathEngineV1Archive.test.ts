import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MathResultArchive } from "./mathEngineV1Archive";
import { makeTreeKey } from "./mathEngineV1";

const result = {
  schemaVersion: "sharky-math-v1" as const,
  treeKey: "v1-control" as const,
  solver: { name: "test", version: "1" },
  kind: "solver" as const,
  unit: "chips" as const,
  model: "dcfr",
  simulations: null,
  errorBoundBb: null,
  assumptions: ["fixed tree"],
  actions: [{ action: "river:0:AsAc:check:0", ev: 1.5, kind: "solver" as const, frequency: null }],
  completedAt: new Date(0).toISOString(),
};

describe("MathResultArchive", () => {
  it("writes, validates and reloads a result", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      expect(archive.save(result)).toContain("v1-control.json");
      expect(archive.keys()).toEqual(["v1-control"]);
      expect(archive.load("v1-control")?.actions[0].ev).toBe(1.5);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("rejects path traversal and invalid archive data", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      expect(() => archive.load("../../secrets")).toThrow();
      expect(() => archive.save({ ...result, actions: [] })).toThrow();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("does not archive partial or non-normalized action mixes", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      expect(() => archive.save({ ...result, treeKey: "v1-partial", actions: [
        { action: "river:0:AsAc:check:0", ev: 1, kind: "solver", frequency: 0.5 },
        { action: "river:0:AsAc:bet:1", ev: 2, kind: "solver", frequency: null },
      ] })).toThrow("Partial action frequencies");
      expect(() => archive.save({ ...result, treeKey: "v1-unnormalized", actions: [
        { action: "river:0:AsAc:check:0", ev: 1, kind: "solver", frequency: 0.2 },
        { action: "river:0:AsAc:bet:1", ev: 2, kind: "solver", frequency: 0.2 },
      ] })).toThrow("sum to one");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("validates a whole reviewed batch before importing it", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      const batch = archive.saveBatch([
        { ...result, treeKey: "v1-batch-a" },
        { ...result, treeKey: "v1-batch-b" },
      ], { kind: "solver", unit: "chips" });
      expect(batch.manifest.results).toBe(2);
      expect(batch.manifest.actions).toBe(2);
      expect(archive.keys()).toEqual(["v1-batch-a", "v1-batch-b"]);
      expect(existsSync(join(directory, "manifest.json"))).toBe(true);
      expect(JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")).schemaVersion).toBe("sharky-math-v1-manifest");
      expect(() => archive.saveBatch([{ ...result, treeKey: "v1-batch-a" }])).toThrow("conflicts");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("retains prior results when appending a reviewed batch", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      archive.saveBatch([{ ...result, treeKey: "v1-first" }], { kind: "solver", unit: "chips" });
      const appended = archive.saveBatch([{ ...result, treeKey: "v1-second" }], { kind: "solver", unit: "chips" });
      expect(appended.manifest.results).toBe(2);
      expect(appended.manifest.treeKeys).toEqual(["v1-first", "v1-second"]);
      expect(JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8")).results).toBe(2);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("persists per-action model uncertainty through the archive", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-archive-"));
    try {
      const archive = new MathResultArchive(directory);
      const model = {
        ...result,
        treeKey: makeTreeKey({ model: "bounds", node: "river" }),
        kind: "model" as const,
        model: "bounded-monte-carlo",
        simulations: 1000,
        errorBoundBb: 0.2,
        actions: [
          { action: "fold", ev: 0, kind: "model" as const, frequency: null },
          { action: "call", ev: 0.5, kind: "model" as const, frequency: null },
        ],
        actionErrorBounds: { fold: 0, call: 0.2 },
      };
      archive.save(model);
      expect(archive.load(model.treeKey)?.actionErrorBounds).toEqual({ fold: 0, call: 0.2 });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
