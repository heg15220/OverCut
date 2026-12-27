/**
 * What goes where on the own team's car (RF-CAR-06, RF-FIN-05, RNF-07, RNF-09): colours of each zone, the pattern's
 * colours and the place of the logo, the number, the team's name and the sponsors. Pure: the drawing is
 * liveryCanvas.js, the shader ownPaint.js.
 */
import CONFIG from "../../data/balance/own-livery.json";
import { colorOf } from "../../engine/ownTeam/brand";
import { freeCells, occupy, placeRect } from "./surfaceField";
import { ZONES, zoneIndex } from "./sheetSpace";

const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Black or white, whichever reads on `ground`. */
export const inkFor = (ground) => (contrast(ground, "#ffffff") >= contrast(ground, "#111318") ? "#ffffff" : "#111318");

/** The colours the shader needs: each zone's own, and the two of the pattern. A pattern is never the body's colour. */
export const paletteOf = (brand) => {
  const zones = Object.fromEntries(ZONES.map((zone) => [zone, colorOf(brand, brand.livery.zones[zone])]));
  const body = zones.sidepods;
  const options = ["secondary", "accent", "primary"].map((role) => brand.colors[role]);
  const second = options.find((hex) => hex !== body) || options[0];
  const accent = [brand.colors.accent, brand.colors.primary, brand.colors.secondary].find((hex) => hex !== second && hex !== body) || brand.colors.accent;
  return { zones, second, accent };
};

/** The paints a decal on `zone` may lie over. */
export const groundsOf = (brand, zone, palette = paletteOf(brand)) =>
  brand.livery.pattern !== "solid" && CONFIG.patternZones.includes(zone) ? [palette.zones[zone], palette.second] : [palette.zones[zone]];

/** Width over height of a line of heavy capitals in its box. */
export const textAspect = (text) => Math.max(1.4, [...text].reduce((sum, c) => sum + (/[MW]/i.test(c) ? 0.98 : /[IJ1. ]/i.test(c) ? 0.4 : 0.72), 0.3));

const NUMBER_ASPECT = 1.25;

/** A name in two lines, cut at the space that leaves them most alike; null for a single word. */
export const twoLines = (text) => {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return null;
  const cuts = words.slice(1).map((_, k) => [words.slice(0, k + 1).join(" "), words.slice(k + 1).join(" ")]);
  return cuts.sort((a, b) => Math.max(...a.map(textAspect)) - Math.max(...b.map(textAspect)))[0];
};

/** One try at the whole layout, with the logo and the number of the flanks at `squeeze` of their size. */
const layoutOnce = (brand, field, { name, short }, squeeze) => {
  const D = CONFIG.decals;
  const out = [];
  const cells = { side: {}, top: {}, rear: {} };
  const cellsOf = (view, zone) => (cells[view][zone] = cells[view][zone] || freeCells(field.grids[view], zoneIndex(zone)));
  // Text on top of the car runs across it: its width lies along b.
  const across = (view) => view === "top";
  const find = (view, zone, height, minHeight, aspect, options) =>
    placeRect(field.grids[view], cellsOf(view, zone), {
      aspect: across(view) ? 1 / aspect : aspect,
      maxB: across(view) ? height * aspect : height,
      minB: across(view) ? minHeight * aspect : minHeight,
      fill: D.fill,
      ...options,
    });
  const put = (kind, view, zone, rect, extra) => {
    occupy(field.grids[view], cellsOf(view, zone), rect, D.margin);
    const decal = { kind, view, zone, rect, ...extra };
    out.push(decal);
    return decal;
  };
  const place = (kind, view, spec, aspect, { scale = 1, ...options } = {}) => {
    for (const zone of spec.zones) {
      const rect = find(view, zone, spec.height * scale, spec.minHeight ?? D.minHeight, aspect, options);
      if (rect) return put(kind, view, zone, rect, {});
    }
    return null;
  };
  /** A name on one line, or on two where that makes its letters bigger; the short code where the name fits neither way. */
  const placeText = (view, spec, entry, extra, options = {}) => {
    const min = spec.minHeight ?? D.minHeight;
    const letters = (rect, lines) => (across(view) ? rect.w : rect.h) / lines;
    for (const zone of spec.zones) {
      const one = find(view, zone, spec.height, min, textAspect(entry.name), options);
      const halves = twoLines(entry.name);
      const two = halves && find(view, zone, spec.height * D.twoLines.block, min * 2, Math.max(...halves.map(textAspect)) / 2, options);
      if (two && (!one || letters(two, 2) > letters(one, 1) * D.twoLines.gain)) return put("text", view, zone, two, { ...extra, text: entry.name, lines: halves });
      if (one) return put("text", view, zone, one, { ...extra, text: entry.name });
    }
    if (extra.team && short && short !== entry.name) return placeText(view, spec, { name: short }, extra, options);
    return null;
  };

  const sponsor = Object.fromEntries(brand.sponsors.map((entry) => [entry.slot, entry]));
  const sold = (slot) => ({ slot, color: sponsor[slot].color, team: false });
  const own = name || brand.fullName;
  const ours = own ? { name: own } : null;
  const mine = { color: null, team: true };
  const size = brand.livery.logoSize;

  const flank = sponsor.sidepod || ours;
  if (flank) placeText("side", D.sidepod, flank, sponsor.sidepod ? sold("sidepod") : mine);
  place("logo", "side", D.logo, 1, { scale: size * squeeze });
  // Its own place first; a car with a low engine cover carries it on the endplate or the flank, as cars of its time did.
  place("number", "side", D.number, NUMBER_ASPECT, { scale: squeeze });
  ["cover", "tub", "nose"].forEach((slot) => sponsor[slot] && placeText("side", D[slot], sponsor[slot], sold(slot)));

  place("number", "top", D.numberTop, NUMBER_ASPECT, { centred: true });
  place("logo", "top", D.logoTop, 1, { centred: true, scale: size });
  const wing = sponsor.rearWing || ours;
  if (wing) {
    const extra = sponsor.rearWing ? sold("rearWing") : mine;
    placeText("top", D.rearWing, wing, extra, { centred: true });
    placeText("rear", D.rearWing, wing, extra);
    if (sponsor.rearWing) placeText("side", D.rearWingSide, wing, extra);
  }
  if (sponsor.frontWing) {
    const placed = placeText("top", D.frontWing, sponsor.frontWing, sold("frontWing"), { half: true });
    if (placed) out.push({ ...placed, rect: { ...placed.rect, b: -placed.rect.b } });
  }
  return out;
};

/** The flank sponsors that are not on the part they were sold for: [{ slot, zone }], zone null when they fit nowhere. */
export const displacedSponsors = (brand, layout) =>
  brand.sponsors.filter(({ slot }) => slot !== "rearWing" && slot !== "frontWing").flatMap(({ slot }) => {
    const zone = layout.find((decal) => decal.view === "side" && decal.slot === slot)?.zone || null;
    return zone === CONFIG.decals[slot].zones[0] ? [] : [{ slot, zone }];
  });

/**
 * Every decal of the car: { kind, view: "side" | "top" | "rear", zone, rect: { a, b, w, h, lo, hi }, text?, lines?,
 * slot?, color?, team? }. A side decal goes on both flanks. `field` is the measured car (surfaceField.js). The flank's
 * sponsor comes first, then the logo and the number; these two shrink as far as it takes for every other sponsor to sit on
 * the part it was sold for.
 */
export const layoutDecals = (brand, field, { name = "", short = "" } = {}) => {
  let best = null;
  let away = Infinity;
  for (const squeeze of CONFIG.decals.squeeze) {
    const layout = layoutOnce(brand, field, { name, short }, squeeze);
    const lost = displacedSponsors(brand, layout).reduce((sum, { zone }) => sum + (zone ? 1 : 2), 0);
    if (lost < away) {
      best = layout;
      away = lost;
    }
    if (!away) break;
  }
  return best;
};

/**
 * What the shader checks before it samples a sheet, per decal of a view: its box [a0, b0, a1, b1] and its place [zone,
 * lo, hi]. A decal shows only on the surface it was measured on, not on what lies above or below in the same projection.
 */
export const slotsOf = (layout, view) =>
  layout.filter((decal) => decal.view === view && decal.kind !== "number").map(({ zone, rect: { a, b, w, h, lo, hi } }) => ({
    box: [a - w / 2, b - h / 2, a + w / 2, b + h / 2],
    on: [zoneIndex(zone), lo - CONFIG.decals.depthM, hi + CONFIG.decals.depthM],
  }));
