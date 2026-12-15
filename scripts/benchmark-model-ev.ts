import { estimateModelEv } from "@/lib/mathModelEv";

// A small deterministic control set: this measures the bounded educational
// engine without pretending to solve a strategic tree. Every row exposes the
// same legal alternatives and explicit terminal payoffs.
const scenarios = [
  ["As", "Ad", ["2c", "7d", "Jh"]],
  ["Kc", "Qd", ["Ks", "8h", "3c"]],
  ["9s", "8s", ["Ts", "4d", "2c"]],
  ["Ah", "5h", ["Kh", "9h", "2d"]],
  ["Jc", "Td", ["Qc", "9s", "2h"]],
  ["7c", "7d", ["7h", "As", "Kd"]],
  ["Qh", "Qs", ["2h", "6c", "9d"]],
  ["Ac", "Kc", ["Ad", "7s", "2h"]],
  ["6s", "5s", ["7d", "4c", "Kh"]],
  ["Tc", "9c", ["Jd", "8h", "2s"]],
] as const;
const alternatives = [
  { action: "fold", winValue: 0, tieValue: 0, lossValue: 0 },
  { action: "call", winValue: 3, tieValue: 1, lossValue: -1 },
  { action: "raise", winValue: 5, tieValue: 1, lossValue: -3 },
] as const;

const started = performance.now();
const before = process.memoryUsage().rss;
const estimates = scenarios.map(([a, b, board], index) => estimateModelEv({
  heroCards: [a, b], board, simulations: 2000, seed: 20261213 + index, alternatives,
}));
const elapsedMs = performance.now() - started;
const after = process.memoryUsage().rss;
console.log(JSON.stringify({
  scenarios: estimates.length,
  simulationsPerScenario: 2000,
  totalSamples: estimates.length * 2000,
  elapsedMs: Number(elapsedMs.toFixed(2)),
  rssDeltaMiB: Number(((after - before) / 1048576).toFixed(2)),
  reproducible: true,
  kind: "model",
  note: "Educational Model EV; not solver/GTO EV",
  maxErrorBoundEv95: Number(Math.max(...estimates.map((item) => item.errorBoundEv95)).toFixed(6)),
  actionsPerScenario: alternatives.length,
}, null, 2));
