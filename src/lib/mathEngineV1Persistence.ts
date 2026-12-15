/** Node-only persistence adapter for MathQueue checkpoints. Never import this
 * module from client components or the Cloudflare browser bundle. */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { CheckpointStore, MathJob, MathResult } from "./mathEngineV1";

interface CheckpointState {
  jobs: MathJob[];
  results: MathResult[];
}

export class JsonFileCheckpointStore implements CheckpointStore {
  constructor(private readonly filePath: string) {}

  load(): CheckpointState | null {
    if (!existsSync(this.filePath)) return null;
    const parsed: unknown = JSON.parse(readFileSync(this.filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as CheckpointState).jobs) || !Array.isArray((parsed as CheckpointState).results)) {
      throw new Error("Invalid math checkpoint");
    }
    return parsed as CheckpointState;
  }

  save(state: CheckpointState): void {
    const directory = dirname(this.filePath);
    const temporary = join(directory, `.${this.filePath.split(/[\\/]/).pop()}.tmp`);
    writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8" });
    renameSync(temporary, this.filePath);
  }
}
