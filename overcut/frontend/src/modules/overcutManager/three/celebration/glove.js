/**
 * The driver's hand off the wheel (RF-3D-04, RNF-02): the body's own hand is modelled around the rim, so a hand in the air
 * is drawn as a glove of its own - closed, with the index out, or open. Y = out of the wrist, Z = where the palm looks.
 */
import * as THREE from "three";
import { CELEBRATION } from "../../engine/celebration";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const bar = (r, length, [x, y, z], [rx = 0, ry = 0, rz = 0] = [], [sx, sy, sz] = [1, 1, 1]) =>
  new THREE.CapsuleGeometry(r, length, 4, 10).applyMatrix4(
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)),
  );
const cuff = () => new THREE.CylinderGeometry(0.031, 0.036, 0.07, 14).translate(0, -0.012, 0);
const FINGERS = [-0.032, -0.011, 0.011, 0.032];

const SHAPES = {
  /** Fingers folded on the palm, the thumb over them. `out` = the index stays straight. */
  fist: (out = false) => [
    cuff(),
    bar(0.03, 0.03, [0, 0.055, -0.006], [0, 0, 0], [1.4, 1, 0.8]),
    ...FINGERS.flatMap((x, k) => (out && k === 0
      ? [bar(0.0115, 0.085, [x, 0.125, -0.004])]
      : [bar(0.0125, 0.024, [x, 0.09, 0.012], [Math.PI / 2, 0, 0]), bar(0.012, 0.028, [x, 0.066, 0.034])])),
    bar(0.0125, 0.045, [-0.006, 0.052, 0.046], [0, 0, 1.25]),
  ],
  open: () => [
    cuff(),
    bar(0.03, 0.03, [0, 0.052, 0], [0, 0, 0], [1.45, 1.05, 0.6]),
    ...FINGERS.map((x, k) => bar(0.0115, [0.062, 0.074, 0.07, 0.052][k], [x * 1.25, 0.125 + [0, 0.008, 0.005, -0.006][k], 0.003], [0.1, 0, -x * 4.5])),
    bar(0.013, 0.05, [-0.058, 0.066, 0.01], [0.1, 0, 0.75]),
  ],
};

const geometries = {};
let leather = null;
const LEATHER = CELEBRATION.cockpit.glove.map((hex) => new THREE.Color(hex).toArray());
const geometryOf = (shape) => {
  if (!geometries[shape]) {
    const parts = shape === "open" ? SHAPES.open() : SHAPES.fist(shape === "finger");
    const merged = mergeGeometries(parts);
    // Dark on the back, light leather on the palm and the fingers' side: read against the car at night too.
    const { normal, position } = merged.attributes;
    const colour = new Float32Array(position.count * 3);
    const [back, palm] = LEATHER;
    for (let i = 0; i < position.count; i += 1) {
      const k = position.getY(i) < 0.026 ? 0 : Math.min(1, Math.max(0, (normal.getZ(i) + 0.15) * 2.2));
      for (let c = 0; c < 3; c += 1) colour[i * 3 + c] = back[c] + (palm[c] - back[c]) * k;
    }
    merged.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    geometries[shape] = merged;
    // Shared by every driver: it stays when a car goes.
    geometries[shape].userData.shared = true;
    parts.forEach((part) => part.dispose());
  }
  return geometries[shape];
};

const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _basis = new THREE.Matrix4();

/** The glove of hand `index` (0 left, 1 right): `pose(shape, wrist, along, palm)` in its parent's frame; `hide()`. */
export const createGlove = (index) => {
  const mesh = new THREE.Mesh(geometryOf("fist"), leather || (leather = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
  mesh.name = "driver-cheer-glove";
  mesh.visible = false;
  return {
    mesh,
    pose(shape, wrist, along, palm) {
      mesh.geometry = geometryOf(shape);
      _z.copy(palm).addScaledVector(along, -palm.dot(along)).normalize();
      _x.crossVectors(along, _z);
      mesh.quaternion.setFromRotationMatrix(_basis.makeBasis(_x, along, _z));
      // The thumb of the model is at -X with the palm to the front: a right hand; the left one is its mirror.
      mesh.scale.x = index ? 1 : -1;
      mesh.position.copy(wrist);
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
  };
};
