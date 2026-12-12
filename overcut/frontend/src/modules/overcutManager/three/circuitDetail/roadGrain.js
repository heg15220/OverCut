/**
 * RF-3D-04, RNF-02/03/05. A single tile for all solid road finishes. Bake a
 * periodic, jittered Voronoi aggregate once, then let GPU mipmaps integrate
 * the relief as individual stones shrink below a pixel. No UVs or tangents
 * from the atlas are needed. RG is the normal slope, B the tone of a stone
 * including its crevice, A an independent wear field for the larger scales.
 */
import * as THREE from "three";
import { hash01, seedFor } from "../rain/seeded";

const SIZE = 256;
const CELLS = 64;
const CELL_PX = SIZE / CELLS;
const byte = (value) => Math.round(255 * Math.max(0, Math.min(1, value)));

const bakeGrain = () => {
  const tile = new Uint8Array(SIZE * SIZE * 4);
  const seed = seedFor("circuit-aggregate");
  const sites = new Float32Array(CELLS * CELLS * 3);
  for (let i = 0; i < sites.length; i++) sites[i] = hash01(seed, i);

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const px = (x + 0.5) / CELL_PX;
      const py = (y + 0.5) / CELL_PX;
      const cellX = Math.floor(px);
      const cellY = Math.floor(py);
      let nearest = Infinity;
      let second = Infinity;
      let slopeX = 0;
      let slopeY = 0;
      let stone = 0;
      for (let j = cellY - 1; j <= cellY + 1; j++) {
        for (let i = cellX - 1; i <= cellX + 1; i++) {
          const index = 3 * (((j + CELLS) % CELLS) * CELLS + (i + CELLS) % CELLS);
          const dx = px - i - sites[index];
          const dy = py - j - sites[index + 1];
          const distance = dx * dx + dy * dy;
          if (distance < nearest) {
            second = nearest;
            nearest = distance;
            slopeX = dx;
            slopeY = dy;
            stone = sites[index + 2];
          } else if (distance < second) second = distance;
        }
      }
      const offset = (y * SIZE + x) * 4;
      const crevice = Math.max(0, 1 - (second - nearest) * 6);
      tile[offset] = byte(0.5 + slopeX * 0.68);
      tile[offset + 1] = byte(0.5 + slopeY * 0.68);
      tile[offset + 2] = byte(0.56 + (stone - 0.5) * 0.75 - crevice * 0.32);
      tile[offset + 3] = byte(hash01(seed, sites.length + offset));
    }
  }
  return tile;
};

// CPU data can survive a WebGL context reset. The last material releases the GPU copy.
let pixels;
let shared;
let references = 0;

export const roadGrainFor = (material) => {
  if (!shared) {
    if (!pixels) pixels = bakeGrain();
    shared = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RGBAFormat);
    shared.name = "circuit-aggregate";
    shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
    shared.magFilter = THREE.LinearFilter;
    shared.minFilter = THREE.LinearMipmapLinearFilter;
    shared.generateMipmaps = true;
    shared.anisotropy = 4;
    shared.needsUpdate = true;
  }
  references++;
  const release = () => {
    material.removeEventListener("dispose", release);
    if (--references === 0) {
      shared.dispose();
      shared = null;
    }
  };
  material.addEventListener("dispose", release);
  return shared;
};
