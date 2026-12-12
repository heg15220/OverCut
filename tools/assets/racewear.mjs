/**
 * RF-3D-01/02/04/05, RNF-02/03/04/07, SRS §7.2. Run with node tools/assets/racewear.mjs.
 * Input: the CC0 skinned MakeHuman bodies exported by blender/build_driver_human.py.
 * All tailoring is done in the seated bind pose, in metres. Only the body
 * variants and their independent manifest are written. No helmet is loaded.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../overcut/frontend");
const data = path.join(frontend, "src/modules/overcutManager/data");
const assets = path.join(frontend, "public/manager-assets");
const input = path.join(here, ".cache/helmets/driver-raw");
const config = JSON.parse(await fs.readFile(path.join(data, "helmet-shells.json"), "utf8")).driver;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const { sin, cos, abs, hypot, min, max, exp, PI } = Math;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, s = 1) => a.map((v, i) => v + s * b[i]);
const unit = (a) => a.map((x) => x / (hypot(...a) || 1));
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const clamp = (x) => max(0, min(1, x));
const bell = (x) => exp(-x * x);
const band = (x, r, w = 0.0007) => clamp(0.5 + (r - abs(x)) / w);

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

function pattern(root) {
  const point = (name) =>
    root
      .listNodes()
      .find((n) => n.getName() === name)
      .getWorldTranslation();
  const wrist = point("hand_r"),
    elbow = point("forearm_r"),
    shoulder = point("upper_arm_r");
  const grip = point("grip_r");
  const fore = unit(sub(wrist, elbow)),
    arm = unit(sub(elbow, shoulder));
  const up = unit(cross(fore, [1, 0, 0])).map((x) => -x);
  const out = unit(cross(fore, up));
  return (pos, normal, glove) => {
    const [x, y, z] = pos,
      p = [abs(x), y, z];
    const n = [Math.sign(x) * normal[0], normal[1], normal[2]];
    const v = sub(p, wrist),
      h = sub(p, grip);
    const d = dot(v, fore),
      a = dot(v, up),
      side = dot(v, out);
    const theta = Math.atan2(a, side);
    let lift = 0,
      shade = 1;
    if (glove) {
      // Moulded gauntlet, rib-knit flexure, double stitching and an
      // asymmetrical hook-and-loop strap. Position follows this era's wrist.
      const cuff = d + 0.023 + 0.003 * sin(theta * 2);
      const strap = band(cuff, 0.011);
      const hem = band(d + 0.061, 0.0035);
      const stitch = band(abs(cuff) - 0.008, 0.00055) * clamp(0.5 + sin(theta * 67) * 1.8);
      const piping = band(abs(cuff) - 0.011, 0.00115);
      const pad = band(d - 0.037, 0.028) * band(theta - 0.12, 0.95, 0.18);
      const rib = 0.5 + 0.5 * sin(610 * (d + 0.004 * cos(theta * 3)));
      const crease = bell(d / 0.014);
      const chevron = abs(d - 0.036 + 0.48 * abs(a - 0.006));
      const mark = max(band(chevron, 0.003), band(chevron - 0.009, 0.0016)) * pad;
      // The silicone contact print wraps back around each bent digit.
      const finger = clamp((d - 0.068) * 90);
      const gripPrint = (0.5 + 0.5 * cos(h[1] * 1450 + sin(d * 980))) * (0.5 + 0.5 * cos(d * 1230));
      const seam = band(abs(theta) - 1.12, 0.055, 0.023) * band(d - 0.02, 0.058);
      const tips = finger * clamp((-h[0] + 0.012) * 38);
      const tape = band(d + 0.045 + 0.008 * cos(theta), 0.002);
      lift =
        0.002 * strap +
        0.0012 * hem +
        0.0016 * pad +
        0.00065 * seam +
        0.0008 * crease * (rib - 0.5) +
        0.0014 * bell((d - 0.075) / 0.019);
      shade =
        0.142 +
        0.069 * pad +
        0.07 * crease * rib -
        0.042 * strap +
        0.12 * tips * gripPrint +
        0.36 * stitch +
        0.26 * piping +
        0.62 * mark +
        0.64 * hem +
        0.43 * seam +
        0.64 * tape;
      shade += finger * (0.059 + 0.071 * band(sin((h[1] + 0.1 * h[2]) * 148), 0.18));
      // Protective outer ridge along the extended index finger.
      if (h[1] > 0.035 && d > 0.065) shade += 0.23 * band(n[1] - 0.73, 0.08);
    } else {
      const along = dot(sub(p, shoulder), arm);
      const sleeve = clamp((p[0] - 0.143) * 50) * clamp((y - 0.14) * 20);
      const bend = hypot(...sub(p, elbow));
      const flex = sin((bend + 0.014 * sin(theta * 3)) * 195);
      const folds = sleeve * bell((bend - 0.055) / 0.074);
      const waist = bell((y - 0.098) / 0.082) * clamp((z + 0.04) * 8);
      const fold = sin(143 * y + 23 * z + 4 * sin(29 * x + 6 * z));
      const quilt = ((y + 0.5 * z + 0.003 * sin(24 * x)) * PI) / 0.065;
      const seam = min(abs(sin(quilt + 44 * x)), abs(sin(quilt - 44 * x)));
      const seamMask = band(seam, 0.047, 0.05) * (1 - 0.7 * sleeve);
      const cap = along + 0.02 * n[1] + 0.01 * n[2] - 0.09;
      const armBand = sleeve * (band(cap, 0.013) + band(cap - 0.022, 0.003));
      const cuff = band(d + 0.108, 0.022) * sleeve;
      const rib = 0.5 + 0.5 * cos(510 * d + 2 * sin(4 * theta));
      const contact = 1 - 0.14 * folds * (1 - flex) - 0.15 * waist * (1 - fold);
      lift =
        0.0025 * folds * flex +
        0.003 * waist * fold +
        0.0014 * armBand +
        0.0015 * cuff * rib -
        0.0007 * seamMask +
        0.0012 * sin(quilt + 44 * x) * sin(quilt - 44 * x);
      shade = contact * (0.95 - 0.18 * seamMask - 0.37 * armBand - 0.22 * cuff * (1 - rib));
      shade += sleeve * band(abs(cap) - 0.009, 0.0008) * band(sin(690 * y + 210 * z), 0.7) * 0.46;
      // The centred front zip is a separate fabric insert.
      if (p[0] < 0.025 && y > 0.025 && n[2] < -0.25) {
        shade *= 1 - 0.43 * band(p[0] - 0.0095, 0.0018);
      }
    }
    return [lift, clamp(shade)];
  };
}

// Bake the woven fabric into the source UV islands. Stretching the glove
// islands over a separate atlas gives the fingers their own texel budget.
async function textile(doc, prim, sample, glove, near) {
  const xyz = prim.getAttribute("POSITION"),
    normals = prim.getAttribute("NORMAL");
  const grip = doc
    .getRoot()
    .listNodes()
    .find((node) => node.getName() === "grip_r")
    .getWorldTranslation();
  const uv = prim.getAttribute("TEXCOORD_0"),
    idx = prim.getIndices().getArray();
  const size = glove ? (near ? 2048 : 768) : near ? 1024 : 512;
  const pixels = Buffer.alloc(size * size),
    lo = uv.getMin([]),
    hi = uv.getMax([]);
  const positions = [],
    ns = [],
    coords = [];
  for (let i = 0; i < xyz.getCount(); i++) {
    const p = xyz.getElement(i, []),
      n = normals.getElement(i, []);
    const mapped = uv.getElement(i, []).map((u, k) => 4 + ((u - lo[k]) / (hi[k] - lo[k])) * (size - 8));
    coords.push(mapped);
    uv.setElement(
      i,
      mapped.map((u) => u / size),
    );
    positions.push(p);
    ns.push(n);
    const [lift] = sample(p, n, glove);
    // Taper the top of the index finger around the rim instead of leaving
    // it extended past the other digits. Keep the wrist bind matrix intact.
    const shaped = add(p, n, lift);
    if (glove) {
      const sign = Math.sign(p[0]);
      const pivot = grip[1] + 0.049;
      const curl = 0.32 * clamp((p[1] - pivot) / 0.016);
      const dx = abs(shaped[0]) - grip[0] - 0.022,
        dy = shaped[1] - pivot;
      shaped[0] = sign * (grip[0] + 0.022 + cos(curl) * dx - sin(curl) * dy);
      shaped[1] = pivot + cos(curl) * dy + sin(curl) * dx;
      normals.setElement(i, [
        cos(curl) * n[0] - sign * sin(curl) * n[1],
        cos(curl) * n[1] + sign * sin(curl) * n[0],
        n[2],
      ]);
    }
    xyz.setElement(i, shaped);
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t],
      b = idx[t + 1],
      c = idx[t + 2];
    const [x, y] = coords[a],
      [bx, by] = coords[b],
      [cx, cy] = coords[c];
    const dx = bx - x,
      dy = by - y,
      ex = cx - x,
      ey = cy - y,
      det = dx * ey - dy * ex;
    if (abs(det) < 1e-8) continue;
    const interpolate = (arr, u, v) => arr[a].map((k, i) => k + u * (arr[b][i] - k) + v * (arr[c][i] - k));
    for (let j = Math.floor(min(y, by, cy)); j <= max(y, by, cy); j++) {
      for (let i = Math.floor(min(x, bx, cx)); i <= max(x, bx, cx); i++) {
        const u = ((i + 0.5 - x) * ey - (j + 0.5 - y) * ex) / det;
        const v = ((j + 0.5 - y) * dx - (i + 0.5 - x) * dy) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const [, tone] = sample(interpolate(positions, u, v), interpolate(ns, u, v), glove);
        const twill = sin(i * 1.67 + j * 2.7) * cos(j * 1.3) + 0.45 * sin(j * 2.3 - i * 1.2);
        pixels[j * size + i] = max(1, Math.round(255 * clamp(tone * (1 + 0.074 * twill))));
      }
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    const prev = Buffer.from(pixels);
    for (let i = size; i < pixels.length - size; i++)
      if (!prev[i]) {
        pixels[i] = prev[i - 1] || prev[i + 1] || prev[i - size] || prev[i + size];
      }
  }
  const image = await sharp(pixels, { raw: { width: size, height: size, channels: 1 } })
    .png({ palette: true, colours: near ? 64 : 32, dither: 0 })
    .toBuffer();
  const texture = doc
    .createTexture(glove ? "grip-knit" : "quilted-twill")
    .setImage(image)
    .setMimeType("image/png");
  const material = prim.getMaterial();
  material.setBaseColorTexture(texture).setRoughnessFactor(glove ? 0.57 : 0.78);
  if (glove) material.setName("race_gloves").setBaseColorFactor([0.89, 0.94, 1, 1]);
}

// A racing boot needs a continuous toe box. Fit a low-profile toe cap and
// sole to the era's existing ankle. Each vertex is fixed to the root joint.
function boots(doc, mesh, near) {
  const part = mesh.listPrimitives().find((p) => p.getMaterial().getName() === "boots");
  const minZ = part.getAttribute("POSITION").getMin([])[2];
  const pos = [],
    ns = [],
    col = [],
    joint = [],
    skin = [],
    indices = [],
    sides = near ? 32 : 16;
  const rings = [
    // height, half-width, front and back edges relative to toe, trim
    [0.062, 0.042, 0.056, 0.186, 0.025],
    [0.077, 0.045, 0.048, 0.18, 0.025],
    [0.082, 0.046, 0.045, 0.151, 0.18],
    [0.087, 0.047, 0.042, 0.142, 0.18],
    [0.094, 0.049, 0.037, 0.134, 0.024],
    [0.118, 0.054, 0.018, 0.115, 0.019],
    [0.135, 0.055, 0.005, 0.097, 0.033],
    [0.14, 0.054, 0.001, 0.092, 0.075],
    [0.153, 0.048, -0.005, 0.08, 0.032],
    [0.166, 0.04, -0.006, 0.066, 0.029],
    [0.174, 0.028, -0.003, 0.052, 0.029],
    [0.179, 0.001, 0.019, 0.024, 0.029],
  ];
  for (const sign of [-1, 1]) {
    const base = pos.length / 3;
    rings.forEach(([y, width, front, back, shade], k) => {
      for (let j = 0; j < sides; j++) {
        const a = (j * 2 * PI) / sides;
        const x = cos(a),
          z = sin(a);
        const square = (q) => Math.sign(q) * abs(q) ** 0.78;
        const cx = sign * (0.104 - max(0, y - 0.125) * 0.27);
        pos.push(cx + square(x) * width, y, minZ + 0.5 * (front + back + (back - front) * square(z)));
        ns.push(...unit([x, 0.62 * z + clamp((y - 0.146) / 0.029) * 1.6, z]));
        const tone = z < -0.61 ? 0.008 : shade;
        col.push(tone, tone, tone);
        joint.push(0, 0, 0, 0);
        skin.push(1, 0, 0, 0);
        if (k) {
          const i = base + (k - 1) * sides + j,
            l = base + (k - 1) * sides + ((j + 1) % sides);
          indices.push(i, i + sides, l, l, i + sides, l + sides);
        }
      }
    });
  }
  const attr = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(doc.getRoot().listBuffers()[0]);
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(doc.createMaterial("toe_panels").setRoughnessFactor(0.52))
      .setAttribute("POSITION", attr("VEC3", new Float32Array(pos)))
      .setAttribute("NORMAL", attr("VEC3", new Float32Array(ns)))
      .setAttribute("COLOR_0", attr("VEC3", new Float32Array(col)))
      .setAttribute("JOINTS_0", attr("VEC4", new Uint16Array(joint)))
      .setAttribute("WEIGHTS_0", attr("VEC4", new Float32Array(skin)))
      .setIndices(attr("SCALAR", new Uint16Array(indices))),
  );
}

// Tubular bound seams use the same joints and weights as their underlying
// panels, including the wrist blends. All seams share a single draw.
function bindings(doc, mesh, near) {
  const pos = [],
    normal = [],
    joints = [],
    weights = [],
    indices = [],
    colours = [];
  const sides = near ? 6 : 4,
    buffer = doc.getRoot().listBuffers()[0];
  const panels = new Map();
  const key = (p) => p.map((x) => Math.round(x * 1e5)).join();
  for (const prim of mesh.listPrimitives()) {
    const name = prim.getMaterial().getName();
    if (!["suit_primary", "suit_accent", "suit_secondary", "gloves"].includes(name)) continue;
    const at = (i, semantic) => prim.getAttribute(semantic).getElement(i, []);
    const vertices = Array.from({ length: prim.getAttribute("POSITION").getCount() }, (_, i) => {
      const p = at(i, "POSITION");
      return { p, n: at(i, "NORMAL"), j: at(i, "JOINTS_0"), w: at(i, "WEIGHTS_0"), key: key(p) };
    });
    const ii = prim.getIndices().getArray();
    for (let k = 0; k < ii.length; k += 3)
      for (let f = 0; f < 3; f++) {
        const a = vertices[ii[k + f]],
          b = vertices[ii[k + ((f + 1) % 3)]];
        const edge = [a.key, b.key].sort().join("/");
        if (!panels.has(edge)) panels.set(edge, { name, a, b });
        else if (panels.get(edge).name !== name) panels.get(edge).trim = true;
      }
  }
  for (const { a, b, trim } of panels.values()) {
    if (!trim) continue;
    const axis = unit(sub(b.p, a.p)),
      start = pos.length / 3;
    const zip = abs(a.p[0]) < 0.015 && a.p[1] > 0.04;
    const radius = zip ? 0.00155 : 0.00128;
    const segments = near ? Math.min(14, Math.ceil(hypot(...sub(b.p, a.p)) / 0.004)) : 1;
    const t = unit(cross(axis, a.n)),
      v = unit(cross(axis, t));
    for (let step = 0; step <= segments; step++) {
      const u = step / segments,
        vertex = u < 0.5 ? a : b;
      const centre = add(add(a.p, sub(b.p, a.p), u), vertex.n, radius * 0.52);
      const colour = zip ? (step % 2 ? 0.21 : 0.48) : 0.77;
      for (let f = 0; f < sides; f++) {
        const angle = (f * PI * 2) / sides;
        const n = add(
          t.map((x) => x * cos(angle)),
          v,
          sin(angle),
        );
        pos.push(...add(centre, n, radius));
        normal.push(...n);
        joints.push(...vertex.j);
        weights.push(...vertex.w);
        colours.push(colour, colour, colour);
        if (step) {
          const i = start + (step - 1) * sides + f,
            j = start + (step - 1) * sides + ((f + 1) % sides);
          indices.push(i, j, j + sides, i, j + sides, i + sides);
        }
      }
    }
  }
  if (!pos.length) throw Error("Missing garment seams");
  const attr = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(doc.createMaterial("bound_seams").setRoughnessFactor(0.65))
      .setAttribute("POSITION", attr("VEC3", new Float32Array(pos)))
      .setAttribute("NORMAL", attr("VEC3", new Float32Array(normal)))
      .setAttribute("COLOR_0", attr("VEC3", new Float32Array(colours)))
      .setAttribute("JOINTS_0", attr("VEC4", new Uint16Array(joints)))
      .setAttribute("WEIGHTS_0", attr("VEC4", new Float32Array(weights)))
      .setIndices(attr("SCALAR", new Uint32Array(indices))),
  );
}

// Drape the two shoulder belts along the actual chest, including the
// restraint on newer bodies. Ribbons turn over the shoulder in the local
// torso frame. Two dark edges, a stitched selvedge and a sliding adjuster
// share one skinned primitive. Do not duplicate belts in historic cockpits.
function harness(doc, mesh, near) {
  const shoulder = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === "shoulder_r")
    .getWorldTranslation();
  const length = hypot(shoulder[1], shoulder[2]);
  const up = [0, shoulder[1] / length, shoulder[2] / length],
    front = [0, up[2], -up[1]];
  const faces = [];
  for (const p of mesh.listPrimitives()) {
    if (!["suit_primary", "suit_accent", "suit_secondary", "hans"].includes(p.getMaterial().getName())) continue;
    const a = p.getAttribute("POSITION"),
      idx = p.getIndices().getArray();
    const points = Array.from({ length: a.getCount() }, (_, i) => {
      const v = a.getElement(i, []);
      return [v[0], dot(v, up), dot(v, front)];
    });
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [points[idx[i]], points[idx[i + 1]], points[idx[i + 2]]];
      if (min(a[0], b[0], c[0]) > 0.15 || max(a[0], b[0], c[0]) < 0.015) continue;
      const u = sub(b, a),
        v = sub(c, a),
        det = u[0] * v[1] - u[1] * v[0];
      if (abs(det) > 1e-10) faces.push({ a, u, v, det });
    }
  }
  function depth(x, h) {
    let best = -Infinity;
    for (const { a, u, v, det } of faces) {
      const i = ((x - a[0]) * v[1] - (h - a[1]) * v[0]) / det;
      const j = ((h - a[1]) * u[0] - (x - a[0]) * u[1]) / det;
      if (i >= 0 && j >= 0 && i + j <= 1) {
        const z = a[2] + u[2] * i + v[2] * j;
        if (z < 0.19) best = max(best, z);
      }
    }
    return best;
  }
  const pos = [],
    ns = [],
    col = [],
    joint = [],
    skin = [],
    indices = [];
  const samples = near ? 74 : 36;
  const edge = [-1, -0.94, -0.83, -0.78, -0.72, 0, 0.72, 0.78, 0.83, 0.94, 1];
  const frames = [];
  for (let k = 0; k <= samples; k++) {
    const t = k / samples,
      h = 0.084 + (length - 0.084) * t,
      x = 0.043 + 0.053 * t;
    const raw = max(...[-0.022, 0, 0.022].map((offset) => depth(x + offset, h)));
    frames.push({ h, x, z: Number.isFinite(raw) ? raw : 0.095 });
  }
  // The belt spans small valleys in the suit instead of sinking into them.
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 1; i < samples; i++) frames[i].z = max(frames[i].z, (frames[i - 1].z + frames[i + 1].z) * 0.5);
  }
  const top = frames.at(-1),
    radius = max(0.096, top.z);
  top.z = radius;
  for (let k = samples - 1; k >= 0; k--) frames[k].z = max(frames[k].z, frames[k + 1].z - 0.003);
  for (let k = 1; k <= samples; k++) frames[k].z = max(frames[k].z, frames[k - 1].z - 0.003);
  for (let k = 1; k <= 12; k++) {
    const angle = (k * PI) / 12;
    frames.push({ h: length + radius * sin(angle), x: top.x, z: radius * cos(angle) });
  }
  for (const sign of [-1, 1]) {
    const base = pos.length / 3;
    frames.forEach(({ h, x, z }, k) => {
      const prev = frames[max(0, k - 1)],
        next = frames[min(k + 1, frames.length - 1)];
      const norm = unit(
        add(
          front.map((c) => c * (next.h - prev.h)),
          up,
          prev.z - next.z,
        ),
      );
      const buckle = abs(k - Math.round(samples * 0.68)) <= (near ? 3 : 2);
      const rail =
        buckle && (abs(k - Math.round(samples * 0.68)) === (near ? 3 : 2) || k === Math.round(samples * 0.68));
      edge.forEach((s, j) => {
        const border = abs(s) > 0.93,
          metal = rail || (buckle && border);
        const point = add(add([sign * x + s * (buckle ? 0.032 : 0.027), 0, 0], up, h), front, z);
        const lift = 0.005 + (metal ? 0.005 : border ? -0.002 : 0);
        pos.push(...add(point, norm, lift));
        ns.push(...norm);
        const tone = metal ? 0.36 : border ? 0.006 : abs(s) === 0.78 && k % 2 ? 0.29 : 0.021 + 0.006 * (k % 2);
        col.push(tone * 0.85, tone, tone * 1.14);
        joint.push(0, 0, 0, 0);
        skin.push(1, 0, 0, 0);
        if (k && j) {
          const i = base + (k - 1) * edge.length + j - 1;
          indices.push(i, i + edge.length, i + 1, i + 1, i + edge.length, i + edge.length + 1);
        }
      });
    });
  }
  const attr = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(doc.getRoot().listBuffers()[0]);
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(doc.createMaterial("shoulder_webbing").setDoubleSided(true).setRoughnessFactor(0.68))
      .setAttribute("POSITION", attr("VEC3", new Float32Array(pos)))
      .setAttribute("NORMAL", attr("VEC3", new Float32Array(ns)))
      .setAttribute("COLOR_0", attr("VEC3", new Float32Array(col)))
      .setAttribute("JOINTS_0", attr("VEC4", new Uint16Array(joint)))
      .setAttribute("WEIGHTS_0", attr("VEC4", new Float32Array(skin)))
      .setIndices(attr("SCALAR", new Uint16Array(indices))),
  );
}

const bodies = {};
for (const { shell } of config.eras) {
  if (process.argv[2] && process.argv[2] !== shell) continue;
  const levels = [];
  for (const { name } of config.lods) {
    const src = path.join(input, `driver-${shell}.${name}.glb`);
    const doc = await io.read(src);
    const root = doc.getRoot(),
      mesh = root.listMeshes()[0],
      sample = pattern(root);
    const near = name === "lod0";
    bindings(doc, mesh, near);
    boots(doc, mesh, near);
    for (const primitive of mesh.listPrimitives()) {
      const slot = primitive.getMaterial().getName();
      if (slot === "gloves" || slot === "suit_primary") {
        await textile(doc, primitive, sample, slot === "gloves", near);
      }
    }
    if (Number(shell) >= 2003) harness(doc, mesh, near);
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 15 }));
    const bytes = await io.writeBinary(doc);
    const check = (await io.readBinary(bytes)).getRoot();
    const nodes = check.listNodes().map((node) => node.getName());
    for (const node of ["head_socket", "wheel_ref", "grip_l", "grip_r", "hand_l", "hand_r"]) {
      if (!nodes.includes(node)) throw Error("Missing " + node);
    }
    const triangles = check
      .listMeshes()[0]
      .listPrimitives()
      .reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);
    const file = `driver/racewear-${shell}.${name}.glb`;
    console.log(file, bytes.length, triangles);
    if (bytes.length > config.budgetBytes[name]) throw Error("RNF-03 budget exceeded");
    await fs.writeFile(path.join(assets, file), bytes);
    levels.push({ level: name, file, bytes: bytes.length, triangles, sha256: hash(bytes) });
  }
  bodies["driver-" + shell] = levels;
}
if (!process.argv[2]) {
  const manifest = {
    source: "MakeHuman hm08 (CC0-1.0), OverCut racewear",
    hash: hash(JSON.stringify(bodies)).slice(0, 16),
    bodies,
  };
  await fs.writeFile(path.join(data, "manager-racewear.json"), JSON.stringify(manifest, null, 2) + "\n");
}
