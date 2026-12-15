import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildMathArchiveManifest } from "../src/lib/mathEngineV1Manifest";
import type { MathResult } from "../src/lib/mathEngineV1";

const directory = resolve(process.argv[2] ?? "work/math-v1-archive");
const output = resolve(process.argv[3] ?? join(directory, "manifest.json"));
// Archives may contain legacy v1/v2 keys and current cryptographic v3 keys.
// Keep the manifest builder version-agnostic while excluding its own manifest.
const files = readdirSync(directory).filter((file) => /^v[123]-[a-z0-9-]+\.json$/i.test(file));
if (files.length === 0) throw new Error(`No Math Engine V1 results in ${directory}`);
const results = files.map((file) => JSON.parse(readFileSync(join(directory, file), "utf8")) as MathResult);
const manifest = buildMathArchiveManifest(results);
writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ directory, output, results: manifest.results, actions: manifest.actions, byKind: manifest.byKind, byUnit: manifest.byUnit }, null, 2));
