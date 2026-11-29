/**
 * Floodlights of the night and dusk races (VIEW-19 proposed; RF-3D-04, RF-3D-03, RNF-02, RNF-07, SRS §6).
 *
 * Only on the circuits and years of view-look.json lighting.floodlit (rig.js floodlitFor). The towers
 * stand where scenery.js floodlights put them (lighting.flood poles: every poleSpacingM alternating sides,
 * poleLateralM off the centre line, poleHeightM tall, not along the main straight) but they hang from the
 * scene with owner "light", not from the procedural track's group, so they also stand on a real (GLB)
 * circuit, on its road height (heightAt) and never inside a grandstand or on a roof (the height field
 * says something stands there above the road).
 *
 *   poles + heads   two InstancedMesh draw calls; the heads emissive in HDR (headEmissive > 1) so the
 *                   bloom pass makes them glow; dark when the lamps are off.
 *   point lights    a fixed number per quality (lighting.flood.pointLights; none on low) of shadowless
 *                   PointLights moved every frame onto the towers nearest the car on air: the pools of
 *                   light on the asphalt and the highlights on the cars where the camera looks. A fixed
 *                   count, so no shader recompiles; created only on floodlit circuits (day races pay nothing).
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";

const F = LOOK.lighting.flood;

/**
 * Tower positions of a circuit (pure): `{x, z, cx, cz, share, side}` (cx, cz: the centre line beside it) along `circuit.points`/`heading` every
 * poleSpacingM, alternating sides, outside excludeShare (the main straight).
 */
export const floodPolesFor = (circuit, cfg = F) => {
  const P = circuit?.points;
  const H = circuit?.heading;
  if (!P?.length || !H?.length || !(circuit.length > 0)) return [];
  const step = Math.max(8, Math.round(cfg.poleSpacingM / (circuit.length / P.length)));
  const poles = [];
  for (let i = 0; i < P.length; i += step) {
    const share = i / P.length;
    if (share < cfg.excludeShare[0] || share > cfg.excludeShare[1]) continue;
    const side = (i / step) % 2 ? 1 : -1;
    const d = cfg.poleLateralM;
    poles.push({ x: P[i].x - Math.sin(H[i]) * side * d, z: P[i].y + Math.cos(H[i]) * side * d, cx: P[i].x, cz: P[i].y, share, side });
  }
  return poles;
};

/** The n towers nearest a point (pure; ties by index), as indices into `poles`. */
export const nearestPoles = (point, poles, n) => {
  if (!point || !poles.length || n <= 0) return [];
  return poles
    .map((pole, index) => ({ index, d: (pole.x - point.x) ** 2 + (pole.z - point.z) ** 2 }))
    .sort((a, b) => a.d - b.d || a.index - b.index)
    .slice(0, n)
    .map((entry) => entry.index);
};

/**
 * The floodlight rig of a circuit: `{group, poles, place({heightAt, field}), update(rig), focus(point), dispose()}`.
 * `pointCount` PointLights (0 → none) are children of the group.
 */
export const createFloodlights = (circuit, { pointCount = 0 } = {}, cfg = F) => {
  const group = new THREE.Group();
  group.name = "floodlights";
  const poles = floodPolesFor(circuit, cfg);
  const poleGeometry = new THREE.CylinderGeometry(0.25, 0.35, cfg.poleHeightM, 6);
  poleGeometry.translate(0, cfg.poleHeightM / 2, 0);
  const headGeometry = new THREE.BoxGeometry(cfg.headSizeM[0], cfg.headSizeM[1], cfg.headSizeM[2]);
  headGeometry.translate(0, cfg.poleHeightM + cfg.headSizeM[1] / 2, 0);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: "#5b6270", roughness: 0.6, metalness: 0.6 });
  const headMaterial = new THREE.MeshBasicMaterial({ color: "#2a2c30", toneMapped: false });
  const count = Math.max(1, poles.length);
  const poleMesh = new THREE.InstancedMesh(poleGeometry, poleMaterial, count);
  const headMesh = new THREE.InstancedMesh(headGeometry, headMaterial, count);
  poleMesh.castShadow = true;
  [poleMesh, headMesh].forEach((mesh) => {
    mesh.frustumCulled = false;
    mesh.count = poles.length;
    group.add(mesh);
  });
  const base = poles.map(() => 0);
  const matrix = new THREE.Matrix4();

  /** Stand the towers on the ground: the road's height near them, and none where something else stands. */
  const place = ({ heightAt = null, field = null } = {}) => {
    let k = 0;
    poles.forEach((pole, index) => {
      const road = heightAt ? heightAt(pole.share) || 0 : 0;
      let y = road;
      if (field) {
        const ground = field.floorNear(pole.x, pole.z, road, 4);
        const top = field.topNear(pole.x, pole.z, 1);
        // A grandstand, a roof or a building at the foot of the tower: leave it out.
        if (top !== null && top - road > 4) {
          base[index] = null;
          return;
        }
        if (ground !== null) y = ground;
      }
      base[index] = y;
      matrix.makeTranslation(pole.x, y, pole.z);
      poleMesh.setMatrixAt(k, matrix);
      headMesh.setMatrixAt(k, matrix);
      k += 1;
    });
    poleMesh.count = k;
    headMesh.count = k;
    poleMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
  };
  place();

  const points = [];
  for (let i = 0; i < pointCount; i += 1) {
    const light = new THREE.PointLight("#ffffff", 0, cfg.pointDistanceM, cfg.pointDecay);
    light.castShadow = false;
    group.add(light);
    points.push(light);
  }
  const standing = () => poles.filter((pole, index) => base[index] !== null);

  let pointIntensity = 0;
  /** Apply a rig (rig.js lightRigFor): lamp colour and glow, point lights' colour and intensity. */
  const update = (rig) => {
    const flood = rig?.flood;
    const on = Boolean(flood?.on);
    if (on) headMaterial.color.set(flood.colour).multiplyScalar(flood.headEmissive);
    else headMaterial.color.set("#2a2c30");
    pointIntensity = on ? flood.pointIntensity : 0;
    points.forEach((light) => {
      if (on) light.color.set(flood.colour);
      light.intensity = pointIntensity;
      light.visible = pointIntensity > 0;
    });
  };

  /** Move the point lights onto the towers nearest `point` ({x, z}). */
  const focus = (point) => {
    if (!points.length || !(pointIntensity > 0) || !point) return;
    const list = standing();
    const nearest = nearestPoles(point, list, points.length);
    points.forEach((light, i) => {
      const pole = list[nearest[i]];
      if (!pole) {
        light.visible = false;
        return;
      }
      const index = poles.indexOf(pole);
      // Below the head, a third of the way towards the road (the lamps aim at it).
      light.position.set(pole.x + (pole.cx - pole.x) / 3, (base[index] || 0) + cfg.poleHeightM - 1, pole.z + (pole.cz - pole.z) / 3);
      light.visible = true;
    });
  };

  return {
    group,
    poles,
    pointLights: points,
    place,
    update,
    focus,
    dispose: () => {
      poleGeometry.dispose();
      headGeometry.dispose();
      poleMaterial.dispose();
      headMaterial.dispose();
      poleMesh.dispose();
      headMesh.dispose();
    },
  };
};
