import { MathResultArchive } from "../src/lib/mathEngineV1Archive";
import { SolverHttpAdapter } from "../src/lib/mathEngineV1Adapter";
import { makeTreeKey } from "../src/lib/mathEngineV1";

/**
 * A small standard-notation control. The Rust parser expands AA/KK itself;
 * no hand-made EVs or chart imports are involved.
 */
const board = ["2s", "3h", "4h", "5c", "6d"];
const configToml = `
board = "${board.join(" ")}"
oop_range = "AA"
ip_range = "KK"
effective_stack = 10.0
starting_pot = 2.0
allin_threshold = 67.0
raise_cap = 0
max_iterations = 2
[sizings.oop.river.bet]
percents = [50.0]
[sizings.ip.river.bet]
percents = [50.0]
`;

const treeKey = makeTreeKey({ board, ranges: ["AA", "KK"], stack: 10, pot: 2 });
const adapter = new SolverHttpAdapter({
  baseUrl: process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787",
  timeoutMs: Number(process.env.MATH_SOLVER_TIMEOUT_MS ?? 30_000),
});
const startupTimeoutMs = Number(process.env.MATH_SOLVER_STARTUP_TIMEOUT_MS ?? 30_000);
const startupDeadline = Date.now() + startupTimeoutMs;
let serviceReady = false;
while (Date.now() < startupDeadline) {
  try {
    const health = await fetch(`${process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787"}/health`, { signal: AbortSignal.timeout(2000) });
    if (health.ok) {
      serviceReady = true;
      break;
    }
  } catch {
    // Keep polling until the bounded startup deadline.
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}
if (!serviceReady) throw new Error(`Solver service did not become ready within ${startupTimeoutMs}ms`);
const results = await adapter.batchCanonicalMany({
  config_toml: configToml,
  samples: [
    { hero_player: 0, oop_cards: ["As", "Ac"], ip_cards: ["Ks", "Kc"], seed: 11 },
    { hero_player: 0, oop_cards: ["Ah", "Ad"], ip_cards: ["Kh", "Kc"], seed: 12 },
    { hero_player: 0, oop_cards: ["As", "Ah"], ip_cards: ["Ks", "Kh"], seed: 13 },
    { hero_player: 0, oop_cards: ["Ac", "Ad"], ip_cards: ["Kc", "Kd"], seed: 14 },
  ],
}, {
  treeKey,
  solverName: "konor-mtt-solver-service",
  solverVersion: process.env.MATH_SOLVER_VERSION ?? "local-release",
  model: "dcfr-action-ev",
  kind: "solver",
  unit: "chips",
  simulations: null,
  errorBoundBb: null,
  assumptions: ["minimal fixed river tree", "standard AA/KK range notation", "solver action EVs only", "no UI import"],
  player: 0,
}, {
  availableRamBytes: Number(process.env.MATH_RAM_BUDGET_BYTES ?? 512 * 1024 * 1024),
  reserveBytes: Number(process.env.MATH_RAM_RESERVE_BYTES ?? 128 * 1024 * 1024),
  estimatedPeakBytes: 0,
});

const archive = new MathResultArchive(process.env.MATH_ARCHIVE_DIR ?? "./work/math-v1-range-archive");
const files = results.map((result) => archive.save(result));
console.log(JSON.stringify({ treeKeys: results.map((result) => result.treeKey), files, actions: results.map((result) => result.actions.length), kind: results.map((result) => result.kind) }, null, 2));
