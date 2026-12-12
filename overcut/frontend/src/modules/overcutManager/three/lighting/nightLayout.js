/**
 * RF-3D-03/04, RNF-02/05/07. Construction in the calibrated road frame.
 * Plan both the race and service roads once. The caster field can arrive
 * later, at which time only the final choice of mounting point changes.
 */
import NIGHT from "../../data/balance/floodlights.json";
import { trackDataFor } from "../../engine/trackData";

const I = NIGHT.install;
const sq = n => n * n;

export function clearOfRoads(x, z, points, pit, widths) {
  // Distance to segments, including the opposite branch of a hairpin.
  for (const path of [points, pit]) {
    const main = path === points;
    const count = main ? path.length : path.length - 1;
    for (let i = 0; i < count; ++i) {
      const j = (i + 1) % path.length;
      const a = path[i];
      const b = path[j];
      const margin = main ? Math.max(widths.wr[i], widths.wr[j], widths.wl[i], widths.wl[j]) + I.roadClearance : I.pitClearance;
      if (x + margin < Math.min(a.x, b.x) || x - margin > Math.max(a.x, b.x) ||
          z + margin < Math.min(a.y, b.y) || z - margin > Math.max(a.y, b.y)) continue;
      const dx = b.x - a.x;
      const dz = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.y) * dz) / (dx * dx + dz * dz || 1)));
      const gap2 = sq(a.x + t * dx - x) + sq(a.y + t * dz - z);
      if (!main) {
        if (gap2 < sq(I.pitClearance)) return false;
      } else {
        const edge = dx * (z - a.y) - dz * (x - a.x) > 0 ? widths.wr : widths.wl;
        if (gap2 < sq(edge[i] + t * (edge[j] - edge[i]) + I.roadClearance)) return false;
      }
    }
  }
  return true;
}

export function planBanks(circuit, profile) {
  const { points, heading, length } = circuit;
  const pit = circuit.pit?.path || [];
  const widths = trackDataFor(circuit);
  const plans = [];
  function candidate(cx, cz, angle, share, preferred, service, finish) {
    const options = [];
    for (const side of [preferred, -preferred]) {
      const nx = -Math.sin(angle) * side;
      const nz = Math.cos(angle) * side;
      for (const shift of I.shiftM) {
        const dist = (service ? I.pitOffsetM : profile.offset) + shift;
        const x = cx + nx * dist;
        const z = cz + nz * dist;
        if (!clearOfRoads(x, z, points, pit, widths)) continue;
        options.push({ x, z, nx, nz, side, dist });
      }
    }
    const gain = (service ? I.pitGain : finish ? I.finishGain : 1) *
      (1 + Math.sin(plans.length * 137.508) * I.gainVariation);
    plans.push({ cx, cz, share, service, gain, options });
  }

  // Equal spacing across the seam, favour the side opposite the garages.
  const n = Math.ceil(length / profile.spacing);
  const inside = circuit.pit?.side ?? (circuit.clockwise ? 1 : -1);
  const finishSpan = Math.min(0.1, (circuit.pit?.length || 550) / (2 * length));
  for (let j = 0; j < n; ++j) {
    const share = j / n;
    const i = Math.floor(share * points.length);
    const p = points[i];
    const finish = Math.min(share, 1 - share) < finishSpan;
    candidate(p.x, p.y, heading[i], share, finish ? -inside : j % 2 ? 1 : -1, false, finish);
  }
  let since = 0;
  for (let k = 1; k < pit.length; ++k) {
    const a = pit[k - 1], b = pit[k];
    const dx = b.x - a.x, dz = b.y - a.y;
    const span = Math.hypot(dx, dz);
    if (!span) continue;
    for (let offset = I.serviceSpacingM - since; offset <= span; offset += I.serviceSpacingM) {
      const cx = a.x + dx * offset / span, cz = a.y + dz * offset / span;
      let nearest = 0;
      let best = Infinity;
      points.forEach((p, index) => {
        const d = sq(p.x - cx) + sq(p.y - cz);
        if (d < best) { best = d; nearest = index; }
      });
      if (best > sq(I.pitClearance * 2)) candidate(cx, cz, Math.atan2(dz, dx), nearest / points.length, -inside, true, false);
    }
    since = (since + span) % I.serviceSpacingM;
  }
  return plans;
}

export function installBanks(plans, profile, heightAt, field, standsAt) {
  const banks = [];
  for (const plan of plans) {
    const road = heightAt?.(plan.share) || 0;
    for (const option of plan.options) {
      const { x, z, nx, nz, dist } = option;
      if (banks.some(b => sq(b.x - x) + sq(b.z - z) < sq(I.pitClearance))) continue;
      if (!standsAt(option, road, field)) continue;
      const y = field?.floorNear(x, z, road, 4) ?? road;
      const height = plan.service ? I.serviceHeightM : profile.height;
      const arm = Math.min(dist / 2, plan.service ? profile.arm / 2 : profile.arm);
      banks.push({ ...plan, ...option, y, height, road, arm,
        hx: x - nx * arm, hz: z - nz * arm, hy: road + height });
      break;
    }
  }
  return banks;
}
