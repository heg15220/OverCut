/**
 * OverCut's own safety car (RF-3D-02, RF-3D-04, CAM-5, SRS §3.3 and §7.3): a low coupe built in code, for the builds that
 * may not show the GLB (three/assets/safetyCarAsset.js) and for when it cannot be loaded. No make and no real livery.
 * +X forward, +Z the car's right, on the ground.
 *
 * `setLights([l, r])` sets each half of the light bar (0..1), `roll(metres)` turns the wheels and
 * `setAttitude({ pitch, roll, steer })` pitches (+ nose up) and rolls (+ right side down) the body on its pivot
 * (safety-car-dynamics.json view.pivotHeightM) and steers the front wheels (+ right), as the GLB does.
 */
import * as THREE from "three";
import broadcast from "../data/balance/broadcast.json";
import scDynamics from "../data/balance/safety-car-dynamics.json";

const LOOK = broadcast.scView.model;
const WHEEL = { x: 1.35, z: 0.82, radius: 0.34, width: 0.26 };
const NAVY = "#0f1f3d";
const GOLD = "#f2b705";

// Stations from tail to nose: [x, half width, sill, waist, top of the body, half width of that top].
const BODY = [
  [-2.3, 0.72, 0.42, 0.7, 0.84, 0.6], [-2.24, 0.86, 0.3, 0.72, 0.9, 0.72], [-1.9, 0.95, 0.24, 0.74, 0.94, 0.76], [-1.35, 0.98, 0.2, 0.75, 0.95, 0.76],
  [-0.7, 0.93, 0.17, 0.72, 0.9, 0.76], [0.1, 0.91, 0.16, 0.7, 0.86, 0.76], [0.8, 0.94, 0.17, 0.71, 0.86, 0.72], [1.35, 0.97, 0.2, 0.71, 0.82, 0.7],
  [1.85, 0.93, 0.22, 0.62, 0.73, 0.64], [2.16, 0.82, 0.24, 0.52, 0.61, 0.56], [2.3, 0.62, 0.3, 0.46, 0.52, 0.44],
];
// The cabin over it: [x, half width at the waist, base, roof, half width of the roof].
const CABIN = [
  [-1.95, 0.6, 0.9, 0.93, 0.5], [-1.5, 0.7, 0.9, 1.07, 0.52], [-0.95, 0.74, 0.88, 1.21, 0.53], [-0.4, 0.75, 0.86, 1.265, 0.54],
  [0.05, 0.75, 0.85, 1.24, 0.53], [0.5, 0.73, 0.84, 1.05, 0.56], [0.88, 0.7, 0.83, 0.86, 0.58],
];

/** A skin through `stations`, each a closed outline of the same number of [z, y] points. */
const skin = (stations, outlineOf) => {
  const position = [];
  const index = [];
  const rings = stations.map((station) => outlineOf(station).map(([z, y]) => {
    position.push(station[0], y, z);
    return position.length / 3 - 1;
  }));
  const n = rings[0].length;
  for (let r = 0; r + 1 < rings.length; r += 1) {
    for (let k = 0; k < n; k += 1) {
      const next = (k + 1) % n;
      index.push(rings[r][k], rings[r + 1][k], rings[r][next], rings[r][next], rings[r + 1][k], rings[r + 1][next]);
    }
  }
  [rings[0], rings[rings.length - 1]].forEach((ring, end) => {
    for (let k = 1; k + 1 < n; k += 1) index.push(ring[0], ring[end ? k + 1 : k], ring[end ? k : k + 1]);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

/** Both sides of an outline given from the keel to the crown on the right. */
const mirrored = (right) => [...right, ...right.slice().reverse().map(([z, y]) => [-z, y])];
const bodyOutline = ([, half, sill, waist, top, crown]) => mirrored([
  [half * 0.86, sill], [half, sill + 0.05], [half * 1.01, sill + (waist - sill) * 0.45], [half * 1.01, sill + (waist - sill) * 0.55], [half, waist],
  [half * 0.97, waist + (top - waist) * 0.45], [crown, top], [crown * 0.45, top + 0.02],
]);
const cabinOutline = ([, half, base, roof, crown]) => mirrored([[half, base], [half * 0.35 + crown * 0.65, base + (roof - base) * 0.72], [crown, base + (roof - base) * 0.94], [crown * 0.5, roof]]);
// The painted roof lies on the glass from the windscreen to the rear window.
const roofOutline = ([, , base, roof, crown]) => mirrored([[crown * 1.01, base + (roof - base) * 0.92], [crown * 0.98, base + (roof - base) * 0.97 + 0.006], [crown * 0.5, roof + 0.008]]);

export const buildSafetyCar = () => {
  const group = new THREE.Group();
  const navy = new THREE.MeshPhysicalMaterial({ color: NAVY, metalness: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
  const gold = new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 0.2, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0b1016", roughness: 0.08, metalness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: LOOK.dark, roughness: 0.75 });
  const alloy = new THREE.MeshStandardMaterial({ color: "#b9bec6", roughness: 0.3, metalness: 0.85 });
  const headlamp = new THREE.MeshStandardMaterial({ color: "#f3f6ff", emissive: "#dfe8ff", emissiveIntensity: 0.6, roughness: 0.15 });
  const taillamp = new THREE.MeshStandardMaterial({ color: "#8d0f14", emissive: "#c4141a", emissiveIntensity: 0.5, roughness: 0.3 });
  const pivotY = scDynamics.view.pivotHeightM;
  const chassis = new THREE.Group();
  chassis.position.y = pivotY;
  chassis.rotation.order = "YZX";
  group.add(chassis);
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y - pivotY, z);
    chassis.add(mesh);
    return mesh;
  };
  const box = (material, w, h, d, x, y, z) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z);

  // The two colours of the badge: gold behind the doors, navy ahead.
  add(skin(BODY.slice(0, 5), bodyOutline), gold);
  add(skin(BODY.slice(4), bodyOutline), navy);
  add(skin(CABIN, cabinOutline), glass);
  add(skin(CABIN.slice(2, 5), roofOutline), navy);
  [-1, 1].forEach((side) => {
    [WHEEL.x, -WHEEL.x].forEach((x) => add(new THREE.CylinderGeometry(WHEEL.radius + 0.06, WHEEL.radius + 0.06, 0.02, 20, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), black, x, WHEEL.radius + 0.01, side * 0.985));
    box(headlamp, 0.2, 0.07, 0.3, 2.1, 0.575, side * 0.56);
    box(taillamp, 0.05, 0.07, 0.42, -2.285, 0.78, side * 0.44);
    box(navy, 0.16, 0.1, 0.16, 0.42, 0.95, side * 0.93);
    box(black, 0.05, 0.13, 0.05, -2.06, 1.01, side * 0.52);
    box(black, 1.7, 0.05, 0.04, 0, 0.19, side * 0.93);
    // The gold bar on the doors.
    box(gold, 1.2, 0.05, 0.012, 0.1, 0.52, side * 0.92);
  });
  box(navy, 0.26, 0.035, 1.5, -2.08, 1.08, 0);
  box(black, 0.06, 0.16, 0.9, 2.27, 0.36, 0);
  box(black, 0.08, 0.14, 1.2, -2.27, 0.44, 0);

  // The light bar: one half on each side of the roof.
  box(black, 0.24, 0.05, 1.12, -0.35, 1.3, 0);
  const halves = [0.28, -0.28].map((z) => {
    const material = new THREE.MeshStandardMaterial({ color: LOOK.lightBase, emissive: LOOK.lightOn, emissiveIntensity: LOOK.emissiveOn });
    box(material, 0.22, 0.09, 0.52, -0.35, 1.365, z);
    return material;
  });

  const wheels = [];
  const steering = [];
  [[WHEEL.x, 1], [WHEEL.x, -1], [-WHEEL.x, 1], [-WHEEL.x, -1]].forEach(([x, side]) => {
    const hub = new THREE.Group();
    hub.position.set(x, WHEEL.radius, side * (WHEEL.z + 0.06));
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(WHEEL.radius, WHEEL.radius, WHEEL.width, 28).rotateX(Math.PI / 2), black));
    const face = side * (WHEEL.width / 2 + 0.004);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL.radius * 0.7, 0.018, 8, 28), alloy);
    rim.position.z = face;
    wheel.add(rim);
    for (let k = 0; k < 5; k += 1) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(WHEEL.radius * 0.7, 0.045, 0.02).translate(WHEEL.radius * 0.35, 0, 0), alloy);
      spoke.rotation.z = (k * Math.PI * 2) / 5;
      spoke.position.z = face;
      wheel.add(spoke);
    }
    hub.add(wheel);
    group.add(hub);
    wheels.push(wheel);
    if (x > 0) steering.push(hub);
  });
  group.traverse((node) => { node.castShadow = true; });

  const lit = new THREE.Color(LOOK.lightBase);
  const off = new THREE.Color(LOOK.lightOff);
  let spun = 0;
  group.userData.setLights = (levels) => {
    halves.forEach((material, index) => {
      const level = levels[index] ?? 0;
      material.emissiveIntensity = LOOK.emissiveOn * level;
      material.color.copy(off).lerp(lit, level);
    });
  };
  group.userData.roll = (metres) => {
    spun += metres;
    wheels.forEach((wheel) => { wheel.rotation.z = -spun / WHEEL.radius; });
  };
  // Nose up = +Z rotation, right side down = +X rotation, steer right = -Y.
  group.userData.setAttitude = ({ pitch = 0, roll = 0, steer = 0 } = {}) => {
    chassis.rotation.z = pitch;
    chassis.rotation.x = roll;
    steering.forEach((hub) => { hub.rotation.y = -steer; });
  };
  return group;
};
