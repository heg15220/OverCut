/**
 * RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. Scenery for atlas views, in the
 * supplied local metre frame. Buildings and vegetation are illustrative.
 * They never feed back into the measured route, its grade or the simulation.
 */
import * as THREE from "three";
import crowdData from "../../data/balance/crowd.json";
import { createCrowd } from "../crowd";
import { createAtlasCrowdMesh } from "./spectatorMesh";
import { seededStream } from "../crowd/crowdModel";
import { batchesFor, layoutFor, localPoint } from "./surroundingsLayout";
import { plantVerges } from "./surroundingsFlora";

const palettes = {
  forest: ["#cd342b", "#285480", "#f7e7b5"],
  grassland: ["#bc2428", "#184c79", "#e7ae2a"],
  coast: ["#06848a", "#f17433", "#174b69"],
  desert: ["#058591", "#b03232", "#c79e65"],
  urban: ["#2f6692", "#db4036", "#f7cc42"],
};

// Original curtain wall, with dark reveals, alternating blinds and a sky
// reflection gradient. One bay per floor. The top and base are covered by slabs.
const glassMap = (random) => {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const blinds = Array.from({ length: 16 }, () => random());
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const col = x % 32;
      const row = y % 32;
      const blind = blinds[(x >> 5) + 4 * (y >> 5)];
      const value = 0.63 + row * 0.014 + blind * 0.25 + 0.09 * Math.sin((x + y) * 0.058);
      const mullion = col < 2 || row < 3 || row > 28;
      const shade = blind < 0.31 && row > blind * 72;
      const rgb = mullion ? [56, 68, 70] : shade ? [164, 170, 168] : [69, 107, 130];
      const start = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) pixels[start + c] = Math.min(255, rgb[c] * value);
      pixels[start + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
};

const architecture = (batch, random) => {
  const solid = batch("atlas-architecture", new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.81 }), true);
  const trim = batch("atlas-framing", new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.21 }));
  const windows = glassMap(random);
  const glass = batch("atlas-glazing", new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: windows, roughness: 0.26, metalness: 0.18 }));
  const tent = batch("atlas-tents", new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), new THREE.MeshStandardMaterial({ roughness: 0.94 }));
  const wheel = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  wheel.rotateX(Math.PI / 2);
  const tyre = batch("atlas-tyres", wheel, new THREE.MeshLambertMaterial());
  return { solid, trim, glass, tent, tyre };
};

const concrete = "#a3a29b";
const steel = "#35434e";
const ivory = "#edece4";

const plinth = (plot, { solid }, width, depth, colour = concrete) => {
  const height = plot.y - plot.base + 0.85;
  solid(plot, colour, 0, -height / 2 + 0.05, 0, width, height, depth);
};

// Thin diagonal members run between neighbouring posts in the same local plane.
const brace = (trim, plot, x1, y1, x2, y2, z, size = 0.095) => {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  trim(plot, steel, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1), size, size, 0, angle);
};

const grandstand = (plot, kit, stands, accent, roof) => {
  const { solid, trim } = kit;
  const width = plot.w * 2 - 1;
  const { rowPitchM, seatPitchM } = crowdData.seating;
  const { riserM } = crowdData.procedural;
  const rows = Math.floor((2 * plot.d - 2) / rowPitchM);
  const depth = rows * rowPitchM;
  const top = 0.71 + rows * riserM;
  const tread = (x, z, y) => ({ ...localPoint(plot, x, z), y: plot.y + y });
  plinth(plot, kit, width, depth + 1.3);
  // Each row has a recessed support. The shared crowd module supplies the
  // coloured treads, risers and rear wall at the exact same pitch.
  for (let r = 0; r < rows; r++) {
    const h = 0.71 + (r + 1) * riserM - 0.03;
    solid(plot, concrete, 0, h / 2, depth / 2 - (r + 0.5) * rowPitchM, width - 0.08, h, rowPitchM - 0.035);
  }
  const cuts = Math.ceil(width / 7);
  const bay = width / cuts;
  const slices = [];
  for (let i = 0; i <= cuts; i++) {
    const x = -width / 2 + i * bay;
    slices.push({ f: tread(x, depth / 2, 0.71 + riserM), b: tread(x, -depth / 2, top) });
    const h = top + (roof ? 3.9 : 1);
    trim(plot, steel, x, h / 2, -depth / 2 - 0.17, 0.16, h, 0.17);
    trim(plot, steel, x, 1.07, depth / 2 + 0.31, 0.085, 2.08, 0.085);
    if (i > 0) {
      brace(trim, plot, x - bay, 0, x, top, -depth / 2 - 0.26);
      brace(trim, plot, x, 0, x - bay, top, -depth / 2 - 0.26);
    }
    if (roof) {
      trim(plot, steel, x, top + 3.56, 0, 0.15, 0.27, depth + 1, 0.072);
      trim(plot, steel, x, top + 3.47, depth * 0.29, 0.12, 0.14, depth * 0.5, -0.15);
    }
  }
  for (const y of [1.32, 1.72, 2.1]) trim(plot, steel, 0, y, depth / 2 + 0.31, width, 0.052, 0.052);
  solid(plot, accent, 0, 0.57, depth / 2 + 0.16, width, 1.04, 0.24);
  if (roof) {
    solid(plot, "#d5d9d7", 0, top + 3.79, 0, width + 0.48, 0.19, depth + 1.18, 0.072);
    for (let x = -width / 2; x < width / 2; x += 1.15) trim(plot, "#a6afb4", x, top + 3.91, 0, 0.055, 0.08, depth + 1.18, 0.072);
    solid(plot, accent, 0, top + 3.55 - depth * 0.036, depth / 2 + 0.58, width + 0.48, 0.6, 0.1);
  }
  const profile = Array.from({ length: 2 * rows + 1 }, (_, i) => Math.min(rows - 1, i >> 1) * riserM);
  stands.push({ id: "atlas-" + stands.length, rows, slices, profile, profileStepM: rowPitchM / 2,
    seats: Math.floor(width / seatPitchM) * rows, roof: false, procedural: true });
};

const paddock = (plot, kit, accents, temporary) => {
  const { solid, trim, glass, tent, tyre } = kit;
  const width = plot.w * 2 - 1;
  const bays = Math.max(2, Math.floor(width / 6));
  const bay = width / bays;
  plinth(plot, kit, width, 2 * plot.d - 0.5, "#717578");
  for (let i = 0; i < bays; i++) {
    const x = -width / 2 + (i + 0.5) * bay;
    const colour = accents[Math.floor(i / 2) % accents.length];
    trim(plot, ivory, x - bay / 2, 0.064, 5.2, 0.12, 0.018, 6);
    trim(plot, "#ebbe45", x, 0.074, 7.6, bay - 0.26, 0.019, 0.13);
    if (temporary) {
      tent(plot, colour, x, 3.75, -1.7, bay * 0.68, 1.7, 5.4);
      for (const side of [-1, 1]) {
        trim(plot, ivory, x + side * (bay / 2 - 0.32), 1.48, 1.82, 0.09, 2.92, 0.09);
        trim(plot, ivory, x + side * (bay / 2 - 0.32), 1.48, -5.2, 0.09, 2.92, 0.09);
      }
      solid(plot, colour, x, 1.49, -5.21, bay - 0.35, 2.95, 0.09);
    } else {
      solid(plot, "#202930", x, 1.93, 1.06, bay - 0.25, 3.71, 0.18);
      solid(plot, concrete, x - bay / 2 + 0.16, 1.99, 1.57, 0.29, 3.92, 1.35);
      trim(plot, colour, x, 3.96, 2.31, bay, 0.66, 0.31);
      trim(plot, ivory, x, 3.53, 2.09, bay - 0.72, 0.092, 0.32);
      for (let j = 0; j < (i % 4 === 1 ? 14 : 3); j++) trim(plot, "#828e95", x, 3.34 - j * 0.23, 1.82, bay - 0.38, 0.21, 0.09);
      trim(plot, steel, x, 5.01, 2.53, 0.055, 1.12, 0.055);
      if (i % 3 === 0) {
        solid(plot, ivory, x, 8.29, -3.2, 2.45, 0.86, 2.18);
        for (let slat = 0; slat < 6; slat++) trim(plot, steel, x, 8.74, -3.81 + slat * 0.23, 1.7, 0.04, 0.12);
      }
    }
    if (i % 2 === 0) {
      solid(plot, colour, x, 0.62, 3.28, 1.88, 1.12, 0.87);
      trim(plot, "#363c3f", x, 1.24, 3.28, 2.03, 0.13, 1);
      for (let t = 0; t < 3; t++) tyre(plot, "#252529", x + 1.59, 0.41, 3 + t * 0.39, 0.71, 0.71, 0.36);
    }
  }
  if (temporary) return;
  solid(plot, concrete, 0, 2.14, -3.16, width, 4.18, 8.31);
  solid(plot, ivory, 0, 4.36, -2.35, width, 0.26, 10.1);
  glass(plot, "#d4e5e9", 0, 5.94, -3.08, width - 0.8, 2.91, 8.25);
  trim(plot, steel, 0, 5.55, 2.53, width, 0.065, 0.06);
  solid(plot, ivory, 0, 7.59, -2.54, width, 0.42, 9.91);
  const control = width * 0.25;
  solid(plot, steel, control, 9.7, -2.45, 7.25, 3.87, 5.64);
  glass(plot, "#c8d7e2", control, 12.77, -2.45, 9.85, 2.32, 6.96);
  solid(plot, ivory, control, 14.11, -2.45, 10.59, 0.37, 7.51);
  trim(plot, steel, control, 16.08, -2.45, 0.11, 3.98, 0.11);
};

const town = (site, layout, kit, random) => {
  const street = site.kind === "street" || site.landscape === "urban";
  const coast = site.landscape === "coast";
  const { solid, trim, glass } = kit;
  // The mapped footprints are simplified to oriented boxes by the compiler.
  // Reserve them against the graded roadway, paddock and grandstands first.
  let placed = 0;
  for (const [x, z, yaw, width, depth, height] of site.buildings || []) {
    const plot = layout.reserve(x, z, yaw, width, depth, 6);
    if (!plot) continue;
    placed++;
    const tint = random() < 0.5 ? "#cabca9" : "#c2ccd1";
    plinth(plot, kit, width, depth);
    const sections = Math.ceil(height / 12);
    const rise = height / sections;
    for (let j = 0; j < sections; j++) {
      const facade = height < 7 ? solid : glass;
      facade(plot, tint, 0, (j + 0.5) * rise, 0, width - 0.4, rise, depth - 0.4);
      trim(plot, "#7b8186", 0, (j + 1) * rise, 0, width, 0.36, depth);
    }
    if (width > 9 && depth > 9) solid(plot, "#adb1b0", 0, height + 0.56, 0, width * 0.24, 1, depth * 0.28);
  }
  if (placed >= 8 || (!street && !coast)) return;
  const count = Math.min(230, Math.round(site.length / (street ? 14 : 68)));
  for (let i = 0; i < count; i++) {
    const index = Math.floor(random() * site.points.length);
    const width = 12 + random() * 22;
    const depth = 11 + random() * 13;
    const offset = (street ? 6 : 68) + random() ** 2 * 133;
    const plot = layout.beside(index, random() < 0.5 ? 1 : -1, offset, width + 3, depth + 3, 5);
    if (!plot) continue;
    const floors = 1 + Math.floor(random() ** 2 * (street ? 6 : 2));
    const tint = random() < 0.5 ? "#cabca9" : "#c2ccd1";
    plinth(plot, kit, width, depth);
    for (let j = 0; j < floors; j++) {
      const h = j * 12;
      glass(plot, tint, 0, h + 6, 0, width - 0.5, 12, depth - 0.5);
      for (let k = 1; k <= 4; k++) trim(plot, tint, 0, h + k * 3, 0, width, k === 4 ? 0.48 : 0.21, depth);
    }
    for (const side of [-1, 1]) solid(plot, tint, side * (width * 0.5 - 0.75), floors * 6, 0, 1.18, floors * 12, depth);
    solid(plot, "#97a1a1", 0, floors * 12 + 1.15, -1.8, width * 0.42, 2.3, depth * 0.46);
  }
};

export const buildSurroundings = (site) => {
  const group = new THREE.Group();
  group.name = "atlas-surroundings";
  const random = seededStream("atlas:" + site.id);
  const layout = layoutFor(site);
  const { batch, finish, updateLOD } = batchesFor(group);
  const kit = architecture(batch, random);
  const accents = palettes[site.landscape] || palettes.grassland;
  const count = site.points.length;
  const oval = site.kind === "oval" || site.kind === "trioval";
  const temporary = site.kind === "hill" || site.kind === "offroad" || site.surface === "dirt";
  const inside = site.points.reduce((sum, [x, , z], i) => {
    const next = site.points[(i + 1) % count];
    return sum + x * next[2] - z * next[0];
  }, 0) < 0 ? -1 : 1;
  const stands = [];
  const padWidth = temporary ? 34 : oval ? 64 : 84;
  let garage = null;
  let pitSide = inside;
  let start = 0;
  // Look for a clear patch alongside the start. Try a shorter building on
  // tight venues and favour the inside of oval circuits.
  for (const [width, offset] of [[padWidth, 2.6], [28, 5], [28, 17]]) {
    const span = Math.ceil(count * (site.closed ? 0.22 : 0.29));
    const candidates = [0];
    for (let i = 4; i < span; i += 4) {
      // Include the end of the lap in case the line is at a corner entry.
      candidates.push(i);
      if (site.closed) candidates.push(count - i);
    }
    for (const index of candidates) {
      garage = layout.beside(index, inside, offset, width, 18, 2.6);
      if (!garage && !oval && width === 28) {
        garage = layout.beside(index, -inside, offset, width, 18, 2.6);
        if (garage) pitSide = -inside;
      }
      if (garage) {
        start = index;
        break;
      }
    }
    if (garage) break;
  }
  if (garage) paddock(garage, kit, accents, temporary);
  const stride = oval ? 55 : temporary ? 320 : 260;
  const target = Math.min(28, Math.max(2, Math.round(site.length / stride)));
  const mainWidth = oval ? 50 : temporary ? 24 : 47;
  for (let i = 0; i < target; i++) {
    const index = (start + Math.floor(count * i / target)) % count;
    const side = i === 0 ? -pitSide : oval || random() < 0.64 ? -inside : inside;
    const width = i === 0 || oval ? mainWidth : 22 + 15 * random();
    const depth = oval ? 16 : temporary ? 7 : 12;
    const plot = layout.beside(index, side, oval ? 4 : 7, width, depth, 3.5) ||
      layout.beside(index, side, 12, 21, 7, 3.5) ||
      layout.beside(index, side, 22, 16, 7, 3.5);
    if (plot) grandstand(plot, kit, stands, accents[i % accents.length], !temporary && (i === 0 || random() < 0.48));
  }
  town(site, layout, kit, random);
  plantVerges(site, layout, batch, random, oval ? -inside : null);
  finish();

  group.userData.stands = stands;
  const crowd = atlasCrowd(site, stands, true);
  group.add(crowd.group);
  group.userData.update = (camera, elapsedSeconds) => {
    if (camera) updateLOD(camera);
    crowd.advance(camera, elapsedSeconds);
  };
  group.userData.dispose = () => {
    crowd.dispose();
    group.remove(crowd.group);
    for (const mesh of group.children) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    group.clear();
  };
  return group;
};

export const createAtlasCrowd = (context, data = crowdData) => createCrowd(context, data, createAtlasCrowdMesh);

// RF-3D-01/02. A GLB already includes the treads. Recreate only the animated
// spectators and flags from the same stand coordinates and seed.
export function atlasCrowd(site, stands, geometry = false) {
  const accents = palettes[site.landscape] || palettes.grassland;
  const crowd = createAtlasCrowd({
    circuitId: String(site.id), year: 2026, quality: "medium", seed: "atlas:" + site.id,
    teams: accents.map((color, i) => ({ id: "supporters-" + i, color })),
  });
  crowd.setStands(stands, { geometry });
  let previous = 0;
  crowd.advance = (camera, elapsedSeconds = 0) => {
    const dt = Math.min(0.1, Math.max(0, elapsedSeconds - previous));
    previous = elapsedSeconds;
    crowd.update({ camera, dt, simDt: dt, tau: elapsedSeconds });
  };
  return crowd;
}
