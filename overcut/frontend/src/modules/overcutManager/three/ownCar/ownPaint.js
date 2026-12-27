/**
 * The paint of the player's own car (RF-CAR-06, RF-3D-02, RF-3D-05, RNF-02; docs/manager/MI-EQUIPO.md).
 *
 * A MeshPhysicalMaterial that finds its colour from where a point is on the car at rest, not from UVs: `ocPos`, metres
 * in the car's space (ahead of the rear axle, up, right), and `ocNrm`, the normal there with the zone in its fourth
 * component. Both are baked once per geometry (ownCarDress.js), so a flap or a wheel that turns keeps its paint.
 *
 * The livery is mixed as it would be on a screen (sRGB) and multiplies the model's own colour, so the baked occlusion
 * in the vertex colours or in a map stays. Everything else is three's material: the rain (lighting/wetCar.js) changes
 * its roughness and reflections as on any car.
 *
 * wetCar.js copies the front wing's material and writes its own `onBeforeCompile` on the copy. Here that property
 * chains instead of replacing, or the wing would lose its paint.
 */
import * as THREE from "three";
import CONFIG from "../../data/balance/own-livery.json";
import { slotsOf } from "./liveryLayout";
import { PROJECTION } from "./liveryPatterns";
import { HALF, HEIGHT, LENGTH, MASK_HEIGHT, MASK_TOP, ROW, S0, S1, ZONES, zoneIndex } from "./sheetSpace";

const COUNT = ZONES.length;
/** Decals of each view the shader can hold (liveryLayout.js layoutDecals places no more). */
export const SLOTS = { side: 7, top: 5, rear: 1 };
const f = (value) => (Number.isInteger(value) ? `${value}.0` : String(value));

const VERTEX_PARS = `
attribute vec3 ocPos;
attribute vec4 ocNrm;
varying vec3 vOcPos;
varying vec4 vOcNrm;
`;

const FRAGMENT_PARS = `
varying vec3 vOcPos;
varying vec4 vOcNrm;
uniform sampler2D ocMask;
uniform sampler2D ocDecals;
uniform sampler2D ocNumber;
uniform vec3 ocZone[${COUNT}];
uniform float ocPattern[${COUNT}];
${Object.entries(SLOTS).map(([view, count]) => `uniform vec4 ocBox_${view}[${count}];\nuniform vec3 ocOn_${view}[${count}];`).join("\n")}
uniform vec3 ocSecond;
uniform vec3 ocAccent;
uniform float ocMode;
uniform vec4 ocNumSide;
uniform vec4 ocNumTop;
uniform vec3 ocNumOnSide;
uniform vec3 ocNumOnTop;
float ocSticker = 0.0;

float ocIn(vec2 p, vec4 box) {
  vec2 q = step(box.xy, p) * step(p, box.zw);
  return q.x * q.y;
}
// 1 on the surface a decal was measured on: its zone, between its two depths.
float ocOnto(vec3 on, float zone, float depth) {
  return step(abs(on.x - zone), 0.5) * step(on.y, depth) * step(depth, on.z);
}
// Premultiplied decal over a colour.
void ocOver(inout vec3 c, vec4 d, float w) {
  c = c * (1.0 - d.a * w) + d.rgb * w;
  ocSticker = max(ocSticker, d.a * w);
}
vec3 ocLivery() {
  vec3 p = vOcPos;
  vec3 n = normalize(vOcNrm.xyz);
  #ifdef DOUBLE_SIDED
    n *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
  int zone = int(vOcNrm.w + 0.5);
  float flank = abs(n.z);
  vec3 c = ocZone[zone];
  float y = clamp(p.y, 0.004, ${f(HEIGHT - 0.004)});
  float t = clamp(abs(p.z), 0.0, ${f(HALF - 0.004)});
  vec2 side = texture2D(ocMask, vec2((p.x - ${f(S0)}) / ${f(LENGTH)}, (${f(HEIGHT)} - y) / ${f(MASK_HEIGHT)})).rg;
  vec2 top = texture2D(ocMask, vec2((p.x - ${f(S0)}) / ${f(LENGTH)}, (${f(MASK_TOP)} + t) / ${f(MASK_HEIGHT)})).rg;
  vec2 m = ocMode < 0.5 ? side : ocMode < 1.5 ? top * smoothstep(0.38, 0.5, n.y) : mix(side, top, smoothstep(-0.06, 0.06, n.y - flank));
  m *= ocPattern[zone];
  c = c * max(0.0, 1.0 - m.r - m.g) + ocSecond * m.r + ocAccent * m.g;

  bool wing = zone == ${zoneIndex("rearWing")};
  // Lettering only on what faces the viewer it is for: never smeared round an edge, nor on an inner face.
  float outward = wing || p.z * n.z > 0.0 ? 1.0 : 0.0;
  float ws = smoothstep(0.3, 0.45, flank) * outward;
  float wt = smoothstep(0.3, 0.45, n.y);
  float wr = wing ? smoothstep(0.3, 0.45, -n.x) : 0.0;
  bool left = n.z < 0.0;
  vec2 us = left ? vec2(${f(S1)} - p.x, ${f(ROW.left + HEIGHT)} - y) : vec2(p.x - ${f(S0)}, ${f(ROW.right + HEIGHT)} - y);
  vec2 ut = vec2(p.x - ${f(S0)}, ${f(ROW.top + HALF)} + p.z);
  vec2 ur = vec2(p.z + ${f(HALF)}, ${f(ROW.rear + HEIGHT)} - y);
  float zf = float(zone);
  float out3 = abs(p.z);
  float is = 0.0;
  float it = 0.0;
  float ir = 0.0;
${[["side", "is", "p.xy", "out3"], ["top", "it", "p.xz", "p.y"], ["rear", "ir", "p.zy", "p.x"]].map(([view, sum, at, depth]) => `  for (int k = 0; k < ${SLOTS[view]}; k++) ${sum} = max(${sum}, ocOnto(ocOn_${view}[k], zf, ${depth}) * ocIn(${at}, ocBox_${view}[k]));`).join("\n")}
  ocOver(c, texture2D(ocDecals, us / ${f(LENGTH)}), ws * is);
  ocOver(c, texture2D(ocDecals, ut / ${f(LENGTH)}), wt * (1.0 - wr) * it);
  ocOver(c, texture2D(ocDecals, ur / ${f(LENGTH)}), wr * ir);

  // The number is the only thing the two cars of the team do not share.
  vec2 qs = vec2((left ? ocNumSide.x - p.x : p.x - ocNumSide.x) / ocNumSide.z, (ocNumSide.y - p.y) / ocNumSide.w) + 0.5;
  vec2 qt = vec2((ocNumTop.y - p.z) / ocNumTop.w, (p.x - ocNumTop.x) / ocNumTop.z) + 0.5;
  float ns = ocOnto(ocNumOnSide, zf, out3) * ws * ocIn(qs, vec4(0.0, 0.0, 1.0, 1.0));
  float nt = ocOnto(ocNumOnTop, zf, p.y) * wt * ocIn(qt, vec4(0.0, 0.0, 1.0, 1.0));
  // The flank's number above, the nose's below: each in the ink that reads there (liveryCanvas.js paintNumber).
  ocOver(c, texture2D(ocNumber, qs * vec2(1.0, 0.5)), ns);
  ocOver(c, texture2D(ocNumber, qt * vec2(1.0, 0.5) + vec2(0.0, 0.5)), nt);
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
`;

/** Adds the livery to a physical material's shader. Exported for the tests: every anchor must exist in three. */
export const injectLivery = (shader, uniforms) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${VERTEX_PARS}`)
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vOcPos = ocPos;\n  vOcNrm = vec4(normalize(ocNrm.xyz), ocNrm.w);");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAGMENT_PARS}`)
    .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= ocLivery();")
    // A sticker over metallic paint is not metal.
    .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - ocSticker;");
  return shader;
};

const EMPTY = { box: [99, 99, -99, -99], on: [-1, 99, -99] };
const boxes = (view) => ({ value: Array.from({ length: SLOTS[view] }, () => new THREE.Vector4(...EMPTY.box)) });
const places = (view) => ({ value: Array.from({ length: SLOTS[view] }, () => new THREE.Vector3(...EMPTY.on)) });

/** The uniforms of one car, shared by all its paint materials: changing them repaints every level of detail at once. */
export const createPaintUniforms = () => ({
  ocMask: { value: null },
  ocDecals: { value: null },
  ocNumber: { value: null },
  ocZone: { value: Array.from({ length: COUNT }, () => new THREE.Vector3(0.5, 0.5, 0.5)) },
  ocPattern: { value: ZONES.map((zone) => (CONFIG.patternZones.includes(zone) ? 1 : 0)) },
  ...Object.fromEntries(Object.keys(SLOTS).flatMap((view) => [[`ocBox_${view}`, boxes(view)], [`ocOn_${view}`, places(view)]])),
  ocSecond: { value: new THREE.Vector3() },
  ocAccent: { value: new THREE.Vector3() },
  ocMode: { value: 0 },
  ocNumSide: { value: new THREE.Vector4(99, 99, 1, 1) },
  ocNumTop: { value: new THREE.Vector4(99, 99, 1, 1) },
  ocNumOnSide: { value: new THREE.Vector3(...EMPTY.on) },
  ocNumOnTop: { value: new THREE.Vector3(...EMPTY.on) },
});

const toRgb = (target, hex) => {
  const n = parseInt(hex.slice(1), 16);
  return target.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export const setColours = (uniforms, palette, pattern) => {
  ZONES.forEach((zone, k) => toRgb(uniforms.ocZone.value[k], palette.zones[zone]));
  toRgb(uniforms.ocSecond.value, palette.second);
  toRgb(uniforms.ocAccent.value, palette.accent);
  uniforms.ocMode.value = ["side", "top", "both"].indexOf(PROJECTION[pattern]);
};

const NONE = { a: 99, b: 99, w: 1, h: 1, lo: 99, hi: -99 };
/** Where every decal of `layout` goes, as uniforms (liveryLayout.js slotsOf). */
export const setPlaces = (uniforms, layout) => {
  Object.keys(SLOTS).forEach((view) => {
    const slots = slotsOf(layout, view);
    uniforms[`ocBox_${view}`].value.forEach((target, k) => target.fromArray((slots[k] || EMPTY).box));
    uniforms[`ocOn_${view}`].value.forEach((target, k) => target.fromArray((slots[k] || EMPTY).on));
  });
  [["side", "Side"], ["top", "Top"]].forEach(([view, key]) => {
    const decal = layout.find((entry) => entry.kind === "number" && entry.view === view);
    const { a, b, w, h, lo, hi } = decal?.rect || NONE;
    uniforms[`ocNum${key}`].value.set(a, b, w, h);
    uniforms[`ocNumOn${key}`].value.set(decal ? zoneIndex(decal.zone) : -1, lo - CONFIG.decals.depthM, hi + CONFIG.decals.depthM);
  });
};

export class OwnPaintMaterial extends THREE.MeshPhysicalMaterial {
  constructor(parameters) {
    super(parameters);
    this.ocUniforms = this.ocUniforms || null;
    this.ocNext = null;
    this.ocNextKey = null;
  }

  get onBeforeCompile() {
    return (shader, renderer) => {
      if (this.ocUniforms) injectLivery(shader, this.ocUniforms);
      this.ocNext?.(shader, renderer);
    };
  }

  set onBeforeCompile(next) {
    this.ocNext = next;
  }

  get customProgramCacheKey() {
    return () => `own-paint-2|${this.ocNextKey ? this.ocNextKey() : ""}`;
  }

  set customProgramCacheKey(next) {
    this.ocNextKey = next;
  }

  copy(source) {
    super.copy(source);
    this.ocUniforms = source.ocUniforms || null;
    return this;
  }
}

export const applyFinish = (material, finish) => {
  Object.assign(material, CONFIG.finishes[finish]);
  // The wet keeps the dry values it will go back to (lighting/wetCar.js).
  if (material.userData.ocDry) Object.assign(material.userData.ocDry, { roughness: material.roughness, clearcoatRoughness: material.clearcoatRoughness });
};

/** The paint for a surface whose model used `source`: its maps, vertex colours and sides, with the livery's finish. */
export const createOwnPaint = (source, uniforms, finish) => {
  const material = new OwnPaintMaterial();
  if (source) THREE.MeshStandardMaterial.prototype.copy.call(material, source);
  material.name = "own_paint";
  material.userData = {};
  material.color.set("#ffffff");
  // MeshStandardMaterial.copy leaves only the STANDARD define; the clearcoat needs both.
  material.defines = { STANDARD: "", PHYSICAL: "" };
  material.metalnessMap = null;
  material.roughnessMap = null;
  material.ocUniforms = uniforms;
  applyFinish(material, finish);
  return material;
};
