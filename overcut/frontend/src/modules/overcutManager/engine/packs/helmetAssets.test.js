/**
 * Helmet shells, livery defaults and the generated helmet manifest
 * (RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07, SRS §6, SRS §3.3 / §7.3).
 *
 *   - data/helmet-shells.json, data/helmet-livery.json and data/manager-helmets.json
 *     pass their schemas (Ajv, strict).
 *   - Shell eras cover 1980-2026 without gaps or overlaps, and the era features sit in
 *     their real years: HANS posts from 2003, the Zylon visor strip 2011-2018, the
 *     FIA 8860-2018 aperture (top edge ~10 mm lower) from 2019 (sources in the JSON).
 *   - Every flag a design uses, and every driver nationality of the season packs, has a
 *     simplified flag in helmet-livery.json.
 *   - The manifest only holds designs of data/helmets/designs-*.json, every variant
 *     lies inside its design years and its shell era (nothing out of era), and every
 *     helmet GLB stays under the per-file budget (RNF-03).
 */

import fs from "fs";
import path from "path";
import Ajv from "ajv";
import shells from "../../data/helmet-shells.json";
import livery from "../../data/helmet-livery.json";
import shellsSchema from "./schema/helmet-shells.schema.json";
import liverySchema from "./schema/helmet-livery.schema.json";
import manifestSchema from "./schema/manager-helmets.schema.json";

const DATA = path.join(__dirname, "../../data");
const MANIFEST = path.join(DATA, "manager-helmets.json");
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : null;

const errorsOf = (schema, data) => {
  const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
  return validate(data) ? [] : validate.errors.map((e) => `${e.instancePath || "/"} ${e.message}`);
};

const designFiles = fs
  .readdirSync(path.join(DATA, "helmets"))
  .filter((name) => /^designs-\d{4}-\d{4}\.json$/.test(name))
  .map((name) => ({ name, data: JSON.parse(fs.readFileSync(path.join(DATA, "helmets", name), "utf8")) }));

describe("helmet shells (helmet-shells.json)", () => {
  it("passes its schema", () => {
    expect(errorsOf(shellsSchema, shells)).toEqual([]);
  });

  it("covers 1980-2026 with contiguous, non-overlapping eras", () => {
    const sorted = [...shells.shells].sort((a, b) => a.from - b.from);
    expect(sorted[0].from).toBe(1980);
    expect(sorted[sorted.length - 1].to).toBe(2026);
    sorted.forEach((shell, i) => {
      expect(shell.from).toBeLessThanOrEqual(shell.to);
      expect(shell.id).toBe(String(shell.from));
      if (i > 0) expect(shell.from).toBe(sorted[i - 1].to + 1);
    });
  });

  it("puts each safety feature in its real years", () => {
    shells.shells.forEach((shell) => {
      expect(Boolean(shell.hansPosts)).toBe(shell.from >= 2003);
      expect(shell.visor.zylonStrip).toBe(shell.from >= 2011 && shell.to <= 2018);
      expect(shell.sources.every((s) => s.url.startsWith("https://"))).toBe(true);
    });
    const byId = Object.fromEntries(shells.shells.map((s) => [s.id, s]));
    // FIA 8860-2018: top of the aperture 10 mm lower, ~4 degrees at ~0.15 m from the head centre.
    const lowered = byId["2019"].aperture.topDeg - byId["2011"].aperture.topDeg;
    expect(lowered * (Math.PI / 180) * 0.15).toBeGreaterThan(0.008);
    expect(lowered * (Math.PI / 180) * 0.15).toBeLessThan(0.013);
  });

  it("has a driver body per shell, with HANS only where the shell has posts", () => {
    const ids = shells.shells.map((s) => s.id).sort();
    expect(shells.driver.eras.map((e) => e.shell).sort()).toEqual(ids);
    shells.driver.eras.forEach((era) => {
      const shell = shells.shells.find((s) => s.id === era.shell);
      expect(era.hans).toBe(Boolean(shell.hansPosts));
    });
  });
});

describe("livery defaults (helmet-livery.json)", () => {
  it("passes its schema", () => {
    expect(errorsOf(liverySchema, livery)).toEqual([]);
  });

  it("has a simplified flag for every flag layer and every driver nationality", () => {
    const missing = new Set();
    designFiles.forEach(({ data }) => data.drivers.forEach((driver) => driver.designs.forEach((design) => design.layers
      .filter((layer) => layer.type === "flag")
      .forEach((layer) => { if (!livery.flags[layer.params.country]) missing.add(layer.params.country); }))));
    fs.readdirSync(path.join(DATA, "seasons")).filter((name) => /^\d{4}\.json$/.test(name)).forEach((name) => {
      const pack = JSON.parse(fs.readFileSync(path.join(DATA, "seasons", name), "utf8"));
      pack.drivers.forEach((driver) => {
        const code = (driver.nationality || "").toUpperCase();
        if (code && !livery.flags[code]) missing.add(code);
      });
    });
    expect([...missing]).toEqual([]);
  });
});

(manifest ? describe : describe.skip)("helmet manifest (manager-helmets.json)", () => {
  it("passes its schema", () => {
    expect(errorsOf(manifestSchema, manifest)).toEqual([]);
  });

  it("has every shell era with a driver body and its head socket", () => {
    shells.shells.forEach((shell) => {
      const entry = manifest.shells.find((s) => s.id === shell.id);
      expect(entry).toBeDefined();
      expect([entry.from, entry.to]).toEqual([shell.from, shell.to]);
      expect(entry.features.hans).toBe(Boolean(shell.hansPosts));
      expect(entry.features.zylon).toBe(shell.visor.zylonStrip);
      const body = manifest.bodies.find((b) => b.shell === shell.id);
      expect(body).toBeDefined();
      expect([body.from, body.to]).toEqual([shell.from, shell.to]);
      expect(body.lods.map((lod) => lod.level)).toEqual(shells.driver.lods.map((lod) => lod.name));
    });
  });

  it("lists designs of the design files, each helmet inside its design years and its shell era", () => {
    const designs = new Map();
    designFiles.forEach(({ name, data }) => data.drivers.forEach((driver) => driver.designs.forEach((design) => {
      designs.set(`${name}|${design.id}`, { driver, design });
    })));
    manifest.designs.forEach((entry) => {
      const found = designs.get(`${entry.designFile}|${entry.designId}`);
      expect(found).toBeDefined();
      expect(entry.driverId).toBe(found.driver.driverId);
      expect([entry.from, entry.to]).toEqual([found.design.from, found.design.to]);
      const own = manifest.helmets.filter((helmet) => helmet.designId === entry.designId);
      expect(own.map((helmet) => helmet.shell)).toEqual(entry.shells);
      // Every year of the design has exactly one helmet GLB, in the shell of that year.
      expect(own.reduce((n, helmet) => n + helmet.to - helmet.from + 1, 0)).toBe(entry.to - entry.from + 1);
    });
    manifest.helmets.forEach((helmet) => {
      const shell = manifest.shells.find((s) => s.id === helmet.shell);
      const design = manifest.designs.find((d) => d.designId === helmet.designId);
      expect(helmet.from).toBeGreaterThanOrEqual(Math.max(design.from, shell.from));
      expect(helmet.to).toBeLessThanOrEqual(Math.min(design.to, shell.to));
      expect(helmet.lods.map((lod) => lod.level)).toEqual(shells.geometry.lods.map((lod) => lod.name));
      helmet.lods.forEach((lod) => expect(lod.bytes).toBeLessThanOrEqual(manifest.budgetBytes));
    });
  });
});
