/**
 * SHARKY Math Engine V1 boundary.
 *
 * This module deliberately does not solve poker trees. It provides the
 * durable, provenance-first contract around an external solver or a
 * documented model so chart frequencies can never be mistaken for EV.
 */
import { createHash } from "node:crypto";

export type MathResultKind = "exact" | "solver" | "model";

export interface ActionEv {
  action: string;
  ev: number;
  kind: MathResultKind;
  frequency: number | null;
}

/** Node-level storage keeps EV vectors and strategy frequencies independent. */
export interface DecisionNodeValues {
  nodeKey: string;
  actionEvs: Record<string, number>;
  actionFrequencies: Record<string, number | null>;
}

export interface MathResult {
  schemaVersion: "sharky-math-v1";
  treeKey: string;
  solver: { name: string; version: string };
  kind: MathResultKind;
  unit: "bb" | "chips";
  model: string;
  simulations: number | null;
  errorBoundBb: number | null;
  /** Optional per-action uncertainty in the result's EV unit. */
  actionErrorBounds?: Record<string, number>;
  assumptions: string[];
  actions: ActionEv[];
  decisionNodes?: DecisionNodeValues[];
  completedAt: string;
}

export interface MathJob {
  id: string;
  treeKey: string;
  priority: number;
  status: "queued" | "running" | "completed" | "failed";
  attempts: number;
  updatedAt: string;
  error?: string;
}

export interface CheckpointStore {
  load(): { jobs: MathJob[]; results: MathResult[] } | null;
  save(state: { jobs: MathJob[]; results: MathResult[] }): void;
}

export interface MathBudget {
  availableRamBytes: number;
  reserveBytes: number;
  estimatedPeakBytes: number;
}

export interface MathQueuePlanEntry {
  treeKey: string;
  priority?: number;
}

/** Admission control for a local solver worker; never starts an unsafe tree. */
export function canStartSolve(budget: MathBudget): boolean {
  if (![budget.availableRamBytes, budget.reserveBytes, budget.estimatedPeakBytes].every(Number.isFinite)) {
    return false;
  }
  return budget.estimatedPeakBytes >= 0
    && budget.reserveBytes >= 0
    && budget.estimatedPeakBytes + budget.reserveBytes <= budget.availableRamBytes;
}

export class MemoryCheckpointStore implements CheckpointStore {
  private state: { jobs: MathJob[]; results: MathResult[] } | null = null;

  load() {
    return this.state;
  }

  save(state: { jobs: MathJob[]; results: MathResult[] }) {
    this.state = structuredClone(state);
  }
}

function stableKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableKey).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableKey(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function makeTreeKey(input: Record<string, unknown>): string {
  const canonical = stableKey(input);
  return `v3-${createHash("sha256").update(canonical, "utf8").digest("hex")}`;
}

function makeJobId(treeKey: string, index: number): string {
  return `job-${createHash("sha256").update(`${treeKey}:${index}`, "utf8").digest("hex").slice(0, 16)}`;
}

export function validateMathResult(result: MathResult): void {
  if (result.schemaVersion !== "sharky-math-v1") throw new Error("Unsupported math result schema");
  if (!result.treeKey || !result.solver.name || !result.solver.version) throw new Error("Missing result provenance");
  if (result.treeKey.startsWith("v3-") && !/^v3-[0-9a-f]{64}$/i.test(result.treeKey)) throw new Error("Invalid SHA-256 tree key");
  if (!result.model || result.actions.length === 0) throw new Error("Math result has no model or actions");
  if (!result.completedAt || !Number.isFinite(Date.parse(result.completedAt))) throw new Error("Invalid completion timestamp");
  if (!Array.isArray(result.assumptions) || result.assumptions.length === 0 || result.assumptions.some((assumption) => typeof assumption !== "string" || assumption.trim() === "")) {
    throw new Error("Math result has no documented assumptions");
  }
  if (result.unit !== "bb" && result.unit !== "chips") throw new Error("Invalid EV unit");
  if (result.simulations !== null && (!Number.isInteger(result.simulations) || result.simulations < 0)) {
    throw new Error("Invalid simulation count");
  }
  if (result.errorBoundBb !== null && (!Number.isFinite(result.errorBoundBb) || result.errorBoundBb < 0)) {
    throw new Error("Invalid error bound");
  }
  if (result.actionErrorBounds !== undefined) {
    const actionNames = new Set(result.actions.map((action) => action.action));
    const boundNames = Object.keys(result.actionErrorBounds);
    if (boundNames.some((name) => !actionNames.has(name)) || boundNames.length !== actionNames.size) {
      throw new Error("Action error bounds must match result actions");
    }
    if (Object.values(result.actionErrorBounds).some((bound) => !Number.isFinite(bound) || bound < 0)) {
      throw new Error("Invalid action error bound");
    }
  }
  if (result.kind === "model" && (result.simulations === null || result.errorBoundBb === null)) {
    throw new Error("Model EV requires simulations and error bound");
  }
  const actions = new Set<string>();
  const frequencies = result.actions.map((action) => action.frequency);
  const hasFrequency = frequencies.some((frequency) => frequency !== null);
  if (hasFrequency && frequencies.some((frequency) => frequency === null)) throw new Error("Partial action frequencies");
  if (hasFrequency && Math.abs(frequencies.reduce<number>((sum, frequency) => sum + (frequency ?? 0), 0) - 1) > 0.0001) {
    throw new Error("Action frequencies must sum to one");
  }
  for (const action of result.actions) {
    if (!action.action || actions.has(action.action)) throw new Error("Duplicate or empty action");
    if (!Number.isFinite(action.ev)) throw new Error("Non-finite EV");
    if (action.frequency !== null && (!Number.isFinite(action.frequency) || action.frequency < 0 || action.frequency > 1)) throw new Error("Invalid action frequency");
    if (action.kind !== result.kind) throw new Error("Action provenance differs from result");
    actions.add(action.action);
  }
  if (result.decisionNodes) {
    const nodeKeys = new Set<string>();
    for (const node of result.decisionNodes) {
      if (!node.nodeKey || nodeKeys.has(node.nodeKey)) throw new Error("Duplicate or empty decision node");
      nodeKeys.add(node.nodeKey);
      const evKeys = Object.keys(node.actionEvs);
      const frequencyKeys = Object.keys(node.actionFrequencies);
      if (evKeys.length === 0 || evKeys.some((key) => !Number.isFinite(node.actionEvs[key]))) throw new Error("Invalid decision node EVs");
      if (evKeys.sort().join("\u0000") !== frequencyKeys.sort().join("\u0000")) throw new Error("Decision node EV/frequency actions differ");
      const nodeFrequencies = frequencyKeys.map((key) => node.actionFrequencies[key]);
      const hasNodeFrequency = nodeFrequencies.some((frequency) => frequency !== null);
      if (hasNodeFrequency && nodeFrequencies.some((frequency) => frequency === null)) throw new Error("Partial decision node frequencies");
      if (hasNodeFrequency && Math.abs(nodeFrequencies.reduce<number>((sum, frequency) => sum + (frequency ?? 0), 0) - 1) > 0.0001) throw new Error("Decision node frequencies must sum to one");
      if (nodeFrequencies.some((frequency) => frequency !== null && (!Number.isFinite(frequency) || frequency < 0 || frequency > 1))) throw new Error("Invalid decision node frequency");
    }
  }
}

export class MathQueue {
  private jobs: MathJob[];
  private results: MathResult[];

  constructor(private readonly store: CheckpointStore = new MemoryCheckpointStore()) {
    const saved = store.load();
    this.jobs = saved?.jobs ?? [];
    this.results = saved?.results ?? [];
    // A solver call cannot safely continue across process restart. Requeue
    // interrupted work instead of leaving it permanently stuck in `running`.
    let recovered = false;
    this.jobs = this.jobs.map((job) => {
      if (job.status !== "running") return job;
      recovered = true;
      return { ...job, status: "queued", error: "Recovered after worker restart", updatedAt: new Date().toISOString() };
    });
    if (recovered) this.persist();
  }

  enqueue(treeKey: string, priority = 0): MathJob {
    const existing = this.jobs.find((job) => job.treeKey === treeKey && job.status !== "failed");
    if (existing) return { ...existing };
    const job: MathJob = {
      id: makeJobId(treeKey, this.jobs.length),
      treeKey,
      priority,
      status: "queued",
      attempts: 0,
      updatedAt: new Date().toISOString(),
    };
    this.jobs.push(job);
    this.persist();
    return { ...job };
  }

  /** Add a reviewed, deterministic plan without importing any EV values. */
  enqueuePlan(entries: readonly MathQueuePlanEntry[]): MathJob[] {
    if (entries.some((entry) => !entry.treeKey || (entry.priority !== undefined && !Number.isFinite(entry.priority)))) {
      throw new Error("Invalid math queue plan entry");
    }
    const jobs = entries.map((entry) => this.enqueue(entry.treeKey, entry.priority ?? 0));
    return jobs;
  }

  next(): MathJob | null {
    const job = [...this.jobs]
      .filter((item) => item.status === "queued")
      .sort((a, b) => b.priority - a.priority || a.updatedAt.localeCompare(b.updatedAt))[0];
    if (!job) return null;
    job.status = "running";
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    this.persist();
    return { ...job };
  }

  complete(jobId: string, result: MathResult): void {
    validateMathResult(result);
    const job = this.jobs.find((item) => item.id === jobId);
    if (!job || job.treeKey !== result.treeKey) throw new Error("Unknown or mismatched math job");
    job.status = "completed";
    job.updatedAt = new Date().toISOString();
    this.results = [...this.results.filter((item) => item.treeKey !== result.treeKey), result];
    this.persist();
  }

  fail(jobId: string, error: string): void {
    const job = this.jobs.find((item) => item.id === jobId);
    if (!job) throw new Error("Unknown math job");
    job.status = "failed";
    job.error = error;
    job.updatedAt = new Date().toISOString();
    this.persist();
  }

  retry(jobId: string, maxAttempts = 3): MathJob {
    const job = this.jobs.find((item) => item.id === jobId);
    if (!job) throw new Error("Unknown math job");
    if (job.status !== "failed") throw new Error("Only failed math jobs can be retried");
    if (job.attempts >= maxAttempts) throw new Error("Math job retry limit reached");
    job.status = "queued";
    job.error = undefined;
    job.updatedAt = new Date().toISOString();
    this.persist();
    return { ...job };
  }

  async processNext(executor: (job: MathJob) => Promise<MathResult>): Promise<MathJob | null> {
    const job = this.next();
    if (!job) return null;
    try {
      const result = await executor(job);
      this.complete(job.id, result);
    } catch (error) {
      this.fail(job.id, error instanceof Error ? error.message : String(error));
    }
    return this.jobs.find((item) => item.id === job.id) ?? null;
  }

  getResult(treeKey: string): MathResult | null {
    return this.results.find((result) => result.treeKey === treeKey) ?? null;
  }

  snapshot() {
    return { jobs: this.jobs.map((job) => ({ ...job })), results: [...this.results] };
  }

  metrics() {
    const jobs = { queued: 0, running: 0, completed: 0, failed: 0 };
    this.jobs.forEach((job) => { jobs[job.status] += 1; });
    const results = { total: this.results.length, actions: 0, exact: 0, solver: 0, model: 0, bb: 0, chips: 0 };
    this.results.forEach((result) => {
      results.actions += result.actions.length;
      results[result.kind] += 1;
      results[result.unit] += 1;
    });
    return { jobs, results };
  }

  private persist() {
    this.store.save(this.snapshot());
  }
}
