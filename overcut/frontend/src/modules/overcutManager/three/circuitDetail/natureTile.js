/**
 * RF-3D-04, RNF-02/03/05. One tile per scene, no downloads. Red carries the blade
 * fibres, green the continuous field, blue/alpha its two signed slopes. Filtering
 * slopes before normalisation keeps fine relief stable from a moving camera.
 */
import * as THREE from "three";
import { hash01, seedOf } from "../rain/seeded";

const size = 256;
const wrapMask = size - 1;
const offset = (x, y) => (y & wrapMask) * size + (x & wrapMask);
const ease = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;
const byte = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);

// Interpolate a periodic lattice, including the boundary between the last cell and the first.
const addOctave = (height, seed, period, gain) => {
  const count = size / period;
  const cells = Float32Array.from({ length: count * count }, (_, i) => (hash01(seed, i) - 0.5) * gain);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / period);
    const top = row * count;
    const bottom = ((row + 1) % count) * count;
    const v = ease((y % period) / period);
    for (let x = 0; x < size; x++) {
      const col = Math.floor(x / period);
      const next = (col + 1) % count;
      const u = ease((x % period) / period);
      const a = mix(cells[top + col], cells[top + next], u);
      const b = mix(cells[bottom + col], cells[bottom + next], u);
      height[offset(x, y)] += mix(a, b, v);
    }
  }
};

const terrainTexture = (id) => {
  const seed = seedOf(id);
  const height = new Float32Array(size * size);
  const data = new Uint8Array(size * size * 4);
  addOctave(height, seed, 32, 0.68);
  addOctave(height, seed + 1, 16, 0.44);
  addOctave(height, seed + 2, 8, 0.29);
  addOctave(height, seed + 3, 4, 0.18);

  // Short, tapered strokes. Each runs from an occluded base to a lit tip,
  // wrapping over the same boundaries as the slope field.
  const blades = new Float32Array(size * size);
  for (let i = 0; i < blades.length / 3; i++) {
    const x = Math.floor(hash01(seed + 4, i) * size);
    const y = Math.floor(hash01(seed + 5, i) * size);
    const length = 3 + Math.floor(hash01(seed + 6, i) * 7);
    const lean = hash01(seed + 7, i) * 2 - 1 + height[offset(x, y)];
    for (let j = 0; j < length; j++) {
      const t = j / (length - 1);
      const tip = x + j * t * lean;
      const left = Math.floor(tip);
      const light = (t - 0.5) * 0.84;
      blades[offset(left, y + j)] += light * (1 - (tip - left));
      blades[offset(left + 1, y + j)] += light * (tip - left);
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = offset(x, y);
      const dx = height[offset(x - 1, y)] - height[offset(x + 1, y)];
      const dy = height[offset(x, y - 1)] - height[offset(x, y + 1)];
      data[4 * i] = byte(0.5 + blades[i]);
      data[4 * i + 1] = byte(0.5 + height[i]);
      data[4 * i + 2] = byte(0.5 + dx * 3);
      data[4 * i + 3] = byte(0.5 + dy * 3);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = "circuit-nature-detail";
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

const byScene = new WeakMap();

// GLBs split a single continuous verge into many materials. All use one tile
// until the last material releases it, including on an aborted scene load.
export const detailTile = (material, context) => {
  let shared = byScene.get(context.time);
  if (!shared) {
    shared = { texture: terrainTexture(context.id), users: 0 };
    byScene.set(context.time, shared);
  }
  shared.users++;
  const release = () => {
    material.removeEventListener("dispose", release);
    if (--shared.users === 0) {
      shared.texture.dispose();
      byScene.delete(context.time);
    }
  };
  material.addEventListener("dispose", release);
  return shared.texture;
};
