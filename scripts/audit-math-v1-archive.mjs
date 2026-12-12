import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const directory = resolve(process.argv[2] ?? "work/math-v1-archive");
const files = readdirSync(directory).filter((file) => /^v1-[a-z0-9-]+\.json$/i.test(file));
if (files.length === 0) throw new Error(`No Math Engine V1 results in ${directory}`);

let actions = 0;
for (const file of files) {
  const result = JSON.parse(readFileSync(join(directory, file), "utf8"));
  if (result.schemaVersion !== "sharky-math-v1") throw new Error(`${file}: invalid schema`);
  if (!result.treeKey || !result.solver?.name || !result.solver?.version) throw new Error(`${file}: missing provenance`);
  if (!['exact', 'solver', 'model'].includes(result.kind)) throw new Error(`${file}: invalid result kind`);
  if (!['bb', 'chips'].includes(result.unit)) throw new Error(`${file}: invalid EV unit`);
  if (!Array.isArray(result.actions) || result.actions.length === 0) throw new Error(`${file}: no actions`);
  const keys = new Set();
  for (const action of result.actions) {
    if (!action.action || keys.has(action.action) || !Number.isFinite(action.ev)) throw new Error(`${file}: invalid action`);
    if (action.frequency !== null && (!Number.isFinite(action.frequency) || action.frequency < 0 || action.frequency > 1)) throw new Error(`${file}: invalid frequency`);
    if (action.kind !== result.kind) throw new Error(`${file}: mixed provenance`);
    keys.add(action.action);
    actions += 1;
  }
}
console.log(JSON.stringify({ directory, results: files.length, actions, status: "ok" }));
