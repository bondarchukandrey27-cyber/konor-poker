import { describe, expect, it } from "vitest";
import { estimateModelEv } from "./mathModelEv";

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
    expect(first.simulations).toBe(1000);
    expect(first.errorBound95).toBeGreaterThan(0);
    expect(first.assumptions.join(" ")).toContain("not solver");
  });

  it("rejects insufficient samples and duplicate cards", () => {
    expect(() => estimateModelEv({ heroCards: ["As", "As"], simulations: 100, alternatives: [{ action: "fold", winValue: 0, tieValue: 0, lossValue: 0 }] })).toThrow("Duplicate");
    expect(() => estimateModelEv({ heroCards: ["As", "Ad"], simulations: 99, alternatives: [{ action: "fold", winValue: 0, tieValue: 0, lossValue: 0 }] })).toThrow("100");
  });
});
