/**
 * The brand of a team the player builds (RF-CAR-06, RNF-05, RNF-06; docs/manager/MI-EQUIPO.md): its names, logo, car
 * parts, livery and kit. Plain JSON, saved in `team.brand`. Pure: every reader goes through `brandOf`, which fills what
 * a save lacks and drops what the catalogue (data/own-team.json) does not know.
 *
 * Colours are roles ("primary", "secondary", "accent", "carbon") resolved by `colorOf`, so changing one repaints
 * logo, car and kit; any place that takes a role also takes a literal "#rrggbb".
 */
import catalog from "../../data/own-team.json";

export { catalog };

const HEX = /^#[0-9a-f]{6}$/i;
/** Uploaded pictures: raster only (an SVG may carry scripts), inline, within limits.image characters. */
const IMAGE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const CARBON = "#1b1d21";

const oneOf = (value, list, fallback) => (list.includes(value) ? value : fallback);
const hex = (value, fallback) => (typeof value === "string" && HEX.test(value) ? value.toLowerCase() : fallback);
const paint = (value, fallback) => (catalog.roles.includes(value) ? value : hex(value, fallback));
const num = (value, min, max, fallback) => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
// eslint-disable-next-line no-control-regex
const text = (value, max) => (typeof value === "string" ? value.replace(/[\u0000-\u001f<>]/g, "").slice(0, max) : "");

export const eraIdFor = (year) => {
  const { eras } = catalog;
  return (eras.find((era) => year >= era.from && year <= era.to) || (year < eras[0].from ? eras[0] : eras[eras.length - 1])).id;
};

/** A complete, valid brand from any input (a form, an import, an old save). Idempotent. */
export const normalizeBrand = (input = {}) => {
  const source = input && typeof input === "object" ? input : {};
  const { defaults, limits, logo: marks } = catalog;
  const logo = source.logo || {};
  const livery = source.livery || {};
  const founded = Math.round(num(source.founded, 1900, 2026, 0));
  return {
    v: 1,
    fullName: text(source.fullName, limits.fullName),
    motto: text(source.motto, limits.motto),
    city: text(source.city, limits.city),
    founded: founded || null,
    colors: {
      primary: hex(source.colors?.primary, defaults.primary),
      secondary: hex(source.colors?.secondary, defaults.secondary),
      accent: hex(source.colors?.accent, defaults.accent),
    },
    logo: {
      shape: oneOf(logo.shape, marks.shapes, defaults.logo.shape),
      field: oneOf(logo.field, marks.fields, defaults.logo.field),
      symbol: oneOf(logo.symbol, marks.symbols, defaults.logo.symbol),
      layout: oneOf(logo.layout, marks.layouts, defaults.logo.layout),
      font: oneOf(logo.font, marks.fonts, defaults.logo.font),
      symbolScale: num(logo.symbolScale, 0.5, 1.6, defaults.logo.symbolScale),
      symbolY: num(logo.symbolY, -0.4, 0.4, defaults.logo.symbolY),
      border: num(logo.border, 0, 0.16, defaults.logo.border),
      text: text(logo.text, limits.name),
      colors: Object.fromEntries(Object.entries(defaults.logo.colors).map(([key, value]) => [key, paint(logo.colors?.[key], value)])),
      image: typeof logo.image === "string" && logo.image.length <= limits.image && IMAGE.test(logo.image) ? logo.image : null,
    },
    parts: Object.fromEntries(Object.entries(catalog.parts).map(([key, list]) => [key, oneOf(source.parts?.[key], list, list[0])])),
    livery: {
      pattern: oneOf(livery.pattern, catalog.patterns, defaults.livery.pattern),
      angle: num(livery.angle, -60, 60, defaults.livery.angle),
      scale: num(livery.scale, 0.4, 2.5, defaults.livery.scale),
      offset: num(livery.offset, -1, 1, defaults.livery.offset),
      finish: oneOf(livery.finish, catalog.finishes, defaults.livery.finish),
      zones: Object.fromEntries(catalog.zones.map((zone) => [zone, paint(livery.zones?.[zone], defaults.livery.zones[zone])])),
      number: oneOf(livery.number, catalog.numberStyles, defaults.livery.number),
      // The two race numbers, by seat; null leaves the view's own (own-livery.json numbers).
      numbers: [0, 1].map((seat) => (Number.isInteger(livery.numbers?.[seat]) && livery.numbers[seat] >= 1 && livery.numbers[seat] <= limits.number ? livery.numbers[seat] : null)),
      numberColor: paint(livery.numberColor, defaults.livery.numberColor),
      rim: hex(livery.rim, defaults.livery.rim),
      logoSize: num(livery.logoSize, 0.4, 2, defaults.livery.logoSize),
    },
    // Invented sponsors on the car (RF-FIN-05): [{ slot, name, color }], one per slot.
    sponsors: (Array.isArray(source.sponsors) ? source.sponsors : [])
      .filter((entry, k, all) => entry && catalog.sponsorSlots.includes(entry.slot) && all.findIndex((other) => other?.slot === entry.slot) === k)
      .map((entry) => ({ slot: entry.slot, name: text(entry.name, 18), color: paint(entry.color, "accent") }))
      .filter((entry) => entry.name)
      .slice(0, limits.sponsors),
    suit: {
      style: oneOf(source.suit?.style, catalog.suitStyles, defaults.suit.style),
      base: paint(source.suit?.base, defaults.suit.base),
      trim: paint(source.suit?.trim, defaults.suit.trim),
    },
    helmet: {
      style: oneOf(source.helmet?.style, catalog.helmetStyles, defaults.helmet.style),
      base: paint(source.helmet?.base, defaults.helmet.base),
      trim: paint(source.helmet?.trim, defaults.helmet.trim),
    },
  };
};

/** A role or a literal colour, as "#rrggbb". */
export const colorOf = (brand, value) => (value === "carbon" ? CARBON : brand.colors[value] || (HEX.test(value || "") ? value : brand.colors.primary));

const cache = new WeakMap();
/** The brand of a team the player built, complete; null for a real team. A save without one gets its two colours. */
export const brandOf = (team) => {
  if (!team?.custom) return null;
  const source = team.brand;
  if (source && cache.has(source)) return cache.get(source);
  const brand = normalizeBrand(source || { colors: { primary: team.color, secondary: team.color2 } });
  if (source) cache.set(source, brand);
  return brand;
};

/** A stable text key of what a brand looks like, for texture caches. */
export const brandKey = (brand) => JSON.stringify([brand.colors, brand.logo, brand.parts, brand.livery, brand.sponsors, brand.suit, brand.helmet]);
