import { validateMathResult, type MathResult } from "./mathEngineV1";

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

/** Convert only numeric action EVs from the Rust batch contract. */
export function canonicalizeBatchHand(batch: SolverBatchHand, metadata: CanonicalBatchMetadata): MathResult {
  if (batch.error) throw new Error(`Solver batch failed: ${batch.error}`);
  const decisions = (batch.events ?? []).filter((event) => event.type === "decision" && (metadata.player === undefined || event.player === metadata.player));
  if (decisions.length === 0) throw new Error("Solver batch has no decision EV events");

  const actions: MathResult["actions"] = [];
  const decisionNodes: NonNullable<MathResult["decisionNodes"]> = [];
  decisions.forEach((decision, decisionIndex) => {
    if (!decision.actions || !decision.action_evs || decision.actions.length !== decision.action_evs.length) {
      throw new Error(`Decision ${decisionIndex} has incomplete action EVs`);
    }
    const nodeKey = `${decision.street ?? "unknown"}:${decision.player ?? "?"}:${decision.combo ?? "?"}:${decisionIndex}`;
    const actionEvs: Record<string, number> = {};
    const actionFrequencies: Record<string, number | null> = {};
    decision.actions.forEach((action, actionIndex) => {
      const ev = decision.action_evs![actionIndex];
      if (!Number.isFinite(ev)) throw new Error(`Decision ${decisionIndex} has non-finite action EV`);
      const sizing = action.amount_to == null ? "" : `:${action.amount_to}`;
      actions.push({
        action: `${decision.street ?? "unknown"}:${decision.player ?? "?"}:${decision.combo ?? "?"}:${action.kind}${sizing}:${actionIndex}`,
        ev,
        kind: metadata.kind,
        frequency: decision.frequencies?.[actionIndex] ?? null,
      });
      const actionKey = `${action.kind}${sizing}`;
      actionEvs[actionKey] = ev;
      actionFrequencies[actionKey] = decision.frequencies?.[actionIndex] ?? null;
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
    treeKey: `${metadata.treeKey}-${index}`,
  }));
}
