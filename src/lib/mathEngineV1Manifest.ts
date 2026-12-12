import { validateMathResult, type MathResult, type MathResultKind } from "./mathEngineV1";

export interface MathArchiveManifest {
  schemaVersion: "sharky-math-v1-manifest";
  generatedAt: string;
  results: number;
  actions: number;
  treeKeys: string[];
  byKind: Record<MathResultKind, number>;
  byUnit: Record<"bb" | "chips", number>;
  solvers: Array<{ name: string; version: string }>;
}

export interface MathImportCompatibility {
  kind: MathResultKind;
  unit: "bb" | "chips";
  solver?: { name: string; version: string };
  model?: string;
}

/** Build a provenance summary for a reviewed batch without recalculating EV. */
export function buildMathArchiveManifest(results: MathResult[], generatedAt = new Date().toISOString()): MathArchiveManifest {
  const treeKeys = new Set<string>();
  const solvers = new Map<string, { name: string; version: string }>();
  const byKind: Record<MathResultKind, number> = { exact: 0, solver: 0, model: 0 };
  const byUnit: Record<"bb" | "chips", number> = { bb: 0, chips: 0 };
  let actions = 0;
  results.forEach((result) => {
    validateMathResult(result);
    if (treeKeys.has(result.treeKey)) throw new Error(`Duplicate tree key in manifest: ${result.treeKey}`);
    treeKeys.add(result.treeKey);
    actions += result.actions.length;
    byKind[result.kind] += 1;
    byUnit[result.unit] += 1;
    const solverKey = `${result.solver.name}@${result.solver.version}`;
    solvers.set(solverKey, result.solver);
  });
  return {
    schemaVersion: "sharky-math-v1-manifest",
    generatedAt,
    results: results.length,
    actions,
    treeKeys: [...treeKeys].sort(),
    byKind,
    byUnit,
    solvers: [...solvers.values()].sort((a, b) => `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`)),
  };
}

/** Require a reviewed batch to have one explicitly declared provenance class. */
export function assertMathImportCompatible(results: MathResult[], expected: MathImportCompatibility): void {
  results.forEach((result) => {
    validateMathResult(result);
    if (result.kind !== expected.kind) throw new Error(`Incompatible result kind: expected ${expected.kind}`);
    if (result.unit !== expected.unit) throw new Error(`Incompatible EV unit: expected ${expected.unit}`);
    if (expected.solver && (result.solver.name !== expected.solver.name || result.solver.version !== expected.solver.version)) {
      throw new Error("Incompatible solver provenance");
    }
    if (expected.model && result.model !== expected.model) throw new Error(`Incompatible math model: expected ${expected.model}`);
  });
}
