/**
 * The GLB of the player's own car for a season (RF-CAR-06, RF-3D-01, RF-3D-05): one original OverCut car per
 * regulation era with its interchangeable parts, indexed in data/own-car.json by the asset pipeline
 * (docs/manager/MI-EQUIPO.md, ME-1). Same contract as a formula/ car, so three/assets/assetCar.js treats it alike.
 * No row, or a level missing: null, and the procedural car of the era wears the livery (RF-3D-02).
 */
import own from "../../data/own-car.json";
import { eraIdFor } from "../../engine/ownTeam/brand";
import { expandFormulaCar } from "../assets/formulaCars";

export const ownCarHash = own.hash || null;
const LEVELS = ["lod0", "lod1", "lod2", "hero"];
const entries = new Map();

export const expandOwnCar = (year, index = own) => {
  const era = eraIdFor(year);
  const row = index.cars?.[era];
  if (!row || !row.files?.length || !row.metrics) return null;
  const id = `${year}-own`;
  const entry = expandFormulaCar(id, { ...index, cars: { [id]: { team: "own", chassis: era, number: null, ...row } } });
  const name = (level) => `cars/own/${era}.${level}.glb`;
  return {
    ...entry,
    season: Number(year),
    teamRef: "own",
    era,
    ownCar: true,
    formulaId: `own-${era}`,
    chassisId: era,
    chassis: null,
    title: `OverCut · ${era}`,
    sourceFile: `${era}.blend`,
    license: "OverCut",
    licenseText: "Modelo original de OverCut.",
    publicCleared: true,
    lods: entry.lods.map((level, k) => ({ ...level, file: name(LEVELS[k]) })),
    hero: row.files[3] ? { ...entry.hero, file: name("hero") } : null,
    thumb: null,
  };
};

/** The entry of a year, the same object every time. The brand picks parts and paint later, not the file. */
export const ownCarAssetFor = (year, brand = null, index = own) => {
  if (index !== own) return expandOwnCar(year, index);
  const key = Number(year);
  if (!entries.has(key)) entries.set(key, expandOwnCar(key));
  return entries.get(key);
};
