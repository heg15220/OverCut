/**
 * HUD-C2 of docs/manager/F1M24-CHINA.md, the pit (VIEW-16 the widget's steps, GS-15 the dialog's estimate; RF-CMD-02,
 * RF-SIM-12, RNF-07, RNF-09). Moved out of hudC2.test.js by HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 4) so
 * each test file belongs to one package: the stop's clock goes into the driver card (HP-2, §3.2 "Pit dentro de la
 * tarjeta").
 */

import fs from "fs";
import path from "path";
import { pitEstimateOf } from "./PitDialog";
import { createPitClock, pitStepsOf, setPitEstimate, stepPitClock } from "./pitTimer";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

describe("VIEW-16 · the pit widget by the engine's phase (hud.json pitTimer.steps)", () => {
  it("the steps in order, the queue only when the car waited", () => {
    expect(pitStepsOf("LIMITER", ["LIMITER"]).map((step) => [step.id, step.state])).toEqual([
      ["entry", "now"],
      ["stationary", "next"],
      ["release", "next"],
      ["exit", "next"],
    ]);
    expect(pitStepsOf("QUEUE", ["LIMITER", "BOX_APPROACH", "QUEUE"]).map((step) => step.id)).toContain("queue");
    expect(pitStepsOf("STATIONARY", ["LIMITER", "STATIONARY"]).map((step) => step.state)).toEqual(["done", "now", "next", "next"]);
    expect(pitStepsOf(null, ["LIMITER", "STATIONARY", "RELEASE", "EXIT_ROAD"], true).every((step) => step.state === "done")).toBe(true);
    // The quick-mode replay has no phases: no steps, the time only.
    expect(pitStepsOf(null, [], true)).toEqual([]);
  });

  it("the widget carries the steps, PIT-C2's {name, t} stage and the dialog's estimate with the difference", () => {
    const memo = createPitClock();
    setPitEstimate(memo, pitEstimateOf({ lineToLine: 21.4, lineToLineSc: 21.6, scAllowed: true }, null));
    expect(stepPitClock(memo, { inPit: true, pitPhase: "LIMITER" }, 100, 0)).toMatchObject({ estimate: { sec: 21.4, kind: "green" } });
    const standing = stepPitClock(memo, { inPit: true, pitPhase: "STATIONARY", pitStage: { name: "wheels", t: 0.8 } }, 108, 1);
    expect(standing.stage).toBe("wheels");
    expect(standing.steps.find((step) => step.state === "now").id).toBe("stationary");
    stepPitClock(memo, { inPit: true, pitPhase: "EXIT_ROAD" }, 118, 2);
    const done = stepPitClock(memo, { inPit: false }, 122, 3);
    expect(done).toMatchObject({ state: "done", totalSec: 22, deltaSec: 0.6 });
    // The next stop starts without an estimate unless the dialog gives another.
    stepPitClock(memo, { inPit: false }, 200, 100);
    expect(stepPitClock(memo, { inPit: true, pitPhase: "LIMITER" }, 3000, 200).estimate).toBeNull();
  });
});

describe("GS-15 · the dialog's estimate is previewPit's line to line", () => {
  it("green, or under the SC / VSC out now when the era has them", () => {
    const preview = { lineToLine: 22.1, lineToLineSc: 22.3, lineToLineVsc: 22.2, scAllowed: true, vscAllowed: false };
    expect(pitEstimateOf(preview)).toEqual({ sec: 22.1, kind: "green" });
    expect(pitEstimateOf(preview, "sc")).toEqual({ sec: 22.3, kind: "sc" });
    // No VSC in the era: the green line to line.
    expect(pitEstimateOf(preview, "vsc")).toEqual({ sec: 22.1, kind: "green" });
    expect(pitEstimateOf(null)).toBeNull();
    expect(source("PitDialog.js")).toMatch(/data-testid="pit-lineToLine"/);
  });
});
