/** Node-only archive for reviewed Math Engine V1 results. */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateMathResult, type MathResult } from "./mathEngineV1";

function safeName(treeKey: string): string {
  if (!/^v1-[a-z0-9-]+$/i.test(treeKey)) throw new Error("Invalid tree key for archive");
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

  load(treeKey: string): MathResult | null {
    const file = join(this.directory, safeName(treeKey));
    if (!existsSync(file)) return null;
    const result = JSON.parse(readFileSync(file, "utf8")) as MathResult;
    validateMathResult(result);
    return result;
  }

  keys(): string[] {
    return readdirSync(this.directory)
      .filter((file) => /^v1-[a-z0-9-]+\.json$/i.test(file))
      .map((file) => file.slice(0, -5))
      .sort();
  }
}
