/**
 * RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. One articulated spectator shared by all
 * seats. The same shoulder, wrist and seat transform drives the flag and its owner.
 * The treads are measured in world metres. Nothing here changes the circuit mesh.
 */
import * as THREE from "three";

// A vertical section is [height, half width, half depth, forward]. The arm and
// leg joints below use the same local datum as the sections at shoulder and hip.
export const spectatorShape = () => {
  const vertices = [];
  const details = [];
  const indices = [];
  const tube = (x, sides, joint, tint, sections) => {
    const start = vertices.length / 3;
    sections.forEach(([height, rx, rz, forward = 0], row) => {
      for (let i = 0; i < sides; i++) {
        const angle = 2 * Math.PI * i / sides;
        vertices.push(x + rx * Math.sin(angle), height, forward + rz * Math.cos(angle));
        details.push(joint, tint);
        if (!row) continue;
        const a = start + (row - 1) * sides + i;
        const b = start + (row - 1) * sides + (i + 1) % sides;
        indices.push(a, b, b + sides, a, b + sides, a + sides);
      }
    });
    const end = start + (sections.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) {
      indices.push(start, start + i + 1, start + i, end, end + i, end + i + 1);
    }
  };

  // A fixed backrest, seat pan and support on the measured tread.
  tube(0, 6, 6, 8, [[0.008, 0.13, 0.115, -0.216], [0.365, 0.074, 0.065, -0.216]]);
  tube(0, 8, 6, 9, [[0.347, 0.193, 0.166, -0.201], [0.402, 0.215, 0.203, -0.201]]);
  tube(0, 6, 6, 9, [[0.38, 0.205, 0.027, -0.352], [0.712, 0.219, 0.022, -0.372], [0.762, 0.186, 0.019, -0.369]]);
  // The jumper, collar, neck, face, hair / cap, peak and glasses.
  tube(0, 8, 0, 0, [[0.855, 0.18, 0.128], [0.98, 0.157, 0.112], [1.32, 0.197, 0.126], [1.405, 0.197, 0.109], [1.463, 0.078, 0.08]]);
  tube(0, 6, 0, 4, [[1.433, 0.104, 0.098], [1.459, 0.088, 0.087]]);
  tube(0, 6, 0, 1, [[1.45, 0.066, 0.066], [1.56, 0.056, 0.06, 0.018]]);
  tube(0, 8, 3, 1, [[1.517, 0.061, 0.074, 0.043], [1.59, 0.091, 0.099, 0.025], [1.666, 0.09, 0.097, 0.016], [1.718, 0.061, 0.064, 0.01]]);
  tube(0, 4, 3, 1, [[1.564, 0.015, 0.017, 0.124], [1.616, 0.01, 0.008, 0.113]]);
  tube(0, 8, 3, 5, [[1.642, 0.1, 0.113, 0.008], [1.711, 0.09, 0.096], [1.745, 0.042, 0.05]]);
  tube(0, 6, 3, 6, [[1.634, 0.108, 0.074, 0.11], [1.649, 0.1, 0.073, 0.1]]);
  tube(0, 6, 3, 7, [[1.591, 0.095, 0.05, 0.094], [1.621, 0.096, 0.052, 0.093]]);
  for (const side of [-1, 1]) {
    const leg = side * 0.098;
    tube(leg, 5, 1, 2, [[0.415, 0.071, 0.076], [0.813, 0.095, 0.104], [0.899, 0.09, 0.092]]);
    tube(leg, 5, 2, 2, [[0.087, 0.062, 0.066], [0.475, 0.075, 0.082]]);
    tube(leg, 6, 2, 3, [[0.008, 0.072, 0.145, 0.05], [0.067, 0.072, 0.142, 0.05], [0.131, 0.062, 0.073]]);
    const arm = side * 0.192;
    tube(arm, 5, 4, 0, [[1.203, 0.067, 0.066], [1.392, 0.074, 0.073], [1.442, 0.04, 0.04]]);
    tube(arm, 5, 4, 4, [[1.18, 0.066, 0.066], [1.211, 0.068, 0.067]]);
    tube(arm, 5, 4, 1, [[1.087, 0.052, 0.05], [1.19, 0.057, 0.055]]);
    tube(arm, 5, 5, 1, [[0.81, 0.042, 0.046], [1.132, 0.054, 0.053]]);
    tube(arm, 5, 5, 1, [[0.757, 0.034, 0.036], [0.811, 0.053, 0.056], [0.859, 0.036, 0.041]]);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  shape.setAttribute("aDetail", new THREE.Float32BufferAttribute(details, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
};

// Shared by the figures, the cloth and their lower-detail cards. Each seat
// crosses the LOD boundary independently, even within a long curved stand.
export const CROWD_VERTEX = /* glsl */ `
attribute vec3 aOffset;
attribute float aYaw;
attribute vec4 aRand;
attribute vec3 aShirt;
attribute vec3 aOther;
attribute vec3 aSkin;
attribute vec2 aMisc;
uniform float uTime;
uniform sampler2D uExcite;
uniform float uStands;
uniform float uLeave;
uniform float uFar;
uniform float uPeople;
uniform vec3 uDetailOrigin;
uniform vec3 uCam;
uniform vec4 uMotion;
uniform vec2 uSway;
uniform float uFlagHz;
uniform float uCardTilt;
mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}
float seatScale() { return 0.9 + 0.17 * fract(aRand.x * 23.75); }
bool detailedSeat() {
  return distance(uDetailOrigin, aOffset) < uPeople * (0.78 + 0.22 * aRand.w);
}
vec3 seatPoint(vec3 p, bool cheer, bool fixedSeat) {
  if (fixedSeat) {
    p.xz = turn(-aYaw) * p.xz;
    p.y *= seatScale();
    return p + aOffset;
  }
  float hz = mix(uSway.x, uSway.y, fract(aRand.x * 7.13));
  p.x += sin(uTime * hz * 6.2831853 + aRand.x * 40.0) * uMotion.x * (p.y / 1.5);
  if (cheer) p.y += uMotion.y * max(0.0, sin(uTime * uMotion.z * 6.2831853 + aRand.x * 31.0));
  p.xz = turn(-aYaw) * p.xz;
  return p * seatScale() + aOffset;
}
`;

const ARTICULATION = /* glsl */ `
varying vec3 vFanColour;
void bend(inout vec3 p, inout vec3 n, float y, float angle) {
  mat2 r = turn(angle);
  p.yz = r * (p.yz - vec2(y, 0.0)) + vec2(y, 0.0);
  n.yz = r * n.yz;
}
void armPose(inout vec3 p, inout vec3 n, bool forearm, bool seated, bool cheer, bool clap) {
  float phase = uTime * 6.2831853 + aRand.x * 31.0;
  bool pole = aMisc.y >= 0.0 && p.x > 0.0;
  float shoulder = seated ? -0.51 : -0.14 + 0.13 * sin(phase * 0.24 + sign(p.x));
  float elbow = seated ? -0.82 : -0.21 - 0.16 * sin(phase * 0.34);
  if (pole) {
    shoulder = -2.54;
    elbow = -0.52;
  } else if (cheer || (!seated && p.x < 0.0 && aRand.x < 0.26)) {
    shoulder = -2.61 + 0.3 * sin(phase * 1.22 + sign(p.x));
    elbow = -0.41;
  } else if (clap) {
    shoulder = -0.71;
    elbow = -1.52;
    if (forearm) p.x -= sign(p.x) * (1.11 - p.y) * (0.34 + 0.16 * sin(phase * 2.4));
  }
  if (forearm) bend(p, n, 1.11, elbow);
  bend(p, n, 1.39, shoulder);
}
`;

const POSE = /* glsl */ `
float excite = texture2D(uExcite, vec2((aMisc.x + 0.5) / uStands, 0.5)).r;
bool seated = excite <= aRand.y;
bool cheer = !seated && excite > aRand.z;
bool clap = excite > aRand.y * 0.55 && (seated || aRand.x > 0.55);
vec3 objectNormal = normal;
vec3 p = position;
`;

const BODY = /* glsl */ `
vLocal = vec4(position, aDetail.y);
vStyle = vec2(aRand.x, aRand.y);
float joint = aDetail.x;
float tint = aDetail.y;
if (joint == 1.0 || joint == 2.0) {
  if (seated) {
    if (joint == 2.0) bend(p, objectNormal, 0.45, 1.51);
    bend(p, objectNormal, 0.87, -1.51);
  }
} else if (joint == 3.0) {
  mat2 look = turn(0.35 * sin(aRand.x * 32.0 + uTime * 0.63));
  p.xz = look * p.xz;
  objectNormal.xz = look * objectNormal.xz;
} else if (joint == 4.0 || joint == 5.0) {
  armPose(p, objectNormal, joint == 5.0, seated, cheer, clap);
}
if (seated && joint != 6.0) p.yz -= vec2(0.395, 0.21);
bool cap = fract(aRand.x * 9.3) < 0.48;
vec3 trim = mix(vec3(0.83), vec3(0.025), step(0.45, dot(aShirt, vec3(0.3, 0.6, 0.1))));
vFanColour = aShirt;
vTrim = trim;
if (tint == 1.0) vFanColour = aSkin;
if (tint == 2.0) vFanColour = aOther;
if (tint == 3.0) vFanColour = aRand.y < 0.55 ? vec3(0.65) : vec3(0.045);
if (tint == 4.0) vFanColour = trim;
if (tint == 5.0 || tint == 6.0) vFanColour = cap ? aShirt : aHair;
if (tint == 7.0) vFanColour = vec3(0.013, 0.018, 0.024);
if (tint == 8.0) vFanColour = vec3(0.094, 0.103, 0.112);
if (tint == 9.0) vFanColour = vec3(0.09, 0.13, 0.194);
vFanColour *= 0.64 + 0.36 * smoothstep(0.0, 1.48, position.y);
bool hidden = (tint == 6.0 && !cap) || (tint == 7.0 && aRand.w < 0.63) || aRand.w <= uLeave;
`;

const BODY_VARYINGS = /* glsl */ `
varying vec4 vLocal;
varying vec3 vTrim;
varying vec2 vStyle;
`;

const BODY_INK = /* glsl */ `
vec3 base = vFanColour;
vec3 q = vLocal.xyz;
float ink = vLocal.w;
if (ink < 0.5) {
  // Jersey side inserts, racing bands and offset zip. Keep the team colour legible.
  float design = fract(vStyle.x * 17.0);
  float band = abs(q.y - 1.268 - q.x * 0.23);
  if (design < 0.33 && (band < 0.013 || abs(band - 0.031) < 0.005)) base = vTrim;
  if (design > 0.65 && q.y > 1.235 && abs(q.x) < 0.006) base = vTrim;
  if (abs(q.x) > 0.131 && q.y < 1.285) base *= 0.66;
  base *= 0.94 + 0.055 * sin(q.y * 63.0 + q.x * 13.0 + vStyle.x * 6.28);
} else if (abs(ink - 1.0) < 0.1 && q.y > 1.516 && q.z > 0.071) {
  // Paired brows and eyes, smile and chin. Filter the features as they shrink.
  float eye = length(vec2(abs(q.x) - 0.036, (q.y - 1.605) * 1.5));
  float brow = abs(q.y - 1.624 + (abs(q.x) - 0.036) * 0.12);
  float mouth = abs(q.y - 1.55 - 3.8 * q.x * q.x);
  float features = min(eye - 0.011, min(max(brow - 0.004, abs(abs(q.x) - 0.036) - 0.019),
                                      max(mouth - 0.004, abs(q.x) - 0.027)));
  float spread = max(fwidth(features), 0.001);
  base *= 0.20 + 0.80 * smoothstep(-spread, spread, features);
  base *= 1.0 - 0.28 * smoothstep(1.608, 1.648, q.y);
}
diffuseColor.rgb *= base;
`;

const FABRIC = /* glsl */ `
vec3 wrist = vec3(0.192, 0.811, 0.0);
armPose(wrist, objectNormal, true, seated, cheer, false);
if (seated) wrist.yz -= vec2(0.395, 0.21);
if (!detailedSeat()) {
  // The card leans away from the track. Match the flag pose's raised hand in atlas.js.
  wrist.yz = turn(-uCardTilt) * vec2(seated ? 1.513 : 1.933, 0.0);
}
float phase = uTime * 6.2831853 * uFlagHz * (0.82 + aRand.x * 0.33) + aRand.x * 34.0;
float wave = phase - uv.x * 8.3 + uv.y * 1.5;
float amplitude = smoothstep(0.0, 0.8, uv.x);
if (uv.x >= 0.0) {
  p.z += amplitude * (0.111 * sin(wave) + 0.027 * sin(2.4 * wave - uv.y));
  p.y += amplitude * (0.043 * sin(wave + 1.3) - 0.085);
  p.x *= 0.89 + 0.05 * cos(wave);
  objectNormal = normalize(vec3(0.93 * cos(wave) * amplitude, -0.18 * cos(wave) * amplitude, 1.0));
}
p.xy = turn(0.12 * sin(phase * 0.56) - 0.055) * p.xy;
p.xz = turn(0.32 * sin(phase * 0.45)) * p.xz;
p += wrist;
vFlagUv = vec3(uv, aMisc.y);
vFanColour = aShirt;
bool hidden = distance(uCam, aOffset) >= uFar || aRand.w <= uLeave;
`;

const FLAG_INK = /* glsl */ `
if (vFlagUv.x < 0.0) {
  diffuseColor.rgb *= vec3(0.23, 0.24, 0.27);
} else if (vFlagUv.z >= uFlagRows) {
  float diagonal = abs(vFlagUv.x - vFlagUv.y * 0.43 - 0.31);
  vec3 trim = dot(vFanColour, vec3(0.3, 0.6, 0.1)) < 0.45 ? vec3(0.92) : vec3(0.028);
  diffuseColor.rgb *= mix(vFanColour, trim, 1.0 - smoothstep(0.08, 0.105, diagonal));
} else {
  vec2 texel = vec2(vFlagUv.x, (vFlagUv.z + clamp(vFlagUv.y, 0.016, 0.984)) / uFlagRows);
  diffuseColor.rgb *= texture2D(uFlags, texel).rgb;
}
`;

export const spectatorMaterial = (uniforms, fabric = false) => {
  const material = new THREE.MeshLambertMaterial({ side: fabric ? THREE.DoubleSide : THREE.FrontSide });
  const attributes = fabric ? "varying vec3 vFlagUv;\n" : BODY_VARYINGS + "attribute vec2 aDetail;\nattribute vec3 aHair;\n";
  const fixedSeat = fabric ? "false" : "joint == 6.0";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = CROWD_VERTEX + ARTICULATION + attributes + shader.vertexShader
      .replace("#include <beginnormal_vertex>", POSE + (fabric ? FABRIC : BODY) + "\nobjectNormal.xz = turn(-aYaw) * objectNormal.xz;")
      .replace("#include <begin_vertex>", `vec3 transformed = hidden ? aOffset : seatPoint(p, cheer, ${fixedSeat});`);
    shader.fragmentShader = "varying vec3 vFanColour;\n" +
      (fabric ? "varying vec3 vFlagUv;\nuniform sampler2D uFlags;\nuniform float uFlagRows;\n" : BODY_VARYINGS) +
      shader.fragmentShader.replace("#include <map_fragment>", fabric ? FLAG_INK : BODY_INK);
  };
  material.customProgramCacheKey = () => fabric ? "crowd-fabric" : "crowd-body";
  return material;
};

// A folded sheet and its pole in one draw. Negative UV marks the pole.
export const flagShape = () => {
  const cloth = new THREE.PlaneGeometry(0.88, 0.53, 8, 3);
  cloth.translate(0.44, 0.56, 0);
  const post = new THREE.CylinderGeometry(0.011, 0.012, 1, 4);
  post.translate(0, 0.33, 0);
  post.attributes.uv.array.fill(-1);
  const shape = new THREE.BufferGeometry();
  for (const key of ["position", "normal", "uv"]) {
    const a = cloth.attributes[key];
    shape.setAttribute(key, new THREE.Float32BufferAttribute([...a.array, ...post.attributes[key].array], a.itemSize));
  }
  shape.setIndex([...cloth.index.array, ...Array.from(post.index.array, (index) => index + cloth.attributes.position.count)]);
  cloth.dispose();
  post.dispose();
  return shape;
};
