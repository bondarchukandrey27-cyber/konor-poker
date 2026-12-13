import { makeTreeKey, validateMathResult, type MathResult } from "./mathEngineV1";

interface SolverAction {
  kind: string;
  amount_to?: number | null;
}

interface SolverEvent {
  type: "decision" | string;
  street?: string;
  player?: number;
  combo?: string;
  actions?: SolverAction[];
  action_evs?: number[] | null;
  frequencies?: number[] | null;
}

interface SolverBatchHand {
  events?: SolverEvent[];
  error?: string | null;
}

export interface CanonicalBatchMetadata {
  treeKey: string;
  solverName: string;
  solverVersion: string;
  model: string;
  kind: "exact" | "solver" | "model";
  unit: "bb" | "chips";
  simulations: number | null;
  errorBoundBb: number | null;
  assumptions: string[];
  /** Import only the seat whose complete action EVs are being studied. */
  player?: number;
}

function normalizeFrequencies(frequencies: number[] | null | undefined, actionCount: number): number[] | null {
  if (frequencies == null) return null;
  if (frequencies.length !== actionCount || frequencies.some((frequency) => !Number.isFinite(frequency) || frequency < 0)) {
    throw new Error("Decision has invalid action frequencies");
  }
  const total = frequencies.reduce((sum, frequency) => sum + frequency, 0);
  if (!(total > 0) || !Number.isFinite(total)) throw new Error("Decision frequencies must have a positive finite sum");
  return frequencies.map((frequency) => frequency / total);
}

/** Convert only numeric action EVs from the Rust batch contract. */
export function canonicalizeBatchHand(batch: SolverBatchHand, metadata: CanonicalBatchMetadata): MathResult {
  if (batch.error) throw new Error(`Solver batch failed: ${batch.error}`);
  const decisions = (batch.events ?? []).filter((event) => event.type === "decision" && (metadata.player === undefined || event.player === metadata.player));
  if (decisions.length === 0) throw new Error("Solver batch has no decision EV events");

  const actions: MathResult["actions"] = [];
  const usedNames = new Set<string>();
  const decisionNodes: NonNullable<MathResult["decisionNodes"]> = [];
  decisions.forEach((decision, decisionIndex) => {
    if (!decision.actions || !decision.action_evs || decision.actions.length !== decision.action_evs.length) {
      throw new Error(`Decision ${decisionIndex} has incomplete action EVs`);
    }
    const normalizedFrequencies = normalizeFrequencies(decision.frequencies, decision.actions.length);
    const nodeKey = `${decision.street ?? "unknown"}:${decision.player ?? "?"}:${decision.combo ?? "?"}:${decisionIndex}`;
    const actionEvs: Record<string, number> = {};
    const actionFrequencies: Record<string, number | null> = {};
    decision.actions.forEach((action, actionIndex) => {
      const ev = decision.action_evs![actionIndex];
      if (!Number.isFinite(ev)) throw new Error(`Decision ${decisionIndex} has non-finite action EV`);
      if (typeof action.kind !== "string" || !action.kind.trim() ||
          (action.amount_to != null && (!Number.isFinite(action.amount_to) || action.amount_to < 0))) {
        throw new Error("Invalid solver action or sizing");
      }
      const sizing = action.amount_to == null ? "" : `:${action.amount_to}`;
      const legacyName = `${decision.street ?? "unknown"}:${decision.player ?? "?"}:${decision.combo ?? "?"}:${action.kind}${sizing}:${actionIndex}`;
      const name = usedNames.has(legacyName) ? `${legacyName}:node:${decisionIndex}` : legacyName;
      usedNames.add(name);
      actions.push({
        action: name,
        ev,
        kind: metadata.kind,
        // Flat actions are a compatibility view. Once a batch contains more
        // than one node, frequencies are node-local and must not be summed
        // across unrelated decisions; the canonical source is decisionNodes.
        frequency: decisions.length === 1 ? normalizedFrequencies?.[actionIndex] ?? null : null,
      });
      const actionKey = `${action.kind}${sizing}`;
      if (actionKey in actionEvs) throw new Error("Duplicate solver action within decision");
      actionEvs[actionKey] = ev;
      actionFrequencies[actionKey] = normalizedFrequencies?.[actionIndex] ?? null;
    });
    decisionNodes.push({ nodeKey, actionEvs, actionFrequencies });
  });

  const result: MathResult = {
    schemaVersion: "sharky-math-v1",
    treeKey: metadata.treeKey,
    solver: { name: metadata.solverName, version: metadata.solverVersion },
    kind: metadata.kind,
    unit: metadata.unit,
    model: metadata.model,
    simulations: metadata.simulations,
    errorBoundBb: metadata.errorBoundBb,
    assumptions: [...metadata.assumptions],
    actions,
    decisionNodes,
    completedAt: new Date().toISOString(),
  };
  validateMathResult(result);
  return result;
}

export function canonicalizeBatchMany(batches: SolverBatchHand[], metadata: CanonicalBatchMetadata): MathResult[] {
  return batches.map((batch, index) => canonicalizeBatchHand(batch, {
    ...metadata,
    // Derive a fresh cryptographic key per sample; string suffixes would not
    // satisfy the v3 SHA-256 tree-key contract.
    treeKey: makeTreeKey({ parentTreeKey: metadata.treeKey, sampleIndex: index }),
  }));
}
