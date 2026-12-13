import { DECK, type Card } from "./cards";
import { determineShowdownWinner } from "./holdemEvaluator";
import type { ActionEv, MathResult } from "./mathEngineV1";

export interface ModelEvConfig {
  heroCards: readonly string[];
  board?: readonly string[];
  simulations: number;
  seed?: number;
  /** Payoff in the same unit as the returned EV. */
  alternatives: readonly { action: string; winValue: number; tieValue: number; lossValue: number }[];
}

export interface ModelEvEstimate {
  actions: ActionEv[];
  simulations: number;
  wins: number;
  ties: number;
  losses: number;
  equity: number;
  standardError: number;
  errorBound95: number;
  errorBoundEv95: number;
  /** Conservative per-alternative 95% bound in the same payoff unit. */
  actionErrorBounds95: Record<string, number>;
  assumptions: string[];
}

export interface ModelResultMetadata {
  treeKey: string;
  unit?: "bb" | "chips";
  solverName?: string;
  solverVersion?: string;
}

const cardText = (card: Card): string => `${card.rank}${card.suit}`;

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = Math.imul(state ^ (state >>> 16), 0x45d9f3b);
    state = Math.imul(state ^ (state >>> 13), 0x45d9f3b);
    state ^= state >>> 16;
    return (state >>> 0) / 0x100000000;
  };
}

function sample<T>(items: readonly T[], count: number, rng: () => number): T[] {
  const pool = [...items];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

/**
 * Bounded educational Model EV. It samples unknown villain cards and runouts,
 * then applies explicit caller-provided payoffs for every legal alternative.
 * It is not solver/GTO EV and never uses hidden opponent parameters.
 */
export function estimateModelEv(config: ModelEvConfig): ModelEvEstimate {
  if (!Number.isInteger(config.simulations) || config.simulations < 100) throw new Error("At least 100 simulations are required");
  if (config.heroCards.length !== 2 || (config.board?.length ?? 0) > 5) throw new Error("Invalid hero or board cards");
  if (config.alternatives.length === 0 || config.alternatives.some((item) => !item.action || [item.winValue, item.tieValue, item.lossValue].some((value) => !Number.isFinite(value)))) {
    throw new Error("Every alternative needs finite explicit payoffs");
  }
  const actionNames = config.alternatives.map((alternative) => alternative.action);
  if (new Set(actionNames).size !== actionNames.length) throw new Error("Alternative action names must be unique");
  const known = new Set([...config.heroCards, ...(config.board ?? [])].map((card) => card.toUpperCase()));
  if (known.size !== config.heroCards.length + (config.board?.length ?? 0)) throw new Error("Duplicate known cards");
  const deckCodes = new Set(DECK.map(cardText).map((card) => card.toUpperCase()));
  if ([...known].some((card) => !deckCodes.has(card))) throw new Error("Unknown card");
  const available = DECK.filter((card) => !known.has(cardText(card).toUpperCase()));
  const rng = seeded(config.seed ?? 1);
  const board = [...(config.board ?? [])];
  let wins = 0;
  let ties = 0;
  const payoffSums = config.alternatives.map(() => 0);
  const payoffSquares = config.alternatives.map(() => 0);
  for (let iteration = 0; iteration < config.simulations; iteration += 1) {
    const drawn = sample(available, 2 + (5 - board.length), rng);
    const villain = drawn.slice(0, 2).map(cardText);
    const runout = [...board, ...drawn.slice(2).map(cardText)];
    const outcome = determineShowdownWinner(config.heroCards, villain, runout);
    if (outcome === "hero") wins += 1;
    else if (outcome === "split") ties += 1;
    config.alternatives.forEach((alternative, index) => {
      const payoff = outcome === "hero" ? alternative.winValue : outcome === "split" ? alternative.tieValue : alternative.lossValue;
      payoffSums[index] += payoff;
      payoffSquares[index] += payoff * payoff;
    });
  }
  const losses = config.simulations - wins - ties;
  const equity = (wins + ties / 2) / config.simulations;
  const variance = Math.max(0, equity * (1 - equity));
  const standardError = Math.sqrt(variance / config.simulations);
  const errorBound95 = 1.96 * standardError;
  const actionErrorBounds95 = Object.fromEntries(config.alternatives.map((alternative, index) => {
    const mean = payoffSums[index] / config.simulations;
    const variance = Math.max(0, (payoffSquares[index] / config.simulations) - mean * mean);
    return [alternative.action, 1.96 * Math.sqrt(variance / config.simulations)];
  }));
  const actions = config.alternatives.map((alternative) => ({
    action: alternative.action,
    ev: (wins * alternative.winValue + ties * alternative.tieValue + losses * alternative.lossValue) / config.simulations,
    kind: "model" as const,
    frequency: null,
  }));
  const errorBoundEv95 = Math.max(...Object.values(actionErrorBounds95));
  return {
    actions,
    simulations: config.simulations,
    wins,
    ties,
    losses,
    equity,
    standardError,
    errorBound95,
    errorBoundEv95,
    actionErrorBounds95,
    assumptions: ["educational model only; not solver/GTO EV", "uniform random villain cards from the remaining deck", "uniform random unknown board runout", "explicit caller-provided terminal payoffs", "95% normal approximation using per-action sample variance"],
  };
}

/** Wrap a bounded estimate in the provenance-first archive contract. */
export function toModelMathResult(estimate: ModelEvEstimate, metadata: ModelResultMetadata): MathResult {
  return {
    schemaVersion: "sharky-math-v1",
    treeKey: metadata.treeKey,
    solver: { name: metadata.solverName ?? "sharky-model-monte-carlo", version: metadata.solverVersion ?? "1" },
    kind: "model",
    unit: metadata.unit ?? "bb",
    model: "bounded-unknown-villain-monte-carlo",
    simulations: estimate.simulations,
    errorBoundBb: estimate.errorBoundEv95,
    actionErrorBounds: estimate.actionErrorBounds95,
    assumptions: [...estimate.assumptions],
    actions: estimate.actions,
    completedAt: new Date().toISOString(),
  };
}
