/**
 * RF-3D-03/04, RF-SIM-11, RNF-02/05. Project the drawn cars onto the
 * actual road fragments. No transparent quads clipping through camber,
 * no extra lights. The rear reflection follows the existing lamp switch.
 */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";
import LOOK from "../../data/balance/view-look.json";

const C = NIGHT.contact;
const lamp = LOOK.lighting.carLights.asset;

export function roadContacts(quality) {
  const size = C.limit[quality] || 0;
  if (!size) return null;
  const nearest = new Array(size + 1);
  const distances = new Float64Array(size + 1);
  const centres = new Float32Array(size * 4);
  const axes = new Float32Array(size * 4);
  const shape = new THREE.Vector2();
  const uniforms = {
    ocCars: { value: centres }, ocAxes: { value: axes },
    ocShapeM: { value: shape }, ocCarCount: { value: 0 },
  };
  function update(focus, cars, box) {
    uniforms.ocCarCount.value = 0;
    if (!cars || !focus || !box?.width || !box.length) return;
    shape.set(box.length / 2, box.width / 2);
    distances.fill(C.rangeM);
    for (const entry of cars.values()) {
      if (!entry.object.visible) continue;
      const p = entry.object.position;
      const d = Math.hypot(p.x - focus.x, p.z - focus.z);
      if (d >= distances[size]) continue;
      let j = size;
      while (j > 0 && d < distances[j - 1]) {
        distances[j] = distances[j - 1];
        nearest[j] = nearest[j - 1];
        --j;
      }
      distances[j] = d;
      nearest[j] = entry;
    }
    const cut = distances[size];
    for (let i = 0; i < size && distances[i] < cut; ++i) {
      const entry = nearest[i];
      const p = entry.object.position;
      const k = i * 4;
      centres[k] = p.x;
      centres[k + 1] = p.y;
      centres[k + 2] = p.z;
      centres[k + 3] = Math.min(1, (cut - distances[i]) / Math.min(C.fadeM, cut * 0.28));
      axes[k] = Math.cos(entry.yaw);
      axes[k + 1] = Math.sin(entry.yaw);
      axes[k + 2] = entry.rainLights?.lit ? 1 : 0;
      const spec = entry.object.userData.spec;
      const tail = entry.object.userData.asset?.metrics?.tailZ;
      axes[k + 3] = (spec?.rear ?? lamp.defaultRearM) - (tail ?? lamp.defaultTailZM) + lamp.insetM;
      uniforms.ocCarCount.value++;
    }
    nearest.fill(null);
  }
  return {
    uniforms, update,
    declarations: `
      uniform vec4 ocCars[${size}], ocAxes[${size}];
      uniform vec2 ocShapeM;
      uniform int ocCarCount;
    `,
  };
}

export const contactGLSL = /* glsl */ `
  if (nWorld.y > 0.85 && pool.r > 0.04) {
    for (int i = 0; i < ocCarCount; ++i) {
      vec3 delta = vOcNightWorld - ocCars[i].xyz;
      if (dot(delta,delta) > 144.0 || abs(delta.y) > 1.15) continue;
      vec2 front = ocAxes[i].xy;
      vec2 rel = vec2(dot(delta.xz,front),dot(delta.xz,vec2(-front.y,front.x)));
      float weight = ocCars[i].w * ocBankLevel.x;
      vec2 uvCar = abs(rel / ocShapeM);
      float floorShade = 1.0 - smoothstep(0.54,1.08,max(uvCar.x,uvCar.y));
      vec2 wheel = (uvCar - vec2(0.63,0.82)) * vec2(4.4,2.7);
      float tyre = 1.0 - smoothstep(0.2,1.12,dot(wheel,wheel));
      outgoingLight *= 1.0 - weight * ${C.occlusion} * max(floorShade,tyre);
      if (ocAxes[i].z > 0.0 && gloss > 0.0) {
        vec2 toLamp = front * ocAxes[i].w - delta.xz;
        vec2 viewRay = eye.xz / max(0.001,length(eye.xz));
        float distanceM = -dot(toLamp, viewRay);
        float side = dot(toLamp, vec2(viewRay.y,-viewRay.x));
        float widthM = ${C.trailWidthM} + 0.045 * max(distanceM,0.0);
        float spread = exp(-side * side / (widthM * widthM));
        float imageM = ${lamp.heightM} * length(eye.xz) / max(eye.y,0.05);
        float lobe = exp(-abs(distanceM - imageM) / (0.6 + imageM * 0.68));
        float facing = smoothstep(0.02,0.65,-dot(front,viewRay));
        float mask = smoothstep(-0.15,0.18,distanceM) * (1.0 - smoothstep(0.0,${C.trailM},distanceM));
        outgoingLight += vec3(1.0,0.012,0.003) * (${C.lampGain} * weight * spread * gloss * facing * mask * lobe);
      }
    }
  }
`;
