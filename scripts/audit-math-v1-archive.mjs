import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const directory = resolve(process.argv[2] ?? "work/math-v1-archive");
const files = readdirSync(directory).filter((file) => /^v[123]-[a-z0-9-]+\.json$/i.test(file));
if (files.length === 0) throw new Error(`No Math Engine V1 results in ${directory}`);

let actions = 0;
for (const file of files) {
  const result = JSON.parse(readFileSync(join(directory, file), "utf8"));
  if (result.schemaVersion !== "sharky-math-v1") throw new Error(`${file}: invalid schema`);
  if (!result.treeKey || !result.solver?.name || !result.solver?.version) throw new Error(`${file}: missing provenance`);
  if (!['exact', 'solver', 'model'].includes(result.kind)) throw new Error(`${file}: invalid result kind`);
  if (!['bb', 'chips'].includes(result.unit)) throw new Error(`${file}: invalid EV unit`);
  if (!result.model || !result.completedAt || !Number.isFinite(Date.parse(result.completedAt))) throw new Error(`${file}: invalid model or completion timestamp`);
  if (result.simulations !== null && (!Number.isInteger(result.simulations) || result.simulations < 0)) throw new Error(`${file}: invalid simulation count`);
  if (result.errorBoundBb !== null && (!Number.isFinite(result.errorBoundBb) || result.errorBoundBb < 0)) throw new Error(`${file}: invalid error bound`);
  if (result.kind === 'model' && (result.simulations === null || result.errorBoundBb === null)) throw new Error(`${file}: model result missing simulations or error bound`);
  if (!Array.isArray(result.actions) || result.actions.length === 0) throw new Error(`${file}: no actions`);
  if (result.actionErrorBounds !== undefined) {
    if (!result.actionErrorBounds || typeof result.actionErrorBounds !== "object") throw new Error(`${file}: invalid action error bounds`);
    const actionNames = new Set(result.actions.map((action) => action.action));
    const boundNames = Object.keys(result.actionErrorBounds);
    if (boundNames.length !== actionNames.size || boundNames.some((name) => !actionNames.has(name))) throw new Error(`${file}: action error bounds do not match actions`);
    if (Object.values(result.actionErrorBounds).some((bound) => !Number.isFinite(bound) || bound < 0)) throw new Error(`${file}: invalid action error bound`);
  }
  const keys = new Set();
  const frequencies = result.actions.map((action) => action.frequency ?? null);
  const hasFrequency = frequencies.some((frequency) => frequency !== null);
  if (hasFrequency && frequencies.some((frequency) => frequency === null)) throw new Error(`${file}: partial frequency mix`);
  if (hasFrequency && Math.abs(frequencies.reduce((sum, frequency) => sum + frequency, 0) - 1) > 0.0001) {
    throw new Error(`${file}: frequencies do not sum to one`);
  }
  for (const action of result.actions) {
    if (!action.action || keys.has(action.action) || !Number.isFinite(action.ev)) throw new Error(`${file}: invalid action`);
    if (action.frequency !== null && (!Number.isFinite(action.frequency) || action.frequency < 0 || action.frequency > 1)) throw new Error(`${file}: invalid frequency`);
    if (action.kind !== result.kind) throw new Error(`${file}: mixed provenance`);
    keys.add(action.action);
    actions += 1;
  }
}
console.log(JSON.stringify({ directory, results: files.length, actions, status: "ok" }));
