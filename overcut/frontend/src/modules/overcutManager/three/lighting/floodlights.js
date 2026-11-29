/**
 * Floodlights of the night and dusk races (VIEW-19 proposed; RF-3D-04, RF-3D-03, RNF-02, RNF-07, SRS §6).
 *
 * Only on the circuits and years of view-look.json lighting.floodlit (rig.js floodlitFor). The towers
 * stand where scenery.js floodlights put them (lighting.flood poles: every poleSpacingM alternating sides,
 * poleLateralM off the centre line, poleHeightM tall, not along the main straight) but they hang from the
 * scene with owner "light", not from the procedural track's group, so they also stand on a real (GLB)
 * circuit, on its road height (heightAt) and never inside a grandstand or on a roof (the height field
 * says something stands at the foot above the road), nor where the GLB already has something tall in
 * lighting.flood.glbTowers.radiusM (its own floodlight tower or a stand: no doubled towers).
 *
 *   poles + heads   two InstancedMesh draw calls; the heads emissive in HDR (headEmissive > 1) so the
 *                   bloom pass makes them glow; dark when the lamps are off.
 *   point lights    a fixed number per quality (lighting.flood.pointLights; none on low) of shadowless
 *                   PointLights moved every frame onto the towers nearest the car on air: the pools of
 *                   light on the asphalt and the highlights on the cars where the camera looks. Always
 *                   visible, intensity 0 when off or without a tower (RNF-02: in three r170 a change of
 *                   `visible` changes the light count and recompiles every lit material); created only on
 *                   floodlit circuits (day races pay nothing). `focus` allocates nothing per frame.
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
 * nearestPoles without allocating: the indices of the `out.length` nearest of `poles` into `out` (−1 when
 * there are fewer), insertion into a sorted list of the distances in `dist` (same length). Same order as
 * nearestPoles (ties by index).
 */
export const nearestPolesInto = (point, poles, out, dist) => {
  const n = out.length;
  for (let k = 0; k < n; k += 1) {
    out[k] = -1;
    dist[k] = Infinity;
  }
  if (!point) return out;
  for (let index = 0; index < poles.length; index += 1) {
    const pole = poles[index];
    const d = (pole.x - point.x) ** 2 + (pole.z - point.z) ** 2;
    if (!(d < dist[n - 1])) continue;
    let k = n - 1;
    while (k > 0 && d < dist[k - 1]) {
      dist[k] = dist[k - 1];
      out[k] = out[k - 1];
      k -= 1;
    }
    dist[k] = d;
    out[k] = index;
  }
  return out;
};

/**
 * Whether a tower stands at `pole` on a GLB circuit, from the height field (`field.topNear`, cells) and the
 * road's height `road` (pure). Not where something stands at its foot more than footAboveRoadM above the
 * road (a grandstand, a roof), nor where the mesh has something more than minAboveRoadM above the road
 * within radiusM (the GLB's own floodlight tower or a tall stand: a tower of ours would double it).
 */
export const towerStandsAt = (pole, road, field, cfg = F) => {
  if (!field) return true;
  const g = cfg.glbTowers;
  const foot = field.topNear(pole.x, pole.z, 1);
  if (foot !== null && foot - road > g.footAboveRoadM) return false;
  const cells = Math.max(0, Math.round(g.radiusM / (field.size || 1)));
  const around = cells > 0 ? field.topNear(pole.x, pole.z, cells) : foot;
  return !(around !== null && around - road > g.minAboveRoadM);
};

/**
 * The floodlight rig of a circuit: `{group, poles, place({heightAt, field}), update(rig), focus(point), dispose()}`.
 * `pointCount` PointLights (0 → none) are children of the group.
 */
export const createFloodlights = (circuit, { pointCount = 0 } = {}, cfg = F) => {
  const group = new THREE.Group();
  group.name = "floodlights";
  const poles = floodPolesFor(circuit, cfg);
  const look = cfg.pole;
  const poleGeometry = new THREE.CylinderGeometry(look.radiusTopM, look.radiusBottomM, cfg.poleHeightM, look.segments);
  poleGeometry.translate(0, cfg.poleHeightM / 2, 0);
  const headGeometry = new THREE.BoxGeometry(cfg.headSizeM[0], cfg.headSizeM[1], cfg.headSizeM[2]);
  headGeometry.translate(0, cfg.poleHeightM + cfg.headSizeM[1] / 2, 0);
  const poleMaterial = new THREE.MeshStandardMaterial({ color: look.colour, roughness: look.roughness, metalness: look.metalness });
  const headMaterial = new THREE.MeshBasicMaterial({ color: cfg.headOffColour, toneMapped: false });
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
  // The towers standing (after place), each {x, z, cx, cz, y}: what focus reads, built once per place.
  let standing = [];

  /** Stand the towers on the ground: the road's height near them, and none where something else stands. */
  const place = ({ heightAt = null, field = null } = {}) => {
    let k = 0;
    const list = [];
    poles.forEach((pole, index) => {
      const road = heightAt ? heightAt(pole.share) || 0 : 0;
      let y = road;
      if (field) {
        if (!towerStandsAt(pole, road, field, cfg)) {
          base[index] = null;
          return;
        }
        const ground = field.floorNear(pole.x, pole.z, road, 4);
        if (ground !== null) y = ground;
      }
      base[index] = y;
      matrix.makeTranslation(pole.x, y, pole.z);
      poleMesh.setMatrixAt(k, matrix);
      headMesh.setMatrixAt(k, matrix);
      list.push({ x: pole.x, z: pole.z, cx: pole.cx, cz: pole.cz, y });
      k += 1;
    });
    standing = list;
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
  const nearest = new Int32Array(points.length);
  const nearestD = new Float64Array(points.length);

  let pointIntensity = 0;
  /** Apply a rig (rig.js lightRigFor): lamp colour and glow, point lights' colour and intensity (never `visible`). */
  const update = (rig) => {
    const flood = rig?.flood;
    const on = Boolean(flood?.on);
    if (on) headMaterial.color.set(flood.colour).multiplyScalar(flood.headEmissive);
    else headMaterial.color.set(cfg.headOffColour);
    pointIntensity = on ? flood.pointIntensity : 0;
    points.forEach((light) => {
      if (on) light.color.set(flood.colour);
      light.intensity = pointIntensity;
    });
  };

  /** Move the point lights onto the towers nearest `point` ({x, z}); one without a tower goes dark. */
  const focus = (point) => {
    if (!points.length || !(pointIntensity > 0) || !point) return;
    nearestPolesInto(point, standing, nearest, nearestD);
    for (let i = 0; i < points.length; i += 1) {
      const light = points[i];
      const pole = nearest[i] >= 0 ? standing[nearest[i]] : null;
      if (!pole) {
        light.intensity = 0;
        continue;
      }
      // Below the head, a third of the way towards the road (the lamps aim at it).
      light.position.set(pole.x + (pole.cx - pole.x) / 3, pole.y + cfg.poleHeightM - 1, pole.z + (pole.cz - pole.z) / 3);
      light.intensity = pointIntensity;
    }
  };

  return {
    group,
    poles,
    pointLights: points,
    standingCount: () => standing.length,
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
