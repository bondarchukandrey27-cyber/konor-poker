/** Node-only adapter for the existing local Rust solver-service. */
import { canStartSolve, type MathBudget } from "./mathEngineV1";
import { canonicalizeBatchHand, canonicalizeBatchMany, type CanonicalBatchMetadata } from "./mathEngineV1Canonical";

export interface SolverPreflight {
  estimated_peak_bytes: number;
  solver_storage_bytes: number;
  nodes: { total: number; decision: number; chance: number; fold: number; showdown: number };
}

export interface SolverHttpClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class SolverHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "SolverHttpError";
  }
}

export class SolverHttpAdapter {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: SolverHttpClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "http://127.0.0.1:4010").replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async preflight(configToml: string): Promise<SolverPreflight> {
    return this.post<SolverPreflight>("/preflight", { config_toml: configToml });
  }

  async assertBudget(configToml: string, budget: MathBudget): Promise<SolverPreflight> {
    const preflight = await this.preflight(configToml);
    if (!canStartSolve({ ...budget, estimatedPeakBytes: preflight.estimated_peak_bytes })) {
      throw new Error("Solver tree rejected by local memory budget");
    }
    return preflight;
  }

  async batch(payload: Record<string, unknown>, budget?: MathBudget): Promise<Record<string, unknown>> {
    if (budget) {
      const configToml = typeof payload.config_toml === "string" ? payload.config_toml : "";
      await this.assertBudget(configToml, budget);
    }
    return this.post<Record<string, unknown>>("/batch", payload);
  }

  async batchCanonical(payload: Record<string, unknown>, metadata: CanonicalBatchMetadata, budget?: MathBudget) {
    const response = await this.batch(payload, budget);
    const hands = Array.isArray(response.hands) ? response.hands : [];
    if (hands.length !== 1) throw new Error("Canonical import requires exactly one solver hand");
    return canonicalizeBatchHand(hands[0] as Parameters<typeof canonicalizeBatchHand>[0], metadata);
  }

  async batchCanonicalMany(payload: Record<string, unknown>, metadata: CanonicalBatchMetadata, budget?: MathBudget) {
    const response = await this.batch(payload, budget);
    const hands = Array.isArray(response.hands) ? response.hands : [];
    if (hands.length === 0) throw new Error("Canonical import requires solver hands");
    return canonicalizeBatchMany(hands as Parameters<typeof canonicalizeBatchMany>[0], metadata);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        throw new SolverHttpError(response.status, "Solver returned invalid JSON");
      }
      if (!response.ok) {
        const message = parsed && typeof parsed === "object" && "error" in parsed
          ? String((parsed as { error: unknown }).error)
          : `Solver HTTP ${response.status}`;
        throw new SolverHttpError(response.status, message);
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }
}
