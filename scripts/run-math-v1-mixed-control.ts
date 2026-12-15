import { MathResultArchive } from "../src/lib/mathEngineV1Archive";
import { SolverHttpAdapter } from "../src/lib/mathEngineV1Adapter";
import { makeTreeKey } from "../src/lib/mathEngineV1";

const board = ["2s", "3h", "4h", "5c", "6d"];
const configToml = `
board = "${board.join(" ")}"
oop_range = "AKs:0.25,AKo:0.5"
ip_range = "QQ+:0.75"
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

const treeKey = makeTreeKey({ board, ranges: ["AKs:0.25", "AKo:0.5", "QQ+:0.75"], stack: 10, pot: 2 });
const adapter = new SolverHttpAdapter({ baseUrl: process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787" });
const results = await adapter.batchCanonicalMany({
  config_toml: configToml,
  samples: [
    { hero_player: 0, oop_cards: ["As", "Ks"], ip_cards: ["Qh", "Qd"], seed: 41 },
    { hero_player: 0, oop_cards: ["Ah", "Kd"], ip_cards: ["Kh", "Kc"], seed: 42 },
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
  assumptions: ["minimal fixed river tree", "mixed weighted suited/offsuit ranges", "solver action EVs only", "no UI import"],
  player: 0,
}, {
  availableRamBytes: Number(process.env.MATH_RAM_BUDGET_BYTES ?? 512 * 1024 * 1024),
  reserveBytes: Number(process.env.MATH_RAM_RESERVE_BYTES ?? 128 * 1024 * 1024),
  estimatedPeakBytes: 0,
});

const archive = new MathResultArchive(process.env.MATH_ARCHIVE_DIR ?? "./work/math-v1-mixed-archive");
const files = results.map((result) => archive.save(result));
console.log(JSON.stringify({ treeKeys: results.map((result) => result.treeKey), files, actions: results.map((result) => result.actions.length), kind: results.map((result) => result.kind) }, null, 2));
