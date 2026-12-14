/** Node-only archive for reviewed Math Engine V1 results. */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateMathResult, type MathResult } from "./mathEngineV1";
import { assertMathImportCompatible, buildMathArchiveManifest, type MathArchiveManifest, type MathImportCompatibility } from "./mathEngineV1Manifest";

function safeName(treeKey: string): string {
  if (!/^v(?:1|2|3)-[a-z0-9-]+$/i.test(treeKey)) throw new Error("Invalid tree key for archive");
  return `${treeKey}.json`;
}

export class MathResultArchive {
  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true });
  }

  save(result: MathResult): string {
    validateMathResult(result);
    const file = join(this.directory, safeName(result.treeKey));
    const temporary = join(this.directory, `.${result.treeKey}.tmp`);
    writeFileSync(temporary, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    renameSync(temporary, file);
    return file;
  }

  /** Validate an entire reviewed batch before writing any result files. */
  saveBatch(results: MathResult[], compatibility?: MathImportCompatibility, generatedAt = new Date().toISOString()): { manifest: MathArchiveManifest; files: string[] } {
    if (compatibility) assertMathImportCompatible(results, compatibility);
    const existingKeys = this.keys();
    const existing = new Set(existingKeys);
    const batchManifest = buildMathArchiveManifest(results, generatedAt);
    if (batchManifest.treeKeys.some((treeKey) => existing.has(treeKey))) {
      throw new Error("Reviewed batch conflicts with existing archive tree key");
    }
    const existingResults = existingKeys.map((treeKey) => this.load(treeKey)!);
    const manifest = buildMathArchiveManifest([...existingResults, ...results], generatedAt);
    const files: string[] = [];
    const manifestTemp = join(this.directory, ".manifest.tmp");
    try {
      results.forEach((result) => files.push(this.save(result)));
      writeFileSync(manifestTemp, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
      renameSync(manifestTemp, join(this.directory, "manifest.json"));
      return { manifest, files };
    } catch (error) {
      files.forEach((file) => { try { unlinkSync(file); } catch { /* best-effort rollback */ } });
      try { unlinkSync(manifestTemp); } catch { /* no temporary manifest */ }
      throw error;
    }
  }

  load(treeKey: string): MathResult | null {
    const file = join(this.directory, safeName(treeKey));
    if (!existsSync(file)) return null;
    const result = JSON.parse(readFileSync(file, "utf8")) as MathResult;
    validateMathResult(result);
    return result;
  }

  keys(): string[] {
    return readdirSync(this.directory)
      .filter((file) => /^v(?:1|2|3)-[a-z0-9-]+\.json$/i.test(file))
      .map((file) => file.slice(0, -5))
      .sort();
  }
}
