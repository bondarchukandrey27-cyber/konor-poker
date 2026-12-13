import { describe, expect, it } from "vitest";
import { assertMathImportCompatible, buildMathArchiveManifest } from "./mathEngineV1Manifest";

const result = (treeKey: string, kind: "solver" | "model" = "solver") => ({
  schemaVersion: "sharky-math-v1" as const,
  treeKey,
  solver: { name: "test", version: "1" },
  kind,
  unit: kind === "model" ? "bb" as const : "chips" as const,
  model: kind === "model" ? "rollout" : "dcfr",
  simulations: kind === "model" ? 1000 : null,
  errorBoundBb: kind === "model" ? 0.02 : null,
  assumptions: ["fixed tree"],
  actions: [{ action: `${treeKey}:check`, ev: 1, kind, frequency: null }],
  completedAt: new Date(0).toISOString(),
});

describe("Math Engine V1 manifest", () => {
  it("summarizes validated results by provenance and unit", () => {
    const manifest = buildMathArchiveManifest([result("v1-a"), result("v1-b", "model")], "2026-01-01T00:00:00.000Z");
    expect(manifest).toMatchObject({
      schemaVersion: "sharky-math-v1-manifest",
      generatedAt: "2026-01-01T00:00:00.000Z",
      results: 2,
      actions: 2,
      byKind: { exact: 0, solver: 1, model: 1 },
      byUnit: { bb: 1, chips: 1 },
    });
    expect(manifest.treeKeys).toEqual(["v1-a", "v1-b"]);
  });

  it("rejects duplicate tree keys", () => {
    expect(() => buildMathArchiveManifest([result("v1-duplicate"), result("v1-duplicate")])).toThrow("Duplicate tree key");
  });

  it("rejects mixed provenance classes for a reviewed import", () => {
    expect(() => assertMathImportCompatible([result("v1-solver"), result("v1-model", "model")], {
      kind: "solver", unit: "chips",
    })).toThrow("Incompatible result kind");
    expect(() => assertMathImportCompatible([result("v1-solver")], {
      kind: "solver", unit: "bb",
    })).toThrow("Incompatible EV unit");
    expect(() => assertMathImportCompatible([result("v1-solver")], {
      kind: "solver", unit: "chips", model: "different-model",
    })).toThrow("Incompatible math model");
  });
});
