import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("math V1 pack queue planner", () => {
  it("covers the source pack without inventing EV", () => {
    const output = execFileSync(process.execPath, ["scripts/plan-math-v1-pack.mjs"], { encoding: "utf8" });
    const summary = JSON.parse(output.trim().split("\n").at(-1) ?? "{}");
    expect(summary).toEqual({ sourceSituations: 10000, jobs: 804, pendingJobs: 804, numericEvJobs: 0 });
  });
});
