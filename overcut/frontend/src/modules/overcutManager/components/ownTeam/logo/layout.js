/**
 * Where everything in a team's logo goes (RF-CAR-06, RNF-07). One pure function, `layoutLogo`, read by both outputs:
 * the inline SVG (`TeamLogo.js`) and the canvas of the car, the garage and the suits (`draw.js`). It returns a flat
 * list of drawing orders, so the two cannot drift apart:
 *
 *   { width, height, clip: { d, m } | null, nodes: [
 *     { type: "path", d, m, fill, stroke, lineWidth, clip },            // m = [a, b, c, d, e, f]
 *     { type: "text", text, m, font, size, width, xs, fill, stroke, lineWidth, clip },  // baseline at 0,0; xs: each letter, when opened
 *     { type: "image", href, x, y, width, height, clip } ] }
 *
 * The emblem is a 100 x 100 box. Text is measured with the advances below, never with the browser, and both outputs
 * stretch it to that width: the name takes the same room before its font has loaded.
 */
import { colorOf } from "../../../engine/ownTeam/brand";
import { contrast, shadeOf } from "./color";
import { FIELDS, SHAPES } from "./shapes";
import { SYMBOLS } from "./symbols";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .-&'";
/**
 * The app's own faces (public/index.html, presentation.css); the serif one is the system's. `advance` is each glyph's
 * width per 100 px, measured in Chromium; `cap` the height of the capitals; `slant` leans the letters forward.
 */
export const FONTS = {
  archivo: { family: '"Archivo", "Arial Black", Arial, sans-serif', weight: 800, stretch: "expanded", cap: 0.69, slant: 9, advance: [93, 91, 94, 93, 86, 80, 101, 99, 37, 73, 95, 75, 115, 99, 101, 86, 101, 93, 87, 85, 97, 90, 121, 94, 92, 86, 79, 70, 78, 79, 78, 79, 79, 73, 80, 79, 30, 35, 42, 100, 28] },
  // The same face at its normal width: three letters inside a badge need the height, not the breadth.
  archivoTight: { family: '"Archivo", "Arial Black", Arial, sans-serif', weight: 800, stretch: "normal", cap: 0.69, slant: 9, advance: [75, 75, 75, 76, 70, 64, 82, 79, 33, 63, 77, 62, 91, 79, 81, 70, 81, 75, 70, 68, 78, 73, 98, 74, 73, 68, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 19, 32, 33, 82, 26] },
  condensed: { family: '"OC Anton", Impact, "Arial Narrow", sans-serif', weight: 400, stretch: "normal", cap: 0.86, slant: 0, advance: [49, 48, 47, 49, 41, 40, 48, 50, 23, 47, 47, 40, 75, 50, 49, 47, 49, 48, 46, 40, 47, 47, 71, 48, 45, 41, 49, 33, 49, 49, 49, 49, 49, 49, 49, 49, 23, 23, 31, 52, 21] },
  serif: { family: 'Georgia, "Times New Roman", serif', weight: 700, stretch: "normal", cap: 0.69, slant: 0, advance: [76, 76, 72, 83, 72, 67, 81, 91, 45, 60, 82, 69, 102, 84, 82, 70, 82, 80, 65, 68, 83, 76, 113, 81, 73, 69, 70, 49, 63, 62, 65, 60, 65, 55, 68, 65, 25, 33, 38, 80, 27] },
  mono: { family: '"Chivo Mono", Consolas, monospace', weight: 600, stretch: "normal", cap: 0.69, slant: 9, advance: GLYPHS.split("").map(() => 60) },
};
/** The CSS shorthand a canvas and document.fonts.load read. */
export const cssFont = (font, size) => `${FONTS[font].weight} ${FONTS[font].stretch === "normal" ? "" : `${FONTS[font].stretch} `}${size}px ${FONTS[font].family}`;

/** Without accents, which add no width. */
const bare = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Natural width of a text at size 1. */
export const textWidth = (text, font) => {
  const { advance } = FONTS[font];
  return [...bare(text)].reduce((sum, glyph) => sum + (advance[GLYPHS.indexOf(glyph)] ?? advance[14]), 0) / 100;
};

const BLOCK = { width: 150, cap: 27, gap: 9, line: 6, small: 0.62, uneven: 1.45, tracking: 0.55 };
/** Second words that say what the team is, not its name: they go small under it. */
const KIND = /^(RACING|TEAM|MOTORSPORT|MOTORSPORTS|MOTOR|ENGINEERING|COMPETITION|COMPETICION|CORSE|AUTOSPORT|SPORT|GP|GRAND PRIX|F1|FORMULA|RACING TEAM|F1 TEAM|GRAND PRIX TEAM)$/;

/** The name in one line or in the two that come out most even; a "Racing" at the end always goes to the second. */
export const splitName = (text) => {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return [words.join("")];
  for (let k = 1; k < words.length; k += 1) if (KIND.test(bare(words.slice(k).join(" ")))) return [words.slice(0, k).join(" "), words.slice(k).join(" ")];
  if (text.length <= 9) return [words.join(" ")];
  let best = null;
  for (let k = 1; k < words.length; k += 1) {
    const lines = [words.slice(0, k).join(" "), words.slice(k).join(" ")];
    const longest = Math.max(lines[0].length, lines[1].length);
    if (!best || longest < best.longest) best = { lines, longest };
  }
  return best.lines;
};

const slantOf = (font) => -Math.tan((FONTS[font].slant * Math.PI) / 180);

/**
 * The name as a block whose lines share both edges: the second one is smaller and opens its letters to reach the
 * width, and when that is not enough two bars fill the rest. Origin at the top left; `lines` are orders without colour.
 */
export const textBlock = (text, font, maxWidth, maxCap) => {
  const lines = splitName(text);
  const { cap } = FONTS[font];
  const first = textWidth(lines[0], font);
  const second = lines[1] ? textWidth(lines[1], font) : 0;
  const isKind = lines[1] && KIND.test(bare(lines[1]));
  // The width is the first line's, unless a longer second one needs it.
  let size = Math.min(maxCap / cap, maxWidth / first);
  let size2 = 0;
  if (second) {
    size2 = Math.min(isKind ? size * BLOCK.small : size, maxWidth / second);
    if (!isKind) {
      // Two halves of one name: each fills the width, as long as neither shouts over the other.
      size2 = Math.min(maxCap / cap, maxWidth / second);
      [size, size2] = [Math.min(size, size2 * BLOCK.uneven), Math.min(size2, size * BLOCK.uneven)];
    }
  }
  const width = Math.max(first * size, second * size2);
  const slant = slantOf(font);
  const orders = [];
  const bars = [];
  let y = 0;
  const line = (string, at, natural) => {
    y += at * cap;
    const spaces = Math.max(1, [...string].length - 1);
    const tracking = Math.min((width - natural * at) / spaces, at * BLOCK.tracking);
    const used = natural * at + tracking * ([...string].length - 1);
    const x = (width - used) / 2;
    let pen = 0;
    const xs = tracking > at * 0.01 ? [...string].map((glyph) => { const from = pen; pen += textWidth(glyph, font) * at + tracking; return from; }) : null;
    orders.push({ type: "text", text: string, m: [1, 0, slant, 1, x, y], font, size: at, width: natural * at, xs });
    if (x > at * 1.1) {
      const [from, to, top, bottom] = [0, x - at * 0.45, y - at * cap * 0.62, y - at * cap * 0.38];
      const lean = (value, height) => value + slant * (height - y);
      const bar = (a, b) => `M${lean(a, top)} ${top}L${lean(b, top)} ${top}L${lean(b, bottom)} ${bottom}L${lean(a, bottom)} ${bottom}Z`;
      bars.push(bar(from, to), bar(width - to, width));
    }
  };
  line(lines[0], size, first);
  if (second) {
    y += Math.max(BLOCK.line * 0.6, size2 * 0.3);
    line(lines[1], size2, second);
  }
  return { orders, bars, width: width - slant * size * cap, height: y };
};

/** Under this contrast an ink is lost on the colour behind the logo. */
const LOST = 2.6;
const ROLES = ["accent", "primary", "secondary"];
/** The team colour that shows best on a background: for a name painted where its own colour would vanish. */
export const roleOn = (brand, background) => ROLES.map((role) => colorOf(brand, role)).sort((a, b) => contrast(b, background) - contrast(a, background))[0];

const shift = ([a, b, c, d, e, f], x, y) => [a, b, c, d, e + x, f + y];
const IDENTITY = [1, 0, 0, 1, 0, 0];

/** The badge alone, in its 100 x 100 box. */
const emblem = (brand, short, compact, on) => {
  const { logo } = brand;
  const shape = SHAPES[logo.shape];
  // A logo that is only a name still needs a mark for the tables: its letters.
  const symbol = !shape.d && logo.symbol === "none" ? "monogram" : logo.symbol;
  const ink = Object.fromEntries(Object.entries(logo.colors).map(([key, value]) => [key, colorOf(brand, value)]));
  if (on && !shape.d && contrast(ink.symbol, on) < LOST) ink.symbol = roleOn(brand, on);
  const nodes = [];
  // A hairline border disappears in a table: tiny sizes get none or a real one.
  const border = !shape.d || logo.border < 0.01 ? 0 : 100 * (compact ? Math.max(0.07, logo.border) : logo.border);
  if (shape.d) {
    nodes.push({ type: "path", d: shape.d, m: IDENTITY, fill: ink.field });
    if (FIELDS[logo.field]) nodes.push({ type: "path", d: FIELDS[logo.field], m: IDENTITY, fill: ink.field2, clip: true });
  }
  const r = (shape.r - (shape.d ? Math.max(0, border - 6) : 0)) * logo.symbolScale;
  const cy = shape.cy + logo.symbolY * 2 * shape.r;
  // Over two colours the symbol keeps a rim of the first one, so its outline always closes.
  const keyline = shape.d && logo.field !== "solid" ? ink.field : null;
  if (logo.image) {
    const side = shape.d ? r * 2.3 : r * 2;
    nodes.push({ type: "image", href: logo.image, x: 50 - side / 2, y: cy - side / 2, width: side, height: side, clip: Boolean(shape.d) });
  } else if (symbol === "monogram") {
    const text = (short || "OC").toUpperCase();
    const font = logo.font === "archivo" ? "archivoTight" : logo.font;
    const { cap } = FONTS[font];
    const natural = textWidth(text, font);
    const size = Math.min((r * (compact ? 2.3 : 2.05)) / natural, (r * (compact ? 1.5 : 1.15)) / cap);
    const slant = slantOf(font);
    const under = compact ? 0 : size * cap * 0.42;
    const y = cy + (size * cap - under) / 2;
    const order = { type: "text", text, m: [1, 0, slant, 1, 50 - (natural * size) / 2 - (slant * size * cap) / -2, y], font, size, width: natural * size, xs: null, clip: Boolean(shape.d) };
    if (keyline) nodes.push({ ...order, fill: keyline, stroke: keyline, lineWidth: 5 });
    nodes.push({ ...order, fill: ink.symbol });
    if (under) {
      // The underline of the monogram: a long and a short bar cut with the slant of the letters.
      const half = (natural * size) / 2;
      const [top, bottom] = [y + size * cap * 0.2, y + size * cap * 0.36];
      const lean = (value, height) => 50 + value + slant * (height - cy);
      const bar = (from, to) => `M${lean(from, top)} ${top}L${lean(to, top)} ${top}L${lean(to, bottom)} ${bottom}L${lean(from, bottom)} ${bottom}Z`;
      const d = bar(-half * 0.78, half * 0.3) + bar(half * 0.44, half * 0.78);
      if (keyline) nodes.push({ type: "path", d, m: IDENTITY, fill: keyline, stroke: keyline, lineWidth: 5, clip: true });
      nodes.push({ type: "path", d, m: IDENTITY, fill: ink.symbol, clip: Boolean(shape.d) });
    }
  } else if (SYMBOLS[symbol]) {
    const drawing = SYMBOLS[symbol];
    const scale = (r * 2) / 100;
    const m = [scale, 0, 0, scale, 50 - r, cy - r];
    const clip = Boolean(shape.d);
    if (keyline) nodes.push({ type: "path", d: drawing.body, m, fill: keyline, stroke: keyline, lineWidth: 7, clip });
    nodes.push({ type: "path", d: drawing.d, m, fill: ink.symbol, clip });
    if (drawing.shade && !compact) nodes.push({ type: "path", d: drawing.shade, m, fill: shadeOf(ink.symbol), clip });
  }
  if (border) {
    // Drawn twice as wide and clipped to the shape: the border grows inwards and its corners stay sharp.
    if (!compact && logo.border >= 0.04) nodes.push({ type: "path", d: shape.d, m: IDENTITY, stroke: ink.symbol, lineWidth: 2 * border + 3.4, clip: true });
    nodes.push({ type: "path", d: shape.d, m: IDENTITY, stroke: ink.border, lineWidth: 2 * border, clip: true });
  }
  return nodes;
};

/**
 * @param brand a normalised brand (engine/ownTeam/brand.js)
 * @param short the team's code, for the monogram; `name` for the written layouts when `logo.text` is empty
 * @param layout overrides the brand's own ("symbol" for a table)
 * @param on the colour behind the logo: a name, or a symbol without a badge, that would not show
 *   on it wears another team colour
 * @param compact for under about 32 px: no facets or hairlines, a heavier border
 */
export const layoutLogo = (brand, { short = "", name = "", layout = brand.logo.layout, on = null, compact = false } = {}) => {
  const { logo } = brand;
  const shape = SHAPES[logo.shape];
  const hasEmblem = Boolean(shape.d || logo.image || logo.symbol !== "none");
  const words = (logo.text || name || short || "OverCut").trim().toUpperCase();
  const kind = layout !== "symbol" && layout !== "wordmark" && !hasEmblem ? "wordmark" : layout;
  const clip = (x) => (shape.d ? { d: shape.d, m: [1, 0, 0, 1, x, 0] } : null);
  const place = (nodes, x, y) => nodes.map((node) => (node.type === "image" ? { ...node, x: node.x + x, y: node.y + y } : { ...node, m: shift(node.m, x, y) }));
  const own = colorOf(brand, logo.colors.text);
  const ink = on && contrast(own, on) < LOST ? roleOn(brand, on) : own;
  const write = (block, x, y) => place([...block.orders.map((order) => ({ ...order, fill: ink })), ...block.bars.map((d) => ({ type: "path", d, m: IDENTITY, fill: ink }))], x, y);

  if (kind === "symbol") return { width: 100, height: 100, clip: clip(0), nodes: emblem(brand, short, compact, on) };
  if (kind === "wordmark") {
    const block = textBlock(words, logo.font, 260, 44);
    // Three bars that shorten towards the name, in the colours of the badge.
    const step = block.height * 0.2;
    const lean = Math.tan((9 * Math.PI) / 180) * block.height;
    const colors = [logo.colors.field, logo.colors.field2, logo.colors.field].map((role) => colorOf(brand, role));
    const lead = step * 4.4 + lean;
    const bars = [0, 1, 2].map((k) => {
      const x = k * step * 1.4;
      const top = block.height * [0.44, 0.22, 0][k];
      const at = (height) => x + lean * (1 - height / block.height);
      return { type: "path", d: `M${at(top)} ${top}L${at(top) + step} ${top}L${x + step} ${block.height}L${x} ${block.height}Z`, m: IDENTITY, fill: on && contrast(colors[k], on) < 1.4 ? ink : colors[k] };
    });
    return { width: lead + block.width, height: block.height, clip: null, nodes: [...bars, ...write(block, lead, 0)] };
  }
  const nodes = emblem(brand, short, compact, on);
  if (kind === "inline") {
    const block = textBlock(words, logo.font, 230, 40);
    return { width: 100 + BLOCK.gap + 2 + block.width, height: 100, clip: clip(0), nodes: [...nodes, ...write(block, 100 + BLOCK.gap + 2, (100 - block.height) / 2)] };
  }
  const block = textBlock(words, logo.font, BLOCK.width, BLOCK.cap);
  const width = Math.max(100, block.width);
  const x = (width - 100) / 2;
  return { width, height: 100 + BLOCK.gap + block.height, clip: clip(x), nodes: [...place(nodes, x, 0), ...write(block, (width - block.width) / 2, 100 + BLOCK.gap)] };
};

/** Width over height of a logo, to reserve its place before drawing it. */
export const logoAspect = (brand, options) => {
  const { width, height } = layoutLogo(brand, options);
  return width / height;
};
