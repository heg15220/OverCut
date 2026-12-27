import React from "react";
import fs from "fs";
import { renderToStaticMarkup } from "react-dom/server";
import { catalog, normalizeBrand } from "../../../engine/ownTeam/brand";
import { SURFACE, TeamBadge } from "../../atoms";
import { contrast } from "./color";
import { drawLogo, loadLogoImage } from "./draw";
import { FONTS, cssFont, layoutLogo, logoAspect, roleOn, splitName, textBlock, textWidth } from "./layout";
import { FIELD, FONT, LAYOUT, SHAPE, SYMBOL, UPLOAD_ERROR } from "./logoTexts";
import { MIN_CONTRAST, PANEL, PRESETS, applyPreset, contrastIssues, groundOf, randomLogo } from "./presets";
import { FIELDS, SHAPES } from "./shapes";
import { SYMBOLS } from "./symbols";
import { TeamLogo } from "./TeamLogo";
import { LogoFileError, MAX_FILE_BYTES, MAX_SIDE, encodeSquare, readLogoFile, sniff } from "./upload";

// Webpack's require.context does not exist under jest; the real teams' pictures are not under test.
jest.mock("../../../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }) }));

const marks = catalog.logo;
const COLORS = { primary: "#f2b705", secondary: "#10294f", accent: "#f3f1e9" };
const PALETTES = [COLORS, { primary: "#d81f36", secondary: "#f4f4f4", accent: "#16181d" }, { primary: "#101010", secondary: "#141414", accent: "#1b1b1b" }, { primary: "#ffffff", secondary: "#fafafa", accent: "#f0f0f0" }];
const NAMES = { short: "OVC", name: "OverCut Racing" };
const brandWith = (logo, colors = COLORS) => normalizeBrand({ colors, logo });
const PNG = "data:image/png;base64,iVBORw0KGgo=";

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, A: 7, Z: 0 };
/** Checks a path is one an SVG and a Path2D read, and gives the points it goes through. */
const trace = (d) => {
  expect(d).toMatch(/^M/);
  const points = [];
  let [x, y] = [0, 0];
  const commands = d.match(/[A-Za-z][^A-Za-z]*/g);
  expect(commands.join("")).toBe(d);
  commands.forEach((command) => {
    const args = (command.slice(1).match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    const per = ARGS[command[0]];
    expect(per).toBeDefined();
    expect(args.every(Number.isFinite)).toBe(true);
    if (!per) return expect(args).toHaveLength(0);
    expect(args.length > 0 && args.length % per === 0).toBe(true);
    for (let k = 0; k < args.length; k += per) {
      if (command[0] === "H") x = args[k];
      else if (command[0] === "V") y = args[k];
      else [x, y] = [args[k + per - 2], args[k + per - 1]];
      points.push([x, y]);
    }
    return undefined;
  });
  expect((d.match(/M/g) || []).length).toBe((d.match(/Z/g) || []).length);
  return points;
};

describe("logo drawings (RF-CAR-06)", () => {
  it("has a drawing and a name for everything in the catalogue, and nothing else", () => {
    expect(Object.keys(SHAPES).sort()).toEqual([...marks.shapes].sort());
    expect(Object.keys(FIELDS).sort()).toEqual([...marks.fields].sort());
    expect([...Object.keys(SYMBOLS), "none", "monogram"].sort()).toEqual([...marks.symbols].sort());
    [[SHAPE, marks.shapes], [FIELD, marks.fields], [SYMBOL, marks.symbols], [LAYOUT, marks.layouts], [FONT, marks.fonts]].forEach(([names, ids]) => ids.forEach((id) => expect(names[id]()).toBeTruthy()));
    marks.fonts.forEach((font) => expect(FONTS[font].advance).toHaveLength(41));
  });
  it("draws every shape and symbol as closed paths inside its box, tall or wide enough to be seen", () => {
    const boxed = (d, slack) => {
      const all = trace(d);
      all.flat().forEach((value) => { expect(value).toBeGreaterThanOrEqual(-slack); expect(value).toBeLessThanOrEqual(100 + slack); });
      const span = (k) => Math.max(...all.map((point) => point[k])) - Math.min(...all.map((point) => point[k]));
      return Math.max(span(0), span(1));
    };
    marks.shapes.filter((id) => id !== "none").forEach((id) => {
      expect(boxed(SHAPES[id].d, 0)).toBeGreaterThan(85);
      expect(SHAPES[id].cy + SHAPES[id].r).toBeLessThan(100);
    });
    Object.entries(SYMBOLS).forEach(([, symbol]) => {
      expect(boxed(symbol.d, 4)).toBeGreaterThan(75);
      boxed(symbol.body, 4);
      if (symbol.shade) boxed(symbol.shade, 4);
    });
  });
  it("lays out every shape, field and symbol together with valid orders", () => {
    marks.shapes.forEach((shape) => marks.fields.forEach((field) => marks.symbols.forEach((symbol) => {
      const laid = layoutLogo(brandWith({ shape, field, symbol, layout: "symbol" }), NAMES);
      expect([laid.width, laid.height]).toEqual([100, 100]);
      expect(laid.nodes.length).toBeGreaterThan(0);
      laid.nodes.forEach((node) => {
        expect(node.fill || node.stroke).toMatch(/^#[0-9a-f]{6}$/);
        expect(node.m.every(Number.isFinite)).toBe(true);
      });
      laid.nodes.filter((node) => node.type === "path").forEach((node) => expect(node.d).toMatch(/^M[\d\sMLHVCAZ.,-]+Z$/));
      expect(Boolean(laid.clip)).toBe(shape !== "none");
      expect(laid.nodes.some((node) => node.clip) && !laid.clip).toBe(false);
    })));
  });
});

describe("logo layout", () => {
  it("keeps every written layout finite and its lines the same width, whatever the name", () => {
    ["OverCut Racing", "A", "Écurie Île-de-France", "Scuderia Monte Carlo", "ЖЖ 漢字", "WWWWWWWWWWWWWWWWWWWWWWWWWWWW", "F1"].forEach((name) => marks.fonts.forEach((font) => marks.layouts.forEach((layout) => {
      const laid = layoutLogo(brandWith({ font, layout }), { short: "X", name });
      expect(laid.width).toBeGreaterThan(0);
      expect(laid.width).toBeLessThan(400);
      expect(laid.height).toBeGreaterThan(5);
      const block = textBlock(name.toUpperCase(), font, 150, 27);
      block.orders.forEach((order) => expect(order.width + order.m[4]).toBeLessThanOrEqual(150.01));
    })));
  });
  it("breaks a name where it reads best", () => {
    expect(splitName("OVERCUT RACING")).toEqual(["OVERCUT", "RACING"]);
    expect(splitName("MONTE CARLO GRAND PRIX TEAM")).toEqual(["MONTE CARLO", "GRAND PRIX TEAM"]);
    expect(splitName("SCUDERIA MONTE CARLO")).toEqual(["SCUDERIA", "MONTE CARLO"]);
    expect(splitName("BOREAL")).toEqual(["BOREAL"]);
    expect(textWidth("É", "archivo")).toBe(textWidth("E", "archivo"));
  });
  it("gives a logo that is only a name its letters in the tables, and a badge a mark", () => {
    const laid = layoutLogo(brandWith({ shape: "none", symbol: "none", layout: "wordmark" }), { ...NAMES, layout: "symbol", compact: true });
    expect(laid.nodes.map((node) => node.text)).toEqual(["OVC"]);
    expect(logoAspect(brandWith({ layout: "inline" }), NAMES)).toBeGreaterThan(2);
    expect(logoAspect(brandWith({ layout: "symbol" }), NAMES)).toBe(1);
  });
  it("writes the name in another team colour when its own would vanish on the paint", () => {
    const brand = brandWith({ layout: "stacked", colors: { text: "primary" } });
    const ink = (on) => layoutLogo(brand, { ...NAMES, on }).nodes.find((node) => node.text === "OVERCUT").fill;
    expect(ink(null)).toBe(COLORS.primary);
    expect(ink("#f0b000")).toBe(COLORS.secondary);
    expect(roleOn(brand, COLORS.secondary)).toBe(COLORS.accent);
  });
  it("drops facets and hairlines at tiny sizes and keeps the border visible (RNF-09)", () => {
    const brand = brandWith({ symbol: "wolf", border: 0.02, layout: "symbol" });
    const [full, tiny] = [layoutLogo(brand, NAMES), layoutLogo(brand, { ...NAMES, compact: true })];
    expect(tiny.nodes.length).toBeLessThan(full.nodes.length);
    expect(tiny.nodes[tiny.nodes.length - 1].lineWidth).toBeCloseTo(14);
  });
});

describe("SVG and canvas parity", () => {
  const spyContext = (calls) => {
    const context = { measureText: (text) => ({ width: text.length * 10 }) };
    ["save", "restore", "translate", "scale", "clip", "transform", "drawImage"].forEach((name) => { context[name] = (...args) => calls.push([name, ...args]); });
    context.fill = (path) => calls.push(["fill", path.d, context.fillStyle]);
    context.stroke = (path) => calls.push(["stroke", path.d, context.strokeStyle, context.lineWidth]);
    context.fillText = (text, x) => calls.push(["fillText", text, context.fillStyle, x]);
    context.strokeText = (text) => calls.push(["strokeText", text, context.strokeStyle]);
    return context;
  };
  beforeAll(() => {
    global.Path2D = class { constructor(d) { this.d = d; } addPath(path) { this.d = path.d; } };
    global.DOMMatrix = class { constructor(m) { this.m = m; } };
  });
  afterAll(() => { delete global.Path2D; delete global.DOMMatrix; });

  it("paints the same drawings, colours and letters in the same order", () => {
    const rounded = (m) => m.map((value) => Math.round(value * 1000) / 1000).join(" ");
    PRESETS.forEach((preset) => {
      const base = brandWith({});
      const brand = normalizeBrand({ ...base, logo: applyPreset(base, preset) });
      const calls = [];
      const covered = drawLogo(spyContext(calls), brand, { x: 100, y: 50, size: 80, ...NAMES });
      const holder = document.createElement("div");
      holder.innerHTML = renderToStaticMarkup(<TeamLogo brand={brand} {...NAMES} size={80} />);
      const svg = holder.querySelector("svg");
      const drawn = [...svg.querySelectorAll("g > path, g > text")];
      const seen = drawn.flatMap((node) => {
        const [fill, stroke] = [node.getAttribute("fill"), node.getAttribute("stroke")];
        if (node.tagName === "text") return [stroke && ["strokeText", node.textContent, stroke], ["fillText", node.textContent, fill]].filter(Boolean);
        return [fill !== "none" && ["fill", node.getAttribute("d"), fill], stroke && ["stroke", node.getAttribute("d"), stroke, Number(node.getAttribute("stroke-width"))]].filter(Boolean);
      });
      // An opened line goes letter by letter on the canvas: join its letters back.
      const painted = [];
      calls.filter(([name]) => /^(fill|stroke)/.test(name)).forEach((call) => {
        const before = painted[painted.length - 1];
        if (call[0] === "fillText" && call[3] > 0 && before?.[0] === "fillText") before[1] += call[1];
        else painted.push(/Text/.test(call[0]) ? call.slice(0, 3) : call);
      });
      expect(painted).toEqual(seen);
      expect(calls.filter(([name]) => name === "transform").map(([, ...m]) => `matrix(${rounded(m)})`)).toEqual(drawn.map((node) => node.getAttribute("transform")));
      expect(calls.filter(([name]) => name === "clip")).toHaveLength(svg.querySelectorAll("g[clip-path]").length);
      const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
      expect(covered.width / covered.height).toBeCloseTo(w / h);
      expect(Math.max(covered.width, covered.height)).toBeCloseTo(80);
    });
  });
  it("draws the uploaded picture in place of the symbol, whole and inside the badge", async () => {
    const calls = [];
    const brand = brandWith({ image: PNG, layout: "symbol", symbol: "wolf" });
    drawLogo(spyContext(calls), brand, { size: 100, image: { width: 200, height: 100 } });
    const [, , x, y, w, h] = calls.find(([name]) => name === "drawImage");
    expect(w / h).toBeCloseTo(2);
    expect(x + w / 2).toBeCloseTo(50);
    expect(y + h / 2).toBeCloseTo(SHAPES.shield.cy);
    expect(renderToStaticMarkup(<TeamLogo brand={brand} />)).toContain(`href="${PNG}"`);
    await expect(loadLogoImage(brandWith({}))).resolves.toBeNull();
  });
  it("uses a font shorthand the canvas understands", () => {
    expect(cssFont("archivo", 40)).toMatch(/^800 expanded 40px "Archivo"/);
    expect(cssFont("condensed", 40)).toMatch(/^400 40px "OC Anton"/);
  });
});

describe("TeamLogo and TeamBadge (RNF-06, RNF-09)", () => {
  it("names itself only when asked, and two on a page do not share a clip", () => {
    const view = renderToStaticMarkup(<div><TeamLogo brand={brandWith({})} short="OVC" title="Escudo" /><TeamLogo brand={brandWith({ shape: "circle" })} short="OVC" /></div>);
    expect(view).toContain('role="img"');
    expect(view).toContain('aria-hidden="true"');
    const ids = [...view.matchAll(/<clipPath id="([^"]+)"/g)].map((found) => found[1]);
    expect(new Set(ids).size).toBe(2);
    ids.forEach((id) => { expect(id).toMatch(/^[\w-]+$/); expect(view).toContain(`url(#${id})`); });
  });
  it("shows the badge of a built team and leaves the rest as they were", () => {
    const view = renderToStaticMarkup(<TeamBadge team={{ name: "OverCut", short: "OVC", color: "#f2b705", color2: "#10294f", custom: true, brand: brandWith({ layout: "stacked" }) }} size={20} />);
    expect(view).toMatch(/^<svg/);
    expect(view).not.toContain("OVERCUT");
    const letters = (team) => renderToStaticMarkup(<TeamBadge team={team} size={20} />);
    expect(letters({ name: "Old save", short: "OLD", color: "#f2b705", custom: true })).toContain("mn-badge--letters");
    expect(letters({ name: "Nobody 1978", short: "NOB", color: "#f2b705" })).toContain("mn-badge--letters");
  });
  it("shares its dark panel with the design system", () => expect(PANEL).toBe(SURFACE));
});

describe("presets, dice and contrast (RNF-09)", () => {
  const readableSymbol = (brand) => {
    const { logo } = brand;
    if (logo.symbol === "none" || logo.layout === "wordmark") return;
    const color = brand.colors[logo.colors.symbol] || logo.colors.symbol;
    expect(contrast(color, groundOf(brand, logo))).toBeGreaterThanOrEqual(MIN_CONTRAST);
  };
  it("offers at least twelve different ideas that survive the catalogue and read in any palette", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(PRESETS.map((preset) => `${preset.logo.shape} ${preset.logo.symbol}`)).size).toBe(PRESETS.length);
    PALETTES.forEach((colors) => PRESETS.forEach((preset) => {
      const base = brandWith({ text: "Mío" }, colors);
      const wanted = applyPreset(base, preset);
      const brand = normalizeBrand({ ...base, logo: wanted });
      expect(brand.logo).toEqual({ ...wanted, image: null });
      expect(brand.logo.text).toBe("Mío");
      expect(contrastIssues(brand).filter((issue) => issue.id !== "field")).toEqual([]);
      readableSymbol(brand);
    }));
  });
  it("only rolls logos that can be read, from the catalogue", () => {
    let seed = 11;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    PALETTES.forEach((colors) => {
      for (let k = 0; k < 120; k += 1) {
        const base = brandWith({}, colors);
        const rolled = randomLogo(base, random);
        const brand = normalizeBrand({ ...base, logo: rolled });
        expect(brand.logo).toEqual(rolled);
        readableSymbol(brand);
      }
    });
  });
  it("says what is hard to see and offers a fix that works", () => {
    const brand = brandWith({ colors: { field: "primary", symbol: "accent", field2: "primary", text: "secondary" } });
    const issues = contrastIssues(brand);
    expect(issues.map((issue) => issue.id)).toEqual(["symbol", "field", "text"]);
    const colors = issues.reduce((all, issue) => ({ ...all, ...issue.fix }), brand.logo.colors);
    expect(contrastIssues(normalizeBrand({ ...brand, logo: { ...brand.logo, colors } }))).toEqual([]);
  });
});

describe("the player's picture (RF-CAR-06, RNF-06)", () => {
  const bytes = (...list) => new Uint8Array(list);
  const text = (value) => new Uint8Array([...value].map((letter) => letter.charCodeAt(0)));
  const canvasGiving = (url) => jest.spyOn(document, "createElement").mockImplementation(() => {
    const canvas = { getContext: () => ({ drawImage: (...args) => { canvas.drawn = args; } }), toDataURL: (type, quality) => url(canvas, quality) };
    made.push(canvas);
    return canvas;
  });
  let made = [];
  afterEach(() => { jest.restoreAllMocks(); made = []; });

  it("tells a picture by its bytes, not by its name", () => {
    expect(sniff(bytes(0x89, 0x50, 0x4e, 0x47, 13))).toBe("png");
    expect(sniff(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniff(text("RIFF0000WEBPVP8 "))).toBe("webp");
    expect(sniff(text('<?xml version="1.0"?><svg/>'))).toBe("svg");
    expect(sniff(text("GIF89a"))).toBeNull();
  });
  it("refuses an SVG under any disguise, other files and huge ones, each with its own words", async () => {
    const code = (file) => readLogoFile(file).then(() => null, (error) => { expect(error).toBeInstanceOf(LogoFileError); return error.code; });
    expect(await code(new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))).toBe("svg");
    expect(await code(new File(["  <svg onload='x()'/>"], "a.png", { type: "image/png" }))).toBe("svg");
    expect(await code(new File(["hello"], "a.png", { type: "image/png" }))).toBe("type");
    expect(await code({ name: "a.png", type: "image/png", size: MAX_FILE_BYTES + 1 })).toBe("heavy");
    ["type", "svg", "heavy", "small", "decode", "size"].forEach((id) => expect(UPLOAD_ERROR[id]()).toBeTruthy());
  });
  it("fits the whole picture in a square of 256 px at most", () => {
    canvasGiving(() => "data:image/webp;base64,AAAA");
    const url = encodeSquare({ width: 1024, height: 512 });
    expect(made[0].width).toBe(MAX_SIDE);
    expect(made[0].drawn.slice(1)).toEqual([0, 64, 256, 128]);
    expect(normalizeBrand({ logo: { image: url } }).logo.image).toBe(url);
  });
  it("lowers quality, then size, until it fits the save, and gives up with a reason", () => {
    const limit = catalog.limits.image;
    canvasGiving((canvas, quality) => `data:image/webp;base64,${"A".repeat(Math.round(canvas.width * canvas.width * quality * 2.4))}`);
    const url = encodeSquare({ width: 900, height: 900 });
    expect(url.length).toBeLessThanOrEqual(limit);
    expect(made[made.length - 1].width).toBeLessThan(MAX_SIDE);
    expect(() => encodeSquare({ width: 900, height: 900 }, 100)).toThrow("size");
    expect(() => encodeSquare({ width: 8, height: 8 })).toThrow("small");
    expect(() => encodeSquare({ width: 20000, height: 10 })).toThrow("heavy");
  });
  it("sends nothing anywhere", () => {
    ["upload.js", "draw.js", "LogoEditor.js"].forEach((file) => expect(fs.readFileSync(`${__dirname}/${file}`, "utf8")).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|axios|https?:\/\//));
  });
});
