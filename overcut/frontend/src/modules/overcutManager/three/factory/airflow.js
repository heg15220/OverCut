/**
 * The air over the car in the tunnel and the CFD room (RF-DEV-04, RF-3D-02): streamlines that climb the car's own outline.
 * It is a drawing, not a calculation: the outline is measured on the model and every line follows it with a margin.
 * Car frame: +x forward, +y up. Air travels towards -x.
 */

import * as THREE from "three";

const COLS = 96;
const ROWS = 30;

/** The highest point of the car over a grid seen from above: { at(x, z), box }. */
export const outlineOf = (root) => {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const box = new THREE.Box3();
  const meshes = [];
  root.traverseVisible((node) => {
    if (node.isMesh && node.geometry?.attributes?.position && node.name !== "contact-shadow" && !node.isInstancedMesh) meshes.push(node);
  });
  const each = (visit) => meshes.forEach((mesh) => {
    const { position } = mesh.geometry.attributes;
    matrix.multiplyMatrices(inverse, mesh.matrixWorld);
    const step = Math.max(1, Math.floor(position.count / 60000));
    for (let n = 0; n < position.count; n += step) visit(point.fromBufferAttribute(position, n).applyMatrix4(matrix));
  });
  each((p) => box.expandByPoint(p));
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const grid = new Float32Array(COLS * ROWS);
  each((p) => {
    const i = Math.min(COLS - 1, Math.floor(((p.x - box.min.x) / size.x) * COLS));
    const j = Math.min(ROWS - 1, Math.floor(((p.z - box.min.z) / size.z) * ROWS));
    grid[i * ROWS + j] = Math.max(grid[i * ROWS + j], p.y);
  });
  // The air rounds corners off: spread, then smooth along the flow.
  const smooth = new Float32Array(grid.length);
  for (let pass = 0; pass < 5; pass += 1) {
    for (let i = 0; i < COLS; i += 1) for (let j = 0; j < ROWS; j += 1) {
      let [sum, weight] = [0, 0];
      for (let di = -2; di <= 2; di += 1) for (let dj = -1; dj <= 1; dj += 1) {
        const [a, b] = [i + di, j + dj];
        if (b < 0 || b >= ROWS) continue;
        const w = 3 - Math.abs(di) - Math.abs(dj) * 0.5;
        sum += (a < 0 || a >= COLS ? 0 : grid[a * ROWS + b]) * w;
        weight += w;
      }
      smooth[i * ROWS + j] = Math.max(sum / weight, pass === 0 ? grid[i * ROWS + j] * 0.92 : 0);
    }
    grid.set(smooth);
  }
  const at = (x, z) => {
    const u = ((x - box.min.x) / size.x) * COLS - 0.5;
    const v = ((z - box.min.z) / size.z) * ROWS - 0.5;
    if (u < -1 || u > COLS || v < -1 || v > ROWS) return 0;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const read = (a, b) => (a < 0 || a >= COLS || b < 0 || b >= ROWS ? 0 : grid[a * ROWS + b]);
    const [s, r] = [u - i, v - j];
    return (read(i, j) * (1 - s) + read(i + 1, j) * s) * (1 - r) + (read(i, j + 1) * (1 - s) + read(i + 1, j + 1) * s) * r;
  };
  return { at, box };
};

/** One streamline from ahead of the car to behind it. */
const lineOver = (outline, z, height) => {
  const { box } = outline;
  const [from, to] = [box.max.x + 2.6, box.min.x - 4.2];
  const points = [];
  for (let n = 0; n <= 90; n += 1) {
    const x = from + ((to - from) * n) / 90;
    const ground = Math.max(outline.at(x, z), outline.at(x - 0.25, z) * 0.9);
    // High lines feel the car less; behind it the wake lifts and wanders.
    const press = ground * Math.exp(-Math.max(0, height - ground) * 0.9);
    const wake = Math.max(0, box.min.x - x);
    const y = Math.max(height, ground + 0.07) + press * 0.12 + wake * 0.13 * Math.exp(-height) + Math.sin(wake * 3.2 + z * 7 + height * 9) * 0.035 * wake;
    points.push(new THREE.Vector3(x, y, z * (1 + 0.05 * Math.min(1, ground)) + Math.cos(wake * 2.6 + height * 11) * 0.03 * wake));
  }
  // Air does not climb a tyre like a wall: it starts to rise well before.
  const raw = points.map((point) => point.y);
  points.forEach((point, n) => {
    let [sum, weight] = [0, 0];
    for (let d = -12; d <= 12; d += 1) {
      const share = Math.exp(-(d * d) / 50);
      sum += raw[Math.min(raw.length - 1, Math.max(0, n + d))] * share;
      weight += share;
    }
    point.y = Math.max(sum / weight, outline.at(point.x, z) + 0.025);
  });
  return new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.4);
};

const VERTEX = "attribute float speed; varying float vS; varying float vU; varying float vP; attribute float phase; void main(){ vS = speed; vU = uv.x; vP = phase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAGMENT = `uniform float time; uniform float share; uniform float heat; uniform vec3 smoke; varying float vS; varying float vU; varying float vP;
vec3 ramp(float k){ vec3 a = vec3(0.10,0.28,0.86); vec3 b = vec3(0.10,0.72,0.80); vec3 c = vec3(0.45,0.82,0.30); vec3 d = vec3(0.97,0.80,0.12); vec3 e = vec3(0.90,0.24,0.12);
  return k < 0.25 ? mix(a,b,k*4.0) : k < 0.5 ? mix(b,c,(k-0.25)*4.0) : k < 0.75 ? mix(c,d,(k-0.5)*4.0) : mix(d,e,(k-0.75)*4.0); }
void main(){ float run = fract(vU * 1.6 - time * (0.34 + vS * 0.16) + vP);
  float body = smoothstep(0.0, 0.75, run) * (1.0 - smoothstep(0.94, 1.0, run));
  float ends = smoothstep(0.0, 0.07, vU) * (1.0 - smoothstep(0.72, 1.0, vU));
  gl_FragColor = linearToOutputTexel(vec4(mix(smoke, ramp(clamp(vS, 0.0, 1.0)), heat), (0.16 + 0.84 * body) * ends * share)); }`;

/** Every streamline in one mesh: { mesh, material, dispose }. */
export const createAirflow = (outline) => {
  const { box } = outline;
  const half = Math.max(Math.abs(box.min.z), box.max.z);
  const [position, uv, speed, phase, index] = [[], [], [], [], []];
  const rows = [];
  for (let n = -8; n <= 8; n += 1) for (const height of [0.14, 0.42, 0.74, 1.08]) rows.push([(n / 8) * half * 0.96, height + (n % 2 ? 0.14 : 0)]);
  rows.forEach(([z, height], row) => {
    const tube = new THREE.TubeGeometry(lineOver(outline, z, height), 110, 0.0036, 4, false);
    const base = position.length / 3;
    const p = tube.attributes.position;
    for (let n = 0; n < p.count; n += 1) {
      const [x, y] = [p.getX(n), p.getY(n)];
      position.push(x, y, p.getZ(n));
      uv.push(tube.attributes.uv.getX(n), 0);
      // Fast where the outline squeezes the air, slow in the wake.
      const lift = Math.max(0, y - height);
      const behind = Math.max(0, box.min.x - x) / 4;
      speed.push(Math.min(1, Math.max(0, 0.42 + lift * 0.75 - behind * 0.55)));
      phase.push((row * 0.377) % 1);
    }
    for (let n = 0; n < tube.index.count; n += 1) index.push(base + tube.index.getX(n));
    tube.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("speed", new THREE.Float32BufferAttribute(speed, 1));
  geometry.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, share: { value: 0 }, heat: { value: 0 }, smoke: { value: new THREE.Color("#eef3f7") } } });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  return { mesh, material, dispose: () => { geometry.dispose(); material.dispose(); } };
};

/** The car painted by how hard the air meets it, for the CFD room. */
export const pressureMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: "varying vec3 n; varying vec3 w; void main(){ n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
  fragmentShader: `uniform vec3 flow; varying vec3 n; varying vec3 w;
vec3 ramp(float k){ vec3 a = vec3(0.05,0.13,0.55); vec3 b = vec3(0.04,0.50,0.72); vec3 c = vec3(0.24,0.66,0.32); vec3 d = vec3(0.93,0.74,0.10); vec3 e = vec3(0.84,0.17,0.10);
  return k < 0.25 ? mix(a,b,k*4.0) : k < 0.5 ? mix(b,c,(k-0.25)*4.0) : k < 0.75 ? mix(c,d,(k-0.5)*4.0) : mix(d,e,(k-0.75)*4.0); }
void main(){ vec3 m = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0); float hit = dot(m, -flow); float k = clamp(0.36 + hit * 0.62 - max(0.0, m.y) * 0.16, 0.0, 1.0);
  float light = 0.62 + 0.38 * max(0.0, dot(m, normalize(vec3(0.3,0.9,0.35)))); float bands = 1.0 - 0.10 * smoothstep(0.82, 1.0, abs(fract(k * 14.0) * 2.0 - 1.0));
  gl_FragColor = linearToOutputTexel(vec4(ramp(k) * light * bands, 1.0)); }`,
  uniforms: { flow: { value: new THREE.Vector3(-1, 0, 0) } },
});
