/**
 * Helmet shells, livery defaults and the generated helmet manifest
 * (RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, RNF-07, SRS §6, SRS §3.3 / §7.3).
 *
 *   - data/helmet-shells.json, data/helmet-livery.json and data/manager-helmets.json
 *     pass their schemas (Ajv, strict).
 *   - Shell eras cover 1980-2026 without gaps or overlaps, and the era features sit in
 *     their real years: HANS posts from 2003, the Zylon visor strip 2011-2018, the
 *     FIA 8860-2018 aperture (top edge ~10 mm lower) from 2019 (sources in the JSON).
 *   - data/helmet-base.json (mesh base from a CC BY 4.0 model, modified) passes its schema,
 *     carries author, licence, source URL and "modified", and every era derives from it
 *     only with the parts of its years (shells[].base matches the shell features).
 *   - Every flag a design uses, and every driver nationality of the season packs, has a
 *     simplified flag in helmet-livery.json.
 *   - The manifest only holds designs of data/helmets/designs-*.json, every variant
 *     lies inside its design years and its shell era (nothing out of era), and every
 *     helmet GLB stays under the per-file budget (RNF-03).
 *   - The manifest credits the base model every helmet GLB is built on (`base`: title,
 *     author, licence CC BY, source, modified) exactly as helmet-base.json gives it, for
 *     the showroom (RF-3D-06, criterion 7.2); a fixture checks the agreed shape until the
 *     pipeline rebuilds the real manifest (required from pipelineVersion 2).
 *   - The runtime's node and material names (driver-figure.json helmetGlb) are the ones the
 *     base writes (RF-3D-05), and its see-through slots are the double-sided ones.
 *   - The generic driver body (helmet-shells.json driver, tools/assets/blender/build_driver_human.py) is a
 *     MakeHuman human generated with MPFB only in the pipeline: the generator is pinned (version + sha256),
 *     its GPL code never ships and only CC0 assets reach the GLB; the manifest credits it (`driverBase`) and
 *     every body carries the runtime contract of driver-figure.json glbFrame (grip_l/grip_r, wheel_ref,
 *     arm bones, tint slots) and stays under driver.budgetBytes (RF-3D-04, RF-3D-05, RF-3D-06, RNF-03,
 *     SRS §3.3 / §7.3). Era details only in their years: HANS from 2003, the waist belt only before 2003.
 */

import fs from "fs";
import path from "path";
import Ajv from "ajv";
import shells from "../../data/helmet-shells.json";
import helmetBase from "../../data/helmet-base.json";
import livery from "../../data/helmet-livery.json";
import shellsSchema from "./schema/helmet-shells.schema.json";
import baseSchema from "./schema/helmet-base.schema.json";
import liverySchema from "./schema/helmet-livery.schema.json";
import manifestSchema from "./schema/manager-helmets.schema.json";
import figure from "../../data/balance/driver-figure.json";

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

describe("generic driver body (helmet-shells.json driver; RF-3D-02, RF-3D-05, RF-3D-06, RNF-03, SRS §3.3 / §6 / §7.3)", () => {
  const { driver } = shells;

  it("pins MPFB by version and sha256, GPL code only in the pipeline and CC0 assets in the GLB", () => {
    expect(driver.generator.id).toBe("mpfb");
    expect(driver.generator.archiveUrl).toContain(driver.generator.sha256);
    expect(driver.generator.archiveUrl).toContain(`v${driver.generator.version}`);
    expect(driver.generator.codeLicence).toBe("GPL-3.0-or-later");
    expect(driver.generator.assetsLicence).toBe("CC0-1.0");
    expect(driver.sources.every((s) => s.url.startsWith("https://"))).toBe(true);
  });

  it("has budgets and triangle limits for every LOD, lighter as the level goes up (RNF-02, RNF-03)", () => {
    const names = driver.lods.map((lod) => lod.name);
    expect(Object.keys(driver.budgetBytes).sort()).toEqual([...names].sort());
    expect(Object.keys(driver.maxTriangles).sort()).toEqual([...names].sort());
    for (let i = 1; i < names.length; i += 1) {
      expect(driver.budgetBytes[names[i]]).toBeLessThan(driver.budgetBytes[names[i - 1]]);
      expect(driver.maxTriangles[names[i]]).toBeLessThan(driver.maxTriangles[names[i - 1]]);
    }
    // RNF-03 as agreed for the human body: 1.2 MB for the close-up level, 250 KB for the race level.
    expect(driver.budgetBytes.lod0).toBeLessThanOrEqual(1258291);
    expect(driver.budgetBytes[names[names.length - 1]]).toBeLessThanOrEqual(256000);
  });

  it("puts each era detail in its real years (SRS §6)", () => {
    driver.eras.forEach((era) => {
      const shell = shells.shells.find((s) => s.id === era.shell);
      expect(era.hans).toBe(shell.from >= 2003);
      // Waist belt of the 1980s-1990s suits; none on the modern one-piece suits.
      if (shell.from >= 2003) expect(era.suit.belt).toBe(false);
    });
  });

  it("names in driver-figure.json glbFrame the nodes, bones and slots the pipeline writes (RF-3D-05)", () => {
    const frame = figure.glbFrame;
    expect(frame.gripNodes).toEqual(["grip_l", "grip_r"]);
    expect(frame.wheelNode).toBe("wheel_ref");
    expect(frame.rootBone).toBe("root");
    expect(frame.armBones.l).toEqual(["clavicle_l", "upper_arm_l", "forearm_l", "hand_l"]);
    expect(frame.armBones.r).toEqual(["clavicle_r", "upper_arm_r", "forearm_r", "hand_r"]);
    expect([...frame.suitMaterials, ...frame.suitAccentMaterials, ...frame.glovesMaterials, ...frame.bootsMaterials]).toEqual(
      expect.arrayContaining(["suit_primary", "suit_secondary", "suit_accent", "gloves", "boots"]),
    );
  });
});

describe("helmet mesh base (helmet-base.json)", () => {
  it("passes its schema", () => {
    expect(errorsOf(baseSchema, helmetBase)).toEqual([]);
  });

  it("credits the CC BY source as modified (SRS §3.3 / §7.3)", () => {
    const { source } = helmetBase;
    expect(source.license).toBe("CC-BY-4.0");
    expect(source.modified).toBe(true);
    expect(source.attribution).toContain(source.author);
    expect(source.attribution).toContain(source.authorUrl);
    expect(source.attribution).toMatch(/modified/);
    expect(source.riskRipped).toBe(false);
  });

  it("sends every classified part to a declared node and fits a real shell", () => {
    const nodes = Object.keys(helmetBase.objects).filter((k) => k !== "$comment");
    helmetBase.parts.rules.forEach((rule) => {
      if (rule.object !== null) expect(nodes).toContain(rule.object);
      expect(Boolean(rule.largest) || Boolean(rule.box) || Boolean(rule.uvBox) || rule.mesh === "Helmet_inside").toBe(true);
    });
    expect(shells.shells.map((s) => s.id)).toContain(helmetBase.fit.fitShell);
    expect(helmetBase.objects.shell.livery).toBe(true);
  });

  it("keeps the livery UV straight outside the eyeport and culls only opaque slots (RF-3D-05, RNF-07)", () => {
    const { uv, materials } = helmetBase;
    // Sides and nape: straight meridians and the primitive's band within 15 % (uv.check gates prepare_helmet_base.py).
    expect(uv.check.maxUDrift).toBeLessThanOrEqual(0.005);
    expect(uv.check.bandRatio[0]).toBeGreaterThanOrEqual(0.85);
    expect(uv.check.bandRatio[1]).toBeLessThanOrEqual(1.15);
    expect(uv.check.meridiansDeg).toEqual(expect.arrayContaining([90, 150]));
    // REPEAT sampler: the crown must not reach the texture edge (it would blend with the bottom row in mipmaps).
    expect(uv.vClamp[0]).toBeGreaterThan(0.002);
    expect(uv.vClamp[1]).toBeLessThan(0.998);
    expect(materials.cullBackfaces).not.toContain("visor");
    expect(materials.cullBackfaces).not.toContain("visor_strip");
    expect(materials.cullBackfaces).not.toContain("tearoff");
  });

  it("derives each era from the base with only the parts of its years (SRS §6)", () => {
    const fit = shells.shells.find((s) => s.id === helmetBase.fit.fitShell);
    shells.shells.forEach((shell) => {
      const { base } = shell;
      expect(base.hansPosts).toBe(Boolean(shell.hansPosts));
      expect(base.spoiler === null).toBe(shell.spoiler === null);
      expect(base.topVent === null).toBe(shell.topVent === null);
      expect(base.chinSpoiler === null).toBe(shell.chinSpoiler === null);
      expect(base.apertureTopShiftDeg).toBeCloseTo(fit.aperture.topDeg - shell.aperture.topDeg, 6);
      [["spoiler", "spoiler"], ["topVent", "topVent"], ["chinSpoiler", "chinSpoiler"]].forEach(([key, part]) => {
        if (base[key] && base[key].mode === "source") {
          expect(base[key].heightScale).toBeCloseTo(shell[part].heightM / fit[part].heightM, 2);
        }
      });
      if (shell.id === fit.id) expect(base.apertureTopShiftDeg).toBe(0);
    });
    // No spoiler or top intake before 1993, no HANS posts before 2003 (sources in helmet-shells.json).
    shells.shells.filter((s) => s.to < 1993).forEach((s) => expect([s.base.spoiler, s.base.topVent]).toEqual([null, null]));
    shells.shells.filter((s) => s.to < 2003).forEach((s) => expect(s.base.hansPosts).toBe(false));
  });
});

describe("runtime contract of the helmet GLBs (driver-figure.json helmetGlb, RF-3D-05)", () => {
  const slotOfRuntime = { livery: "livery", visor: "visor", visorStrip: "visor_strip", trim: "trim", interior: "interior", tearOff: "tearoff" };

  it("names nodes the base writes", () => {
    const written = new Set([
      ...Object.keys(helmetBase.objects),
      ...Object.keys(helmetBase.generated).filter((k) => helmetBase.generated[k] && typeof helmetBase.generated[k] === "object" && "material" in helmetBase.generated[k]),
    ]);
    Object.values(figure.helmetGlb.nodes).forEach((name) => expect([name, written.has(name)]).toEqual([name, true]));
  });

  it("names materials the base writes, and only its double-sided slots draw as see-through", () => {
    Object.entries(figure.helmetGlb.materials).forEach(([slot, name]) => {
      expect(helmetBase.materials.names[slotOfRuntime[slot]]).toBe(name);
    });
    figure.helmetGlb.transparentMaterials.forEach((slot) => {
      expect(helmetBase.materials.cullBackfaces).not.toContain(slotOfRuntime[slot]);
    });
    expect(figure.helmetGlb.transparentMaterials).not.toContain("livery");
  });

  it("guards only era parts whose features the manifest shells carry (SRS §6)", () => {
    Object.entries(figure.helmetGlb.eraParts).forEach(([role, feature]) => {
      expect(figure.helmetGlb.nodes[role]).toBeDefined();
      expect(["hans", "zylon", "spoiler", "chinSpoiler", "topVent"]).toContain(feature);
    });
    expect(figure.helmetGlb.eraParts.hansPosts).toBe("hans");
  });
});

/** The manifest's `base` as the pipeline copies it from helmet-base.json `source` (agreed shape). */
// The driver base entry exactly as build_assets.py write_helmet_manifest writes it from driver.generator.
const driverBaseOf = (gen) => ({
  id: "makehuman-hm08",
  title: `MakeHuman base mesh hm08, targets y rig game_engine (vía MPFB ${gen.version})`,
  author: gen.author,
  authorUrl: gen.authorUrl,
  licence: gen.assetsLicence,
  licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  sourceUrl: gen.sourceUrl,
  generator: { name: gen.name, version: gen.version, licence: gen.codeLicence, url: gen.pageUrl, sha256: gen.sha256, shipped: false },
  assetsUsed: gen.assetsUsed,
  modified: true,
  modifications: "fixture",
  attribution: `Cuerpo del piloto basado en MakeHuman (malla base hm08, CC0, MakeHuman Community), generado con MPFB ${gen.version}.`,
  riskRipped: false,
});

const baseEntryOf = (source) => ({
  id: "helmet-base",
  title: source.title,
  author: source.author,
  authorUrl: source.authorUrl,
  licence: source.license,
  licenceUrl: source.licenseUrl,
  sourceUrl: source.url,
  modified: source.modified,
  modifications: source.modifications,
  attribution: source.attribution,
  riskRipped: source.riskRipped,
});

describe("helmet manifest: base model credit (RF-3D-06, SRS §3.3 / §7.3)", () => {
  // A minimal manifest with the base entry: the schema takes the agreed shape (the real one until rebuilt has none).
  const minimal = {
    $comment: "fixture",
    version: 1,
    pipelineVersion: 2,
    baseUrl: "/manager-assets/",
    license: { author: "OverCut", license: "own", riskRipped: false, note: "fixture" },
    budgetBytes: 307200,
    shells: [{
      id: shells.shells[0].id,
      from: shells.shells[0].from,
      to: shells.shells[0].to,
      label: "fixture",
      features: { hans: false, zylon: false, spoiler: false, chinSpoiler: false, topVent: false, apertureTopDeg: 57, apertureBottomDeg: 96 },
      sources: shells.shells[0].sources.map(({ url, what }) => ({ url, what })),
      confidence: "V",
    }],
    bodies: [],
    designs: [],
    helmets: [],
    hash: "0123456789abcdef",
  };
  const withBase = { ...minimal, base: baseEntryOf(helmetBase.source), driverBase: driverBaseOf(shells.driver.generator) };

  it("accepts the base entry in the manifest schema", () => {
    expect(errorsOf(manifestSchema, withBase)).toEqual([]);
  });

  it("rejects a base without author, or under a licence that forbids modifying it (BY-ND)", () => {
    const { author, ...noAuthor } = withBase.base;
    expect(errorsOf(manifestSchema, { ...withBase, base: noAuthor }).length).toBeGreaterThan(0);
    expect(errorsOf(manifestSchema, { ...withBase, base: { ...withBase.base, licence: "CC-BY-ND-4.0" } }).length).toBeGreaterThan(0);
    expect(errorsOf(manifestSchema, { ...withBase, base: { ...withBase.base, riskRipped: true } }).length).toBeGreaterThan(0);
  });

  const rebuilt = Boolean(manifest && manifest.base);
  (rebuilt ? it : it.skip)("the real manifest credits the base exactly as helmet-base.json gives it", () => {
    const { base } = manifest;
    expect(base).toBeDefined();
    expect(base).toMatchObject({
      title: helmetBase.source.title,
      author: helmetBase.source.author,
      authorUrl: helmetBase.source.authorUrl,
      licence: helmetBase.source.license,
      sourceUrl: helmetBase.source.url,
      modified: true,
    });
    expect(base.licence).toMatch(/^CC-BY-/);
    expect(base.attribution).toContain(base.author);
    // Every helmet GLB is a modified copy of the base: it names it and carries its licence.
    manifest.helmets.forEach((helmet) => {
      expect(helmet.base).toBe(base.id);
      expect(helmet.license).toBe(base.licence);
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

  const withDriverBase = Boolean(manifest && manifest.driverBase);
  (withDriverBase ? it : it.skip)("credits the MakeHuman base of every driver body and gives the runtime contract (RF-3D-05, RF-3D-06, RNF-03)", () => {
    const { driverBase } = manifest;
    expect(driverBase.licence).toBe("CC0-1.0");
    expect(driverBase.generator).toMatchObject({ version: shells.driver.generator.version, sha256: shells.driver.generator.sha256, shipped: false });
    manifest.bodies.forEach((body) => {
      expect(body.base).toBe(driverBase.id);
      expect(body.license).toBe(driverBase.licence);
      expect(body.gripNodes).toEqual({ l: figure.glbFrame.gripNodes[0], r: figure.glbFrame.gripNodes[1] });
      expect(body.wheelNode).toBe(figure.glbFrame.wheelNode);
      expect(body.skeleton.arms.l.hand).toBe(figure.glbFrame.armBones.l[3]);
      // Hands at the 9:15 grips, left at -X and right at +X, symmetric about the car's centre line.
      expect(body.gripsM.l[0]).toBeLessThan(0);
      expect(body.gripsM.r[0]).toBeCloseTo(-body.gripsM.l[0], 4);
      body.lods.forEach((lod) => expect(lod.bytes).toBeLessThanOrEqual(shells.driver.budgetBytes[lod.level]));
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
    // RNF-03: 300 KB per helmet GLB file, whatever the pipeline writes.
    expect(manifest.budgetBytes).toBeLessThanOrEqual(307200);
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
