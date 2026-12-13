import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const outputFlag = args.indexOf("--output");
const output = outputFlag >= 0 && args[outputFlag + 1] ? resolve(args[outputFlag + 1]) : null;
const inputCandidate = args.find((arg, index) => !arg.startsWith("--") && index !== outputFlag + 1);
const input = resolve(inputCandidate ?? "public/mtt-preflop-v1/index.json");
const pack = JSON.parse(readFileSync(input, "utf8"));
if (!Array.isArray(pack.situations) || pack.situations.length === 0) {
  throw new Error("Preflop pack has no situations");
}

const byGroup = new Map();
const evStatus = {};
const complexity = { mixed: 0, close: 0, single: 0, unavailable: 0 };
const groupKey = (item) => JSON.stringify({
  chartId: item.chartId,
  nodeKey: item.nodeKey,
  hero: item.hero,
  stack: item.stack,
  players: item.players,
  scenario: item.scenario,
});
const evKind = (item) => item.ev?.status ?? "unavailable";
const frequencies = (item) => Object.values(item.actionWeights ?? {}).filter((value) => Number.isFinite(value) && value > 0);

for (const item of pack.situations) {
  const status = evKind(item);
  evStatus[status] = (evStatus[status] ?? 0) + 1;
  const weights = frequencies(item);
  const positive = weights.length;
  if (status === "unavailable") complexity.unavailable += 1;
  else if (positive > 1) {
    const sorted = [...weights].sort((a, b) => b - a);
    if (sorted[1] >= 0.1 && sorted[0] - sorted[1] <= 0.25) complexity.close += 1;
    else complexity.mixed += 1;
  } else complexity.single += 1;
  const key = groupKey(item);
  const group = byGroup.get(key) ?? { key, count: 0, hands: [], evStatuses: new Set(), actionNames: new Set() };
  group.count += 1;
  if (group.hands.length < 8) group.hands.push(item.hand);
  group.evStatuses.add(status);
  for (const action of Object.keys(item.actionWeights ?? {})) group.actionNames.add(action);
  byGroup.set(key, group);
}

const result = {
  source: input,
  version: pack.version,
  count: pack.situations.length,
  uniqueSituationIds: new Set(pack.situations.map((item) => item.id)).size,
  uniqueStrategicGroups: byGroup.size,
  evStatus,
  complexity,
  largestGroups: [...byGroup.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 20)
    .map((group) => ({ ...group, evStatuses: [...group.evStatuses], actionNames: [...group.actionNames] })),
};
if (result.uniqueSituationIds !== result.count) throw new Error("Duplicate situation IDs");
const text = JSON.stringify(result, null, 2) + "\n";
if (output) {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, text);
}
console.log(text);
