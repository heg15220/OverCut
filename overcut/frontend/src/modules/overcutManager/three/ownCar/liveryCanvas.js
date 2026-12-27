/**
 * The livery sheets of the player's own car, painted on canvases (RF-CAR-06, RF-3D-02, RF-FIN-05, RNF-02; docs/manager/
 * MI-EQUIPO.md): the pattern as a mask, the lettering and logos of the left side, the right side, the top and the back
 * of the car, and one car's number. Positions come from liveryLayout.js, the shader that wears them is ownPaint.js.
 *
 *   paintLivery(brand, { year, number, size, name, short, field })
 *     → { decals, mask, number, layout, palette }, three canvases (null where the browser has none)
 *   paintDecals / paintMask / paintNumber redraw one of them in place.
 */
import CONFIG from "../../data/balance/own-livery.json";
import { colorOf } from "../../engine/ownTeam/brand";
import { drawLogo } from "../../components/ownTeam/logo/draw";
import { contrast, groundsOf, inkFor, layoutDecals, paletteOf } from "./liveryLayout";
import { PROJECTION, drawPattern } from "./liveryPatterns";
import { HALF, HEIGHT, LENGTH, MASK_TOP, S0, frameOf } from "./sheetSpace";


/** The number twice, one above the other: for the flanks and for the top of the nose. */
export const NUMBER_PX = [320, 512];
const FONT = "Archivo, 'Arial Black', Arial, sans-serif";

export const canvas2d = (width, height) => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const g = canvas.getContext("2d");
    return g ? { canvas, g } : null;
  } catch {
    return null; // jsdom without a canvas
  }
};

/**
 * The ink of a mark over `grounds`: the first of `wanted` that reads on all of them, else black or white. `clear` is
 * false when nothing reads everywhere, and the mark then needs its own background or outline (RNF-09).
 */
export const inkOver = (grounds, wanted = []) => {
  const worst = (hex) => Math.min(...grounds.map((ground) => contrast(hex, ground)));
  const chosen = wanted.find((hex) => hex && worst(hex) >= CONFIG.minContrast);
  if (chosen) return { ink: chosen, clear: true };
  const ink = ["#ffffff", "#111318"].sort((a, b) => worst(b) - worst(a))[0];
  return { ink, clear: worst(ink) >= CONFIG.minContrast };
};

const PROBE = 320;
/**
 * The paints really under each decal, read from a small copy of the pattern: a name wholly on one side of a sweep needs
 * no help to be read. Returns decal => colours; without a canvas, every colour it could lie on.
 */
export const groundProbe = (brand, extent, palette = paletteOf(brand)) => {
  const sheet = canvas2d(PROBE, PROBE / 2);
  let pixels = null;
  if (sheet) {
    paintMask(sheet, brand, extent);
    pixels = sheet.g.getImageData?.(0, 0, PROBE, PROBE / 2)?.data || null;
  }
  return (decal) => {
    const all = groundsOf(brand, decal.zone, palette);
    if (!pixels || all.length < 2 || decal.view === "rear") return all;
    const k = PROBE / LENGTH;
    const { a, b, w, h } = decal.rect;
    const rows = decal.view === "side" ? [HEIGHT - b - h / 2, HEIGHT - b + h / 2] : [MASK_TOP + Math.max(0, Math.abs(b) - h / 2), MASK_TOP + Math.abs(b) + h / 2];
    const seen = [0, 0, 0];
    let total = 0;
    for (let y = Math.floor(rows[0] * k); y <= rows[1] * k; y += 1) {
      for (let x = Math.floor((a - w / 2 - S0) * k); x <= (a + w / 2 - S0) * k; x += 1) {
        const at = (y * PROBE + x) * 4;
        const [second, accent] = [pixels[at] / 255, pixels[at + 1] / 255];
        seen[1] += second;
        seen[2] += accent;
        seen[0] += Math.max(0, 1 - second - accent);
        total += 1;
      }
    }
    const under = [palette.zones[decal.zone], palette.second, palette.accent].filter((_, i) => seen[i] > total * 0.06);
    return under.length ? under : all;
  };
};

const nameHash = (text) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
/** An invented sponsor keeps one wordmark style wherever it appears. */
export const sponsorStyle = (name) => ["heavy", "slant", "plate", "wide"][nameHash(name) % 4];

/** Lines of capitals of one width of letter inside a w x h box centred on the origin, never wider than it. */
const line = (g, texts, w, full, { ink, weight = 800, slant = 0, share = 0.76, rim = null }) => {
  const h = full / texts.length;
  g.save();
  // Capitals of the face are 0.7 em tall.
  const size = (h * share) / 0.7;
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const width = Math.max(...texts.map((text) => g.measureText(text).width)) || w;
  const room = w * 0.94 - Math.abs(slant) * h;
  const fit = Math.min(1.12, room / width);
  texts.forEach((text, k) => {
    g.save();
    g.translate(0, (k - (texts.length - 1) / 2) * h);
    g.transform(fit, 0, slant, 1, 0, 0);
    if (rim) {
      g.lineJoin = "round";
      g.lineWidth = size * 0.16;
      g.strokeStyle = rim;
      g.strokeText(text, 0, size * 0.35);
    }
    g.fillStyle = ink;
    g.fillText(text, 0, size * 0.35);
    g.restore();
  });
  g.restore();
};

const drawText = (g, decal, w, h, brand, grounds) => {
  const text = (decal.lines || [decal.text]).map((part) => part.toUpperCase());
  if (decal.team) {
    const { ink, clear } = inkOver(grounds, [brand.colors.accent, brand.colors.secondary, brand.colors.primary]);
    line(g, text, w, h, { ink, share: clear ? 0.76 : 0.68, rim: clear ? null : inkFor(ink), slant: brand.livery.number === "italic" ? -0.2 : 0 });
    return;
  }
  const own = colorOf(brand, decal.color);
  const style = sponsorStyle(decal.text);
  const { ink, clear } = inkOver(grounds, [own]);
  const rim = clear ? null : inkFor(ink);
  if (style === "plate") {
    const back = contrast(own, grounds[0]) >= 1.6 ? own : inkFor(grounds[0]);
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, h * 0.16);
    g.fill();
    line(g, text, w * 0.94, h, { ink: inkFor(back), share: 0.6 });
    return;
  }
  if (style === "wide") {
    line(g, text, w, h * 0.8, { ink, rim, weight: 700, share: 0.8 });
    g.fillStyle = ink;
    g.fillRect(-w * 0.47, h * 0.4, w * 0.94, h * 0.09);
  } else line(g, text, w, h, { ink, rim, weight: style === "slant" ? 700 : 800, slant: style === "slant" ? -0.24 : 0 });
};

/** Runs `draw(g, w, h)` in each place of a decal, upright for whoever looks at that side. */
const onSheets = (g, k, decal, draw) => {
  const views = decal.view === "side" ? ["left", "right"] : [decal.view];
  views.forEach((view) => {
    const { at, right, down } = frameOf(view, decal.rect);
    g.save();
    g.setTransform(right[0], right[1], down[0], down[1], at[0] * k, at[1] * k);
    const across = view === "top";
    draw(g, (across ? decal.rect.h : decal.rect.w) * k, (across ? decal.rect.w : decal.rect.h) * k);
    g.restore();
  });
};

/** Logo, team name and sponsors of every sheet. `sheet` is { canvas, g } of size x size. */
export const paintDecals = (sheet, brand, layout, { palette = paletteOf(brand), grounds = (decal) => groundsOf(brand, decal.zone, palette), year, short = "", name = "" } = {}) => {
  const { canvas, g } = sheet;
  const k = canvas.width / LENGTH;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  layout.forEach((decal) => {
    if (decal.kind === "number") return;
    onSheets(g, k, decal, (ctx, w, h) => {
      // The badge alone, as big as its place allows: the name has a place of its own.
      if (decal.kind === "logo") drawLogo(ctx, brand, { x: 0, y: 0, width: w, height: h, year, short, name, layout: brand.logo.layout === "wordmark" ? "wordmark" : "symbol", on: grounds(decal)[0] });
      else drawText(ctx, decal, w, h, brand, grounds(decal));
    });
  });
};

/** The pattern: the flank above, half the car from above below it. */
export const paintMask = (sheet, brand, extent) => {
  const { canvas, g } = sheet;
  const k = canvas.width / LENGTH;
  const { livery } = brand;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#000000";
  g.fillRect(0, 0, canvas.width, canvas.height);
  const projection = PROJECTION[livery.pattern];
  const region = (row, height, matrix, view) => {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(0, row * k, canvas.width, height * k);
    g.clip();
    g.setTransform(...matrix);
    drawPattern(g, livery, extent, view);
    g.restore();
  };
  if (projection !== "top") region(0, HEIGHT + 0.025, [k, 0, 0, -k, -S0 * k, HEIGHT * k], "side");
  if (projection !== "side") region(MASK_TOP - 0.025, HALF + 0.05, [k, 0, 0, k, -S0 * k, MASK_TOP * k], "top");
};

const digits = (g, text, { size, slant = 0, fill = null, stroke = null, width = 0, room }) => {
  g.save();
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const wide = g.measureText(text).width || room;
  g.transform(Math.min(1.25, room / wide), 0, slant, 1, 0, size * 0.35);
  g.lineJoin = "round";
  if (stroke) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.strokeText(text, 0, 0);
  }
  if (fill) {
    g.fillStyle = fill;
    g.fillText(text, 0, 0);
  }
  g.restore();
};

/** The paints under the number of each view that carries one: { side, top }. */
export const numberGrounds = (layout, groundsUnder) =>
  Object.fromEntries(["side", "top"].map((view) => [view, layout.filter((decal) => decal.kind === "number" && decal.view === view).flatMap(groundsUnder)]));

/**
 * The ink of the number over the paints of each view (RNF-09), { side, top } of { ink, rim }. The player's colour is kept
 * wherever it reads. Where it reads on one part of the car and vanishes on the other, that other takes the team's colour
 * that reads best; where it reads on none, it stays with a rim, and the studio warns (design.js warningsOf).
 */
export const numberInks = (brand, under) => {
  const wanted = colorOf(brand, brand.livery.numberColor);
  const worst = (hex, view) => (under[view]?.length ? Math.min(...under[view].map((ground) => contrast(hex, ground))) : Infinity);
  const reads = (hex, view) => worst(hex, view) >= CONFIG.numberContrast;
  return Object.fromEntries([["side", "top"], ["top", "side"]].map(([view, other]) => {
    if (reads(wanted, view)) return [view, { ink: wanted, rim: null }];
    if (under[other]?.length && reads(wanted, other)) {
      const best = [brand.colors.accent, brand.colors.secondary, brand.colors.primary].sort((a, b) => worst(b, view) - worst(a, view))[0];
      if (worst(best, view) > worst(wanted, view) * 1.5) return [view, { ink: best, rim: reads(best, view) ? null : inkFor(best) }];
    }
    return [view, { ink: wanted, rim: inkFor(wanted) }];
  }));
};

const numberIn = (g, W, H, brand, text, { ink, rim }) => {
  const style = brand.livery.number;
  const size = H * 1.18;
  const room = W * 0.84;
  if (style === "plate") {
    g.fillStyle = inkFor(ink);
    g.beginPath();
    g.ellipse(0, 0, W * 0.49, H * 0.49, 0, 0, Math.PI * 2);
    g.fill();
    digits(g, text, { size: size * 0.7, room: room * 0.76, fill: ink });
  } else if (style === "outline") {
    const edge = H * 0.055;
    if (rim) digits(g, text, { size: size * 0.94, room: room * 0.94, stroke: rim, width: edge * 2.2 });
    digits(g, text, { size: size * 0.94, room: room * 0.94, stroke: ink, width: edge });
  } else {
    const slant = style === "italic" ? -0.22 : 0;
    digits(g, text, { size, slant, room: slant ? room * 0.88 : room, fill: ink, stroke: rim, width: rim ? H * 0.07 : 0 });
    if (style === "stencil") {
      // The bridges that hold a real stencil together.
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "#000000";
      const each = text.length;
      for (let k = 0; k < each; k += 1) g.fillRect(((k + 0.5) / each - 0.5) * room * 0.92 - W * 0.016, -H / 2, W * 0.032, H);
      g.globalCompositeOperation = "source-over";
    }
  }
};

/** One car's number, twice on its canvas: above the flanks', below the nose's. `under` comes from numberGrounds. */
export const paintNumber = (sheet, brand, number, under = {}) => {
  const { canvas, g } = sheet;
  const [W, H] = [canvas.width, canvas.height / 2];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, 2 * H);
  if (number === null || number === undefined) return;
  const inks = numberInks(brand, under);
  ["side", "top"].forEach((view, k) => {
    g.setTransform(1, 0, 0, 1, W / 2, H * (k + 0.5));
    numberIn(g, W, H, brand, String(number), inks[view]);
  });
};

/** Everything at once: the three canvases of one car, for the texture builder and for tools. */
export const paintLivery = (brand, { year = 2024, number = null, size = 1024, name = "", short = "", field } = {}) => {
  const palette = paletteOf(brand);
  const layout = layoutDecals(brand, field, { name, short });
  const decals = canvas2d(size, size);
  const mask = canvas2d(size, size / 2);
  const plate = canvas2d(...NUMBER_PX);
  const grounds = groundProbe(brand, field.extent, palette);
  if (decals) paintDecals(decals, brand, layout, { palette, grounds, year, short, name });
  if (mask) paintMask(mask, brand, field.extent);
  if (plate) paintNumber(plate, brand, number, numberGrounds(layout, grounds));
  return { decals: decals?.canvas || null, mask: mask?.canvas || null, number: plate?.canvas || null, layout, palette };
};
