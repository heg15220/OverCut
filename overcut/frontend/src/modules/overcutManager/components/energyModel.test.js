/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7, §2.3): components/energyModel.js energyGaugeOf - the one energy and wing
 * model of the band and the card. RF-SIM-05, RF-SIM-08, RNF-07, SRS §6.2. (Cases of the view itself are HP-1's.)
 *
 *   - kind by the rule of §2.3, never by years: boost for a turbo where commandsFor(rules, car) gives levels;
 *     allowance with KERS; charge with ERS and 2026; null with nothing (and for a 2009 car without KERS)
 *   - the raw system "ers2026" (LiveRace energyEra) is understood (the 2026 error of §2.1)
 *   - direction from the store's own power, never the MGU-H's direct feed
 *   - 2026: overtake from the engine's armed/active, deployLimit null; wing flags read, not computed
 */

import { rulesFor } from "../engine/rules";
import { ersSpecOf } from "../engine/energy";
import { directionOf, energyGaugeOf, kindOf, systemOf } from "./energyModel";

const live = (over = {}) => ({ soc: 2, share: 0.5, deployKw: 0, storeDeployKw: 0, harvestKw: 0, clipping: false, lapDeploy: 1, lapHarvest: 0.5, overtakeArmed: false, overtakeActive: false, storeMJ: 4, deployLimitMJ: 4, harvestLimitMJ: 2, ...over });

describe("energyModel.js · kind by the rule of §2.3 (SRS §6.2)", () => {
  it("1985: a turbo has boost, an atmospheric car nothing", () => {
    const rules = rulesFor(1985);
    expect(kindOf(rules, { turbo: true, battery: null })).toBe("boost");
    expect(kindOf(rules, { turbo: false, battery: null })).toBeNull();
    const turbo = energyGaugeOf(rules, { turbo: true, boost: "race", battery: null }, {});
    expect(turbo.kind).toBe("boost");
    expect(turbo.boost.levels.length).toBeGreaterThan(0);
    expect(turbo.boost.level).toBe("race");
    expect(energyGaugeOf(rules, { turbo: false, battery: null }, {}).kind).toBeNull();
  });

  it("1990, 2008 and 2010: nothing", () => {
    [1990, 2008, 2010].forEach((year) => expect(energyGaugeOf(rulesFor(year), { battery: null }, {}).kind).toBeNull());
  });

  it("2009 and 2012: the KERS allowance; a 2009 car without KERS has none", () => {
    expect(energyGaugeOf(rulesFor(2012), { battery: 100, energyLive: live({ storeMJ: 0.4 }) }, { soc: 0.3 }).kind).toBe("allowance");
    expect(energyGaugeOf(rulesFor(2009), { battery: 100, energyLive: live() }, {}).kind).toBe("allowance");
    expect(energyGaugeOf(rulesFor(2009), { battery: null, energyLive: null }, {}).kind).toBeNull();
  });

  it("2016, 2025 and 2026: the store's charge; the raw 'ers2026' is a system of its own", () => {
    [2016, 2025, 2026].forEach((year) => expect(energyGaugeOf(rulesFor(year), { battery: 80, energyLive: live() }, {}).kind).toBe("charge"));
    expect(systemOf("ers2026")).toBe("ers2026");
    expect(systemOf(rulesFor(2026))).toBe("ers2026");
    expect(systemOf("nonsense")).toBe("none");
  });
});

describe("energyModel.js · share, direction and the lap", () => {
  it("the share comes from the trail's soc first, then the tick, clamped", () => {
    const rules = rulesFor(2016);
    expect(energyGaugeOf(rules, { battery: 80, energyLive: live({ share: 0.4 }) }, { soc: 0.62 }).share).toBeCloseTo(0.62, 9);
    expect(energyGaugeOf(rules, { battery: 80, energyLive: live({ share: 0.4 }) }, {}).share).toBeCloseTo(0.4, 9);
    expect(energyGaugeOf(rules, { battery: 80, energyLive: live() }, { soc: 1.2 }).share).toBe(1);
  });

  it("direction from the store's own deploy power: the MGU-H's direct feed never reads as deploying (2014-2025)", () => {
    const rules = rulesFor(2016);
    const flatOut = energyGaugeOf(rules, { battery: 80, energyLive: live({ deployKw: 40, storeDeployKw: 0 }) }, { storeDeployKw: 0, harvestKw: 0 });
    expect(flatOut.dir).toBe("neutral");
    expect(energyGaugeOf(rules, { battery: 80, energyLive: live() }, { storeDeployKw: 120, harvestKw: 0 }).dir).toBe("deploying");
    expect(energyGaugeOf(rules, { battery: 80, energyLive: live() }, { storeDeployKw: 0, harvestKw: 90 }).dir).toBe("recovering");
    expect(directionOf(4, 0, 5)).toBe("neutral");
    expect(directionOf(6, 0, 5)).toBe("deploying");
  });

  it("the lap's limits are the era's (race-energy.json via ersSpecOf), deployLimit null in 2026", () => {
    const ers = energyGaugeOf(rulesFor(2016), { battery: 80, energyLive: { ...live(), deployLimitMJ: undefined, harvestLimitMJ: undefined } }, {});
    expect(ers.lap.deployLimit).toBe(ersSpecOf(rulesFor(2016)).deployPerLapMJ);
    expect(ers.lap.harvestLimit).toBe(ersSpecOf(rulesFor(2016)).harvestPerLapMJ);
    const y26 = energyGaugeOf(rulesFor(2026), { battery: 80, energyLive: live({ deployLimitMJ: null, harvestLimitMJ: 9 }) }, {});
    expect(y26.lap.deployLimit).toBeNull();
    expect(y26.lap.harvestLimit).toBe(9);
    expect(ersSpecOf(rulesFor(2026)).deployPerLapMJ).toBeNull();
  });
});

describe("energyModel.js · overtake mode and the wing (engine flags, never computed here)", () => {
  it("2026: overtake follows the engine's armed / active; no overtake before", () => {
    const off = energyGaugeOf(rulesFor(2026), { battery: 80, energyLive: live() }, {});
    expect(off.overtake).toEqual({ armed: false, active: false });
    const on = energyGaugeOf(rulesFor(2026), { battery: 80, ersMode: "balanced", energyLive: live({ overtakeArmed: true, overtakeActive: true }) }, {});
    expect(on.overtake).toEqual({ armed: true, active: true });
    expect(energyGaugeOf(rulesFor(2016), { battery: 80, ersMode: "overtake", energyLive: live() }, {}).overtake).toBeNull();
  });

  it("aero: none before 2011; DRS 2011-2025 rear only from drsEligible; 2026 both flaps from aeroAvailable", () => {
    expect(energyGaugeOf(rulesFor(2008), { battery: null }, { wingOpen: 1 }).aero).toBeNull();
    const drs = energyGaugeOf(rulesFor(2012), { battery: 100, energyLive: live() }, { drsEligible: 1, wingOpen: 1, frontWingOpen: 1 }).aero;
    expect(drs).toEqual({ kind: "drs", eligible: true, open: true, frontOpen: false });
    expect(energyGaugeOf(rulesFor(2012), { battery: 100, energyLive: live() }, { drsEligible: 0, wingOpen: 0 }).aero.eligible).toBe(false);
    const active = energyGaugeOf(rulesFor(2026), { battery: 80, energyLive: live() }, { aeroAvailable: 1, wingOpen: 1, frontWingOpen: 1 }).aero;
    expect(active).toEqual({ kind: "active", eligible: true, open: true, frontOpen: true });
    expect(energyGaugeOf(rulesFor(2026), { battery: 80, energyLive: live() }, { aeroAvailable: 0 }).aero.eligible).toBe(false);
  });
});
