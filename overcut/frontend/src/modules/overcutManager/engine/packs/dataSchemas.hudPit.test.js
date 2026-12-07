/**
 * HUD-PIT (docs/manager/HUD-PIT.md §8.2 «Esquemas»): every data file and block the tanda adds validates against its
 * schema (RNF-07). One case per package; HP-0 writes its own and leaves the others as `it.todo` for each package to
 * fill in its wave (HP-1 hud.json broadcast.telemetry.*, HP-2 driverPanel.* and layout.cards.*, HP-3 car-flaps.json
 * and cameras.json aeroFlaps, HP-4 race-pit.json pitLane.entryApproach, HP-5 pit-crew.json and pit-crew-assets.json).
 * RNF-07, RF-SIM-05, RF-SIM-12.
 */

import Ajv from "ajv";
import hudSchema from "./schema/hud.schema.json";
import camerasSchema from "./schema/cameras.schema.json";
import racePitSchema from "../../data/balance/race-pit.schema.json";
import HUD from "../../data/balance/hud.json";
import CAMERAS from "../../data/balance/cameras.json";
import RACE_PIT from "../../data/balance/race-pit.json";
import carFlapsSchema from "./schema/car-flaps.schema.json";
import CAR_FLAPS from "../../data/car-flaps.json";
import { dirDeadbandKw } from "../../components/energyModel";
import pitCrewSchema from "./schema/pit-crew.schema.json";
import pitCrewAssetsSchema from "./schema/pit-crew-assets.schema.json";
import PIT_CREW from "../../data/balance/pit-crew.json";
import PIT_CREW_ASSETS from "../../data/pit-crew-assets.json";

const validate = (schema, data) => {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const ok = ajv.validate(schema, data);
  return { ok, errors: ajv.errors };
};

describe("HUD-PIT data schemas (§8.2)", () => {
  it("HP-0: the files the contract reads still pass their schemas, and energyModel reads only HP-1's optional key", () => {
    // HP-0 adds no data of its own: it reads hud.json (energyModel's direction deadband, HP-1's key
    // broadcast.telemetry.energy.dirDeadbandKw, 0 until HP-1 adds it), race-pit.json and cameras.json stay as they were.
    [[hudSchema, HUD], [camerasSchema, CAMERAS], [racePitSchema, RACE_PIT]].forEach(([schema, data]) => {
      const { ok, errors } = validate(schema, data);
      expect(errors).toBeNull();
      expect(ok).toBe(true);
    });
    const key = HUD.broadcast && HUD.broadcast.telemetry && HUD.broadcast.telemetry.energy ? HUD.broadcast.telemetry.energy.dirDeadbandKw : undefined;
    expect(dirDeadbandKw()).toBe(Number.isFinite(key) ? key : 0);
    expect(dirDeadbandKw({ broadcast: { telemetry: { energy: { dirDeadbandKw: 5 } } } })).toBe(5);
  });

  it("HP-1: hud.json broadcast.telemetry.{layout, core, pedals, energy, aeroChip, fuel, boost} against hud.schema.json", () => {
    const { ok, errors } = validate(hudSchema, HUD);
    expect(errors).toBeNull();
    expect(ok).toBe(true);
    const telemetry = HUD.broadcast.telemetry;
    ["layout", "core", "pedals", "energy", "aeroChip", "fuel", "boost"].forEach((key) => expect(telemetry[key]).toBeDefined());
    ["layout", "pedals", "energy", "fuel"].forEach((key) => expect(telemetry[key].status).toBe("pending"));
    ["core", "aeroChip", "boost"].forEach((key) => expect(telemetry[key].status).toBe("measured"));
    const bad = JSON.parse(JSON.stringify(HUD));
    bad.broadcast.telemetry.energy.shape = "dial";
    expect(validate(hudSchema, bad).ok).toBe(false);
  });
  it("HP-2: hud.json driverPanel.{compact, stateTitle, stopWindow, effects, fuel, gaps, pitCard, radio, hoverDelayMs} and layout.cards.foldIn against hud.schema.json", () => {
    const { ok, errors } = validate(hudSchema, HUD);
    expect(errors).toBeNull();
    expect(ok).toBe(true);
    const panel = HUD.driverPanel;
    ["compact", "stateTitle", "stopWindow", "effects", "fuel", "gaps", "pitCard", "radio", "hoverDelayMs"].forEach((key) => expect(panel[key]).toBeDefined());
    expect(HUD.layout.cards.foldIn).toEqual(["onboard", "replay"]);
    // The schema holds the keys closed: an unknown one under the card is refused, a missing one too.
    expect(validate(hudSchema, { ...HUD, driverPanel: { ...panel, stopWindow: { ...panel.stopWindow, extra: 1 } } }).ok).toBe(false);
    const { gaps, ...withoutGaps } = panel;
    expect(gaps).toBeDefined();
    expect(validate(hudSchema, { ...HUD, driverPanel: withoutGaps }).ok).toBe(false);
  });
  it("HP-3: data/car-flaps.json against car-flaps.schema.json and cameras.json aeroFlaps against cameras.schema.json", () => {
    [[carFlapsSchema, CAR_FLAPS], [camerasSchema, CAMERAS]].forEach(([schema, data]) => {
      const { ok, errors } = validate(schema, data);
      expect(errors).toBeNull();
      expect(ok).toBe(true);
    });
    expect(CAMERAS.aeroFlaps.maxRearAngleStatus).toBe("pending");
  });
  it("HP-4: race-pit.json pitLane.entryApproach against data/balance/race-pit.schema.json (layer 2 on since 07/12/2026, §5.4)", () => {
    const { ok, errors } = validate(racePitSchema, RACE_PIT);
    expect(errors).toBeNull();
    expect(ok).toBe(true);
    const block = RACE_PIT.pitLane.entryApproach;
    expect(block.enabled).toBe(true);
    expect(block.status).toBe("pending");
    // The schema closes the block: a key outside §5.4 (or a missing one) fails it.
    expect(validate(racePitSchema, { ...RACE_PIT, pitLane: { ...RACE_PIT.pitLane, entryApproach: { ...block, extra: 1 } } }).ok).toBe(false);
    const { view, ...withoutView } = block;
    expect(view).toBeTruthy();
    expect(validate(racePitSchema, { ...RACE_PIT, pitLane: { ...RACE_PIT.pitLane, entryApproach: withoutView } }).ok).toBe(false);
  });
  it("HP-5: data/balance/pit-crew.json against pit-crew.schema.json and data/pit-crew-assets.json against pit-crew-assets.schema.json", () => {
    [[pitCrewSchema, PIT_CREW], [pitCrewAssetsSchema, PIT_CREW_ASSETS]].forEach(([schema, data]) => {
      const { ok, errors } = validate(schema, data);
      expect(errors).toBeNull();
      expect(ok).toBe(true);
    });
    // The refuelling crew follows the rules (contract), and a built figure credits the CC-BY helmet as modified.
    expect(PIT_CREW.refuelRig.requires).toBe("rules.refuelling");
    if (PIT_CREW_ASSETS.figure) expect(PIT_CREW_ASSETS.figure.components.find((c) => c.part === "helmet")).toMatchObject({ license: "CC-BY-4.0", modified: true });
  });
});
