/**
 * What the studio does to a design, without React (RF-CAR-06, RNF-06, RNF-09): start one, apply a look, shuffle it,
 * turn it into a code and back, keep a draft, and say what is missing or hard to read. A design is the wizard's
 * `custom` object; its look lives in `custom.brand` and is only ever replaced through `withBrand`.
 */
import { useCallback, useRef, useState } from "react";
import { catalog, colorOf, normalizeBrand } from "../../engine/ownTeam/brand";
import { HEADQUARTERS, inkOn, shortCode } from "../../engine/identity";
import { contrastRatio } from "../atoms";
import { locale } from "../texts";
import data from "./looks.json";

export const LOOKS = data.looks;
export const PALETTES = data.palettes;
export const SWATCHES = data.swatches;
export const SPONSOR_NAMES = data.sponsors;
const DRAFT_KEY = "overcut-own-team-draft-v1";
const CODE_PREFIX = "OCT1.";

/** The halo is on the cars from 2018 (SRS §6.2); before that its zone is not offered. */
export const zonesFor = (year) => catalog.zones.filter((zone) => zone !== "halo" || year >= 2018);

const plain = (value) => value && typeof value === "object" && !Array.isArray(value);
const merge = (base, patch) => {
  if (!plain(base) || !plain(patch)) return patch;
  const out = { ...base };
  Object.entries(patch).forEach(([key, value]) => { out[key] = merge(base[key], value); });
  return out;
};

/** A new design with `patch` merged into its brand. color/color2 follow, because the rest of the game reads them. */
export const withBrand = (custom, patch) => {
  const brand = normalizeBrand(merge(custom.brand || {}, patch));
  return { ...custom, brand, color: brand.colors.primary, color2: brand.colors.secondary };
};

/** The name of a base without its region: "Oxfordshire · Motorsport Valley" is Oxfordshire. */
export const baseName = (hq) => {
  const entry = HEADQUARTERS.find((item) => item.id === hq);
  return entry ? (entry[locale] || entry.en).split(" · ")[0] : "";
};
/** Is this city one the studio filled in, not one the player wrote? Old drafts carry the town of their look. */
export const followsBase = (city) => !city || HEADQUARTERS.some((entry) => [entry.es, entry.en].some((name) => name.split(" · ")[0] === city)) || LOOKS.some((entry) => entry.brand.city === city);
/** The town the player wrote when it is not the base itself; "" otherwise. */
export const homeTown = (hq, city) => (followsBase(city) ? "" : city);

const LOOK_BRANDS = Object.fromEntries(LOOKS.map((entry) => [entry.id, normalizeBrand(entry.brand)]));
/** A look's brand, complete, for its card. */
export const lookBrand = (id) => LOOK_BRANDS[id];

const look = (id) => LOOKS.find((entry) => entry.id === id);
const isLookName = (name) => LOOKS.some((entry) => entry.name === name);

/** Paint, logo, parts and kit of a look. Its names come too while the player has not written his own. */
export const applyLook = (custom, id, mode = "create") => {
  const entry = look(id);
  if (!entry) return custom;
  const named = custom.name.trim() && !isLookName(custom.name);
  const design = { ...entry.brand };
  delete design.city;
  const next = withBrand({ ...custom, brand: { ...custom.brand, logo: {}, livery: { numbers: custom.brand.livery?.numbers }, sponsors: [], parts: {}, suit: {}, helmet: {} } }, design);
  if (named || mode === "manage") return next;
  return withBrand({ ...next, name: entry.name, short: entry.short, country: entry.country, hq: entry.hq },
    { fullName: "", city: homeTown(entry.hq, custom.brand.city) || baseName(entry.hq), motto: entry.motto[locale] || entry.motto.en });
};

/** The wizard's first design: complete from the start, so every later step is optional. */
export const newDesign = () => applyLook({
  name: "", short: "", country: locale === "es" ? "es" : "gb", hq: HEADQUARTERS[0].id, engineId: null, backer: "corporate", driverIds: [], brand: {},
}, LOOKS[0].id);

const pickOf = (random) => (list) => list[Math.floor(random() * list.length) % list.length];

/** A new look at random: a tuned palette and shapes that go together. Names, project and the engine stay. */
export const shuffleDesign = (custom, random = Math.random) => {
  const pick = pickOf(random);
  const [primary, secondary, accent] = pick(PALETTES);
  const readable = (ground, options) => options.reduce((best, role) => (contrastRatio({ primary, secondary, accent }[role], ground) > contrastRatio({ primary, secondary, accent }[best], ground) ? role : best));
  const cover = pick(["primary", "secondary"]);
  const wing = pick(["primary", "secondary", "accent"]);
  const { logo } = catalog;
  const base = LOOKS[Math.floor(random() * LOOKS.length) % LOOKS.length].brand;
  return withBrand(custom, {
    colors: { primary, secondary, accent },
    logo: {
      shape: pick(logo.shapes.filter((value) => value !== "none")), field: pick(logo.fields),
      symbol: pick(logo.symbols.filter((value) => value !== "none")), layout: pick(["stacked", "inline", "symbol"]), font: pick(logo.fonts), image: null,
      colors: { field: "primary", field2: "secondary", symbol: readable(primary, ["secondary", "accent"]), border: readable(primary, ["secondary", "accent"]), text: "accent" },
    },
    parts: Object.fromEntries(Object.entries(catalog.parts).map(([key, list]) => [key, pick(list)])),
    livery: {
      ...base.livery, pattern: pick(catalog.patterns), finish: pick(catalog.finishes), number: pick(catalog.numberStyles), angle: 0, offset: 0, scale: 1,
      zones: { nose: "primary", tub: "primary", sidepods: "primary", cover, floor: "carbon", frontWing: wing, rearWing: wing, mirrors: "accent", halo: cover, bargeboards: "carbon", diffuser: "carbon" },
      numberColor: readable(primary, ["secondary", "accent"]), rim: pick(["#17191d", primary, accent, secondary]),
    },
    suit: { style: pick(catalog.suitStyles), base: "primary", trim: "secondary" },
    helmet: { style: pick(catalog.helmetStyles), base: pick(["primary", "secondary"]), trim: "accent" },
  });
};

// ---------------------------------------------------------------- the code

const toBase64 = (value) => {
  const bytes = new TextEncoder().encode(value);
  let out = "";
  bytes.forEach((byte) => { out += String.fromCharCode(byte); });
  return btoa(out).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64 = (value) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0)));

/** What differs from the defaults: a short code that still reads after new optional fields are added. */
const diff = (value, base) => {
  if (!plain(value) || !plain(base)) return JSON.stringify(value) === JSON.stringify(base) ? undefined : value;
  const entries = Object.entries(value).map(([key, entry]) => [key, diff(entry, base[key])]).filter(([, entry]) => entry !== undefined);
  return entries.length ? Object.fromEntries(entries) : undefined;
};

/** The design as text to share. An uploaded picture is left out: it would not fit, and it may be private. */
export const encodeDesign = (custom) => {
  const brand = normalizeBrand(custom.brand);
  const look2 = diff({ ...brand, logo: { ...brand.logo, image: null } }, normalizeBrand({})) || {};
  return CODE_PREFIX + toBase64(JSON.stringify({ n: custom.name, s: custom.short, c: custom.country, b: look2 }));
};

/** Letters for the timing tower: capitals and digits. Ñ and accents become the letter they sit on. */
export const cleanShort = (value) => String(value || "").normalize("NFD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, catalog.limits.short);

const clean = (value, max) => (typeof value === "string" ? normalizeBrand({ motto: value.slice(0, max) }).motto : "");

/** A design from a pasted code, or null when it is not one. Everything read goes through normalizeBrand. */
export const decodeDesign = (custom, code) => {
  const text = String(code || "").trim();
  if (!text.startsWith(CODE_PREFIX) || text.length > data.codeLimit || !/^[A-Za-z0-9_-]+$/.test(text.slice(CODE_PREFIX.length))) return null;
  try {
    const parsed = JSON.parse(fromBase64(text.slice(CODE_PREFIX.length)));
    if (!plain(parsed) || !plain(parsed.b)) return null;
    const brand = normalizeBrand(parsed.b);
    return {
      ...custom, brand, color: brand.colors.primary, color2: brand.colors.secondary,
      name: clean(parsed.n, catalog.limits.name) || custom.name,
      short: cleanShort(clean(parsed.s, catalog.limits.short)),
      country: /^[a-z]{2}$/.test(parsed.c) ? parsed.c : custom.country,
    };
  } catch {
    return null;
  }
};

// --------------------------------------------------------------- the draft

export const saveDraft = (custom) => {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...custom, driverIds: [] }));
    return true;
  } catch {
    return false;
  }
};
export const clearDraft = () => {
  try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* storage is off: there was no draft either */ }
};
/** The design left half done, validated; null when there is none. */
export const loadDraft = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(DRAFT_KEY));
    if (!plain(saved) || !plain(saved.brand)) return null;
    const base = newDesign();
    return withBrand({
      ...base, ...saved, driverIds: [], brand: normalizeBrand(saved.brand),
      name: clean(saved.name, catalog.limits.name), short: clean(saved.short, catalog.limits.short),
      country: /^[a-z]{2}$/.test(saved.country) ? saved.country : base.country,
    }, {});
  } catch {
    return null;
  }
};

// ------------------------------------------------------------------ checks

const MIN_READ = 2.4;

/** RNF-09: pairs of colours that cannot be told apart on the car, each with the change that fixes it. */
export const warningsOf = (brand) => {
  const out = [];
  const of = (value) => colorOf(brand, value);
  const best = (ground) => ["accent", "secondary", "primary"].map((role) => [role, contrastRatio(of(role), ground)]).sort((a, b) => b[1] - a[1])[0];
  const readable = (ground) => (best(ground)[1] >= 3 ? best(ground)[0] : inkOn(ground));
  if (contrastRatio(of("primary"), of("secondary")) < 1.25) out.push({ id: "same", section: "livery" });
  const ground = of(brand.livery.zones.nose);
  if (brand.livery.number !== "plate" && contrastRatio(of(brand.livery.numberColor), ground) < MIN_READ) out.push({ id: "number", section: "livery", fix: { livery: { numberColor: readable(ground) } } });
  const field = of(brand.logo.colors.field);
  if (!brand.logo.image && brand.logo.shape !== "none" && brand.logo.symbol !== "none" && contrastRatio(of(brand.logo.colors.symbol), field) < 1.8) out.push({ id: "logo", section: "logo", fix: { logo: { colors: { symbol: readable(field) } } } });
  if (brand.suit.style !== "plain" && contrastRatio(of(brand.suit.base), of(brand.suit.trim)) < 1.25) out.push({ id: "suit", section: "kit" });
  return out;
};

/** The letters the game will use: the player's when there are three, otherwise the ones of the name. */
export const shortOf = (custom) => (custom.short?.length >= catalog.limits.short ? custom.short : "") || shortCode(custom.name || "OverCut Racing");
export const nameReady = (custom) => custom.name.trim().length >= 3;

// ----------------------------------------------------------------- history

const HISTORY = 60;
const MERGE_MS = 700;

/**
 * Undo and redo over a controlled value. Changes with the same `key` in quick succession (a slider, a colour being
 * dragged, a word being typed) are one step.
 */
export const useDesignHistory = (value, onChange) => {
  const past = useRef([]);
  const future = useRef([]);
  const last = useRef({ key: null, at: 0 });
  const current = useRef(value);
  current.current = value;
  const [, refresh] = useState(0);
  const set = useCallback((next, key = null) => {
    if (next === current.current) return;
    const now = Date.now();
    if (!key || last.current.key !== key || now - last.current.at > MERGE_MS) past.current = [...past.current, current.current].slice(-HISTORY);
    last.current = { key, at: now };
    future.current = [];
    current.current = next;
    onChange(next);
    refresh((n) => n + 1);
  }, [onChange]);
  const move = useCallback((from, to) => {
    const next = from.current[from.current.length - 1];
    if (!next) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, current.current];
    last.current = { key: null, at: 0 };
    current.current = next;
    onChange(next);
    refresh((n) => n + 1);
  }, [onChange]);
  return {
    set, get: () => current.current,
    undo: () => move(past, future), redo: () => move(future, past),
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
  };
};
