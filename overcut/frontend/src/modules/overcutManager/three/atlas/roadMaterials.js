/**
 * RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. Original seamless tiles in sRGB.
 * Road UVs follow the measured centreline. World-space shaders add stone
 * grain and vegetation without stretching those details around hairpins.
 */
import * as THREE from "three";
import { hash01, seedFor } from "../rain/seeded";
import { applyRoadDetail } from "../circuitDetail/road";
import { applyNatureDetail } from "../circuitDetail/nature";
import palette from "../../data/balance/atlas-kerbs.json";

function tile(w, h, seed, sample) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const rgba = sample((x + 0.5) / w, (y + 0.5) / h, hash01(seed, i) - 0.5, hash01(seed, x) - 0.5);
    pixels.set(rgba, i * 4);
    if (rgba.length === 3) pixels[i * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), w, h);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

const wave = turns => Math.sin(2 * Math.PI * turns);
const groove = x => Math.exp(-x * x);

function pavement(seed, dirt) {
  return tile(512, 256, seed, (u, v, noise, streak) => {
    const x = u - 0.5 + 0.007 * wave(v) + 0.003 * wave(2 * v + 0.4);
    const edges = Math.pow(Math.abs(2 * x), 6);
    const rut = groove((Math.abs(x) - 0.085) * 28);
    const flecks = noise * 26 + Math.max(0, noise - 0.45) * 420;
    const patches = wave(u * 3 + v) * wave(7 * u - 2 * v) * 3;
    const grain = streak * 6 + patches + flecks;
    if (dirt) {
      const grit = grain + wave(91 * x) * 4 - rut * (29 + streak * 26) - edges * 13;
      return [170 + grit, 121 + grit, 77 + grit];
    }
    const tone = 82 + grain + edges * 12 - (rut * (11 + streak * 12) + groove(x * 4) * 10);
    return [tone, tone + 1, tone + 3];
  });
}

export const kerbStripes = (id, base = id) => (palette.venues[id] || palette.venues[base] || palette.default).stripes;

const kerbs = (seed, stripes) => tile(128, 256, seed, (u, v, noise) => {
  const stripe = v * stripes.length;
  const joint = stripe % 1 < 0.02 ? -48 : 0;
  const wear = joint + noise * 26 - groove((u - 0.27) * 5) * 32;
  if (noise < -0.475) return [134, 132, 124];
  return stripes[Math.floor(stripe)].map(tone => tone + wear);
});

const mesh = seed => tile(128, 128, seed, (u, v) => {
  const wire = Math.min(Math.abs(wave(u + v)), Math.abs(wave(u - v)));
  return [89, 92, 96, wire < 0.16 ? 255 : 0];
});

export function roadMaterials(site) {
  const seed = seedFor("atlas", site.id);
  const context = { id: site.id, quality: "high", time: { value: 0 }, wetness: { value: 0 } };
  const make = (props, kind) => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide, ...props });
    if (kind) applyRoadDetail(mat, kind, context);
    return mat;
  };
  const terrain = make({ vertexColors: true });
  applyNatureDetail(terrain, site.landscape === "desert" || site.landscape === "urban" ? "soil" : "grass", context);
  const cache = { terrain };
  const create = {
    asphalt: () => make({ map: pavement(seed, false) }, "asphalt"),
    dirt: () => make({ map: pavement(seed, true) }, "gravel"),
    kerb: () => make({ map: kerbs(seed, kerbStripes(site.id, site.base)) }, "kerb"),
    shoulder: () => make({ vertexColors: true }, site.kind === "street" ? "runoff" : "gravel"),
    paint: () => make({ vertexColors: true, polygonOffset: true, polygonOffsetUnits: -2, polygonOffsetFactor: -1 }, "paint"),
    concrete: () => make({ vertexColors: true }, "runoff"),
    steel: () => make({ color: 0xa2abb1, roughness: 0.54, metalness: 0.44 }),
    wood: () => make({ color: 0x8c694d }),
    wire: () => make({ map: mesh(seed), alphaTest: 0.12, alphaToCoverage: true }),
  };
  return key => cache[key] || (cache[key] = create[key]());
}
