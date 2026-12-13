/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. Georeferenced road and landscape. */
import * as THREE from "three";
import { roadMaterials } from "./roadMaterials";
import { coverAt, coverTint } from "./cover";
import { roadProfile, roadElevation, oval, groundHeight } from "./roadTerrain";
export { groundHeight, roadClearance } from "./roadTerrain";

const palette = {
  grassland: [0x66823e, 0x92a753],
  forest: [0x405e32, 0x73914a],
  desert: [0xc79e6d, 0xe7ca98],
  urban: [0x8c8981, 0xaca89e],
  coast: [0x778d54, 0xadc07b],
};

// Indexed by the offline land-cover classes. Warm, dry fields, woodland,
// mineral ground and water each have their own aerial colour range.
const land = [null, [0x193522, 0x527543], [0x537b39, 0x9ca74d], [0x7f7838, 0xcbb475],
  [0x6a6b69, 0xa39e92], [0xb89668, 0xefd2a2], [0x405e32, 0x8c894c],
  [0x1d4855, 0x3f8280], [0x55595d, 0x888a90]].map(pair => pair?.map(c => new THREE.Color(c)));

function landscape(grid, style, material, terrain) {
  const { n, step, heights } = grid;
  const [a, b] = (palette[style] || palette.grassland).map(c => new THREE.Color(c));
  const color = new THREE.Color();
  const background = new THREE.Color();
  const positions = new Float32Array(n * n * 3);
  const colors = new Float32Array(positions.length);
  const index = new (n * n > 65535 ? Uint32Array : Uint16Array)((n - 1) ** 2 * 6);
  let cursor = 0;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const i = row * n + col;
      const x = grid.x + col * step;
      const z = grid.z + row * step;
      positions[3 * i] = x;
      positions[3 * i + 1] = heights[i];
      positions[3 * i + 2] = z;
      const pair = land[coverAt(terrain, x, z)];
      const variation = coverTint(x, z);
      background.lerpColors(a, b, variation);
      const rim = step * Math.min(row, col, n - 1 - row, n - 1 - col);
      const blend = THREE.MathUtils.smoothstep(rim, 0, 360);
      color.lerpColors(pair?.[0] || a, pair?.[1] || b, variation).lerp(background, 1 - blend).toArray(colors, 3 * i);
      if (row === n - 1 || col === n - 1) continue;
      index[cursor++] = i;
      index[cursor++] = i + n;
      index[cursor++] = i + 1;
      index[cursor++] = i + n;
      index[cursor++] = i + n + 1;
      index[cursor++] = i + 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  // Soften the 256-cell cover mask between neighbouring terrain vertices.
  for (let pass = 0; pass < 2; pass++) {
    const source = colors.slice();
    for (let j = 1; j < n - 1; j++) {
      for (let k = (j * n + 1) * 3; k < ((j + 1) * n - 1) * 3; k++) {
        colors[k] = (4 * source[k] + source[k - 3] + source[k + 3] + source[k - 3 * n] + source[k + 3 * n]) / 8;
      }
    }
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = "atlas-terrain";
  mesh.receiveShadow = true;
  return mesh;
}

function protection(site, frames, group, strip, material) {
  const half = site.width / 2;
  const concrete = oval(site) || site.kind === "street";
  const dirt = site.surface === "dirt";
  const fenced = !dirt && site.kind !== "hill";
  const wall = concrete ? 1.16 : 0.88;
  const top = fenced ? wall + (concrete ? 2.95 : 1.92) : wall;
  const posts = [];
  for (const side of [-1, 1]) {
    const verge = f => side > 0 ? f.right : f.left;
    const edge = f => side * verge(f);
    const aggregate = concrete ? 0x7f8080 : dirt ? 0x9b7853 : 0xcbb998;
    strip("shoulder", f => {
      const border = side * (half + 0.8);
      const rim = edge(f) + side * (f.bridge ? 0.14 : 1.5);
      const y = groundHeight(site, f.x + f.nx * rim, f.z + f.nz * rim);
      const skirt = f.bridge ? -0.84 : y - roadElevation(site, f, rim) - 0.36;
      const color = !concrete && !dirt && verge(f) - half < 5
        ? palette[site.landscape]?.[0] || 0x748649 : aggregate;
      return [
        [side * half, 0, 0, dirt ? aggregate : 0x777777],
        [border, 0, 0, concrete || dirt ? aggregate : 0x828579],
        [edge(f), 0, 0, color],
        [rim, skirt, 0, f.bridge ? 0x757570 : color],
      ];
    });

    if (concrete) {
      strip("concrete", f => {
        const d = edge(f);
        const p = (t, h, color) => [d + side * t, h, 0, color];
        return [
          p(-0.2, 0, 0x77746f), p(-0.11, 0.32, 0xc6c6bf),
          p(-0.08, wall - 0.15, 0xe7e5df), p(-0.08, wall - 0.14, 0xb62826),
          p(-0.08, wall, 0xd83929), p(0.18, wall, 0xe3e1d9), p(0.23, -0.33, 0x958f84),
        ];
      });
    } else if (dirt) {
      for (const y of [0.26, 0.66]) strip("wood", f => [[edge(f), y], [edge(f), y + 0.16]]);
    } else {
      strip("steel", f => Array.from({ length: 10 }, (_, j) => [
        edge(f) - side * (j % 3 === 0 ? 0.02 : 0.12), 0.16 + j * 0.08,
      ]));
    }
    if (fenced) {
      strip("wire", f => [
        [edge(f), wall, 0],
        [edge(f), top - 0.48, (top - wall - 0.48) / 0.35],
        [edge(f) - side * 0.29, top, (top - wall) / 0.35],
      ], 0.35);
      strip("steel", f => [[edge(f) - side * 0.29, top], [edge(f) - side * 0.29, top + 0.07]]);
    }
    frames.forEach((f, index) => {
      if (site.closed && index === frames.length - 1) return;
      const d = edge(f);
      posts.push(new THREE.Matrix4().makeTranslation(
        f.x + f.nx * d, roadElevation(site, f, d) + (top - (fenced ? 0.48 : 0)) / 2, f.z + f.nz * d,
      ));
    });
  }
  const geo = new THREE.BoxGeometry(0.12, top - (fenced ? 0.48 : 0), 0.12);
  const mesh = new THREE.InstancedMesh(geo, material(dirt ? "wood" : "steel"), posts.length);
  posts.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.name = "atlas-posts";
  group.add(mesh);

  // Open courses have two exposed ends. Continue each across a short
  // gravel slope to avoid seeing the gap underneath the cut terrain.
  if (!site.closed) {
    for (const side of [-1, 1]) {
      const f = side < 0 ? frames[0] : frames[frames.length - 1];
      const end = { ...f, x: f.x + 3 * side * f.nz, z: f.z - 3 * side * f.nx };
      strip("shoulder", (row, i) => [-f.left, -half - 0.8, -half, 0, half, half + 0.8, f.right].map(d => {
        const y = groundHeight(site, row.x + d * row.nx, row.z + d * row.nz);
        return [d, i ? y - roadElevation(site, row, d) - 0.18 : 0, 0, 0x9a8d7a];
      }), 1, [f, end]);
    }
  }
}

function gridPaint(site, frames, strip) {
  const length = frames[frames.length - 1].distance;
  const half = site.width / 2;
  const white = 0xfffcf4;
  const sample = s => {
    let i = frames.length - 1;
    while (i > 1 && frames[i - 1].distance > s) i--;
    const a = frames[i - 1];
    const b = frames[i];
    const t = (s - a.distance) / (b.distance - a.distance || 1);
    const blend = key => a[key] + (b[key] - a[key]) * t;
    return { x: blend("x"), y: blend("y"), z: blend("z"), nx: blend("nx"), nz: blend("nz"), slope: blend("slope"), distance: s };
  };
  const rect = (start, end, left, right, tint) => {
    const rows = [sample(start), sample(end)];
    strip("paint", () => [[left, 0.027, 0, tint], [right, 0.027, 1, tint]], 1, rows);
  };
  const columns = 2 * Math.max(3, Math.round(site.width / 0.86));
  const size = site.width / columns;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * size - half;
      const s = length - (3 - row) * size;
      rect(s, s + size, x, x + size, (row + col) % 2 ? white : 0x171719);
    }
  }
  if (!site.closed) {
    rect(0, 0.24, -half, half, white);
    return;
  }
  if (site.surface === "dirt") return;
  const count = Math.min(20, Math.floor(length / 32));
  for (let i = 0; i < count; i++) {
    const s = length - 8 - 7.5 * i;
    const x = half * (i % 2 ? 0.46 : -0.46);
    const w = Math.min(1.34, half * 0.33);
    rect(s - 0.13, s, x - w, x + w, white);
    for (const side of [-1, 1]) {
      const edge = x + w * side;
      rect(s - 1.23, s - 0.13, edge - 0.05, edge + 0.05, white);
    }
  }
}

export function buildRoad(site) {
  const group = new THREE.Group();
  group.name = "atlas-road";
  const { grid, frames } = roadProfile(site);
  const material = roadMaterials(site);
  const { strip, finish } = ribbons(site, frames, group, material);
  group.add(landscape(grid, site.landscape, material("terrain"), site.terrain));
  pavement(site, frames, strip);
  protection(site, frames, group, strip, material);
  gridPaint(site, frames, strip);
  finish();
  return group;
}

// Batch every strip of the same finish into a single draw. A row is a
// cross-section of [lateral metres, lift, U, colour, optional V] samples.
function ribbons(site, frames, group, material) {
  const batches = new Map();
  const length = frames[frames.length - 1].distance;
  function strip(name, section, period = 16, range = frames) {
    if (!batches.has(name)) batches.set(name, { pos: [], colors: [], uv: [], index: [], seams: [] });
    const batch = batches.get(name);
    const start = batch.pos.length / 3;
    const scale = site.closed ? Math.max(1, Math.round(length / period)) / length : 1 / period;
    const color = new THREE.Color();
    range.forEach((f, row) => {
      const columns = section(f, row);
      const stride = columns.length;
      if (site.closed && range === frames && row === range.length - 1) {
        batch.seams.push({ start, end: batch.pos.length / 3, stride });
      }
      columns.forEach(([offset, lift, u = 0, tint = 0xffffff, v = f.distance * scale], col) => {
        const i = batch.pos.length / 3;
        batch.pos.push(f.x + f.nx * offset, roadElevation(site, f, offset) + lift, f.z + f.nz * offset);
        batch.uv.push(u, v);
        color.set(tint).toArray(batch.colors, 3 * i);
        if (row && col) batch.index.push(i - stride - 1, i - stride, i - 1, i - 1, i - stride, i);
      });
    });
  }
  function finish() {
    batches.forEach(({ pos, colors, uv, index, seams }, name) => {
      if (!index.length) return;
      const mat = material(name);
      const geo = new THREE.BufferGeometry();
      geo.setIndex(index);
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      if (mat.map) geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (mat.vertexColors) geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      // The lap needs two distinct UV endpoints but one lighting normal.
      const { normal } = geo.attributes;
      const first = new THREE.Vector3();
      const last = new THREE.Vector3();
      for (const { start, end, stride } of seams) {
        for (let i = 0; i < stride; i++) {
          first.fromBufferAttribute(normal, start + i);
          last.fromBufferAttribute(normal, end + i);
          first.add(last).normalize();
          normal.setXYZ(start + i, first.x, first.y, first.z);
          normal.setXYZ(end + i, first.x, first.y, first.z);
        }
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = "atlas-" + name;
      mesh.receiveShadow = true;
      mesh.castShadow = ["concrete", "steel", "wood"].includes(name);
      group.add(mesh);
    });
  }
  return { strip, finish };
}

function pavement(site, frames, strip) {
  const half = site.width / 2;
  const deck = () => [[-half, 0, 0], [0, 0, 0.5], [half, 0, 1]];
  const length = frames[frames.length - 1].distance;
  const mixed = site.surface === "mixed";
  // A mixed venue without per-point surface data has a representative
  // unpaved sector. Keep both transitions on a shared cross-section.
  const from = mixed ? frames.findIndex(f => f.distance >= length * (site.dirt?.[0] ?? 0.36)) : -1;
  const to = mixed ? frames.findIndex(f => f.distance >= length * (site.dirt?.[1] ?? 0.76)) : -1;
  if (from > 0 && to > from) {
    strip("asphalt", deck, 18, frames.slice(0, from + 1));
    strip("dirt", deck, 18, frames.slice(from, to + 1));
    strip("asphalt", deck, 18, frames.slice(to));
  } else {
    strip(site.surface === "dirt" ? "dirt" : "asphalt", deck, 18);
  }
  if (site.surface === "dirt") return;
  for (const side of [-1, 1]) {
    const tint = oval(site) && side < 0 ? 0xf6c02f : 0xf7f6ec;
    const line = () => [[side * half - side * 0.24, 0.014, 0, tint], [side * half - side * 0.06, 0.014, 1, tint]];
    if (mixed && to > from) {
      strip("paint", line, 16, frames.slice(0, from + 1));
      strip("paint", line, 16, frames.slice(to));
    } else strip("paint", line);
    if (oval(site) || site.kind === "hill" || mixed) continue;
    const width = f => Math.min(1, Math.max(0, side * f.bend * 96 - 0.28));
    if (!frames.some(f => width(f))) continue;
    strip("kerb", f => {
      const w = width(f);
      const edge = site.kind === "street" ? 0.72 : 0.92;
      const p = (t, h) => [side * (half + w * edge * t), w * h, t];
      return [p(0, 0.01), p(0.35, 0.09), p(0.84, 0.11), p(1, 0.01)];
    }, 3.2);
  }
}
