import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { MathResultArchive } from "../src/lib/mathEngineV1Archive";
import type { MathResult, MathResultKind } from "../src/lib/mathEngineV1";

const [sourceArg, destinationArg, kindArg, unitArg, solverNameArg, solverVersionArg, modelArg] = process.argv.slice(2);
if (!sourceArg || !destinationArg || !kindArg || !unitArg) {
  throw new Error("Usage: import-math-v1-reviewed <source-dir> <destination-dir> <exact|solver|model> <bb|chips> [solver-name solver-version model]");
}
if (!["exact", "solver", "model"].includes(kindArg) || !["bb", "chips"].includes(unitArg)) throw new Error("Invalid compatibility contract");
if (kindArg === "solver" && (!solverNameArg || !solverVersionArg)) throw new Error("Solver imports require solver-name and solver-version");
if (kindArg === "model" && !modelArg) throw new Error("Model imports require model name");
const source = resolve(sourceArg);
const destination = resolve(destinationArg);
const files = readdirSync(source).filter((file) => /^v1-[a-z0-9-]+\.json$/i.test(file));
if (files.length === 0) throw new Error(`No Math Engine V1 results in ${source}`);
const results = files.map((file) => JSON.parse(readFileSync(join(source, file), "utf8")) as MathResult);
const archive = new MathResultArchive(destination);
const imported = archive.saveBatch(results, {
  kind: kindArg as MathResultKind,
  unit: unitArg as "bb" | "chips",
  solver: solverNameArg && solverVersionArg ? { name: solverNameArg, version: solverVersionArg } : undefined,
  model: modelArg,
});
console.log(JSON.stringify({ source, destination, results: imported.manifest.results, actions: imported.manifest.actions, treeKeys: imported.manifest.treeKeys }, null, 2));
