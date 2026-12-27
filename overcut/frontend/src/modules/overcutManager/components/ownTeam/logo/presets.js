/**
 * The designed starting points of the logo editor and its dice (RF-CAR-06). A preset only names shapes and colour
 * roles, so it always comes out in the team's own colours; `readable` then swaps a role that would not show.
 */
import { catalog, colorOf, normalizeBrand } from "../../../engine/ownTeam/brand";
import { contrast } from "./color";

/** What the eye needs between two flat areas of a small badge (WCAG 1.4.11). */
export const MIN_CONTRAST = 3;

const P = (id, es, en, shape, field, symbol, layout, font, colors, more = {}) => ({ id, es, en, logo: { shape, field, symbol, layout, font, colors: Object.fromEntries(["field", "field2", "symbol", "border", "text"].map((key, k) => [key, colors.split(" ")[k]])), symbolScale: 1, symbolY: 0, border: 0.06, text: "", ...more } });

export const PRESETS = [
  P("heritage", "Herencia", "Heritage", "shield", "diagonal", "monogram", "stacked", "archivo", "secondary primary accent primary accent"),
  P("charge", "Embestida", "Charge", "crest", "solid", "bull", "stacked", "condensed", "primary secondary secondary secondary accent", { border: 0.05 }),
  P("pack", "Manada", "Pack", "hexagon", "solid", "wolf", "inline", "archivo", "secondary primary accent primary accent"),
  P("crown", "Realeza", "Royal", "circle", "solid", "lion", "stacked", "serif", "secondary primary primary primary accent", { border: 0.045, symbolScale: 1.12 }),
  P("volt", "Voltaje", "Volt", "square", "halves", "bolt", "inline", "archivo", "primary secondary accent secondary accent", { symbolScale: 1.05 }),
  P("wingman", "En vuelo", "Wingman", "none", "solid", "wings", "stacked", "archivo", "primary secondary primary secondary accent", { border: 0, symbolScale: 1 }),
  P("workshop", "Taller", "Workshop", "circle", "stripes", "piston", "stacked", "mono", "secondary primary accent accent accent", { border: 0.08 }),
  P("grid", "Parrilla", "Grid", "shield", "checker", "helmet", "stacked", "condensed", "primary secondary secondary secondary accent", { symbolY: -0.1 }),
  P("raptor", "Rapaz", "Raptor", "none", "solid", "eagle", "inline", "condensed", "primary secondary accent secondary accent", { border: 0 }),
  P("abyss", "Abismo", "Abyss", "badge", "chevron", "shark", "inline", "archivo", "secondary primary accent primary accent", { symbolScale: 1.25 }),
  P("ember", "Ascua", "Ember", "diamond", "quarters", "flame", "stacked", "archivo", "secondary primary accent primary accent", { border: 0.05 }),
  P("rebirth", "Renacer", "Rebirth", "crest", "sunburst", "phoenix", "stacked", "serif", "secondary primary accent accent accent", { border: 0.045, symbolScale: 1.1 }),
  P("summit", "Cumbre", "Summit", "pentagon", "halves", "mountain", "stacked", "archivo", "secondary primary accent accent accent", { border: 0.05 }),
  P("rush", "Impulso", "Rush", "none", "solid", "arrow", "inline", "archivo", "primary secondary primary secondary accent", { border: 0, symbolScale: 0.9 }),
  P("squadron", "Escuadrón", "Squadron", "wing", "halves", "star", "stacked", "condensed", "secondary primary accent accent accent", { border: 0.05, symbolScale: 1.1 }),
  P("signature", "Firma", "Signature", "none", "solid", "none", "wordmark", "archivo", "primary secondary accent secondary accent", { border: 0 }),
];

const ROLES = ["accent", "primary", "secondary"];

/** The background a symbol is read against: the badge's first colour, or the game's dark panels without a badge. */
export const PANEL = "#131c2b";
export const groundOf = (brand, logo) => (logo.shape === "none" ? PANEL : colorOf(brand, logo.colors.field));

/** The team's role that shows best on a colour, or plain white or black when none does. */
export const bestRole = (brand, ground) => {
  const ranked = ROLES.map((role) => [role, contrast(colorOf(brand, role), ground)]).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] >= MIN_CONTRAST) return ranked[0][0];
  return contrast("#ffffff", ground) >= contrast("#0e0f12", ground) ? "#ffffff" : "#0e0f12";
};

/** What is hard to see in a logo: [{ id, ratio, fix }], where `fix` is a patch of `logo.colors`. */
export const contrastIssues = (brand) => {
  const { logo } = brand;
  const color = (key) => colorOf(brand, logo.colors[key]);
  const issues = [];
  const ground = groundOf(brand, logo);
  const check = (id, key, against, min) => {
    const ratio = contrast(color(key), against);
    if (ratio < min) issues.push({ id, ratio, fix: { [key]: bestRole(brand, against) } });
  };
  if (!logo.image && logo.symbol !== "none" && logo.layout !== "wordmark") check("symbol", "symbol", ground, MIN_CONTRAST);
  if (logo.shape !== "none" && logo.field !== "solid" && logo.layout !== "wordmark" && contrast(color("field"), color("field2")) < 1.25) {
    const other = ROLES.map((role) => [role, contrast(colorOf(brand, role), color("field"))]).sort((a, b) => b[1] - a[1])[0][0];
    issues.push({ id: "field", ratio: contrast(color("field"), color("field2")), fix: { field2: other } });
  }
  if (logo.layout === "stacked" || logo.layout === "inline" || logo.layout === "wordmark") check("text", "text", PANEL, MIN_CONTRAST);
  return issues;
};

/** The same logo with every hard-to-see role swapped for one that shows. */
export const readable = (brand, logo) => {
  const draft = normalizeBrand({ ...brand, logo });
  const colors = contrastIssues(draft).reduce((all, issue) => ({ ...all, ...issue.fix }), logo.colors);
  return { ...logo, colors };
};

/** `readable`, and a border that does not melt into the game's dark panels: for the logos the editor proposes. */
const proposed = (brand, logo) => {
  const next = readable(brand, logo);
  if (!next.border || contrast(colorOf(brand, next.colors.border), PANEL) >= 1.6) return next;
  const border = ROLES.filter((role) => role !== next.colors.field).find((role) => contrast(colorOf(brand, role), PANEL) >= 1.6);
  return border ? { ...next, colors: { ...next.colors, border } } : next;
};

/** A preset in this team's colours; its written text, if it had one, stays. */
export const applyPreset = (brand, preset) => proposed(brand, { ...preset.logo, text: brand.logo?.text || "", image: null });

/** A random logo that can be read. `random` is a 0..1 generator, for the tests. */
export const randomLogo = (brand, random = Math.random) => {
  const { logo: marks } = catalog;
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const shape = pick([...marks.shapes, ...marks.shapes.filter((id) => id !== "none")]);
  const pattern = pick(marks.fields);
  const grounds = ["primary", "secondary"];
  const field = pick(grounds);
  const field2 = grounds.find((role) => role !== field);
  const symbol = shape === "none" ? pick(["primary", "accent"]) : pattern === "solid" ? pick(["accent", field2]) : "accent";
  return proposed(brand, {
    shape, field: pattern, symbol: pick(marks.symbols.filter((id) => id !== "none")), layout: pick(["stacked", "stacked", "inline"]), font: pick(marks.fonts),
    symbolScale: 1, symbolY: 0, border: shape === "none" ? 0 : pick([0.04, 0.05, 0.06, 0.08]), text: brand.logo?.text || "", image: null,
    colors: { field, field2, symbol, border: pick([field2, "accent"]), text: "accent" },
  });
};
