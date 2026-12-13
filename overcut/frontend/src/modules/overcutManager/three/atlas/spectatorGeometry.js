/**
 * RF-3D-01/03/04, RNF-02/03/07, SRS §7.2.
 * The broadcast silhouette shares joints, wrist, clothing and fixed seat with
 * crowd/spectators. At 10–40 px/m a thin front-facing figure vanishes from
 * along the straight, but even a four-sided section preserves its volume.
 */
import * as THREE from "three";
import { spectatorMaterial } from "../crowd/spectators";

export function broadcastSpectator() {
  const pos = [];
  const detail = [];
  const indices = [];
  // Sections run from the feet up. Their half axes are the actual extents
  // on the four-sided profiles. Adjacent joints hide most end caps.
  function part(x, n, joint, tint, sections, cap = false) {
    let a = pos.length / 3;
    for (let k = 0; k < sections.length; k++) {
      const [y, rx, rz, z = 0] = sections[k];
      for (let i = 0; i < n; i++) {
        const angle = 2 * Math.PI * (i + 0.5) / n;
        const scale = n === 4 ? Math.SQRT2 : 1;
        pos.push(x + rx * Math.sin(angle) * scale, y, z + rz * Math.cos(angle) * scale);
        detail.push(joint, tint);
        if (k) {
          const b = a + i;
          const c = a + (i + 1) % n;
          indices.push(b - n, c - n, c, b - n, c, b);
        }
      }
      a += n;
    }
    if (cap) {
      a -= n;
      for (let i = 1; i < n - 1; i++) indices.push(a, a + i, a + i + 1);
    }
  }

  // The cantilever, seat pan and slanted back stay in place when a fan rises.
  part(0, 3, 6, 8, [[0.008, 0.144, 0.115, -0.216], [0.365, 0.089, 0.082, -0.216]]);
  part(0, 4, 6, 9, [[0.347, 0.181, 0.151, -0.201], [0.402, 0.204, 0.187, -0.201]], true);
  part(0, 4, 6, 9, [[0.38, 0.192, 0.027, -0.352], [0.745, 0.195, 0.023, -0.369]], true);
  // Jumper with a sloping shoulder, face, hair / cap.
  part(0, 5, 0, 0, [[0.854, 0.175, 0.133], [1.391, 0.212, 0.134], [1.524, 0.081, 0.086]], true);
  part(0, 5, 3, 1, [[1.50, 0.075, 0.086, 0.03], [1.675, 0.099, 0.117, 0.018]]);
  part(0, 5, 3, 5, [[1.638, 0.106, 0.12, 0.008], [1.74, 0.075, 0.084]], true);
  for (const sign of [-1, 1]) {
    const arm = sign * 0.192;
    const leg = sign * 0.098;
    part(arm, 3, 4, 0, [[1.085, 0.067, 0.086], [1.412, 0.086, 0.092]], true);
    part(arm, 3, 5, 1, [[0.758, 0.051, 0.061], [1.128, 0.07, 0.071]]);
    part(leg, 3, 1, 2, [[0.411, 0.089, 0.102], [0.901, 0.11, 0.115]], true);
    part(leg, 3, 2, 2, [[0.012, 0.087, 0.108, 0.026], [0.491, 0.092, 0.106]], true);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  shape.setAttribute("aDetail", new THREE.Float32BufferAttribute(detail, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

// Continue the shared articulated pose in local space, before Three applies
// its normal matrix. The same waist and shoulder transform carries the wrist
// and its flag. Legs and the bolted seat stay anchored on the surveyed step.
const GESTURE = /* glsl */ `
if (joint == 3.0 && tint == 5.0 && !cap) {
  float hair = (1.0 - smoothstep(-0.02, 0.057, position.z))
             * (1.0 - smoothstep(1.64, 1.71, position.y));
  p.y -= hair * (0.05 + 0.16 * pow(fract(aRand.x * 23.7), 3.0));
  p.z -= hair * 0.018;
}
if ((joint == 4.0 || joint == 5.0) && !(position.x > 0.0 && aMisc.y >= 0.0)) {
  float side = sign(position.x);
  float pick = fract(aRand.x * 16.7 + side * 0.27);
  float beat = uTime * (2.8 + pick * 2.4) + aRand.x * 46.0;
  bool lifted = !seated && (cheer || (side < 0.0 && aRand.x < 0.26));
  float reach = lifted ? (pick < 0.28 ? 1.13 : 0.15) + 0.24 * sin(beat) : 0.23 * (pick - 0.5);
  vec3 shoulder = vec3(side * 0.192, 1.39, 0.0) + hip - vec3(0.0, 0.87, 0.0);
  p -= shoulder;
  p.yz = turn(reach) * p.yz;
  if (lifted) p.xy = turn(side * (0.11 + 0.22 * sin(beat * 1.7))) * p.xy;
  p += shoulder;
}
`;

export function broadcastMaterial(uniforms, cloth = false) {
  const material = spectatorMaterial(uniforms, cloth);
  const base = material.onBeforeCompile;
  const posture = /* glsl */ `
if (${cloth ? "true" : "joint == 0.0 || joint == 3.0 || joint == 4.0 || joint == 5.0"}) {
  vec3 hip = seated ? vec3(0.0, 0.475, -0.21) : vec3(0.0, 0.87, 0.0);
  ${cloth ? "" : GESTURE}
  float lean = (seated ? 0.12 : 0.015) + 0.165 * (fract(aRand.x * 47.83) - 0.5);
  float twist = 0.34 * (fract(aRand.x * 13.41) - 0.5);
  p -= hip;
  p.x *= 0.88 + 0.19 * fract(aRand.x * 29.63);
  p.yz = turn(lean) * p.yz;
  p.xz = turn(twist) * p.xz;
  objectNormal.xz = turn(twist) * objectNormal.xz;
  p += hip;
}
`;
  material.onBeforeCompile = shader => {
    base(shader);
    const anchor = "#include <defaultnormal_vertex>";
    // A lawn has no seat pan, pedestal or backrest. Keep the standing
    // pose and the same flag wrist on both sides of the detail boundary.
    const chair = cloth ? "" : "if (joint == 6.0 && aRand.y < 0.0) hidden = true;\n";
    shader.vertexShader = shader.vertexShader
      .replace("excite > aRand.y *", "excite > abs(aRand.y) *")
      .replace("aRand.y < 0.55", "abs(aRand.y) < 0.55")
      .replace(anchor, chair + posture + anchor);
  };
  material.customProgramCacheKey = () => cloth ? "atlas-flag-v2" : "atlas-spectator-v2";
  return material;
}
