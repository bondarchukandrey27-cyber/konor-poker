import { validateMathResult, type DecisionNodeValues, type MathResult } from "./mathEngineV1";

/**
 * Boundary for importing a GTOpen export without embedding GTOpen or its
 * datasets in the browser. The adapter accepts only a normalized, numeric
 * export; it never invents EVs or treats frequencies as EV.
 */
export interface GTOpenExport {
  format: "gtopen-normalized-v1";
  solverVersion: string;
  unit: "bb" | "chips";
  model: string;
  /** In the same unit as the exported action EVs. */
  errorBound?: number | null;
  chipsPerBb?: number;
  assumptions?: string[];
  nodes: readonly {
    nodeKey: string;
    actions: readonly { action: string; ev: number; frequency?: number | null }[];
  }[];
}

export function importGTOpenExport(payload: unknown, treeKey: string): MathResult {
  if (!payload || typeof payload !== "object") throw new Error("Invalid GTOpen export");
  const source = payload as Partial<GTOpenExport>;
  if (source.format !== "gtopen-normalized-v1" || !source.solverVersion || !source.unit || !source.model) {
    throw new Error("Unsupported GTOpen export format");
  }
  if (!Array.isArray(source.nodes) || source.nodes.length === 0) throw new Error("GTOpen export has no decision nodes");
  if (source.errorBound !== undefined && source.errorBound !== null && (!Number.isFinite(source.errorBound) || source.errorBound < 0)) throw new Error("Invalid GTOpen error bound");
  const scale = source.unit === "bb" ? 1 : source.chipsPerBb;
  if (source.errorBound != null && (!scale || !Number.isFinite(scale) || scale <= 0)) {
    throw new Error("Chip error bound requires chipsPerBb");
  }
  const nodeKeys = new Set<string>();
  const decisionNodes: DecisionNodeValues[] = source.nodes.map((node) => {
    if (!node || typeof node.nodeKey !== "string" || !Array.isArray(node.actions) || node.actions.length === 0) {
      throw new Error("Invalid GTOpen decision node");
    }
    if (nodeKeys.has(node.nodeKey)) throw new Error("Duplicate GTOpen decision node");
    nodeKeys.add(node.nodeKey);
    const actionEvs: Record<string, number> = {};
    const actionFrequencies: Record<string, number | null> = {};
    for (const action of node.actions) {
      if (!action.action || !Number.isFinite(action.ev) || action.action in actionEvs) throw new Error("Invalid GTOpen action EV");
      const frequency = action.frequency ?? null;
      if (frequency !== null && (!Number.isFinite(frequency) || frequency < 0 || frequency > 1)) throw new Error("Invalid GTOpen frequency");
      actionEvs[action.action] = action.ev;
      actionFrequencies[action.action] = frequency;
    }
    const frequencies = Object.values(actionFrequencies).filter((value): value is number => value !== null);
    if (frequencies.length > 0 && frequencies.length !== Object.keys(actionFrequencies).length) throw new Error("GTOpen frequencies must be complete or absent");
    if (frequencies.length > 0 && Math.abs(frequencies.reduce((sum, value) => sum + value, 0) - 1) > 1e-6) throw new Error("GTOpen frequencies must sum to one");
    return { nodeKey: node.nodeKey, actionEvs, actionFrequencies };
  });
  const first = decisionNodes[0];
  const result: MathResult = {
    schemaVersion: "sharky-math-v1",
    treeKey,
    solver: { name: "GTOpen", version: source.solverVersion },
    kind: "solver",
    unit: source.unit,
    model: source.model,
    simulations: null,
    errorBoundBb: source.errorBound == null ? null : source.errorBound / scale!,
    assumptions: ["Imported from a normalized GTOpen export", ...(source.assumptions ?? [])],
    actions: Object.keys(first.actionEvs).map((action) => ({ action, ev: first.actionEvs[action], kind: "solver" as const, frequency: first.actionFrequencies[action] })),
    decisionNodes,
    completedAt: new Date().toISOString(),
  };
  // Apply the same provenance/schema checks as every other import path. In
  // particular, a v3 GTOpen import must carry a full SHA-256 tree key.
  validateMathResult(result);
  return result;
}
