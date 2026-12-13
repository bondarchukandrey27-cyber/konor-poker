import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const outputFlag = args.indexOf("--output");
const output = outputFlag >= 0 && args[outputFlag + 1] ? resolve(args[outputFlag + 1]) : null;
const maxFlag = args.indexOf("--max-jobs");
const input = resolve(args.find((arg, index) => !arg.startsWith("--") && index !== outputFlag + 1 && index !== maxFlag + 1) ?? "public/mtt-preflop-v1/index.json");
const maxJobs = maxFlag >= 0 ? Number(args[maxFlag + 1]) : null;
if (maxJobs !== null && (!Number.isInteger(maxJobs) || maxJobs < 1)) throw new Error("--max-jobs must be a positive integer");
const pack = JSON.parse(readFileSync(input, "utf8"));
if (!Array.isArray(pack.situations) || pack.situations.length === 0) throw new Error("Preflop pack has no situations");

const groups = new Map();
for (const item of pack.situations) {
  const configuration = {
    chartId: item.chartId, nodeKey: item.nodeKey, hero: item.hero,
    stack: item.stack, players: item.players, scenario: item.scenario,
  };
  const canonical = JSON.stringify(configuration);
  const key = `v3-${createHash("sha256").update(canonical).digest("hex")}`;
  const existing = groups.get(key) ?? {
    treeKey: key, configuration, situationIds: [], hands: [],
    status: "queued", priority: 0, reason: "source pack has no numeric EV",
  };
  existing.situationIds.push(item.id);
  if (existing.hands.length < 8) existing.hands.push(item.hand);
  const weights = Object.values(item.actionWeights ?? {}).filter((value) => Number.isFinite(value) && value > 0);
  const sorted = [...weights].sort((a, b) => b - a);
  if (sorted.length > 1 && sorted[1] >= 0.1 && sorted[0] - sorted[1] <= 0.25) {
    existing.priority = Math.max(existing.priority, 100);
  } else if (sorted.length > 1) {
    existing.priority = Math.max(existing.priority, 50);
  }
  groups.set(key, existing);
}

const jobs = [...groups.values()].sort((a, b) => b.priority - a.priority || a.treeKey.localeCompare(b.treeKey));
if (jobs.some((job) => !/^v3-[0-9a-f]{64}$/.test(job.treeKey))) throw new Error("Queue contains an invalid cryptographic tree key");
const plannedIds = jobs.flatMap((job) => job.situationIds);
if (new Set(plannedIds).size !== pack.situations.length) throw new Error("Queue does not cover each source situation exactly once");
const selectedJobs = maxJobs === null ? jobs : jobs.slice(0, maxJobs);
const result = {
  schemaVersion: "sharky-math-v1-queue-plan",
  source: input,
  generatedAt: new Date().toISOString(),
  sourceSituations: pack.situations.length,
  jobs: selectedJobs.length,
  totalJobs: jobs.length,
  numericEvJobs: 0,
  pendingJobs: selectedJobs.length,
  deferredJobs: jobs.length - selectedJobs.length,
  jobs: selectedJobs,
  notes: ["Planning only; no EV is inferred from chart frequencies", "Each job requires a reviewed solver or Model EV calculation before import"],
};
const text = JSON.stringify(result, null, 2) + "\n";
if (output) { mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, text); }
console.log(JSON.stringify({ sourceSituations: result.sourceSituations, jobs: result.jobs.length, totalJobs: result.totalJobs, pendingJobs: result.pendingJobs, deferredJobs: result.deferredJobs, numericEvJobs: result.numericEvJobs }));
