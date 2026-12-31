/**
 * Which helmet a driver wears in a season, and which processed files draw it (RF-3D-02, RF-3D-05,
 * RF-3D-06, RNF-04, RNF-07, SRS §6, SRS §3.3/§7.3). No three.js here: the showroom credits and the tests
 * use it without the 3D engine; three/assets/helmets.js draws what it picks.
 *
 *   - Designs: data/helmets/designs-<from>-<to>.json (facts written in our own words, each with its
 *     sources; docs/manager/helmets/DESIGN-SCHEMA.md), one file per range of first seasons, every
 *     driver of data/helmets/drivers-1980.json in exactly one of them.
 *   - Pick for (driverId, year[, Grand Prix]): the one-off of that Grand Prix, else the season design live
 *     at that round (engine/packs/helmetDesigns.js designFor), else the nearest earlier design of the
 *     driver, else a deterministic fallback from the team's colours of that season (driver-figure.json
 *     fallbackDesign: confidence NV, fallback true).
 *   - Files: data/manager-helmets.json (written by the asset pipeline, tools/assets): the helmet shell of
 *     each era with its features (HANS posts, Zylon strip...), the generic driver body of each era, and one
 *     GLB per (design, shell). A helmet GLB is used only when its shell is the shell of the year shown, so
 *     a design that spans two shells never shows the wrong era's shell (SRS §6). The one exception is a driver
 *     signed for a season he did not race: he keeps the GLB of his last active season. Public builds leave out
 *     anything not known to be safe (manifest.js allowed, SRS §7.3).
 *   - Base model: every helmet GLB is the shape of one third-party CC BY 4.0 model, modified (geometry
 *     only, its textures replaced by our livery; data/helmet-base.json). The manifest's `base` carries
 *     its title, author, licence and source for the showroom (helmetBaseOf, helmetBaseCredit).
 *   - Cache: the helmet files are versioned by the helmet manifest's hash, in their own Cache Storage
 *     family (cacheStore.namedCache), so a new helmet build does not drop the cached cars (RNF-04).
 */

import figure from "../../data/balance/driver-figure.json";
import driverAliases from "../../data/helmets/driver-aliases.json";
import rawManifest from "../../data/manager-helmets.json";
import shellEras from "../../data/helmet-shells.json";
import { designFor } from "../../engine/packs/helmetDesigns";
import { KIT, kitBrandOf, ownHelmetDesign } from "../ownKit/kit";
import { allowed } from "./manifest";

export const FIGURE = figure;

/** Design files of the real ranges (webpack); none under Jest, where callers pass their own index. */
const rangeFiles = () => {
  try {
    // eslint-disable-next-line no-undef
    const context = require.context("../../data/helmets", false, /^\.\/designs-\d{4}-\d{4}\.json$/);
    return context.keys().map((key) => context(key));
  } catch {
    return [];
  }
};

/** driverId -> driver entry of the design files (the first file that lists a driver wins). */
export const designIndexOf = (files) => {
  const index = new Map();
  files.forEach((file) => (file?.drivers || []).forEach((driver) => {
    if (!index.has(driver.driverId)) index.set(driver.driverId, driver);
  }));
  // F1DB IDs can differ from the original helmet filenames. Keep existing saves and assets valid.
  for (const [packId, original] of Object.entries(driverAliases)) {
    if (!index.has(packId) && index.has(original)) index.set(packId, index.get(original));
  }
  return index;
};

let defaultIndex = null;
export const defaultDesignIndex = () => {
  if (!defaultIndex) {
    defaultIndex = designIndexOf(rangeFiles());
  }
  return defaultIndex;
};

/**
 * The round of a Grand Prix for designFor: the race shown has `round` (or its place in `calendar`, the
 * season pack's grandPrixIds in order); any other GP its place in `calendar`, or never (Infinity) when the
 * calendar is not known - a mid-season change then waits for the calendar to be known.
 */
export const roundOfFor = ({ grandPrixId = null, round = null, calendar = null } = {}) => {
  const place = (gp) => {
    const at = Array.isArray(calendar) ? calendar.indexOf(gp) : -1;
    return at >= 0 ? at + 1 : null;
  };
  const current = Number.isFinite(round) ? round : place(grandPrixId) ?? 0;
  return (year, gp) => (gp === grandPrixId ? current : place(gp) ?? Infinity);
};

/** The Grand Prix shown: given, or the calendar's at `round`. */
const gpOf = ({ grandPrixId = null, round = null, calendar = null }) =>
  grandPrixId || (Array.isArray(calendar) && Number.isFinite(round) ? calendar[round - 1] || null : null);

/** The nearest earlier season design of a driver (the latest that ended before `year`), or null. */
export const earlierDesign = (driver, year) =>
  (driver?.designs || [])
    .filter((design) => !design.race && design.to < year)
    .sort((a, b) => b.to - a.to || (b.fromRace ? 1 : 0) - (a.fromRace ? 1 : 0) || b.from - a.from)[0] || null;

const HEX = /^#[0-9A-Fa-f]{6}$/;
const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)));
/** A colour lighter (amount > 0) or darker (< 0), as #RRGGBB upper case. */
export const shadeColor = (hex, amount) => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift) => {
    const c = (n >> shift) & 255;
    return amount >= 0 ? c + (255 - c) * amount : c * (1 + amount);
  };
  return `#${[16, 8, 0].map((shift) => clampByte(channel(shift)).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
};
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

/**
 * The deterministic helmet of a driver without a design: the team colours of that season (the same the
 * car wears). Same inputs, same design (no randomness, RNF-05).
 */
export const fallbackDesign = ({ driverId = null, teamId = null, year, color, color2 = null }, config = figure.fallbackDesign) => {
  const base = HEX.test(color || "") ? color.toUpperCase() : "#F3F1E9";
  const second = HEX.test(color2 || "") && color2.toUpperCase() !== base ? color2.toUpperCase() : shadeColor(base, luminance(base) > 0.5 ? -config.shade : config.shade);
  const colours = { color: base, color2: second };
  return {
    id: `fallback-${teamId || "team"}-${year}`,
    driverId,
    from: year,
    to: year,
    base,
    finish: config.finish,
    layers: config.layers.map((layer) => ({ type: layer.type, color: colours[layer.colorFrom], zone: layer.zone, params: { ...(layer.params || {}) } })),
    visorStrip: null,
    visorTint: config.visorTint,
    notes: "Sin diseño documentado: colores del equipo de esa temporada (driver-figure.json fallbackDesign).",
    sources: [],
    confidence: "NV",
    fallback: true,
  };
};

/**
 * The design a driver wears: { design, match } with match "race" (one-off of that GP), "season",
 * "earlier" (nearest earlier design of that driver) or "fallback" (team colours). In an own team (RF-CAR-06) a driver
 * without a documented design of his own wears the brand's helmet ("own"); a real design always stays.
 */
export const pickDesign = ({ driverId, year, grandPrixId = null, round = null, calendar = null, team = {} }, index = defaultDesignIndex()) => {
  const driver = driverId ? index.get(driverId) : null;
  const brand = kitBrandOf(team);
  const own = brand && { design: ownHelmetDesign(brand, { driverId, year, short: team.short || "" }), match: "own" };
  if (driver) {
    const gp = gpOf({ grandPrixId, round, calendar });
    const live = designFor(driver, year, gp, roundOfFor({ grandPrixId: gp, round, calendar }));
    if (own && (live || earlierDesign(driver, year))?.fallback) return own;
    if (live) return { design: live, match: live.race ? "race" : "season" };
    const earlier = earlierDesign(driver, year);
    if (earlier) return { design: earlier, match: "earlier" };
  }
  if (own) return own;
  return { design: fallbackDesign({ driverId, teamId: team.id, year, color: team.color, color2: team.color2 }), match: "fallback" };
};

// ------------------------------------------------------------------ the helmet manifest

const inYears = (entry, year) => Number.isFinite(year) && entry.from <= year && year <= entry.to;

/**
 * A shell's era features (SRS §6): from the manifest's `features`, or from the pipeline's era data
 * (data/helmet-shells.json: `hansPosts`, `visor.zylonStrip`, `spoiler`, `chinSpoiler`, `topVent`).
 */
export const shellFeatures = (shell) => {
  // Parts a shell may not state (older manifests): undefined, so nothing is hidden for them.
  const part = (key) => (shell?.features && key in shell.features ? Boolean(shell.features[key]) : shell && key in shell ? Boolean(shell[key]) : undefined);
  return {
    hans: Boolean(shell?.features?.hans ?? shell?.hansPosts),
    zylon: Boolean(shell?.features?.zylon ?? shell?.visor?.zylonStrip),
    spoiler: Boolean(shell?.features?.spoiler ?? shell?.spoiler),
    chinSpoiler: part("chinSpoiler"),
    topVent: part("topVent"),
  };
};

/**
 * The base model every helmet GLB is built on (the manifest's `base`, copied by the pipeline from
 * data/helmet-base.json `source`): a third-party CC BY model, modified, whose author, licence and source
 * must reach the showroom (RF-3D-06, SRS §3.3/§7.3). Accepts `licence` or `license`, `sourceUrl` or `url`.
 * Null when the manifest has none (helmets of our own geometry only).
 */
export const helmetBaseOf = (raw) => {
  const base = raw?.base;
  if (!base || typeof base !== "object") return null;
  return {
    id: base.id || null,
    title: base.title || "",
    author: base.author || "",
    authorUrl: base.authorUrl || null,
    licence: base.licence || base.license || "",
    licenceUrl: base.licenceUrl || base.licenseUrl || null,
    sourceUrl: base.sourceUrl || base.url || null,
    modified: Boolean(base.modified),
    attribution: base.attribution || null,
    riskRipped: base.riskRipped ?? false,
  };
};

/**
 * The helmet manifest with every list present (the pipeline may not have written them all yet). Without
 * shells of its own it takes the era shells of data/helmet-shells.json, so the year's shell is known
 * before any GLB is built. Bodies may come as `bodies` or `drivers`.
 */
export const normaliseManifest = (raw = rawManifest, eras = shellEras) => {
  const shells = Array.isArray(raw?.shells) && raw.shells.length ? raw.shells : Array.isArray(eras?.shells) ? eras.shells : [];
  return {
    hash: raw?.hash || "0",
    baseUrl: raw?.baseUrl || "/manager-assets/",
    base: helmetBaseOf(raw),
    shells: shells.map((shell) => ({ ...shell, features: shellFeatures(shell) })),
    bodies: Array.isArray(raw?.bodies) ? raw.bodies : Array.isArray(raw?.drivers) ? raw.drivers : [],
    helmets: Array.isArray(raw?.helmets) ? raw.helmets : [],
  };
};

export const HELMET_MANIFEST = normaliseManifest();

/** The Cache Storage family of the helmet files (cacheStore.namedCache). */
export const HELMET_CACHE_PREFIX = "overcut-manager-helmets-";
export const helmetCacheFamily = (manifest = HELMET_MANIFEST) => ({ prefix: HELMET_CACHE_PREFIX, hash: manifest.hash });

/** Absolute URL of a helmet manifest path, versioned by that manifest's hash. */
export const helmetUrl = (path, manifest = HELMET_MANIFEST) => `${process.env.PUBLIC_URL || ""}${manifest.baseUrl}${path}?v=${manifest.hash}`;

/** The helmet shell of a season (its era's shape and features), or null. */
export const shellFor = (year, manifest = HELMET_MANIFEST) => manifest.shells.find((shell) => inYears(shell, year)) || null;

/** The generic driver body of a season, or null (then the procedural torso). */
export const bodyFor = (year, manifest = HELMET_MANIFEST, options = {}) => {
  const entry = manifest.bodies.find((body) => inYears(body, year)) || null;
  return allowed(entry, options) ? entry : null;
};

/**
 * The processed GLB of a design for a season: an entry for that design id whose shell is the shell of
 * `year` (and whose own years, if it gives them, hold `year`). Null when the pipeline has not built it -
 * the painted procedural helmet stays (RF-3D-02).
 */
export const helmetAssetFor = (designId, year, manifest = HELMET_MANIFEST, options = {}) => {
  const shell = shellFor(year, manifest);
  const entry =
    manifest.helmets.find(
      (helmet) =>
        helmet.designId === designId &&
        Array.isArray(helmet.lods) && helmet.lods.length > 0 &&
        (!shell || !helmet.shell || helmet.shell === shell.id) &&
        (!Number.isFinite(helmet.from) || inYears(helmet, year)),
    ) || null;
  return allowed(entry, options) ? entry : null;
};

/**
 * RF-STF-04, RF-3D-02: the GLB of a driver signed for a season he did not race (retired, or away that year). He
 * wears the helmet of his last active season, so its years never hold `year` and its shell may be of an earlier
 * era: the year's shell when the design has it, else the latest one built. The view still hides the parts the
 * year's shell lacks (helmets.js prepareHelmetScene).
 */
export const lastHelmetAssetFor = (designId, year, manifest = HELMET_MANIFEST, options = {}) => {
  const shell = shellFor(year, manifest);
  const eraOf = (helmet) => manifest.shells.findIndex((entry) => entry.id === helmet.shell);
  return (
    manifest.helmets
      .filter((helmet) => helmet.designId === designId && helmet.lods?.length > 0 && allowed(helmet, options))
      .sort((a, b) => (b.shell === shell?.id) - (a.shell === shell?.id) || eraOf(b) - eraOf(a))[0] || null
  );
};

/**
 * RF-CAR-06, RF-3D-02: the helmet GLB that lends its shell to an own team's design - any of the year's shell, as they
 * differ only in their livery, which three/ownKit/helmetPaint.js repaints. Before the first shell (1980), the oldest.
 */
const lenderFor = (year, manifest, options) => {
  const shell = shellFor(Math.max(year, KIT.helmet.donorShellYear), manifest);
  return { shell, asset: (shell && manifest.helmets.find((helmet) => helmet.shell === shell.id && helmet.lods?.length && allowed(helmet, options))) || null };
};

/** The key a driver's helmet is cached and compared by: design, shell and file version. */
export const helmetKeyOf = ({ design, shell, asset }, manifest = HELMET_MANIFEST) =>
  `${design.id}|${shell?.id || "procedural"}|${asset ? manifest.hash : "painted"}`;

/**
 * Everything the view needs for one driver in one season: the design and how it was picked, the shell of
 * the year, the helmet GLB (or null) and its cache key.
 */
export const helmetFor = (context, { index = defaultDesignIndex(), manifest = HELMET_MANIFEST, isPublic } = {}) => {
  const { design, match } = pickDesign(context, index);
  const options = isPublic === undefined ? {} : { isPublic };
  if (match === "own") {
    const lent = lenderFor(context.year, manifest, options);
    return { design, match, ...lent, key: helmetKeyOf({ design, ...lent }, manifest) };
  }
  const shell = shellFor(context.year, manifest);
  // A data design marked fallback (flag colours, no source) has its own GLB; only the team-colour pick has none.
  const assetOf = match === "earlier" ? lastHelmetAssetFor : helmetAssetFor;
  const asset = match === "fallback" ? null : assetOf(design.id, context.year, manifest, options);
  return { design, match, shell, asset, key: helmetKeyOf({ design, shell, asset }, manifest) };
};

/**
 * The showroom credits of a set of drivers (RF-3D-06): name, design, how it was picked, confidence and
 * sources, and whether a GLB exists.
 */
export const helmetCredits = (drivers, year, options = {}) =>
  (drivers || []).map(({ driverId, name, team = {} }) => {
    const pick = helmetFor({ driverId, year, team }, options);
    return {
      driverId,
      name: name || pick.design.driverId || driverId,
      designId: pick.design.id,
      match: pick.match,
      confidence: pick.design.confidence,
      fallback: Boolean(pick.design.fallback),
      sources: (pick.design.sources || []).map((source) => ({ url: source.url, kind: source.kind, what: source.what })),
      notes: pick.design.notes || "",
      model: pick.asset ? "glb" : "painted",
      shell: pick.shell?.id || null,
    };
  });

/**
 * The credit line of the base model when any of `rows` (helmetCredits) is drawn by a helmet GLB, else
 * null: every GLB used must show its author and licence (RF-3D-06, criterion 7.2), and the painted
 * primitive is ours.
 */
export const helmetBaseCredit = (rows, manifest = HELMET_MANIFEST) =>
  manifest?.base && (rows || []).some((row) => row.model === "glb") ? manifest.base : null;

/** Is an onboard camera one from the driver's own eyes, which must not see the inside of the own helmet? */
export const hidesOwnHead = (cameraId, config = figure) => config.hideOwnHeadOnboards.ids.includes(cameraId);

/** The GLB car's own driver (materials named in driver-figure.json glbDriverMeshes), or null. */
export const glbDriverOf = (asset, config = figure) =>
  asset && !asset.formulaId ? config.glbDriverMeshes.cars[`${asset.season}-${asset.teamRef}`] || null : null;

/** A material name without Blender's ".NNN" suffix. */
export const baseMaterialName = (name) => String(name || "").replace(/\.\d+$/, "");
