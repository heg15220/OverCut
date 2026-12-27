/**
 * The overalls sheet on a skinned figure (RF-CAR-06, RF-3D-05, RNF-02): the crew standing up and the driver in his
 * seat wear the same sheet. Each vertex keeps its place on a standing body, worked out once per geometry from the rest
 * pose, so the pattern follows the cloth when the bones move and needs no UVs of its own.
 */
import * as THREE from "three";
import { KIT, kitKey, suitEraOf, suitOf } from "./kit";
import { paintSuit } from "./suitPaint";
import { kitMaterial, kitTexture } from "./textures";

const S = KIT.suit;
const ARM = /^(upper_?arm|fore_?arm|hand)[._]?([lr])$/i;

const jointsOf = (skeleton, toFrame) => {
  const at = {};
  skeleton.bones.forEach((bone) => {
    const m = ARM.exec(bone.name);
    if (m) at[`${m[1].toLowerCase().replace("_", "")}.${m[2].toLowerCase()}`] = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(toFrame);
    if (/^pelvis$/i.test(bone.name)) at.pelvis = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(toFrame);
  });
  return at;
};

const kitGeometries = new WeakMap();
/**
 * `mesh.geometry` with the two attributes of the sheet: kitBody (across to the wearer's right, height on a standing
 * body, and how much the cloth faces forward) and kitArm (share of arm, way down the sleeve from -1 to 1: minus on the
 * left arm). `frame` is the figure's root in its rest pose, -Z ahead and +Y up. The other attributes are shared.
 */
export const kitGeometry = (mesh, frame) => {
  const source = mesh.geometry;
  if (kitGeometries.has(source)) return kitGeometries.get(source);
  const skeleton = mesh.skeleton;
  const { position, normal, skinIndex, skinWeight } = source.attributes;
  if (!skeleton || !position || !normal || !skinIndex || !skinWeight) return null;
  frame.updateWorldMatrix(true, true);
  const toFrame = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  const at = jointsOf(skeleton, toFrame);
  if (!at["upperarm.l"] || !at["upperarm.r"]) return null;
  const shoulders = at["upperarm.l"].clone().add(at["upperarm.r"]).multiplyScalar(0.5);
  // A standing figure has a pelvis bone; the seated one leans back from its hip point, the origin.
  const hip = at.pelvis ? new THREE.Vector3(0, at.pelvis.y, shoulders.z) : new THREE.Vector3();
  const up = shoulders.clone().sub(hip);
  const length = up.length() || 1;
  up.divideScalar(length);
  const ahead = new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)).normalize();
  const arms = skeleton.bones.map((bone) => (ARM.test(bone.name) ? 1 : 0));
  const rest = skeleton.bones.map((bone, k) => new THREE.Matrix4().copy(toFrame).multiply(bone.matrixWorld).multiply(skeleton.boneInverses[k]).multiply(mesh.bindMatrix));
  const body = new Float32Array(position.count * 3);
  const sleeve = new Float32Array(position.count * 2);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    let best = 0;
    let armShare = 0;
    for (let k = 0; k < 4; k += 1) {
      const weight = skinWeight.getComponent(i, k);
      if (weight > skinWeight.getComponent(i, best)) best = k;
      armShare += weight * arms[skinIndex.getComponent(i, k)];
    }
    // At rest every bone carries the vertex to the same place, so the heaviest one is enough.
    const matrix = rest[skinIndex.getComponent(i, best)];
    v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    n.fromBufferAttribute(normal, i).transformDirection(matrix);
    const side = v.x < 0 ? "l" : "r";
    const joints = [at[`upperarm.${side}`], at[`forearm.${side}`] || at[`upperarm.${side}`], at[`hand.${side}`] || at[`forearm.${side}`]];
    let way = 0;
    let near = Infinity;
    for (let k = 0; k < 2; k += 1) {
      const line = a.copy(joints[k + 1]).sub(joints[k]);
      const share = Math.min(1, Math.max(0, ((v.x - joints[k].x) * line.x + (v.y - joints[k].y) * line.y + (v.z - joints[k].z) * line.z) / (line.lengthSq() || 1)));
      const d = Math.hypot(joints[k].x + line.x * share - v.x, joints[k].y + line.y * share - v.y, joints[k].z + line.z * share - v.z);
      if (d < near) {
        near = d;
        way = (k + share) / 2;
      }
    }
    const height = v.dot(up) - hip.dot(up);
    body[i * 3] = v.x;
    body[i * 3 + 1] = S.hipM + (height * (S.shoulderM - S.hipM)) / length;
    body[i * 3 + 2] = n.dot(ahead);
    sleeve[i * 2] = armShare;
    sleeve[i * 2 + 1] = (side === "l" ? -1 : 1) * Math.max(0.001, way);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.name = source.name;
  geometry.index = source.index;
  Object.entries(source.attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
  source.groups.forEach((group) => geometry.addGroup(group.start, group.count, group.materialIndex));
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  geometry.setAttribute("kitBody", new THREE.BufferAttribute(body, 3));
  geometry.setAttribute("kitArm", new THREE.BufferAttribute(sleeve, 2));
  kitGeometries.set(source, geometry);
  return geometry;
};

const f = (value) => Number(value).toFixed(4);
const column = ([a, b]) => `vec2(${f(a)}, ${f(b)})`;
const VERTEX_HEAD = "#include <common>\nattribute vec3 kitBody;\nattribute vec2 kitArm;\nvarying vec3 vKitBody;\nvarying vec2 vKitArm;";
const VERTEX = "#include <begin_vertex>\nvKitBody = kitBody;\nvKitArm = kitArm;";
const FRAGMENT_HEAD = `#include <common>
uniform sampler2D kitSheet;
uniform vec4 kitGloves;
uniform vec4 kitNeck;
float kitPast(float cut) { return clamp(cut / max(fwidth(cut), 1e-5) + 0.5, 0.0, 1.0); }
varying vec3 vKitBody;
varying vec2 vKitArm;
vec2 kitUv(vec2 cols, float across, float down) {
  float x = clamp(across, 0.004, 0.996);
  return vec2(mix(cols.x, cols.y, x), 1.0 - clamp(down, 0.003, 0.997));
}
vec3 kitCloth() {
  float down = (${f(S.toM)} - vKitBody.y) / ${f(S.toM - S.fromM)};
  float across = vKitBody.x / ${f(2 * S.halfWidthM)};
  // Every sample is taken before the choice: a jump between them would break the mip level at the seams.
  vec3 front = texture2D(kitSheet, kitUv(${column(S.columns.front)}, 0.5 - across, down)).rgb;
  vec3 back = texture2D(kitSheet, kitUv(${column(S.columns.back)}, 0.5 + across, down)).rgb;
  vec3 armL = texture2D(kitSheet, kitUv(${column(S.columns.sleeveLeft)}, 0.5, abs(vKitArm.y))).rgb;
  vec3 armR = texture2D(kitSheet, kitUv(${column(S.columns.sleeveRight)}, 0.5, abs(vKitArm.y))).rgb;
  vec3 torso = vKitBody.z >= 0.0 ? front : back;
  vec3 arm = vKitArm.y < 0.0 ? armL : armR;
  // Glove and balaclava begin level round the sleeve and the neck: the figure splits its body by whole triangles.
  arm = mix(arm, kitGloves.rgb, kitPast(abs(vKitArm.y) - kitGloves.w));
  torso = mix(torso, kitNeck.rgb, kitPast(vKitBody.y - kitNeck.w));
  return mix(torso, arm, smoothstep(${f(S.armBlend[0])}, ${f(S.armBlend[1])}, vKitArm.x));
}`;
const FRAGMENT = "#include <map_fragment>\ndiffuseColor.rgb *= kitCloth();";

/**
 * Teach a standard material to wear `texture` through the geometry's kit attributes. `ends` ({ gloves, gloveFrom,
 * neck, neckFromM }): the colour of the glove from that share of the sleeve and of the balaclava from that height;
 * without it the cloth reaches the hands and the head.
 */
export const wearSheet = (material, texture, ends = null) => {
  const limit = (colour, from) => {
    const { r, g, b } = new THREE.Color(colour || "#000000");
    return new THREE.Vector4(r, g, b, ends ? from : 9);
  };
  const gloves = limit(ends?.gloves, ends?.gloveFrom);
  const neck = limit(ends?.neck, ends?.neckFromM);
  material.color.set("#ffffff");
  material.onBeforeCompile = (shader) => {
    shader.uniforms.kitSheet = { value: texture };
    shader.uniforms.kitGloves = { value: gloves };
    shader.uniforms.kitNeck = { value: neck };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", FRAGMENT_HEAD).replace("#include <map_fragment>", FRAGMENT);
  };
  material.customProgramCacheKey = () => "own-kit-suit";
  return material;
};

/** The painted sheet of a brand in the suits of `year`'s era. */
export const suitSheet = (brand, year, { short = "", name = "", closeUp = false } = {}) => {
  const size = closeUp ? KIT.textures.previewSize : KIT.textures.raceSize;
  const neutral = suitOf(brand, year).neutral;
  return kitTexture(`suit|${kitKey(brand)}|${neutral ? "neutral" : suitEraOf(year).from}|${size}|${short}|${name}`, brand, size, size, (g) => paintSuit(g, size, brand, year, { short, name }));
};

/**
 * Dress one mesh of a figure. `slot` names the material: "suit" wears the sheet, "trim" the trim colour, any other
 * null. Returns the material, or null when the mesh cannot wear it (the caller tints it plainly).
 */
export const suitMaterialFor = ({ mesh, frame, material, slot, brand, year, short, name, closeUp, ends = null }) => {
  const suit = suitOf(brand, year);
  const sheet = suitSheet(brand, year, { short, name, closeUp });
  const geometry = slot === "suit" && sheet.texture ? kitGeometry(mesh, frame) : null;
  if (geometry) mesh.geometry = geometry;
  const wears = Boolean(geometry);
  return kitMaterial(sheet, `${slot}|${wears}|${ends ? "ends" : ""}|${material.uuid}`, (texture) => {
    const copy = material.clone();
    copy.roughness = S.roughness;
    if (wears) return wearSheet(copy, texture, ends);
    copy.color.set(slot === "suit" ? suit.base : suit.trim);
    return copy;
  });
};
