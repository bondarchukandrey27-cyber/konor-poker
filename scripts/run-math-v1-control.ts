import { MathResultArchive } from "../src/lib/mathEngineV1Archive";
import { SolverHttpAdapter } from "../src/lib/mathEngineV1Adapter";
import { makeTreeKey } from "../src/lib/mathEngineV1";

const configToml = `
board = "Qs Jh 2h 3c 4d"
oop_range = "AsAc"
ip_range = "KsKc"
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

const treeKey = makeTreeKey({ board: ["Qs", "Jh", "2h", "3c", "4d"], ranges: ["AsAc", "KsKc"], stack: 10, pot: 2 });
const adapter = new SolverHttpAdapter({ baseUrl: process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787" });
const result = await adapter.batchCanonical({
  config_toml: configToml,
  samples: [{ hero_player: 0, oop_cards: ["As", "Ac"], ip_cards: ["Ks", "Kc"], seed: 7 }],
}, {
  treeKey,
  solverName: "konor-mtt-solver-service",
  solverVersion: process.env.MATH_SOLVER_VERSION ?? "local-release",
  model: "dcfr-action-ev",
  kind: "solver",
  unit: "chips",
  simulations: null,
  errorBoundBb: null,
  assumptions: ["minimal fixed river tree", "solver action EVs only", "no UI import"],
  player: 0,
}, {
  availableRamBytes: Number(process.env.MATH_RAM_BUDGET_BYTES ?? 512 * 1024 * 1024),
  reserveBytes: Number(process.env.MATH_RAM_RESERVE_BYTES ?? 128 * 1024 * 1024),
  estimatedPeakBytes: 0,
});

const archive = new MathResultArchive(process.env.MATH_ARCHIVE_DIR ?? "./work/math-v1-archive");
const file = archive.save(result);
console.log(JSON.stringify({ treeKey, file, actions: result.actions.length, kind: result.kind }, null, 2));
