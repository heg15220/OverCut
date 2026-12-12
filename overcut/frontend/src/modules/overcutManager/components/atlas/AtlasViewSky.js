/** RF-3D-04, RNF-02/03/07, SRS §7.2. Daylight preview, independent of race weather. */
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { coverTint } from "../../three/atlas/cover";
import { applySkyDome, lightingFor, sunDirection } from "../../three/sky";

// Continue the exact rim colours and elevations into atmospheric haze so
// the edge of the height grid cannot appear as a floating square on a flyby.
// This decorative apron lies wholly outside the georeferenced terrain.
function horizon(terrain, radius) {
  const { position, color } = terrain.geometry.attributes;
  const n = Math.sqrt(position.count);
  const border = [];
  for (let i = 0; i < n - 1; i++) border.push(i);
  for (let i = 0; i < n - 1; i++) border.push((i + 1) * n - 1);
  for (let i = 0; i < n - 1; i++) border.push(n * n - 1 - i);
  for (let i = 0; i < n - 1; i++) border.push((n - 1 - i) * n);
  const cx = (position.getX(0) + position.getX(position.count - 1)) / 2;
  const cz = (position.getZ(0) + position.getZ(position.count - 1)) / 2;
  const vertices = [], colors = [], indices = [];
  const count = border.length;
  const p = new THREE.Vector3();
  const tint = new THREE.Color();
  const rimColor = new THREE.Color();
  const dark = new THREE.Color(0xffffff), light = new THREE.Color(0);
  for (const i of border) {
    tint.fromBufferAttribute(color, i);
    if (tint.g < dark.g) dark.copy(tint);
    if (tint.g > light.g) light.copy(tint);
  }
  const span = Math.max(radius * 18, 5400);
  const step = Math.max(1, position.getX(1) - position.getX(0));
  const offsets = [0];
  for (let distance = step; distance < span; distance += Math.min(140, distance * 0.32)) offsets.push(distance);
  offsets.push(span);
  offsets.forEach((distance, row) => {
    border.forEach((source, i) => {
      p.fromBufferAttribute(position, source);
      const dx = p.x - cx, dz = p.z - cz;
      const scale = distance / Math.hypot(dx, dz);
      const x = p.x + dx * scale, z = p.z + dz * scale;
      const fade = Math.exp(-distance / Math.min(530, 0.11 * span));
      const y = p.y * fade;
      vertices.push(x, y, z);
      if (row === 0) tint.fromBufferAttribute(color, source);
      else {
        tint.lerpColors(dark, light, coverTint(x, z)).lerp(
          rimColor.fromBufferAttribute(color, source), fade * fade,
        );
      }
      colors.push(tint.r, tint.g, tint.b);
      if (row === 0) return;
      const a = i + (row - 1) * count;
      const b = (i + 1) % count + (row - 1) * count;
      indices.push(a, b, b + count, a, b + count, a + count);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, terrain.material);
}

export function atlasSky(site, scene, road, route, renderer) {
  // A fixed summer afternoon local to each hemisphere. No wall clock, network
  // request or race simulation needed to reproduce the same sun angle.
  const summer = site.lat < 0 ? "2026-12-21" : "2026-06-21";
  const sun = sunDirection(site.lat ?? 0, site.lon ?? 0, summer, 15, { northDeg: 0 });
  const light = lightingFor({ elevationDeg: sun.elevationDeg, cloud: 0.24 });
  const vector = new THREE.Vector3(sun.x, sun.y, sun.z);
  const dome = applySkyDome(new Sky(), sun, 0.24);
  dome.scale.setScalar(Math.max(8000, route.radius * 22));
  dome.frustumCulled = false;
  const fill = new THREE.HemisphereLight(light.hemiSkyColour, light.hemiGroundColour, light.hemiIntensity * 1.45);
  const key = new THREE.DirectionalLight(light.sunColour, light.sunIntensity * 1.28);
  key.castShadow = true;
  const shadow = key.shadow;
  const size = Math.min(renderer.capabilities.maxTextureSize, 2048);
  shadow.mapSize.set(size, size);
  shadow.autoUpdate = false;
  const apron = horizon(road.getObjectByName("atlas-terrain"), route.radius);
  scene.add(dome, fill, key, key.target, apron);
  scene.fog = new THREE.FogExp2(0xc5deed, 0.00055);
  const anchor = new THREE.Vector3();
  let previousExtent = 0;

  // Static architecture and trees allow shadow map reuse across views. Move
  // in discrete tiles and update the sun only when leaving the central third.
  function update(camera, mode, target) {
    dome.position.copy(camera.position);
    const distance = camera.position.distanceTo(target);
    const extent = mode === "drive" ? 132 : mode === "aerial" ? 260 :
      Math.max(130, Math.min(route.radius * 1.5 + 80, 2 ** Math.ceil(Math.log2(distance))));
    scene.fog.density = 1 / Math.max(1780, distance * 4.7);
    if (extent === previousExtent && anchor.distanceTo(target) < extent * 0.33) return;
    previousExtent = extent;
    anchor.copy(target);
    key.position.copy(anchor).addScaledVector(vector, extent * 2.5);
    key.target.position.copy(anchor);
    Object.assign(shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: extent * 5,
    });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = 0.015 + extent / size * 0.38;
    shadow.bias = -0.000035;
    shadow.needsUpdate = true;
  }
  return {
    update,
    dispose() {
      shadow.dispose();
      scene.remove(apron);
      apron.geometry.dispose(); // Material belongs to the terrain.
    },
  };
}
