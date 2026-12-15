/**
 * RF-SIM-03, RF-3D-05, RNF-02. Clip the dry running surface out of the
 * generated tyre when fitting rain rubber, including on 1998-2008 grooves.
 * The rim, sidewalls and brake ducts stay put. Geometry is in the wheel hub's
 * frame, never in the quantized glTF primitive's local frame.
 */
import * as THREE from "three";
import SPEC from "../../data/balance/formula-tyres.json";

const surfaces = new Map();
const materials = new Map();
const tau = 2 * Math.PI;
const clamp = (x) => Math.min(1, Math.max(0, x));
const channel = (x, width) => clamp(0.5 + (width - Math.abs(x)) * 65);
const repeat = (x) => x - Math.round(x);

/** A repeating patch in the direction of travel. Cross channels open into
 * the shoulders. Full wets have a central herringbone, longitudinal channels
 * and shorter cuts between the staggered blocks. */
export function treadCut(u, v, wet) {
  const x = Math.abs(v);
  const a = u + (v > 0 ? 0.5 : 0);
  const wave = a - (1 - Math.exp(-x * (wet ? 3.2 : 2.4))) * (wet ? 0.65 : 0.94);
  const main = channel(repeat(wave), wet ? 0.062 : 0.046);
  if (!wet) {
    const end = clamp((x - 0.038) * 32);
    const branch = channel(repeat(wave + 0.42 - 0.2 * x), 0.032) * clamp((x - 0.52) * 26);
    return Math.max(main * end, branch);
  }
  const chevron = channel(repeat(u - 1.75 * x), 0.086);
  const spine = channel(x - 0.237, 0.032);
  const outer = channel(x - 0.706, 0.027);
  const sipe = channel(repeat(wave + 0.5 - 0.08 * x), 0.031) * clamp((x - 0.62) * 32);
  const ties = channel(repeat(a - 0.73), 0.045) * channel(x - 0.44, 0.065);
  return Math.max(x < 0.237 ? chevron : main, spine, outer, sipe, ties);
}

function tile(bytes, width, height, repeatU) {
  const tex = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = repeatU;
  tex.generateMipmaps = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function wetMaterial(wet) {
  if (materials.has(wet)) return materials.get(wet);
  const width = 128, height = 512;
  const albedo = new Uint8Array(width * height * 4);
  const normal = new Uint8Array(albedo.length);
  const cut = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) cut[j * width + i] = treadCut(i / width, 2 * j / (height - 1) - 1, wet);
  }
  const depth = wet ? 6.4 : 4.7;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const row = j * width;
      const k = row + i;
      const dx = (cut[row + (i + 1) % width] - cut[row + (i + width - 1) % width]) * depth;
      const dy = (cut[Math.min(height - 1, j + 1) * width + i] - cut[Math.max(0, j - 1) * width + i]) * depth;
      const n = 127 / Math.hypot(dx, dy, 1);
      const grain = 2.4 * Math.sin(453 * i + 19.7 * j) + 1.3 * Math.cos(j);
      const level = 31 + grain - cut[k] * 24;
      albedo.set([level, level + 1, level + 3, 255], k * 4);
      normal.set([128 + n * dx, 128 + n * dy, 128 + n, 255], k * 4);
    }
  }
  const repeats = wet ? 38 : 28;
  const map = tile(albedo, width, height, repeats);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, normalMap: tile(normal, width, height, repeats), roughness: wet ? 0.46 : 0.53 });
  m.name = wet ? "full-wet" : "intermediate";
  m.userData.shared = true;
  materials.set(wet, m);
  return m;
}

function wetSurface(profile) {
  const shoulder = profile.rows[profile.rows.length - 1];
  const r = profile.radius;
  const key = [r, ...shoulder].join("/");
  if (!surfaces.has(key)) {
    const stations = [[shoulder[0], -shoulder[1]], [r, -0.75 * shoulder[1]], [r, 0], [r, 0.75 * shoulder[2]], [shoulder[0], shoulder[2]]];
    const g = new THREE.LatheGeometry(stations.map(([radius, x]) => new THREE.Vector2(radius, x)), 72, 0, tau);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setY(j, (stations[j % stations.length][1] + shoulder[1]) / (shoulder[1] + shoulder[2]));
    g.rotateZ(-Math.PI / 2);
    g.userData.shared = true;
    surfaces.set(key, g);
  }
  return surfaces.get(key);
}

export const paintGrooveOffset = (node, era) => {
  const side = node.name.endsWith("l") ? -1 : 1;
  return side * (era.grooveIndex - (era.grooveCount + 1) / 2) * SPEC.grooves.pitchM;
};

export function fitTread(tread, compound) {
  const { dry, node, profile } = tread;
  const rain = compound === "wet" || compound === "inter";
  dry.visible = !rain;
  if (rain) {
    const material = wetMaterial(compound === "wet");
    if (!tread.rain) {
      const surface = new THREE.Mesh(wetSurface(profile), material);
      surface.name = "rain-tread";
      surface.castShadow = true;
      surface.position.fromArray(profile.centre);
      node.add(surface);
      tread.rain = surface;
    }
    tread.rain.material = material;
  }
  if (tread.rain) tread.rain.visible = rain;
}
