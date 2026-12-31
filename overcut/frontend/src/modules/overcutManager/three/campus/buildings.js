/**
 * The buildings of the headquarters as geometry (RF-HQ-01, layout.js): finished modules, the one being built in its four
 * stages (ground, frame, facade, fit-out) with its crane, and the shapes a box cannot say - the closed loop of the wind
 * tunnel, the autoclaves, the radome. Meshes are merged by material, one draw call each (RNF-02).
 */

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PLOTS, modulesOf } from "./layout";
import { BAY, STOREY, signTexture } from "./surfaces";

const at = (geometry, x, y, z, ry = 0) => {
  if (ry) geometry.rotateY(ry);
  return geometry.translate(x, y, z);
};
const block = (x, y, z, w, h, d, ry = 0) => at(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry);
const rod = (x, y, z, r, h, sides = 14) => at(new THREE.CylinderGeometry(r, r, h, sides), x, y + h / 2, z);
const lying = (x, y, z, r, length, along = "x", sides = 18) => {
  const geometry = new THREE.CylinderGeometry(r, r, length, sides);
  if (along === "x") geometry.rotateZ(Math.PI / 2);
  else geometry.rotateX(Math.PI / 2);
  return geometry.translate(x, y, z);
};

/** Four walls with whole bays and storeys, whatever their size. */
const walls = (x, y, z, w, h, d) => {
  const sides = [[w, x, z + d / 2, 0], [w, x, z - d / 2, Math.PI], [d, x + w / 2, z, Math.PI / 2], [d, x - w / 2, z, -Math.PI / 2]];
  return sides.map(([length, cx, cz, turn]) => {
    const geometry = new THREE.PlaneGeometry(length, h);
    const { uv } = geometry.attributes;
    const bays = Math.max(1, Math.round(length / BAY));
    const storeys = Math.max(1, Math.round(h / STOREY));
    for (let n = 0; n < uv.count; n += 1) uv.setXY(n, uv.getX(n) * bays, uv.getY(n) * storeys);
    geometry.rotateY(turn);
    return geometry.translate(cx, y + h / 2, cz);
  });
};
const roundWall = (x, y, z, r, h) => {
  const geometry = new THREE.CylinderGeometry(r, r, h, 40, 1, true);
  const { uv } = geometry.attributes;
  const bays = Math.max(3, Math.round((2 * Math.PI * r) / BAY));
  const storeys = Math.max(1, Math.round(h / STOREY));
  for (let n = 0; n < uv.count; n += 1) uv.setXY(n, uv.getX(n) * bays, uv.getY(n) * storeys);
  return geometry.translate(x, y + h / 2, z);
};
/** World-sized UVs seen from above, for ground and roofs. */
export const groundUv = (geometry, tile) => {
  const { position, uv } = geometry.attributes;
  for (let n = 0; n < uv.count; n += 1) uv.setXY(n, position.getX(n) / tile, position.getZ(n) / tile);
  return geometry;
};
export const slab = (x, y, z, w, d, h = 0.1, tile = 8) => groundUv(block(x, y, z, w, h, d), tile);

/** Collects geometry by material and gives one mesh each. */
export const createBatch = (surfaces) => {
  const lists = new Map();
  const add = (material, ...geometries) => {
    if (!lists.has(material)) lists.set(material, []);
    lists.get(material).push(...geometries.flat().map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry)));
  };
  return {
    add: (name, ...geometries) => add(surfaces.flat[name], ...geometries),
    wall: (kind, ...geometries) => add(surfaces.wall(kind), ...geometries),
    material: add,
    build: (group, { cast = true, receive = true } = {}) => {
      lists.forEach((geometries, material) => {
        const merged = mergeGeometries(geometries);
        geometries.forEach((geometry) => geometry.dispose());
        if (!merged) return;
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = cast && !material.transparent;
        mesh.receiveShadow = receive;
        group.add(mesh);
      });
      return group;
    },
  };
};

// ------------------------------------------------------------------- roofs

const saw = (batch, m, style) => {
  const teeth = Math.max(2, Math.round(m.w / 8));
  const step = m.w / teeth;
  const rise = style === "brick" ? 3 : 2.2;
  for (let n = 0; n < teeth; n += 1) {
    const x0 = m.x - m.w / 2 + n * step;
    const y = m.y + m.h;
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(step, 0), new THREE.Vector2(step - 0.4, rise)]);
    const tooth = new THREE.ExtrudeGeometry(shape, { depth: m.d, bevelEnabled: false });
    batch.add("roof", tooth.translate(x0, y, m.z - m.d / 2));
    const pane = new THREE.PlaneGeometry(m.d * 0.94, rise * 0.8);
    batch.add("glass", pane.rotateY(Math.PI / 2).rotateZ(0.16).translate(x0 + step - 0.12, y + rise * 0.5, m.z));
  }
};
const units = (batch, m, count) => {
  for (let n = 0; n < count; n += 1) {
    const x = m.x - m.w * 0.32 + ((n * 0.37) % 1) * m.w * 0.64;
    const z = m.z - m.d * 0.25 + ((n * 0.61) % 1) * m.d * 0.5;
    batch.add("steel", block(x, m.y + m.h + 0.1, z, 2.4, 1.3, 1.7));
    batch.add("dark", rod(x, m.y + m.h + 1.4, z, 0.55, 0.12, 12));
  }
};
const solar = (batch, m, style) => {
  if (style !== "modern") return units(batch, m, 2);
  const cols = Math.floor((m.w - 2) / 2.3);
  const rows = Math.floor((m.d - 2) / 2.6);
  for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) {
    const panel = new THREE.BoxGeometry(2, 0.08, 1.5).rotateX(0.3);
    batch.add("solar", panel.translate(m.x - ((cols - 1) * 2.3) / 2 + i * 2.3, m.y + m.h + 0.65, m.z - ((rows - 1) * 2.6) / 2 + j * 2.6));
  }
  return undefined;
};
const garden = (batch, m) => {
  batch.add("lawn", slab(m.x, m.y + m.h + 0.1, m.z, m.w - 2, m.d - 2, 0.2, 9));
  for (let n = 0; n < 5; n += 1) batch.add("lawn", at(new THREE.IcosahedronGeometry(0.9, 1), m.x - m.w * 0.36 + (n / 4) * m.w * 0.72, m.y + m.h + 0.9, m.z - m.d * 0.3));
};
const ROOFS = {
  flat: (batch, m) => units(batch, m, 1),
  plant: (batch, m) => units(batch, m, Math.max(2, Math.round((m.w * m.d) / 110))),
  chill: (batch, m) => { for (let n = 0; n < Math.floor(m.w / 3.4); n += 1) { batch.add("steel", block(m.x - m.w / 2 + 2 + n * 3.4, m.y + m.h + 0.1, m.z, 2.6, 1.5, Math.min(3.2, m.d - 1.6))); batch.add("dark", rod(m.x - m.w / 2 + 2 + n * 3.4, m.y + m.h + 1.6, m.z, 0.95, 0.14, 16)); } },
  lights: (batch, m) => { for (let n = 0; n < Math.floor(m.w / 6); n += 1) batch.add("glass", block(m.x - m.w / 2 + 3.4 + n * 6, m.y + m.h + 0.1, m.z, 1.8, 0.7, m.d - 5)); },
  deck: (batch, m) => { batch.add("paving", slab(m.x, m.y + m.h + 0.1, m.z, m.w - 1.6, m.d - 1.6, 0.08, 5)); units(batch, { ...m, w: m.w * 0.5 }, 1); },
  solar, garden,
  saw,
  mast: (batch, m) => { batch.add("steel", rod(m.x + 3, m.y + m.h, m.z, 0.12, 9, 8), block(m.x + 3, m.y + m.h + 6, m.z, 2.4, 0.08, 0.08), block(m.x + 3, m.y + m.h + 8, m.z, 0.08, 0.08, 1.8)); batch.add("team", block(m.x + 2.1, m.y + m.h + 6.1, m.z, 0.5, 0.3, 0.3)); },
};

const boxModule = (batch, m, style) => {
  batch.wall(m.wall, walls(m.x, m.y, m.z, m.w, m.h, m.d));
  const top = m.y + m.h;
  batch.add("roof", slab(m.x, top, m.z, m.w, m.d, 0.1, 8));
  // Parapet, and the team's line along the front.
  const edge = style === "brick" ? "concrete" : "white";
  batch.add(edge, block(m.x, top - 0.1, m.z + m.d / 2, m.w + 0.3, 0.7, 0.3), block(m.x, top - 0.1, m.z - m.d / 2, m.w + 0.3, 0.7, 0.3), block(m.x + m.w / 2, top - 0.1, m.z, 0.3, 0.7, m.d), block(m.x - m.w / 2, top - 0.1, m.z, 0.3, 0.7, m.d));
  batch.add("team", block(m.x, top - 0.55, m.z + m.d / 2 + 0.03, m.w + 0.32, 0.28, 0.32));
  if (m.y === 0) batch.add("concrete", block(m.x, 0, m.z, m.w + 0.5, 0.35, m.d + 0.5));
  ROOFS[m.roof]?.(batch, m, style);
  for (let n = 0; n < (m.docks || 0); n += 1) {
    const x = m.x - m.w / 2 + (m.w * (n + 0.7)) / ((m.docks || 1) + 0.4);
    batch.add("dark", block(x, 0.3, m.z + m.d / 2 - 0.05, 4.4, 4.6, 0.25));
    batch.add("white", ...[0, 1, 2, 3, 4].map((row) => block(x, 0.6 + row * 0.85, m.z + m.d / 2 + 0.05, 4, 0.62, 0.12)));
  }
  for (let n = 0; n < (m.garages || 0); n += 1) batch.add("dark", block(m.x - m.w / 2 + (m.w * (n + 0.5)) / m.garages, 0.2, m.z + m.d / 2 - 0.05, m.w / m.garages - 1.1, 3.4, 0.25));
  if (m.entrance) {
    batch.add("white", block(m.x, 3.3, m.z + m.d / 2 + 1.6, 7, 0.28, 3.4));
    batch.add("steel", rod(m.x - 3, 0, m.z + m.d / 2 + 3, 0.12, 3.3, 8), rod(m.x + 3, 0, m.z + m.d / 2 + 3, 0.12, 3.3, 8));
    batch.add("glass", block(m.x, 0.2, m.z + m.d / 2 + 0.06, 4.4, 2.9, 0.12));
  }
};

const drumModule = (batch, m) => {
  batch.wall(m.wall, roundWall(m.x, m.y, m.z, m.r, m.h));
  const top = m.y + m.h;
  batch.add("roof", groundUv(rod(m.x, top, m.z, m.r + 0.15, 0.2, 40), 8));
  batch.add("team", at(new THREE.CylinderGeometry(m.r + 0.18, m.r + 0.18, 0.35, 40, 1, true), m.x, top - 0.4, m.z));
  if (m.roof === "dome") batch.add("glass", at(new THREE.SphereGeometry(m.r * 0.94, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1), m.x, top + 0.2, m.z));
  if (m.roof === "fan") {
    batch.add("dark", rod(m.x, top + 0.2, m.z, m.r * 0.8, 0.5, 32));
    batch.add("steel", ...[0, 1, 2, 3].map((n) => at(new THREE.BoxGeometry(m.r * 1.5, 0.12, 0.7), m.x, top + 0.8, m.z, (n * Math.PI) / 4)));
  }
};

const SHAPES = {
  box: boxModule,
  drum: drumModule,
  // The closed circuit of a wind tunnel: two straights, four elbows with their flanges and the fan section.
  duct: (batch, m) => {
    const [hw, hd, y] = [m.w / 2 - m.r, m.d / 2 - m.r, m.r + 0.9];
    const steel = [lying(m.x, y, m.z - hd, m.r, hw * 2, "x", 28), lying(m.x, y, m.z + hd, m.r * 0.72, hw * 2, "x", 28), lying(m.x - hw, y, m.z, m.r, hd * 2, "z", 28), lying(m.x + hw, y, m.z, m.r * 0.86, hd * 2, "z", 28)];
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => steel.push(at(new THREE.SphereGeometry(m.r * 1.06, 24, 16), m.x + sx * hw, y, m.z + sz * hd))));
    batch.wall("steel", steel);
    const rings = [];
    for (let n = -3; n <= 3; n += 1) rings.push(at(new THREE.TorusGeometry(m.r + 0.04, 0.14, 8, 32).rotateY(Math.PI / 2), m.x + (n * hw) / 3.6, y, m.z - hd));
    batch.add("white", rings);
    batch.add("team", lying(m.x - hw * 0.35, y, m.z - hd, m.r + 0.1, 2.6, "x", 28));
    for (let n = -3; n <= 3; n += 1) batch.add("concrete", block(m.x + (n * hw) / 3.2, 0, m.z - hd, 0.7, 1.6, 3.4), block(m.x + (n * hw) / 3.2, 0, m.z + hd, 0.7, 1.9, 2.6));
  },
  chillers: (batch, m) => {
    batch.add("concrete", block(m.x, 0, m.z, m.w, 0.25, m.d));
    for (let n = 0; n < m.n; n += 1) {
      const z = m.z - m.d / 2 + ((n + 0.5) * m.d) / m.n;
      batch.add("steel", block(m.x, 0.25, z, m.w - 1, m.h - 0.6, m.d / m.n - 0.7));
      batch.add("dark", rod(m.x - 0.9, m.h - 0.3, z, 0.8, 0.16, 18), rod(m.x + 0.9, m.h - 0.3, z, 0.8, 0.16, 18));
    }
  },
  tanks: (batch, m) => {
    batch.add("concrete", block(m.x, 0, m.z, m.w, 0.25, m.d));
    for (let n = 0; n < m.n; n += 1) {
      const x = m.x - m.w / 2 + ((n + 0.5) * m.w) / m.n;
      const r = Math.min(m.w / m.n, m.d) * 0.4;
      batch.add("white", rod(x, 0.25, m.z, r, m.h - r - 0.25, 24), at(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), x, m.h - r, m.z));
      batch.add("team", rod(x, m.h * 0.55, m.z, r + 0.02, 0.35, 24));
    }
    batch.add("steel", block(m.x, m.h * 0.7, m.z + m.d * 0.4, m.w, 0.1, 0.5));
  },
  stacks: (batch, m) => {
    for (let n = 0; n < m.n; n += 1) {
      const x = m.x - m.w / 2 + ((n + 0.5) * m.w) / m.n;
      batch.add("steel", rod(x, 0, m.z, 0.62, m.h, 18));
      batch.add("dark", rod(x, m.h, m.z, 0.72, 0.5, 18));
      batch.add("team", rod(x, m.h - 1.6, m.z, 0.64, 0.7, 18));
    }
    batch.add("steel", block(m.x, 3, m.z, m.w * 0.7, 0.14, 0.14), block(m.x, 7, m.z, m.w * 0.7, 0.14, 0.14));
  },
  autoclaves: (batch, m) => {
    batch.add("concrete", block(m.x, 0, m.z, m.w, 0.25, m.d));
    for (let n = 0; n < m.n; n += 1) {
      const x = m.x - m.w / 2 + ((n + 0.5) * m.w) / m.n;
      const length = m.w / m.n - 2.4;
      batch.add("white", lying(x, 2, m.z, 1.35, length, "x", 28), at(new THREE.SphereGeometry(1.35, 24, 14), x - length / 2, 2, m.z));
      batch.add("team", lying(x + length / 2 + 0.15, 2, m.z, 1.5, 0.35, "x", 28));
      batch.add("dark", block(x - 1.4, 0.2, m.z, 0.5, 0.9, 2.2), block(x + 1.4, 0.2, m.z, 0.5, 0.9, 2.2));
    }
  },
  radome: (batch, m) => {
    batch.add("white", at(new THREE.IcosahedronGeometry(m.r, 3), m.x, m.y + m.r, m.z));
    batch.add("steel", rod(m.x, m.y - 0.2, m.z, m.r * 0.72, 0.8, 24));
  },
  dishes: (batch, m) => {
    for (let n = 0; n < m.n; n += 1) {
      const z = m.z - m.d / 2 + ((n + 0.5) * m.d) / m.n;
      batch.add("steel", rod(m.x, 0, z, 0.16, 1.8, 10));
      batch.add("white", at(new THREE.SphereGeometry(1.4, 22, 8, 0, Math.PI * 2, 0, 0.85).rotateX(-2.3), m.x, 3.1, z));
    }
  },
  terrace: (batch, m) => {
    batch.add("timber", slab(m.x, 0, m.z, m.w, m.d, 0.3, 4));
    for (let n = 0; n < 5; n += 1) {
      const x = m.x - m.w / 2 + 2.4 + (n * (m.w - 4.8)) / 4;
      const z = m.z + (n % 2 ? 2 : -1.5);
      batch.add("steel", rod(x, 0.3, z, 0.06, 2.5, 6));
      batch.add(n % 2 ? "white" : "team", at(new THREE.ConeGeometry(1.7, 0.7, 8), x, 3, z));
      batch.add("white", rod(x, 0.3, z, 0.7, 0.75, 14));
    }
  },
  fountain: (batch, m) => {
    batch.add("paving", groundUv(rod(m.x, 0, m.z, m.r + 1, 0.12, 36), 5));
    batch.add("concrete", rod(m.x, 0, m.z, m.r, 0.55, 36));
    batch.add("water", rod(m.x, 0.5, m.z, m.r - 0.35, 0.12, 36));
    batch.add("team", rod(m.x, 0.5, m.z, 0.35, 1.7, 12));
  },
  pool: (batch, m) => {
    batch.add("paving", slab(m.x, 0, m.z, m.w, m.d, 0.16, 5));
    batch.add("water", block(m.x, 0.1, m.z, m.w - 2.4, 0.1, m.d - 2.4));
  },
  court: (batch, m) => {
    batch.add("team", slab(m.x, 0, m.z, m.w, m.d, 0.1, 9));
    const line = (x, z, w, d) => block(m.x + x, 0.1, m.z + z, w, 0.03, d);
    batch.add("white", line(0, 0, 0.12, m.d - 2), line(0, m.d / 2 - 1, m.w - 2, 0.12), line(0, 1 - m.d / 2, m.w - 2, 0.12), line(m.w / 2 - 1, 0, 0.12, m.d - 2), line(1 - m.w / 2, 0, 0.12, m.d - 2));
    [-1, 1].forEach((side) => { batch.add("steel", rod(m.x + side * (m.w / 2 - 0.5), 0, m.z, 0.1, 3.4, 8)); batch.add("white", block(m.x + side * (m.w / 2 - 1), 2.9, m.z, 0.08, 1.1, 1.8)); });
  },
  // A stretch of pit lane with its boxes, where the crew trains.
  pitbox: (batch, m) => {
    batch.add("asphalt", slab(m.x, 0, m.z, m.w, m.d, 0.08, 10));
    const line = (x, z, w, d, tone = "white") => batch.add(tone, block(m.x + x, 0.08, m.z + z, w, 0.02, d));
    line(0, m.d / 2 - 0.5, m.w, 0.2);
    const boxes = Math.max(1, Math.round(m.w / 8));
    for (let n = 0; n < boxes; n += 1) {
      const x = -m.w / 2 + ((n + 0.5) * m.w) / boxes;
      [[0, 1.3, 5.6, 0.14], [0, -1.3, 5.6, 0.14], [2.8, 0, 0.14, 2.6], [-2.8, 0, 0.14, 2.6]].forEach(([dx, dz, w, d]) => line(x + dx, dz - 0.6, w, d, n % 2 ? "white" : "team"));
      for (const dx of [-1.7, 1.7]) for (const dz of [-1.1, 1.1]) batch.add("dark", lying(m.x + x + dx, 0.42, m.z + dz - 0.6, 0.34, 0.34, "z", 16));
      batch.add("team", block(m.x + x, 0.3, m.z - 0.6, 4.2, 0.35, 0.8), block(m.x + x + 2, 0.18, m.z - 0.6, 0.4, 0.1, 1.8), block(m.x + x - 2.1, 0.75, m.z - 0.6, 0.35, 0.4, 1));
    }
  },
};

export const drawModule = (batch, module, style) => SHAPES[module.shape](batch, module, style);

// ------------------------------------------------------------------- works

const SITE_HEIGHT = 4;
const steelFrame = (batch, m, share) => {
  const [cols, rows] = [Math.max(2, Math.round(m.w / BAY)), Math.max(2, Math.round(m.d / BAY))];
  const floors = Math.max(1, Math.round(m.h / STOREY));
  const height = m.h * share;
  for (let i = 0; i <= cols; i += 1) for (let j = 0; j <= rows; j += 1) {
    if (i > 0 && i < cols && j > 0 && j < rows) continue;
    batch.add("concrete", block(m.x - m.w / 2 + (i * m.w) / cols, m.y, m.z - m.d / 2 + (j * m.d) / rows, 0.45, height, 0.45));
  }
  for (let n = 1; n <= floors; n += 1) if ((n / floors) * m.h <= height + 0.1) batch.add("concrete", block(m.x, m.y + (n * m.h) / floors - 0.25, m.z, m.w, 0.25, m.d));
};
const scaffold = (batch, m, height) => {
  const face = (length, place) => {
    const posts = Math.max(2, Math.round(length / 2.6));
    for (let n = 0; n <= posts; n += 1) batch.add("scaffold", ...[0.5, 1.5].map((out) => place(-length / 2 + (n * length) / posts, out, 0.09, height, 0.09, m.y)));
    for (let y = 2; y <= height; y += 2) batch.add("timber", place(0, 1, length, 0.08, 1, m.y + y));
  };
  face(m.w, (along, out, w, h, d, y) => block(m.x + along, y, m.z + m.d / 2 + out, w, h, d));
  face(m.d, (along, out, w, h, d, y) => block(m.x + m.w / 2 + out, y, m.z + along, d, h, w));
  const net = new THREE.PlaneGeometry(m.w * 0.55, height * 0.8);
  batch.add("netting", net.translate(m.x - m.w * 0.2, m.y + height * 0.5, m.z + m.d / 2 + 1.65));
};

/** The module under way, as far as it has got. */
const drawSite = (batch, module, stage, style) => {
  const m = { ...module, h: Math.max(module.h, 1) };
  const solid = m.shape === "box" || m.shape === "drum";
  if (m.y === 0) {
    batch.add("dirt", slab(m.x, 0, m.z, m.w + 3, m.d + 3, 0.12, 9));
    for (let n = 0; n < 3; n += 1) batch.add("dirt", at(new THREE.ConeGeometry(1.7 - n * 0.3, 1.2, 9), m.x + m.w / 2 - n * 2.2, 0.6, m.z - m.d / 2 - 0.6));
  }
  if (stage === "ground") {
    if (m.y > 0) return;
    batch.add("concrete", block(m.x, 0.12, m.z + m.d / 2, m.w, 0.35, 0.6), block(m.x, 0.12, m.z - m.d / 2, m.w, 0.35, 0.6), block(m.x + m.w / 2, 0.12, m.z, 0.6, 0.35, m.d), block(m.x - m.w / 2, 0.12, m.z, 0.6, 0.35, m.d));
    batch.add("steel", ...[0, 1, 2, 3, 4, 5].map((n) => rod(m.x - m.w / 2 + (n * m.w) / 5, 0.4, m.z + (n % 2 ? 0 : m.d / 2), 0.05, 1.4, 5)));
    return;
  }
  if (!solid) {
    if (stage === "fitout") drawModule(batch, module, style);
    else batch.add("concrete", block(m.x, 0.1, m.z, m.w, 0.3, m.d));
    return;
  }
  if (stage === "frame") {
    steelFrame(batch, m, 0.75);
    return;
  }
  drawModule(batch, stage === "fitout" ? module : { ...module, h: m.h * 0.6, roof: null, sign: false, entrance: false, docks: 0 }, style);
  if (stage === "facade") steelFrame(batch, m, 1);
  scaffold(batch, m, stage === "facade" ? m.h + 1 : m.h * 0.7);
};

/** A tower crane that slews over the works: { group, jib, trolley, hook, reach }. */
const createCrane = (surfaces, height, reach) => {
  const group = new THREE.Group();
  const mast = createBatch(surfaces);
  mast.add("concrete", block(0, 0, 0, 3, 0.8, 3));
  [-0.6, 0.6].forEach((x) => [-0.6, 0.6].forEach((z) => mast.add("crane", block(x, 0.8, z, 0.16, height, 0.16))));
  for (let y = 1.4; y < height; y += 1.6) mast.add("crane", block(0, y, 0.6, 1.3, 0.1, 0.1), block(0, y, -0.6, 1.3, 0.1, 0.1), block(0.6, y, 0, 0.1, 0.1, 1.3), at(new THREE.BoxGeometry(0.09, 2, 0.09).rotateZ(0.65), 0, y + 0.8, 0.6), at(new THREE.BoxGeometry(0.09, 2, 0.09).rotateX(0.65), 0.6, y + 0.8, 0));
  mast.build(group);
  const jib = new THREE.Group();
  const arm = createBatch(surfaces);
  arm.add("crane", block(reach / 2 - 3, 0, 0.45, reach + 8, 0.14, 0.14), block(reach / 2 - 3, 0, -0.45, reach + 8, 0.14, 0.14), block(reach / 2, 1, 0, reach, 0.14, 0.14), block(0, 0, 0, 0.3, 4.4, 0.3));
  for (let x = 0; x < reach; x += 1.5) arm.add("crane", at(new THREE.BoxGeometry(0.08, 1.35, 0.08).rotateZ(0.6), x + 0.7, 0.55, 0.22), at(new THREE.BoxGeometry(0.08, 1.35, 0.08).rotateZ(-0.6), x + 0.7, 0.55, -0.22));
  arm.add("concrete", block(-6, -1.2, 0, 2, 1.6, 1.3));
  arm.add("white", block(1.1, -1.7, 0.9, 1.5, 1.7, 1.2));
  arm.build(jib);
  jib.position.y = height + 0.8;
  const trolley = new THREE.Group();
  const load = createBatch(surfaces);
  load.add("dark", block(0, -0.2, 0, 0.9, 0.3, 0.9), block(0, -height * 0.45, 0, 0.05, height * 0.45, 0.05));
  load.add("steel", block(0, -height * 0.45 - 0.5, 0, 3.4, 0.4, 0.5));
  load.build(trolley);
  jib.add(trolley);
  group.add(jib);
  return { group, jib, trolley, reach };
};

const fence = (batch, m) => {
  const [w, d] = [m.w + 6, m.d + 6];
  const board = (x, z, length, turn) => {
    const count = Math.round(length / 2.4);
    for (let n = 0; n < count; n += 1) {
      const along = -length / 2 + (n + 0.5) * (length / count);
      batch.add(n % 4 === 0 ? "team" : "white", turn ? block(x, 0, z + along, 0.08, 2, length / count - 0.05) : block(x + along, 0, z, length / count - 0.05, 2, 0.08));
    }
  };
  board(m.x, m.z + d / 2, w, false);
  board(m.x + w / 2, m.z, d, true);
};

/**
 * One building of the site. state: { level, works: { stage } | null, condition }. The group carries what has to move
 * (`cranes`) and the name of its team on the wall that has one.
 */
export const createBuilding = ({ id, level, works, style, surfaces, name, ink }) => {
  const plot = PLOTS[id];
  const group = new THREE.Group();
  group.position.set(plot.x, 0, plot.z);
  const { built, next } = modulesOf(id, level, Boolean(works));
  const batch = createBatch(surfaces);
  if (built.length || next.length) batch.add("paving", slab(0, 0, 0, plot.w, plot.d, 0.06, 6));
  built.forEach((module) => drawModule(batch, module, style));
  const cranes = [];
  next.forEach((module) => drawSite(batch, module, works.stage, style));
  if (next.length) {
    const main = next[0];
    if (main.y === 0) fence(batch, main);
    batch.add("white", block(-plot.w / 2 + 3, 0.06, plot.d / 2 - 1.5, 5, 2.5, 2.3));
    batch.add("team", block(-plot.w / 2 + 3, 1.9, plot.d / 2 - 0.34, 5, 0.3, 0.06));
    const crane = createCrane(surfaces, Math.max(17, main.y + main.h + 9), Math.max(13, main.w * 0.7));
    crane.group.position.set(main.x - main.w / 2 - 2.2, 0, main.z - main.d / 2 - 2.2);
    group.add(crane.group);
    cranes.push(crane);
  }
  batch.build(group);
  const signs = built.filter((module) => module.sign);
  const front = signs[signs.length - 1];
  if (front && name) {
    const width = Math.min(front.w * 0.6, 20);
    const material = surfaces.keep(new THREE.MeshStandardMaterial({ map: signTexture(name, ink), transparent: true, roughness: 0.6 }));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), material);
    sign.position.set(front.x, front.y + front.h - Math.min(2.2, front.h * 0.3), front.z + front.d / 2 + 0.12);
    group.add(sign);
  }
  group.userData = { id, cranes };
  return group;
};
export { SITE_HEIGHT };
