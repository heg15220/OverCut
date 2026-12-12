/**
 * RF-3D-03/04. Jeddah's single palette mesh contains only a road deck.
 * Keep the procedural skyline when this GLB takes over, with a sea plane
 * below the deck and continuous light strips along the concrete parapets.
 */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";
import { trackDataFor } from "../../engine/trackData";
import { clearOfRoads } from "./nightLayout";

export function lightCorniche(group, circuit, city, profile) {
  const cfg = NIGHT.landmarks[circuit.splineId];
  const parent = city.parent;
  group.add(city);
  const { points, heading, box } = circuit;
  const widths = trackDataFor(circuit);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(cfg.horizonM, cfg.horizonM),
    new THREE.MeshStandardMaterial({ color: "#102e40", metalness: 0.38, roughness: 0.24 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((box.minX + box.maxX) / 2, cfg.seaLevelM, (box.minY + box.maxY) / 2);
  group.add(sea);

  // Exclude the opposite carriageway and the pit entry and exit. Break the
  // strip at gaps instead of connecting the last and next surviving posts.
  const xyz = [], faces = [];
  const count = points.length;
  for (const sign of [-1, 1]) {
    const valid = [];
    const base = xyz.length / 3;
    for (let i = 0; i < count; ++i) {
      const d = sign * ((sign > 0 ? widths.wr[i] : widths.wl[i]) + NIGHT.install.roadClearance + cfg.wallInsetM);
      const x = points[i].x - Math.sin(heading[i]) * d;
      const z = points[i].y + Math.cos(heading[i]) * d;
      valid.push(clearOfRoads(x, z, points, circuit.pit?.path || [], widths));
      xyz.push(x, cfg.seaLevelM, z, x, 0, z, x, 0, z);
    }
    for (let i = 0; i < count; ++i) {
      const j = (i + 1) % count;
      if (!valid[i] || !valid[j]) continue;
      const a = base + 3 * i, b = base + 3 * j;
      faces.push(a,b,a + 1, a + 1,b,b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(xyz, 3);
  geo.setAttribute("position", pos);
  geo.setIndex(faces.concat(faces.map(i => i + 1)));
  geo.addGroup(0, faces.length, 0);
  geo.addGroup(faces.length, faces.length, 1);
  const concrete = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: "#666e77", roughness: 0.84 });
  const trim = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: profile.accent });
  const barrier = new THREE.Mesh(geo, [concrete, trim]);
  group.add(barrier);
  let sampler;
  return {
    place(heightAt) {
      if (sampler === heightAt) return;
      sampler = heightAt;
      for (let i = 0; i < 2 * count; i++) {
        const top = (heightAt?.((i % count) / count) || 0) + cfg.wallHeightM;
        pos.setY(i * 3 + 1, top - cfg.lightBandM);
        pos.setY(i * 3 + 2, top);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    },
    update(weight) {
      trim.color.set(profile.accent).multiplyScalar(0.18 + 1.18 * weight);
    },
    dispose() {
      if (parent) parent.add(city);
      else group.remove(city);
      for (const resource of [geo, concrete, trim, sea.geometry, sea.material]) resource.dispose();
      group.remove(sea, barrier);
    },
  };
}
