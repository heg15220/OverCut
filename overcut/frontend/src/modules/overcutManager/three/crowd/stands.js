/**
 * The stands the crowd sits on (RF-3D-01, RF-3D-02, RF-3D-04), as one shape for every circuit:
 * `{ id, side, slices: [{ f: {x, y, z}, b: {x, y, z} }], profile: [m], profileStepM, seats, procedural }` in world
 * metres (three.js: the simulation's x, y are x, z; y up). `f` is the front row of a cut across the stand, `b` its
 * back row, and `profile` the height of the tread every profileStepM behind the front row.
 *
 *   - Circuit GLBs: the stands measured on the mesh by tools/assets/blender/extract_stands.py
 *     (data/crowd-stands.json, loaded on demand so the main bundle does not carry it).
 *   - Procedural circuits, and GLBs where nothing was detected (status "none"): the main grandstand along the
 *     straight before the line, opposite the pits, and one stand outside each of the slowest corners
 *     (crowd.json procedural), built here as stepped geometry too (proceduralStandGeometry).
 */

import * as THREE from "three";
import { poseAt } from "../../engine/trackGeometry";
import CROWD from "../../data/balance/crowd.json";

let standsData = null;

/** data/crowd-stands.json, once (a chunk of its own). */
export const loadCrowdStands = () => {
  if (!standsData) standsData = import("../../data/crowd-stands.json").then((module) => module.default || module);
  return standsData;
};

/** The capacity of a stand from its shape: seats along every cut times the rows its depth holds. */
export const capacityOf = (slices, data = CROWD) => {
  const S = data.seating;
  let seats = 0;
  for (let k = 0; k + 1 < slices.length; k += 1) {
    const a = slices[k];
    const b = slices[k + 1];
    const along = Math.hypot(b.f.x - a.f.x, b.f.z - a.f.z);
    const depth = (Math.hypot(a.b.x - a.f.x, a.b.z - a.f.z) + Math.hypot(b.b.x - b.f.x, b.b.z - b.f.z)) / 2;
    seats += Math.max(1, Math.floor(along / S.seatPitchM)) * (Math.floor(Math.max(0, depth - S.firstRowM) / S.rowPitchM) + 1);
  }
  return seats;
};

/** One circuit's entry of data/crowd-stands.json (decimetres) as stand descriptors in metres; [] when none. */
export const standsFromEntry = (entry, data = CROWD) => {
  if (!entry || entry.status !== "detected") return [];
  return entry.stands.map((stand) => {
    const s = stand.slices;
    const slices = [];
    for (let k = 0; k + 5 < s.length; k += 6) {
      slices.push({ f: { x: s[k] / 10, y: s[k + 1] / 10, z: s[k + 2] / 10 }, b: { x: s[k + 3] / 10, y: s[k + 4] / 10, z: s[k + 5] / 10 } });
    }
    return {
      id: stand.id,
      side: stand.side,
      slices,
      profile: stand.profile.map((v) => v / 10),
      profileStepM: stand.profileStepM,
      seats: capacityOf(slices, data),
      procedural: false,
    };
  }).filter((stand) => stand.slices.length >= 2);
};

/** The stands of a circuit GLB from data/crowd-stands.json (resolves [] when it has none or no entry). */
export const assetStandsFor = (splineId) =>
  loadCrowdStands().then(
    (all) => standsFromEntry(all && all.circuits ? all.circuits[splineId] : null),
    () => [],
  );

const HALF = 6.5;

/**
 * The procedural stands of a circuit (crowd.json procedural): the main grandstand on the outside of the straight
 * before the line (the pits are on the other side) and a stand outside each of the `slowCorners` slowest corners.
 * `heightAt(share)` puts them on the road's height (a GLB's spline); 0 without it. A cut whose back row would land
 * on another part of the track (a hairpin, a parallel straight) is left out.
 */
export const proceduralStands = (circuit, { heightAt = null } = {}, data = CROWD) => {
  const PR = data.procedural;
  const P = circuit.points || [];
  const pitSide = circuit.pit?.side ?? (circuit.clockwise ? 1 : -1);
  const length = circuit.length || 1;
  const stepShare = 8 / length;
  const clashes = (x, z, keep) => {
    for (let i = 0; i < P.length; i += 3) {
      if (Math.abs(i / P.length - keep) < 60 / length || Math.abs(i / P.length - keep) > 1 - 60 / length) continue;
      if (Math.hypot(P[i].x - x, P[i].y - z) < HALF + 8) return true;
    }
    return false;
  };
  const build = (id, from, to, side, spec) => {
    const depth = spec.rows * PR.rowPitchM;
    const slices = [];
    for (let share = from; share <= to + 1e-9; share += stepShare) {
      const pose = poseAt(circuit, share);
      const sx = -Math.sin(pose.heading) * side;
      const sz = Math.cos(pose.heading) * side;
      const base = heightAt ? heightAt(((share % 1) + 1) % 1) || 0 : 0;
      const f = { x: pose.x + sx * spec.setbackM, y: base + PR.riserM, z: pose.y + sz * spec.setbackM };
      const b = { x: pose.x + sx * (spec.setbackM + depth), y: base + spec.rows * PR.riserM, z: pose.y + sz * (spec.setbackM + depth) };
      if (clashes(b.x, b.z, ((share % 1) + 1) % 1) || clashes(f.x, f.z, ((share % 1) + 1) % 1)) continue;
      slices.push({ f, b });
    }
    if (slices.length < 2) return null;
    const profile = [];
    for (let d = 0; d <= depth + 1e-6; d += 0.5) profile.push(Math.min(spec.rows - 1, Math.floor(d / PR.rowPitchM)) * PR.riserM);
    return { id, side: side > 0 ? "left" : "right", slices, profile, profileStepM: 0.5, seats: capacityOf(slices, data), procedural: true, rows: spec.rows, roof: Boolean(spec.roof) };
  };
  const stands = [];
  const main = build(`${circuit.ref || "circuit"}-main`, PR.main.fromShare, PR.main.toShare, -pitSide, PR.main);
  if (main) stands.push(main);
  const corners = [...(circuit.corners || [])]
    .filter((corner) => Number.isFinite(corner.apex) && Number.isFinite(corner.kmh))
    .filter((corner) => corner.apex > 0.03 && corner.apex < PR.main.fromShare - 0.02)
    .sort((a, b) => a.kmh - b.kmh)
    .slice(0, PR.slowCorners);
  corners.forEach((corner, index) => {
    const stand = build(`${circuit.ref || "circuit"}-c${index + 1}`, corner.apex - PR.corner.spanShare, corner.apex + PR.corner.spanShare, -(corner.sign || 1), PR.corner);
    if (stand) stands.push(stand);
  });
  return stands;
};

/**
 * Stepped geometry for procedural stands: a tread and a riser per row between every two cuts, the front wall, the
 * back wall and, on the main grandstand, a roof on posts. Vertex colours: seats in blocks of the stand's colour.
 */
export const proceduralStandGeometry = (stands, data = CROWD) => {
  const PR = data.procedural;
  const pos = [];
  const col = [];
  const roof = [];
  const colour = new THREE.Color();
  const grey = new THREE.Color("#8d9097");
  const quad = (a, b, c, d, rgb, into = pos, colours = col) => {
    into.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    if (colours) for (let k = 0; k < 6; k += 1) colours.push(rgb.r, rgb.g, rgb.b);
  };
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
  stands.forEach((stand, si) => {
    const rows = stand.rows || Math.max(1, Math.round(stand.profile[stand.profile.length - 1] / PR.riserM) + 1);
    colour.set(PR.seatColours[si % PR.seatColours.length]);
    for (let k = 0; k + 1 < stand.slices.length; k += 1) {
      const A = stand.slices[k];
      const B = stand.slices[k + 1];
      const groundA = A.f.y - PR.riserM;
      const groundB = B.f.y - PR.riserM;
      for (let r = 0; r < rows; r += 1) {
        const t0 = r / rows;
        const t1 = (r + 1) / rows;
        const yA = groundA + (r + 1) * PR.riserM;
        const yB = groundB + (r + 1) * PR.riserM;
        const a0 = { ...lerp(A.f, A.b, t0), y: yA };
        const a1 = { ...lerp(A.f, A.b, t1), y: yA };
        const b0 = { ...lerp(B.f, B.b, t0), y: yB };
        const b1 = { ...lerp(B.f, B.b, t1), y: yB };
        // Tread (seats), then the riser up to it from the row below.
        quad(a0, b0, b1, a1, (k + r) % 4 === 0 ? grey : colour);
        quad({ ...a0, y: yA - PR.riserM }, { ...b0, y: yB - PR.riserM }, b0, a0, grey);
      }
      const topA = groundA + rows * PR.riserM;
      const topB = groundB + rows * PR.riserM;
      // Back wall down to the ground.
      quad({ ...A.b, y: topA }, { ...B.b, y: topB }, { ...B.b, y: groundB }, { ...A.b, y: groundA }, grey);
      if (stand.roof) {
        const h = 3.2;
        const fa = { ...lerp(A.f, A.b, -0.05), y: topA + h };
        const fb = { ...lerp(B.f, B.b, -0.05), y: topB + h };
        const ba = { ...A.b, y: topA + h + 0.8 };
        const bb = { ...B.b, y: topB + h + 0.8 };
        quad(fa, fb, bb, ba, grey, roof, null);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.computeVertexNormals();
  const roofGeometry = new THREE.BufferGeometry();
  roofGeometry.setAttribute("position", new THREE.Float32BufferAttribute(roof, 3));
  roofGeometry.computeVertexNormals();
  return { stands: geometry, roof: roofGeometry };
};

/** Every stand's centre (world metres) and its share of all seats: where the crowd's sound comes from. */
export const standSources = (stands) => {
  const total = stands.reduce((sum, stand) => sum + (stand.seats || 0), 0) || 1;
  return stands.map((stand) => {
    let x = 0;
    let y = 0;
    let z = 0;
    stand.slices.forEach((slice) => {
      x += (slice.f.x + slice.b.x) / 2;
      y += (slice.f.y + slice.b.y) / 2;
      z += (slice.f.z + slice.b.z) / 2;
    });
    const n = stand.slices.length || 1;
    return { id: stand.id, x: x / n, y: y / n, z: z / n, seats: stand.seats || 0, share: (stand.seats || 0) / total };
  });
};
