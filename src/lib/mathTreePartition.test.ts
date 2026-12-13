import { describe, expect, it } from "vitest";
import { planIndependentBoardBatches } from "./mathTreePartition";

describe("independent math tree partitioning", () => {
  it("preserves every board exactly once under limits", () => {
    const boards = ["a", "b", "c", "d"].map((key) => ({ key, estimatedNodes: 4 }));
    const batches = planIndependentBoardBatches(boards, { maxBoards: 2, maxNodes: 8 });
    expect(batches.map((batch) => batch.estimatedNodes)).toEqual([8, 8]);
    expect(batches.flatMap((batch) => batch.boards.map((board) => board.key))).toEqual(["a", "b", "c", "d"]);
  });
  it("rejects oversized boards and duplicates", () => {
    expect(() => planIndependentBoardBatches([{ key: "large", estimatedNodes: 11 }], { maxBoards: 2, maxNodes: 10 })).toThrow("exceeds node limit");
    expect(() => planIndependentBoardBatches([{ key: "same", estimatedNodes: 1 }, { key: "same", estimatedNodes: 1 }], { maxBoards: 2, maxNodes: 10 })).toThrow("unique");
  });
});
