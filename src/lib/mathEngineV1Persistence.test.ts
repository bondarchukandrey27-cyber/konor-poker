import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MathQueue, makeTreeKey } from "./mathEngineV1";
import { JsonFileCheckpointStore } from "./mathEngineV1Persistence";

describe("JsonFileCheckpointStore", () => {
  it("persists a queued job atomically and resumes it", () => {
    const directory = mkdtempSync(join(tmpdir(), "sharky-math-v1-"));
    const file = join(directory, "checkpoint.json");
    try {
      const store = new JsonFileCheckpointStore(file);
      const queue = new MathQueue(store);
      const tree = makeTreeKey({ board: ["Ah", "Kd", "2c"], pot: 4 });
      queue.enqueue(tree, 2);
      expect(JSON.parse(readFileSync(file, "utf8")).jobs).toHaveLength(1);
      expect(new MathQueue(store).next()?.treeKey).toBe(tree);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
