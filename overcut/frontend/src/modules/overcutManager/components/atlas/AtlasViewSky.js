/** RF-3D-04, RNF-02/03/07, SRS §7.2. Daylight preview, independent of race weather. */
import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { atlasSunSite } from "../../engine/atlasSun";
import { coverTint } from "../../three/atlas/cover";
import { landscapeColors } from "../../three/atlas/road";
import { applySkyDome, lightingFor, sunDirection } from "../../three/sky";

// Continue the exact rim colours and elevations into atmospheric haze so
// the edge of the height grid cannot appear as a floating square on a flyby.
// This decorative apron lies wholly outside the georeferenced terrain.
export function horizon(terrain, radius, landscape) {
  const { position, color, uv } = terrain.geometry.attributes;
  // Meshopt may reorder the adaptive Delaunay terrain. Both it and the
  // procedural grid retain the four exact edges of the survey rectangle.
  const { min, max } = new THREE.Box3().setFromBufferAttribute(position);
  const cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2;
  const border = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    if (x === min.x || x === max.x || z === min.z || z === max.z) {
      border.push({ i, angle: Math.atan2(z - cz, x - cx) });
    }
  }
  border.sort((a, b) => a.angle - b.angle);
  const count = border.length;
  const vertices = [], colors = [], texcoords = [], indices = [];
  const tint = new THREE.Color();
  const rim = new THREE.Color();
  const photo = !!(terrain.material.map && uv);
  const [dark, light] = landscapeColors(landscape);
  const span = Math.max(radius * 18, 5400);
  const offsets = [0];
  const step = THREE.MathUtils.clamp((max.x - min.x) / 256, 2, 22);
  for (let d = step; d < span; d += Math.min(280, d * 0.42)) offsets.push(d);
  offsets.push(span);
  offsets.forEach((distance, row) => {
    const fade = Math.exp(-distance / Math.min(530, 0.11 * span));
    border.forEach(({ i: source }, i) => {
      const px = position.getX(source), pz = position.getZ(source);
      const dx = px - cx, dz = pz - cz;
      const scale = distance / Math.hypot(dx, dz);
      const x = px + dx * scale, z = pz + dz * scale;
      vertices.push(x, position.getY(source) * fade, z);
      tint.lerpColors(dark, light, coverTint(x, z));
      if (photo) {
        // Sample only the outer fringe, then fade into the landscape. The
        // compressed photograph stays on the GPU and is owned by the GLB.
        const inward = Math.min(0.06, scale * 0.36);
        texcoords.push(uv.getX(source) - inward * dx / (max.x - min.x),
          uv.getY(source) - inward * dz / (max.z - min.z));
        colors.push(tint.r, tint.g, tint.b, THREE.MathUtils.smoothstep(distance, 0, 125));
      } else {
        if (color) tint.lerp(rim.fromBufferAttribute(color, source), fade * fade);
        colors.push(tint.r, tint.g, tint.b);
      }
      if (!row) return;
      const a = i + (row - 1) * count;
      const b = (i + 1) % count + (row - 1) * count;
      indices.push(a, b, b + count, a, b + count, a + count);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, photo ? 4 : 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  if (photo) {
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(texcoords, 2));
    material.map = terrain.material.map;
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
        "diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb, vColor.a);");
    };
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "atlas-horizon";
  return mesh;
}

export function atlasSky(site, scene, road, route, renderer) {
  // A fixed summer afternoon local to each hemisphere. No wall clock, network
  // request or race simulation needed to reproduce the same sun angle.
  const summer = site.lat < 0 ? "2026-12-21" : "2026-06-21";
  const tzHours = atlasSunSite(site.id, summer)?.tzHours;
  const sun = sunDirection(site.lat ?? 0, site.lon ?? 0, summer, 15, { northDeg: 0, tzHours });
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
  const apron = horizon(road.getObjectByName("atlas-hills") || road.getObjectByName("atlas-terrain"),
    route.radius, site.landscape);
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
      apron.geometry.dispose();
      apron.material.dispose(); // The terrain still owns the shared map.
    },
  };
}
