/**
 * The place of a stop (docs/manager/HUD-PIT.md §11; RF-SIM-12, RF-SIM-04, RF-3D-02, RNF-02, RNF-07, SRS §6): the marks
 * the driver stops on, the booms over the car with their air hoses and lights, the bottles and hoses on the floor before
 * them, the refuelling rig with its hose, and what stands ready by the garage. All from data/balance/pit-crew.json `box`,
 * in the car frame of the crew's group. The still parts are merged into one mesh; the hoses are one mesh, bent anew
 * every frame without allocating.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { byYear } from "../engine/rules";
import { WHEELS } from "../engine/sim/pitStop";
import { PIT_CREW, wheelSide } from "./pitCrew";
import { sharedMaterial } from "./crewLook";
import { inkOn, kitKey } from "./ownKit/kit";
import { kitMaterial, kitTexture } from "./ownKit/textures";

const BOX = PIT_CREW.box;
const v3 = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const tinted = (geometry, color) => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(color);
  const n = flat.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let k = 0; k < n; k += 1) c.toArray(colors, k * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute("uv");
  return flat;
};
/** A round bar between two points. */
const bar = (a, b, radius, color, sides = 12) => {
  const from = new THREE.Vector3(...a);
  const way = new THREE.Vector3(...b).sub(from);
  const length = way.length();
  const geometry = new THREE.CylinderGeometry(radius, radius, length, sides).translate(0, length / 2, 0);
  return tinted(geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate(from.x, from.y, from.z), color);
};
const merged = (parts, material) => {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  parts.forEach((part) => part.dispose());
  return mesh;
};
const paintMaterial = () => sharedMaterial("box|marks", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
const steelMaterial = () => sharedMaterial("box|steel", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }));
const hoseMaterial = () => sharedMaterial("box|hose", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));

/** The marks on the floor in `year`, as flat polygons: null in the seasons without any. */
export const boxMarks = (year, g) => {
  const style = byYear(BOX.marks, year);
  if (!style || style.style === "none") return null;
  const M = BOX.markM;
  const y = 0.012;
  const parts = [];
  const patch = (points) => {
    const position = [];
    for (let k = 1; k + 1 < points.length; k += 1) [points[0], points[k], points[k + 1]].forEach(([x, z]) => position.push(x, y, z));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    // Facing up whichever way the points go round.
    const [a, b, c] = points;
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) {
      const p = geometry.attributes.position.array;
      for (let k = 0; k < p.length; k += 9) for (let i = 0; i < 3; i += 1) [p[k + 3 + i], p[k + 6 + i]] = [p[k + 6 + i], p[k + 3 + i]];
    }
    parts.push(tinted(geometry, style.color));
  };
  const rect = (x0, x1, z0, z1) => patch([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  const w = M.line / 2;
  const half = g.trackHalf + g.tyreHalf + M.sideGap;
  [g.frontX, g.rearX].forEach((x) => [-1, 1].forEach((s) => {
    const [a, b] = [s * half, s * (half + M.wheelTee)];
    rect(x - w, x + w, Math.min(a, b), Math.max(a, b));
    rect(x - 0.3, x + 0.3, Math.min(a, a - s * M.line), Math.max(a, a - s * M.line));
  }));
  // Where the nose stops.
  rect(g.noseX + 0.18, g.noseX + 0.18 + M.line, -0.75, 0.75);
  if (style.style === "painted") {
    const from = g.tailX - M.behind;
    const to = g.noseX + M.ahead;
    for (let x = from; x < to; x += 0.95) {
      const clear = [g.frontX, g.rearX].every((axle) => Math.abs(x + 0.3 - axle) > 0.62);
      if (clear) [-1, 1].forEach((s) => rect(x, Math.min(to, x + 0.6), s * half - w, s * half + w));
    }
    for (let k = 0; k < M.chevrons; k += 1) {
      const x = to + 0.25 + k * 0.42;
      [-1, 1].forEach((s) => patch([[x, 0], [x + 0.16, 0], [x - 0.24, s * 0.62], [x - 0.4, s * 0.62]]));
    }
  }
  const mesh = merged(parts, paintMaterial());
  mesh.name = "box-marks";
  mesh.receiveShadow = true;
  return mesh;
};

/** The team's name on the floor ahead of the box, upright for who drives in. */
const boxName = (year, g, brand) => {
  if (byYear(BOX.marks, year)?.style !== "painted") return null;
  const [w, d] = BOX.markM.name;
  const label = (brand.fullName || "").toUpperCase();
  const sheet = kitTexture(`box|${kitKey(brand)}`, brand, 512, 96, (c, width, height) => {
    c.fillStyle = brand.colors.primary;
    c.fillRect(0, 0, width, height);
    c.fillStyle = inkOn(brand.colors.primary, [brand.colors.secondary]);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.round(height * 0.62)}px Archivo, Arial, sans-serif`;
    c.fillText(label, width / 2, height * 0.54, width * 0.92);
  });
  if (!sheet.texture || !label) return null;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), kitMaterial(sheet, "floor", (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  // Lying down, read from the cockpit: its top further along +x.
  mesh.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  mesh.position.set(g.noseX + BOX.markM.ahead + 0.55 + BOX.markM.chevrons * 0.42 + d / 2, 0.012, 0);
  mesh.receiveShadow = true;
  return mesh;
};

/** The booms: two posts on the garage side with an arm over each axle, joined, and a third to the lights ahead. */
const boxGantry = (g, side, brand, lights) => {
  const G = BOX.gantry;
  const arms = [g.frontX + G.dx[0], g.rearX + G.dx[1]];
  const { primary, secondary } = brand.colors;
  const carbon = "#1a1b1e";
  const h = G.heightM;
  const r = G.armM / 2;
  const post = side * G.postM;
  const end = -side * G.overM;
  const parts = [];
  arms.forEach((x) => {
    parts.push(bar([x, 0, post], [x, h, post], r * 1.5, carbon), bar([x, h, post + side * 0.12], [x, h, end], r, carbon));
    parts.push(bar([x, h, end], [x, h, end + side * 0.3], r * 1.25, primary), bar([x, h, post - side * 0.55], [x, h, post - side * 0.15], r * 1.25, primary));
    parts.push(bar([x, 1.9, post], [x, h, post - side * 0.8], r * 0.5, "#8d9298", 8));
    parts.push(tinted(new THREE.BoxGeometry(0.7, 0.12, 0.7).translate(x, 0.06, post), secondary));
    WHEELS.filter((w) => (w[0] === "f") === (x === arms[0])).forEach((w) => {
      const z = wheelSide(w) * (g.trackHalf + G.hookM);
      parts.push(bar([x, h, z], [x, h - 0.16, z], 0.022, "#8d9298", 8), tinted(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12).translate(x, h - 0.05, z), "#c9a227"));
    });
  });
  parts.push(bar([arms[0], h + r, side * 0.4], [arms[1], h + r, side * 0.4], r * 0.7, carbon));
  if (lights) parts.push(bar([arms[0], h, 0], [lights.x, h, 0], r * 0.8, carbon), bar([lights.x, h, 0], [lights.x, lights.y + 0.08, 0], r * 0.5, carbon));
  const mesh = merged(parts, steelMaterial());
  mesh.name = "box-gantry";
  mesh.castShadow = true;
  return mesh;
};

/**
 * Hoses in one mesh: `set(k, points)` bends hose `k` through `points` (Vector3s, any number up to 8) as a smooth tube
 * lying no lower than the ground; `commit()` uploads. Nothing is allocated after the start.
 */
export const createHoses = (list) => {
  const rings = list.reduce((n, h) => n + (h.segments + 1) * h.sides, 0);
  const position = new Float32Array(rings * 3);
  const normal = new Float32Array(rings * 3);
  const color = new Float32Array(rings * 3);
  const index = [];
  const starts = [];
  let at = 0;
  const c = new THREE.Color();
  list.forEach((h) => {
    starts.push(at);
    c.set(h.color);
    for (let i = 0; i < (h.segments + 1) * h.sides; i += 1) c.toArray(color, (at + i) * 3);
    for (let i = 0; i < h.segments; i += 1) {
      for (let j = 0; j < h.sides; j += 1) {
        const a = at + i * h.sides + j;
        const b = at + i * h.sides + ((j + 1) % h.sides);
        index.push(a, b, a + h.sides, b, b + h.sides, a + h.sides);
      }
    }
    at += (h.segments + 1) * h.sides;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, hoseMaterial());
  mesh.name = "box-hoses";
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const [p, q, t, n, b, last] = Array.from({ length: 6 }, v3);
  const spline = (out, points, u) => {
    const m = points.length - 1;
    const x = Math.min(m - 1e-6, Math.max(0, u * m));
    const k = Math.floor(x);
    const f = x - k;
    const [p0, p1, p2, p3] = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(m, k + 2)]];
    const f2 = f * f;
    const f3 = f2 * f;
    return out.set(0, 0, 0).addScaledVector(p0, -0.5 * f3 + f2 - 0.5 * f).addScaledVector(p1, 1.5 * f3 - 2.5 * f2 + 1).addScaledVector(p2, -1.5 * f3 + 2 * f2 + 0.5 * f).addScaledVector(p3, 0.5 * f3 - 0.5 * f2);
  };
  const set = (k, points) => {
    const h = list[k];
    let i = starts[k] * 3;
    for (let s = 0; s <= h.segments; s += 1) {
      const u = s / h.segments;
      spline(p, points, u);
      spline(q, points, Math.min(1, u + 0.01));
      if (s === h.segments) t.copy(p).sub(spline(q, points, 0.99));
      else t.copy(q).sub(p);
      t.normalize();
      p.y = Math.max(h.radius, p.y);
      if (s === 0) n.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
      else n.copy(last);
      n.addScaledVector(t, -n.dot(t)).normalize();
      last.copy(n);
      b.crossVectors(t, n);
      for (let j = 0; j < h.sides; j += 1) {
        const a = (j / h.sides) * Math.PI * 2;
        const nx = n.x * Math.cos(a) + b.x * Math.sin(a);
        const ny = n.y * Math.cos(a) + b.y * Math.sin(a);
        const nz = n.z * Math.cos(a) + b.z * Math.sin(a);
        normal[i] = nx;
        normal[i + 1] = ny;
        normal[i + 2] = nz;
        position[i] = p.x + nx * h.radius;
        position[i + 1] = p.y + ny * h.radius;
        position[i + 2] = p.z + nz * h.radius;
        i += 3;
      }
    }
  };
  return {
    mesh, set,
    commit: () => {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.needsUpdate = true;
    },
  };
};

/**
 * Build the place for a resolved stop. `tool(id)` gives a painted copy of a tool (null without its file), `guns` the posed
 * gun tools by corner and `nozzle` the posed fuel nozzle, `hoseHands` the hose man's grips { front, back }.
 * Returns { group, update(released) }.
 */
export const createPitBox = ({ layout, geometry: g, brand, tool, guns, nozzle, hoseHands, own = false, dressed = true }) => {
  const group = new THREE.Group();
  group.name = "pit-box";
  const side = layout.garageSide;
  const add = (object) => object && group.add(object);
  const marks = boxMarks(layout.year, g);
  add(marks);
  const kind = layout.look.box;
  const place = layout.release.place;
  const lights = layout.release.mode === "lights" && place ? { x: place.x, y: layout.release.heightM } : null;
  let lamps = null;
  if (dressed) {
    add(boxName(layout.year, g, brand));
    if (kind === "gantry") add(boxGantry(g, side, brand, lights));
    if (lights) {
      const pod = tool("lightsPod");
      if (pod) {
        pod.position.set(lights.x, lights.y, place.z);
        pod.rotation.y = -place.yaw - Math.PI / 2;
        group.add(pod);
        lamps = { red: pod.getObjectByName("lamp_red"), green: pod.getObjectByName("lamp_green") };
      }
    }
    const stand = (spec, id) => {
      const object = tool(id);
      if (!object) return null;
      object.position.set(spec.x, 0, side * spec.z);
      // Fronts towards the car.
      object.rotation.y = (side > 0 ? 0 : Math.PI) + (spec.turnDeg * Math.PI) / 180;
      group.add(object);
      return object;
    };
    // An own team's garage already has its cabinet, tyres and bottles (three/ownKit/garageKit.js).
    if (!own) BOX.equipment[kind].forEach((spec) => stand(spec, spec.tool));
    if (layout.wing) stand(BOX.noseStand, "noseStand");
    if (layout.refuelCrew) stand(BOX.rig, layout.refuelTools.rig);
  }

  // The hoses.
  const corners = dressed ? WHEELS.filter((w) => guns[w]) : [];
  const fuel = dressed && layout.refuelCrew && nozzle ? nozzle : null;
  const list = corners.map((w, k) => ({ radius: BOX.hose.radiusM, segments: BOX.hose.segments, sides: BOX.hose.sides, color: BOX.hose.colors[k % 2] }));
  if (fuel) list.push({ radius: layout.refuelTools.hoseM, segments: BOX.fuelHose.segments, sides: BOX.fuelHose.sides, color: BOX.fuelHose.color });
  const hoses = list.length ? createHoses(list) : null;
  if (hoses) group.add(hoses.mesh);
  const tailOf = (out, t, back) => out.fromArray(t.points.tail).addScaledVector(back, 1).applyQuaternion(t.rot).add(t.pos);
  const none = v3();
  const below = new THREE.Vector3(0, -0.14, 0.03);
  const behind = new THREE.Vector3(0, -0.02, 0.24);
  const G = BOX.gantry;
  const bottles = BOX.equipment.bottles.filter((spec) => spec.tool === "airBottles");
  const paths = corners.map((w) => {
    const s = wheelSide(w);
    const front = w[0] === "f";
    const axle = front ? g.frontX : g.rearX;
    if (kind === "gantry") {
      const x = axle + G.dx[front ? 0 : 1];
      const z = s * (g.trackHalf + G.hookM);
      return [new THREE.Vector3(x, G.heightM - 0.16, z), new THREE.Vector3(x, G.heightM - 0.75, z), v3(), v3(), v3()];
    }
    // Along the floor from the bottles, round the nose or the tail for the far side.
    const from = bottles[front ? 0 : 1];
    const points = [new THREE.Vector3(from.x, 1.45, side * (from.z - 0.06)), new THREE.Vector3(from.x, 0.05, side * (from.z - 0.45))];
    if (s !== side) points.push(new THREE.Vector3(front ? g.noseX + 0.55 : g.tailX - 0.5, 0, side * 1.2), new THREE.Vector3(front ? g.noseX + 0.5 : g.tailX - 0.45, 0, -side * 0.9));
    points.push(new THREE.Vector3(axle + (front ? 0.45 : -0.45), 0, s * (g.trackHalf + 1.55)), v3(), v3());
    return points;
  });
  const rig = PIT_CREW.toolPoints[layout.refuelTools.rig];
  const outlet = v3();
  const fuelPath = Array.from({ length: 8 }, v3);
  if (fuel) {
    outlet.fromArray(rig.tail);
    if (side < 0) outlet.applyAxisAngle(UP, Math.PI);
    outlet.x += BOX.rig.x;
    outlet.z += side * BOX.rig.z;
  }

  const update = (released) => {
    if (lamps) {
      if (lamps.red) lamps.red.visible = !released;
      if (lamps.green) lamps.green.visible = released;
    }
    if (!hoses) return;
    corners.forEach((w, k) => {
      const path = paths[k];
      const n = path.length;
      tailOf(path[n - 1], guns[w], none);
      tailOf(path[n - 2], guns[w], below);
      if (kind === "gantry") {
        path[2].lerpVectors(path[1], path[n - 1], 0.62);
        path[2].y = Math.max(0.22, Math.min(path[1].y - 0.4, path[n - 1].y - 0.12));
      }
      hoses.set(k, path);
    });
    if (fuel) {
      tailOf(fuelPath[0], fuel, none);
      tailOf(fuelPath[1], fuel, behind);
      fuelPath[2].copy(hoseHands.front);
      fuelPath[3].copy(hoseHands.back);
      fuelPath[4].lerpVectors(hoseHands.back, outlet, 0.38).setY(0.3);
      fuelPath[5].lerpVectors(hoseHands.back, outlet, 0.72).setY(0.12);
      fuelPath[6].copy(outlet).setY(Math.max(0.5, outlet.y * 0.45));
      fuelPath[7].copy(outlet);
      hoses.set(corners.length, fuelPath);
    }
    hoses.commit();
  };
  const dispose = () => {
    [marks, group.getObjectByName("box-gantry"), hoses?.mesh].forEach((mesh) => mesh?.geometry.dispose());
  };
  return { group, update, dispose, outlet };
};
