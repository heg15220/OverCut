/**
 * RF-3D-03/04, RNF-02/07, SRS §7.2. The camera, occlusion probe and
 * sequencing still address a pair of faces at each measured light centre.
 */
import * as THREE from "three";
import { merge } from "../geometry";
import settings from "../../data/balance/circuit-detail.json";

const { gantry } = settings;

// Mip-filter the reflector cells into an even red disc at TV distance.
export function signalMaterials() {
  const size = settings.detail.size;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / size - 0.5;
      const r = Math.hypot(u, v) * 2;
      const row = v * gantry.diodesAcross;
      const column = u * gantry.diodesAcross + (Math.round(row) & 1) * 0.5;
      const d = Math.hypot(column - Math.round(column), row - Math.round(row));
      const cell = 1 - THREE.MathUtils.smoothstep(d, 0.14, 0.44);
      const rim = 1 - THREE.MathUtils.smoothstep(r, 0.9, 1);
      const intensity = (0.32 + cell * 0.68) * (0.42 + rim * 0.58);
      const offset = (y * size + x) * 4;
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = intensity * 255;
      pixels[offset + 3] = 255;
    }
  }
  const lens = new THREE.DataTexture(pixels, size, size);
  lens.magFilter = THREE.LinearFilter;
  lens.minFilter = THREE.LinearMipmapLinearFilter;
  lens.generateMipmaps = true;
  lens.needsUpdate = true;
  return {
    housing: new THREE.MeshStandardMaterial({ color: "#222731", roughness: 0.47, metalness: 0.38, side: THREE.DoubleSide }),
    lightOff: new THREE.MeshStandardMaterial({ color: "#590d12", roughness: 0.28, map: lens }),
    lightOn: new THREE.MeshStandardMaterial({
      color: "#9b0a03", roughness: 0.21, emissive: "#ff0804", emissiveMap: lens, emissiveIntensity: 3.7,
    }),
  };
}

function brace(start, end, radius) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const middle = from.lerp(to, 0.5);
  const bar = new THREE.CylinderGeometry(radius, radius, direction.length(), 8);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return bar.applyQuaternion(turn).translate(middle.x, middle.y, middle.z);
}

export function buildSignalBridge(group, materials, layout, offsets, { heightM: y, faceOffsetM: face }) {
  const half = layout.halfSpanM;
  const frame = [];
  const housing = [];
  const lights = [];
  const box = (w, h, depth, x, height, z) => new THREE.BoxGeometry(w, h, depth).translate(x, height, z);
  for (const side of [-1, 1]) {
    const z = side * half;
    frame.push(box(0.52, y + 0.57, 0.47, 0, (y + 0.57) * 0.5, z));
    frame.push(box(0.84, 0.62, 0.75, 0, 0.31, z));
    for (const edge of [-1, 1]) {
      frame.push(box(0.09, 0.11, 2 * half, side * 0.29, y + edge * 0.48, 0));
    }
    const bays = Math.ceil(half * 2);
    for (let i = 0; i < bays; i++) {
      const rise = (i % 2 ? 1 : -1) * 0.48;
      const left = (2 * i / bays - 1) * half;
      frame.push(brace([side * 0.29, y - rise, left], [side * 0.29, y + rise, left + 2 * half / bays], 0.034));
    }
  }
  const steel = new THREE.Mesh(merge(frame), materials.steel);
  steel.userData.gantryFrame = true;
  group.add(steel);

  const radius = gantry.lensRadiusM;
  const arc = THREE.MathUtils.degToRad(gantry.visorArcDeg);
  const lens = new THREE.CircleGeometry(radius, 36);
  offsets.forEach((across, index) => {
    housing.push(box(2 * face - 0.06, 0.88, gantry.housingWidthM, 0, y, across));
    for (const side of [-1, 1]) {
      const angle = side * Math.PI / 2;
      const rim = new THREE.TorusGeometry(radius + 0.018, 0.026, 8, 36);
      housing.push(rim.rotateY(angle).translate(side * face, y, across));
      const depth = gantry.hoodDepthM;
      const visor = new THREE.CylinderGeometry(radius + 0.045, radius + 0.045, depth, 24, 1, true, Math.PI - arc / 2, arc);
      housing.push(visor.rotateX(Math.PI / 2).rotateY(angle).translate(side * (face + depth / 2 - 0.03), y, across));
      for (const corner of [-1, 1]) {
        const screw = new THREE.CylinderGeometry(0.021, 0.021, 0.012, 6);
        housing.push(screw.rotateZ(angle).translate(side * (face - 0.03), y - 0.35, across + corner * 0.29));
      }
      const mesh = new THREE.Mesh(lens, materials.lightOff);
      mesh.position.set(side * face, y, across);
      mesh.rotation.y = angle;
      group.add(mesh);
      lights.push({ mesh, index });
    }
  });
  group.add(new THREE.Mesh(merge(housing), materials.housing));
  return lights;
}
