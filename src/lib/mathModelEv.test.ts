import { describe, expect, it } from "vitest";
import { estimateModelEv, toModelMathResult } from "./mathModelEv";

describe("bounded Model EV", () => {
  it("calculates every explicit alternative with reproducible sampling metadata", () => {
    const config = {
      heroCards: ["As", "Ad"],
      board: ["2c", "7d", "Jh"],
      simulations: 1000,
      seed: 42,
      alternatives: [
        { action: "fold", winValue: 0, tieValue: 0, lossValue: 0 },
        { action: "call", winValue: 3, tieValue: 1, lossValue: -1 },
        { action: "raise", winValue: 4, tieValue: 1, lossValue: -2 },
      ],
    } as const;
    const first = estimateModelEv(config);
    const second = estimateModelEv(config);
    expect(first).toEqual(second);
    expect(first.actions).toHaveLength(3);
    expect(Object.keys(first.actionErrorBounds95)).toEqual(["fold", "call", "raise"]);
    expect(first.actionErrorBounds95.fold).toBe(0);
    expect(first.actionErrorBounds95.raise).toBeGreaterThan(0);
    expect(first.errorBoundEv95).toBe(Math.max(...Object.values(first.actionErrorBounds95)));
    expect(first.simulations).toBe(1000);
    expect(first.errorBound95).toBeGreaterThan(0);
    expect(first.assumptions.join(" ")).toContain("not solver");
    const result = toModelMathResult(first, { treeKey: "v3-model-control" });
    expect(result.kind).toBe("model");
    expect(result.simulations).toBe(1000);
    expect(result.errorBoundBb).toBe(first.errorBoundEv95);
  });

  it("rejects insufficient samples and duplicate cards", () => {
    expect(() => estimateModelEv({ heroCards: ["As", "As"], simulations: 100, alternatives: [{ action: "fold", winValue: 0, tieValue: 0, lossValue: 0 }] })).toThrow("Duplicate");
    expect(() => estimateModelEv({ heroCards: ["Xs", "Ad"], simulations: 100, alternatives: [{ action: "fold", winValue: 0, tieValue: 0, lossValue: 0 }] })).toThrow("Unknown card");
    expect(() => estimateModelEv({ heroCards: ["As", "Ad"], simulations: 99, alternatives: [{ action: "fold", winValue: 0, tieValue: 0, lossValue: 0 }] })).toThrow("100");
  });

  it("rejects duplicate alternative names instead of overwriting their bounds", () => {
    expect(() => estimateModelEv({
      heroCards: ["As", "Ad"],
      simulations: 100,
      alternatives: [
        { action: "call", winValue: 1, tieValue: 0, lossValue: -1 },
        { action: "call", winValue: 2, tieValue: 0, lossValue: -2 },
      ],
    })).toThrow("unique");
  });
});
