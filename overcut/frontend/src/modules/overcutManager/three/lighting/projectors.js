/** RF-3D-04, RNF-02. Tapered masts, braced outreach arms, tilted
 * housings, arrays of optics and a depth-tested glare sprite per bank.
 * Four opaque batches, plus glare and scattering on medium/high. */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";

const I = NIGHT.install;
const panelVertex = /* glsl */ `
  varying vec2 vPanel;
  varying float vFacing;
  varying float vLampDistance;
  void main() {
    mat4 bank = modelViewMatrix * instanceMatrix;
    vec3 centre = bank[3].xyz;
    vLampDistance = length(centre);
    vFacing = dot(normalize(bank[2].xyz), normalize(-centre));
    vPanel = uv;
    #ifdef OC_GLARE
      // Place in front of the metal housing. The depth test still hides it
      // behind bridges, pit roofs and other opaque geometry.
      vec3 p = centre + normalize(-centre) * 0.42;
      p.xy += position.xy * length(bank[0].xyz) * ${I.glareWidth.toFixed(3)};
      gl_Position = projectionMatrix * vec4(p, 1.0);
    #else
      gl_Position = projectionMatrix * bank * vec4(position, 1.0);
    #endif
  }
`;
const panelFragment = /* glsl */ `
  varying vec2 vPanel;
  varying float vFacing;
  varying float vLampDistance;
  uniform vec3 lamp;
  uniform vec2 cells;
  uniform vec2 optics;
  uniform vec3 airTint;
  uniform float extinction;
  void main() {
    float air = exp(-pow(extinction * vLampDistance, 2.0));
    vec2 d = vPanel - 0.5;
    #ifdef OC_GLARE
      float facing = smoothstep(-0.02, 0.6, vFacing);
      float r2 = dot(d,d);
      float halo = exp(-r2 * 37.0) + 1.7 * exp(-r2 * 235.0);
      float streak = exp(-abs(d.y) * 176.0 - d.x*d.x*24.0);
      float edge = 1.0 - smoothstep(0.13,0.25,r2);
      gl_FragColor = vec4(lamp, air * edge * (halo + streak) * facing * optics.y);
    #else
      vec2 uvCell = vPanel * cells;
      vec2 aperture = abs(fract(uvCell) - 0.5);
      float lens = 1.0 - smoothstep(0.32, 0.46, length(aperture));
      float plate = 1.0 - smoothstep(0.40, 0.48, max(aperture.x, aperture.y));
      float diode = 1.0 - smoothstep(0.22,0.43,length(fract(uvCell*4.0)-0.5));
      float core = lens * (0.32 + 1.15 * diode) + plate * 0.055;
      vec2 footprint = fwidth(uvCell);
      core = mix(core, 0.55, smoothstep(0.16,0.85,max(footprint.x,footprint.y)));
      vec3 rgb = vec3(0.045,0.054,0.065) + lamp * (core * optics.x * (0.35 + 0.65 * max(vFacing,0.0)));
      gl_FragColor = vec4(mix(airTint, rgb, air), 1.0);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Expand each bank's beam into a soft volume in view space. Integrate
// the chord inside a unit ellipsoid analytically. The local z coordinate
// measures distance from the emitter towards the actual aim on the road.
// Depth testing the front faces lets opaque grandstands occlude the beam.
const mistVertex = /* glsl */ `
  varying vec3 vLocalEye, vBoundary;
  varying float vAir;
  uniform float extinction;
  void main() {
    mat4 beam = modelViewMatrix * instanceMatrix;
    mat3 axes = mat3(beam);
    vec3 centre = beam[3].xyz;
    vLocalEye = (-centre * axes) / vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
    vBoundary = position;
    float d = length(centre);
    vAir = exp(-pow(extinction * d,2.0)) * (1.0 - smoothstep(${(I.mistRangeM * 0.55).toFixed(1)}, ${I.mistRangeM.toFixed(1)}, d));
    vAir *= smoothstep(1.0,1.8,length(vLocalEye));
    gl_Position = projectionMatrix * beam * vec4(position,1.0);
    if (vAir <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0);
  }
`;
const mistFragment = /* glsl */ `
  varying vec3 vLocalEye, vBoundary;
  varying float vAir;
  uniform vec3 lamp;
  uniform float mist;
  void main() {
    vec3 ray = normalize(vBoundary - vLocalEye);
    vec3 mid = vBoundary - ray * dot(vBoundary,ray);
    float chord2 = max(0.0, 1.0 - dot(mid,mid));
    float t = clamp(0.5 + 0.5 * mid.z,0.0,1.0);
    float width = 0.19 + 0.79 * t;
    float centre = exp(-2.2 * dot(mid.xy,mid.xy) / (width * width));
    float scatter = mix(0.45,1.0,smoothstep(-0.7,0.6,-ray.z));
    float fade = (1.0-t) * chord2 * sqrt(chord2);
    gl_FragColor = vec4(lamp, vAir * mist * scatter * fade * (centre + 0.1));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function projectorBatches(group, profile, capacity, cfg, quality) {
  const hardware = new THREE.MeshStandardMaterial({ color: cfg.pole.colour, metalness: cfg.pole.metalness, roughness: cfg.pole.roughness });
  const graphite = new THREE.MeshStandardMaterial({ color: cfg.headOffColour, metalness: 0.65, roughness: 0.37 });
  const uniforms = {
    lamp: { value: new THREE.Color() },
    optics: { value: new THREE.Vector2() },
    mist: { value: 0 },
    cells: { value: new THREE.Vector2(Math.round(profile.width / I.projectorWidthM), profile.rows) },
    airTint: { value: new THREE.Color() }, extinction: { value: 0 },
  };
  const shader = { uniforms, vertexShader: panelVertex, fragmentShader: panelFragment };
  const batches = [];
  function batch(name, geometry, material, count = 1) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count * capacity));
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    group.add(mesh);
    return mesh;
  }
  const mast = batch("lamp-mast", new THREE.CylinderGeometry(cfg.pole.radiusTopM, cfg.pole.radiusBottomM, 1, cfg.pole.segments), hardware);
  const arms = batch("lamp-outrigger", new THREE.BoxGeometry(), hardware, 2);
  const housing = batch("lamp-housing", new THREE.BoxGeometry(), graphite);
  const panels = batch("lamp-optics", new THREE.PlaneGeometry(), new THREE.ShaderMaterial(shader));
  const glare = quality !== "low" && batch("lamp-glare", new THREE.PlaneGeometry(), new THREE.ShaderMaterial({
    ...shader, defines: { OC_GLARE: 1 }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 2);
  const mist = quality !== "low" && batch("lamp-mist", new THREE.SphereGeometry(1, 10, 7),
    new THREE.ShaderMaterial({ uniforms, vertexShader: mistVertex, fragmentShader: mistFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 2);
  const matrix = new THREE.Matrix4();
  const part = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  function add(mesh) {
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count++, part.matrix);
  }
  function arm(from, to) {
    direction.subVectors(to, from);
    part.position.lerpVectors(from, to, 0.5);
    part.scale.set(I.armTubeM, direction.length(), I.armTubeM);
    part.quaternion.setFromUnitVectors(up, direction.normalize());
    add(arms);
  }
  function place(banks) {
    for (const mesh of batches) mesh.count = 0;
    for (const b of banks) {
      if (mist && mist.count < mist.instanceMatrix.count) {
        part.position.set(b.hx, b.hy, b.hz);
        const aim = direction.set(b.cx, b.road, b.cz);
        const distance = part.position.distanceTo(aim);
        const radius = Math.max(profile.width, distance * I.mistSpread);
        part.lookAt(aim);
        part.translateZ(distance * 0.45);
        part.scale.set(radius, radius, distance * 0.55);
        add(mist);
      }
      if (b.native) {
        if (glare && glare.count < capacity && glare.count < glare.instanceMatrix.count) {
          part.position.set(b.hx, b.hy, b.hz);
          part.lookAt(b.cx, b.road, b.cz);
          part.scale.set(b.width, b.width, 1);
          add(glare);
        }
        continue;
      }
      const w = profile.width * (b.service ? 0.64 : 1);
      const h = profile.rows * I.pitchM * (b.service ? 0.72 : 1);
      const post = new THREE.Vector3(b.x, b.hy, b.z);
      const head = new THREE.Vector3(b.hx, b.hy, b.hz);
      const aim = new THREE.Vector3(b.cx, b.road, b.cz);
      const height = post.y - b.y;
      matrix.makeScale(b.service ? 0.6 : 1, height, b.service ? 0.6 : 1);
      matrix.setPosition(b.x, b.y + height * 0.5, b.z);
      mast.setMatrixAt(mast.count++, matrix);
      arm(post, head);
      arm(post.addScaledVector(up, -I.bracketM), head);
      part.position.copy(head);
      part.lookAt(aim);
      part.scale.set(w + I.armTubeM, h + I.armTubeM, I.thicknessM);
      add(housing);
      part.translateZ(I.thicknessM * 0.55);
      part.scale.set(w, h, 1);
      add(panels);
      if (glare) add(glare);
    }
    for (const mesh of batches) mesh.instanceMatrix.needsUpdate = true;
  }
  function update(rig, fog) {
    const f = rig?.flood;
    const power = f?.on ? Math.sqrt(f.weight) : 0;
    if (f) uniforms.lamp.value.set(f.colour);
    uniforms.optics.value.set(power * (f?.headEmissive || 0), power * (1 + (rig?.rainShare || 0) * I.glareRainGain) * 0.14);
    if (glare) glare.visible = power > 0;
    if (mist) {
      const rain = rig?.rainShare || 0;
      uniforms.mist.value = power * (I.mistDry + I.mistRain * rain);
      mist.visible = power > 0;
    }
    uniforms.extinction.value = fog?.density || 0;
    if (fog?.color) uniforms.airTint.value.copy(fog.color);
  }
  return { place, update, dispose() {
    const materials = new Set();
    batches.forEach(mesh => { mesh.geometry.dispose(); mesh.dispose(); materials.add(mesh.material); });
    materials.forEach(material => material.dispose());
  } };
}
