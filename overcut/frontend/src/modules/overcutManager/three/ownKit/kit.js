/**
 * What an own team's kit looks like in a season (RF-CAR-06, RF-3D-02, SRS §6, RNF-07; docs/manager/MI-EQUIPO.md,
 * ME-6). Pure: no three.js and no canvas here, so the helmet pick and the tests can use it.
 */
import KIT from "../../data/balance/own-kit.json";
import FIGURE from "../../data/balance/driver-figure.json";
import { brandKey, brandOf, CARBON, colorOf } from "../../engine/ownTeam/brand";

export { KIT };

const wrapped = new WeakMap();
/**
 * The brand of an own team, from the team or from anything that carries its `brand` (a race entrant, the `team` of
 * dressDriver). Null for a real team, which keeps the kit it always had.
 */
export const kitBrandOf = (source) => {
  if (!source) return null;
  if (source.custom) return brandOf(source);
  const { brand } = source;
  if (!brand || typeof brand !== "object") return null;
  // Asked for every car and frame: nothing is allocated after the first time.
  if (!wrapped.has(brand)) wrapped.set(brand, brandOf({ custom: true, brand }));
  return wrapped.get(brand);
};

const keys = new WeakMap();
/** A short key of a brand's look: the brand's own key may carry a whole uploaded picture. */
export const kitKey = (brand) => {
  if (!keys.has(brand)) {
    const text = `${brandKey(brand)}|${brand.fullName}`;
    let h1 = 0x811c9dc5;
    let h2 = 5381;
    for (let k = 0; k < text.length; k += 1) {
      const c = text.charCodeAt(k);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = (Math.imul(h2, 33) + c) >>> 0;
    }
    keys.set(brand, h1.toString(36) + h2.toString(36));
  }
  return keys.get(brand);
};

export const suitEraOf = (year) => KIT.suit.eras.find((era) => year >= era.from && year <= era.to) || KIT.suit.eras[KIT.suit.eras.length - 1];

/**
 * The overalls of a brand in a year. Before team colours (driver-figure.json suit.eraNeutralTo) everyone wore plain
 * neutral overalls: the team shows only as a badge (SRS §6).
 */
export const suitOf = (brand, year) => {
  const era = suitEraOf(year);
  const neutral = year <= FIGURE.suit.eraNeutralTo;
  const base = neutral ? FIGURE.suit.neutralColor : colorOf(brand, brand.suit.base);
  return {
    era,
    neutral,
    style: neutral ? "plain" : brand.suit.style,
    base,
    trim: neutral ? FIGURE.suit.neutralColor : colorOf(brand, brand.suit.trim),
    accent: neutral ? FIGURE.suit.neutralColor : brand.colors.accent,
    sponsors: neutral ? [] : brand.sponsors.slice(0, era.sponsors),
  };
};

const luma = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
/** The first of `inks` that reads on `ground`, else plain black or white (RNF-09). */
export const inkOn = (ground, inks = []) => inks.find((ink) => Math.abs(luma(ink) - luma(ground)) > 0.35) || (luma(ground) > 0.5 ? CARBON : "#ffffff");

/**
 * The brand's helmet as a design (docs/manager/helmets/DESIGN-SCHEMA.md), so every reader of designs draws it; `own`
 * carries the brand for three/ownKit/helmetPaint.js, which draws it in full with the logo.
 */
export const ownHelmetDesign = (brand, { driverId = null, year, short = "" }) => {
  const H = KIT.helmet;
  const up = (role) => colorOf(brand, role).toUpperCase();
  const base = up(brand.helmet.base);
  const trim = up(brand.helmet.trim);
  const accent = brand.colors.accent.toUpperCase();
  const [low, high] = H.visorBand;
  const layers = {
    plain: [],
    stripe: [{ type: "panel", color: trim, zone: "all", params: { u: 0.5, position: 0.5, length: 0.08, width: 1 } }, { type: "crown", color: trim, zone: "top", params: { position: 0.9 } }],
    halves: [{ type: "panel", color: trim, zone: "all", params: { u: 0.25, position: 0.5, length: 0.5, width: 1 } }],
    crown: [{ type: "crown", color: trim, zone: "crown", params: { position: H.crownV } }, { type: "ring", color: accent, zone: "crown", params: { position: H.crownV, width: H.edgeWidth } }],
    visor: [{ type: "band", color: trim, zone: "all", params: { position: (low + high) / 2, width: high - low } }],
    rays: [{ type: "crown", color: trim, zone: "crown", params: { position: 0.8 } }],
  }[brand.helmet.style];
  return {
    id: `own-${kitKey(brand)}`, driverId, from: year, to: year, base, finish: H.finish, layers,
    visorStrip: trim, visorTint: H.visorTint,
    notes: "Casco de Mi equipo: diseño de la marca del jugador.",
    sources: [], confidence: "NV", fallback: true,
    own: { brand, short },
  };
};
