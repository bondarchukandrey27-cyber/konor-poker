import { readFileSync } from "node:fs";
import path from "node:path";
import { buildMttSolverRequest } from "@/lib/mttPostflopRange";
import type { MttFullHandIndexEntry, MttFullHandScript } from "@/lib/mttFullHands";
import type { MttHandSetup, MttRangeSets } from "@/lib/mttHandSim";
import type { RangeEntry } from "@/data/types";
import type { Card } from "@/lib/cards";
import type { Stack } from "@/lib/scenarios";

const root = process.cwd();
const service = process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787";
const startupTimeoutMs = Number(process.env.MATH_SOLVER_STARTUP_TIMEOUT_MS ?? "30000");
const budgetMiB = Number(process.env.MATH_MAX_PREFLIGHT_MIB ?? "512");
if (!Number.isFinite(budgetMiB) || budgetMiB <= 0) throw new Error("MATH_MAX_PREFLIGHT_MIB must be positive");

const index = JSON.parse(readFileSync(path.join(root, "public/mtt-full-hands/index.json"), "utf8")) as { hands: MttFullHandIndexEntry[] };
const entry = index.hands.find((hand) => !hand.allInPreflop);
if (!entry) throw new Error("No replayable postflop hand found");
const script = JSON.parse(readFileSync(path.join(root, "public/mtt-full-hands", `${entry.id}.json`), "utf8")) as MttFullHandScript;
const ranges: MttRangeSets = {};
for (const stack of [5, 10, 20, 40, 100] as Stack[]) {
  ranges[stack] = JSON.parse(readFileSync(path.join(root, "public/ranges", `MTT_${stack}_GTO.json`), "utf8")) as RangeEntry[];
}
const setup: MttHandSetup = { players: script.players, rangeType: "gto", stacks: Array.from({ length: script.players }, () => script.stack) };
const board = script.board.slice(0, 3).map((text) => ({ rank: text[0] as Card["rank"], suit: text[1] as Card["suit"] }));
const request = buildMttSolverRequest(script.preflop.completed, setup, ranges, board);
if (!request) throw new Error(`Could not build solver request for ${entry.id}`);

// Local CI runners may need a few seconds after the process prints its bind
// message before the HTTP listener accepts requests. Poll health explicitly
// so a startup race is not mistaken for a failed preflight calculation.
const startupDeadline = Date.now() + startupTimeoutMs;
let serviceReady = false;
while (Date.now() < startupDeadline) {
  try {
    const health = await fetch(`${service}/health`, { signal: AbortSignal.timeout(2000) });
    if (health.ok) {
      serviceReady = true;
      break;
    }
  } catch {
    // Retry until the bounded startup deadline.
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
if (!serviceReady) throw new Error(`Solver service did not become ready within ${startupTimeoutMs}ms`);

const response = await fetch(`${service}/preflight`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ config_toml: request.config_toml }),
});
const body = await response.json() as {
  estimated_peak_bytes?: number;
  solver_storage_bytes?: number;
  chance_map_bytes?: number;
  nodes?: { total: number };
  boards?: number;
  error?: string;
};
if (!response.ok || body.estimated_peak_bytes === undefined || !body.nodes) throw new Error(body.error ?? `Preflight failed (${response.status})`);

const estimatedPeakMiB = body.estimated_peak_bytes / 1048576;
const result = {
  service,
  handId: entry.id,
  estimatedPeakMiB: Number(estimatedPeakMiB.toFixed(2)),
  solverStorageMiB: Number(((body.solver_storage_bytes ?? 0) / 1048576).toFixed(2)),
  chanceMapsMiB: Number(((body.chance_map_bytes ?? 0) / 1048576).toFixed(2)),
  nodes: body.nodes.total,
  boards: body.boards ?? null,
  budgetMiB,
  withinBudget: estimatedPeakMiB <= budgetMiB,
};
console.log(JSON.stringify(result, null, 2));
if (!result.withinBudget) process.exitCode = 2;
