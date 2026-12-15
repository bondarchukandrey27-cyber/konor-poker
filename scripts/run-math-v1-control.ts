import { MathResultArchive } from "../src/lib/mathEngineV1Archive";
import { SolverHttpAdapter } from "../src/lib/mathEngineV1Adapter";
import { makeTreeKey } from "../src/lib/mathEngineV1";

const configToml = `
board = "Qs Jh 2h 3c 4d"
oop_range = "AsAc,AhAd"
ip_range = "KsKc,KhKc"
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

const treeKey = makeTreeKey({ configToml });
const adapter = new SolverHttpAdapter({ baseUrl: process.env.MATH_SOLVER_URL ?? "http://127.0.0.1:8787" });
const metadata = {
  treeKey,
  solverName: "konor-mtt-solver-service",
  solverVersion: process.env.MATH_SOLVER_VERSION ?? "local-release",
  model: "dcfr-action-ev",
  kind: "solver" as const,
  unit: "chips" as const,
  zeroSumChipRoot: { startingPot: 2, effectiveStack: 10 },
  simulations: null,
  errorBoundBb: null,
  assumptions: ["minimal fixed river tree", "solver action EVs only", "no UI import"],
  player: 0,
};
const budget = {
  availableRamBytes: Number(process.env.MATH_RAM_BUDGET_BYTES ?? 512 * 1024 * 1024),
  reserveBytes: Number(process.env.MATH_RAM_RESERVE_BYTES ?? 128 * 1024 * 1024),
  estimatedPeakBytes: 0,
};
const results = await adapter.batchCanonicalMany({
  config_toml: configToml,
  samples: [
    { hero_player: 0, oop_cards: ["As", "Ac"], ip_cards: ["Ks", "Kc"], seed: 7 },
    { hero_player: 0, oop_cards: ["Ah", "Ad"], ip_cards: ["Kh", "Kc"], seed: 8 },
  ],
}, metadata, budget);
// Against either AA combo, KK always loses at showdown on this board.
// After OOP bets 1 the IP fold must be worth 0 and the call exactly -1.
const facingBet = await adapter.batchCanonical({
  config_toml: configToml,
  samples: [{ hero_player: 1, oop_cards: ["As", "Ac"], ip_cards: ["Ks", "Kc"], seed: 7,
    line: [{ type: "decision", player: 0, selected: 1 }, { type: "decision", player: 1, selected: 0 }] }],
}, { ...metadata, player: 1 }, budget);
const values = facingBet.decisionNodes?.[0].actionEvs;
if (!values || !(Math.abs(values.fold) < 1e-5 && Math.abs(values.call + 1) < 1e-5))
  throw Error("Independent river payout check failed: " + JSON.stringify(values));
console.log("River chip EV", values);
results.push(facingBet);

const archive = new MathResultArchive(process.env.MATH_ARCHIVE_DIR ?? "./work/math-v1-archive");
const files = results.map((result) => archive.save(result));
console.log(JSON.stringify({ treeKeys: results.map((result) => result.treeKey), files, actions: results.map((result) => result.actions.length), kind: results.map((result) => result.kind) }, null, 2));
