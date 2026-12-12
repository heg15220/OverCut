/**
 * RF-3D-03/04, RNF-02/05/07. Permanent lighting of the circuit plus a
 * bounded set of lights to catch moving paint and spray. The baked track
 * illumination survives a camera cut. Never change the WebGL light count.
 */
import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import NIGHT from "../../data/balance/floodlights.json";
import { planBanks, installBanks } from "./nightLayout";
import { projectorBatches } from "./projectors";
import { nativeBanks } from "./architecture";
import { lightCorniche } from "./corniche";
import { createTrackLight } from "./trackLight";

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
  // Probe at least one ring beyond the foot even on coarse height grids.
  const cells = g.radiusM > 0 ? Math.max(2, Math.ceil(g.radiusM / (field.size || 1))) : 0;
  const around = cells > 0 ? field.topNear(pole.x, pole.z, cells) : foot;
  return !(around !== null && around - road > g.minAboveRoadM);
};

export const createFloodlights = (circuit, { pointCount = 0, circuitId, quality = "medium" } = {}, cfg = F) => {
  const group = new THREE.Group();
  group.name = "floodlights";
  const profile = NIGHT.sites[circuitId] || {
    spacing: cfg.poleSpacingM, height: cfg.poleHeightM, offset: cfg.poleLateralM,
    arm: cfg.headSizeM[2], width: cfg.headSizeM[0], rows: 3, accent: cfg.pole.colour, facades: 0,
  };
  const poles = NIGHT.sites[circuitId] ? planBanks(circuit, profile) :
    floodPolesFor(circuit, cfg).map(p => ({
      ...p, gain: 1, options: [{ ...p, nx: (p.x - p.cx) / profile.offset, nz: (p.z - p.cz) / profile.offset, dist: profile.offset }],
    }));
  const optics = projectorBatches(group, profile, poles.length, cfg, quality);
  const road = createTrackLight(circuit, profile, quality);
  let standing = [];
  let existing = [];
  let corniche;
  const place = ({ heightAt = null, field = null } = {}) => {
    const native = existing.map(b => {
      const roadY = heightAt?.(b.share) || 0;
      return { ...b, road: roadY, height: b.hy - roadY };
    });
    const extra = installBanks(poles, profile, heightAt, field, (p, y, f) => towerStandsAt(p, y, f, cfg));
    standing = native.concat(extra.filter(p => !native.some(b =>
      (p.hx - b.hx) ** 2 + (p.hz - b.hz) ** 2 < NIGHT.install.reuseM ** 2)));
    corniche?.place(heightAt);
    optics.place(standing);
    road.bake(standing, poles, heightAt);
  };
  place();

  const points = Array.from({ length: pointCount }, () => {
    const light = new THREE.PointLight("#ffffff", 0, cfg.pointDistanceM, cfg.pointDecay);
    light.castShadow = false;
    group.add(light);
    return light;
  });
  // The next candidate is the zero-intensity cutoff at a handover. This
  // removes flashes as two neighbouring banks exchange order through a bend.
  const nearest = new Int32Array(pointCount + 1);
  const nearestD = new Float64Array(pointCount + 1);
  let pointIntensity = 0;
  const update = (rig, fog = null) => {
    corniche?.update(rig?.cityLights || 0);
    optics.update(rig, fog);
    road.update(rig);
    const f = rig?.flood;
    pointIntensity = f?.on ? f.pointIntensity : 0;
    for (const light of points) {
      if (f) light.color.set(f.colour);
      if (!pointIntensity) light.intensity = 0;
    }
  };
  const focus = (point, cars, box) => {
    road.setCars?.(point, cars, box);
    if (!pointCount || !pointIntensity || !point) return;
    nearestPolesInto(point, standing, nearest, nearestD);
    const cutoff = Math.min(cfg.pointDistanceM ** 2, nearestD[pointCount]);
    for (let i = 0; i < pointCount; ++i) {
      const light = points[i];
      const b = standing[nearest[i]];
      if (!b || nearestD[i] >= cutoff) {
        light.intensity = 0;
        continue;
      }
      const weight = Math.min(1, (1 - nearestD[i] / cutoff) / NIGHT.install.rollOff);
      light.position.set(b.hx, b.hy, b.hz);
      // Inverse square attenuation: compensate for different mounting
      // heights so the low urban gantries don't blow out the cockpit.
      light.intensity = pointIntensity * b.gain * weight * weight * (3 - 2 * weight) *
        Math.min(cfg.pointDistanceM ** 2 / 4, (b.dist - b.arm) ** 2 + b.height ** 2) / (cfg.poleHeightM ** 2 + (cfg.poleLateralM * 2 / 3) ** 2);
    }
  };
  return {
    group, poles, pointLights: points, standingCount: () => standing.length,
    place, update, focus, setSurface: road.setSurface,
    attach(root, city) {
      road.attach(root);
      if (city && !corniche && NIGHT.landmarks[circuit.splineId]?.corniche) {
        corniche = lightCorniche(group, circuit, city, profile);
      }
      existing = nativeBanks(root, circuit);
    },
    dispose() { corniche?.dispose(); optics.dispose(); road.dispose(); },
  };
};
