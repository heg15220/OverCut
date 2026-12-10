/**
 * DRV-ML (RF-STF-02, RF-STF-03; RNF-08): the driver screens' view of the trained model (driverModelView.js) and
 * its texts in both languages (texts.js DRIVER_MODEL, DRIVER_TIER).
 */

import { driverModelView } from "./driverModelView";
import { DRIVER_MODEL, DRIVER_TIER } from "./texts";

const record = {
  media: 88.7, pace: 87.6, tier: "elite", extractionPct: 0.468, extractionSdPct: 0.238, extractionSec: 0.4, racecraft: 2.47, racecraftSd: 0.3,
  driverDnfPer10: 0.1, carGapPct: 0.1, carStrength: 0.918, vsTeammatePct: 0.468, duels: { quali: { won: 14, lost: 2 }, race: { won: 9, lost: 5 } },
  consistency: 0.71, finishRate: 0.875, residual: 0.05, breakdownIndex: 68.3, starts: 16, year: 1988,
};

test("signs, spread and the Breakdown bars", () => {
  const view = driverModelView(record);
  expect(view.extraction.seconds).toBe("+0.400 s");
  expect(view.extraction.share).toBe("+0.47 %");
  expect(view.extraction.spread).toBe("± 0.24 %");
  expect(view.extraction.tone).toBe("pos");
  expect(view.extraction.uncertain).toBe(false);
  expect(view.teammate).toMatchObject({ share: "+0.47 %", quali: "14-2", race: "9-5", tone: "pos" });
  expect(view.bars.map((bar) => [bar.key, bar.value])).toEqual([["car", 92], ["consistency", 71], ["finishRate", 88], ["breakdown", 68]]);
  const slow = driverModelView({ ...record, extractionPct: -0.1, extractionSec: -0.09, extractionSdPct: 0.3 });
  expect(slow.extraction.seconds).toBe("−0.090 s");
  expect(slow.extraction.tone).toBe("neg");
  expect(slow.extraction.uncertain).toBe(true);
  expect(driverModelView(null)).toBeNull();
});

test("every label and tier has a text", () => {
  ["title", "media", "pace", "extraction", "extractionHint", "perLap", "car", "racecraft", "vsTeammate", "duelsQuali", "duelsRace", "consistency", "finishRate", "breakdown", "uncertain"].forEach((key) => {
    expect(typeof DRIVER_MODEL[key]()).toBe("string");
  });
  expect(DRIVER_MODEL.source(1988)).toMatch(/1988/);
  ["elite", "top", "solid", "average", "weak"].forEach((tier) => expect(DRIVER_TIER[tier]().length).toBeGreaterThan(0));
});
