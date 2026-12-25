/**
 * RF-SIM-09 (INCIDENTS §4.1, §5): the cars stopped or sliding on the road, as obstacles for the traffic. An episode
 * (crash.js) takes its car off the ring of cars on the road, so nobody saw it: the field drove through a spun car, and
 * through a wreck until the marshals had cleared it. Here every car arriving picks a side, steers clear of it
 * (lateral.js) and brakes for it while it is still in its way (stepRace.js). No draw (RNF-05); values in
 * race-physics.json crash.avoid (RNF-07).
 */

import { OBSTACLE_MOTIONS, lineAt } from "./crash";
import { roomAt } from "./lateral";

const frac = (value) => value - Math.floor(value);

/** Per-car state: the obstacle ahead (-1 none), the side to pass it on (+ right), the lateral wanted, the metres to it. */
export const hazardSetup = (n) => ({
  of: new Int32Array(n).fill(-1),
  side: new Int8Array(n),
  lat: new Float64Array(n),
  need: new Float64Array(n),
  gapM: new Float64Array(n),
});

/** Is car `h`, out of the ring, still there to be hit: an episode running, or a retired car not yet cleared away? */
const standing = (sim, h) => {
  const C = sim.crash;
  if (sim.inPit[h] !== 0) return false;
  if (C.off[h]) return Boolean(sim.active[h]);
  return Boolean(C.cos[h]) && sim.clock - C.outAt[h] <= C.data.avoid.clearSec && OBSTACLE_MOTIONS.has(C.motion[h]);
};

/** Before the cars move: what each car of the ring has to go round, and on which side. */
export const hazardStep = (sim) => {
  const C = sim.crash;
  const A = C && C.data.avoid;
  if (!A || !A.enabled) return;
  const H = C.avoid;
  const before = sim.hazardWas || (sim.hazardWas = new Int32Array(sim.n));
  before.set(H.of);
  H.of.fill(-1);
  const { carLength, carWidth, clearance } = sim.side.spec;
  const len = sim.tables.length;
  for (let h = 0; h < sim.n; h += 1) {
    if (!standing(sim, h)) continue;
    const P = C.P[h];
    const lat = C.y[h] - lineAt(C, P);
    const sin = Math.abs(Math.sin(C.yaw[h]));
    const cos = Math.abs(Math.cos(C.yaw[h]));
    const across = (carLength * sin + carWidth * cos) / 2;
    const along = (carLength * cos + carWidth * sin) / 2;
    const lo = roomAt(sim.side, P, -1);
    const hi = roomAt(sim.side, P, 1);
    // Off the road: no car on it can touch it.
    if (lat + across < lo - carWidth / 2 || lat - across > hi + carWidth / 2) continue;
    const need = across + carWidth / 2 + clearance;
    for (let k = 0; k < sim.ringSize; k += 1) {
      const j = sim.ring[k];
      if (!sim.active[j] || (sim.pitCall && sim.pitCall[j]) || C.pullSide[j]) continue;
      // Metres from this nose to its near end; while alongside, down to minus the two lengths.
      const ahead = frac(P - sim.P[j] + 0.5) * len - len / 2;
      const gap = ahead - along - carLength / 2;
      if (gap < -2 * along - carLength || gap > Math.max(A.approachM, sim.v[j] * A.lookSec)) continue;
      if (gap > 0 && C.vs[h] > sim.v[j]) continue;
      if (H.of[j] >= 0 && H.gapM[j] <= gap) continue;
      // The nearer side with room for a whole car; once chosen, kept.
      const right = hi - (lat + need);
      const left = lat - need - lo;
      let side = before[j] === h && H.side[j] ? H.side[j] : sim.lat[j] >= lat ? 1 : -1;
      if ((side > 0 ? right : left) < 0) side = right >= left ? 1 : -1;
      H.of[j] = h;
      H.side[j] = side;
      H.lat[j] = lat;
      // Where the road leaves less than that, whatever there is.
      H.need[j] = Math.max(0, Math.min(need, side > 0 ? hi - lat : lat - lo));
      H.gapM[j] = gap;
    }
  }
};

/** The lateral that takes car `i` past its obstacle: the racing line when it is already clear of it. */
export const hazardTarget = (H, i) => (H.side[i] > 0 ? Math.max(0, H.lat[i] + H.need[i]) : Math.min(0, H.lat[i] - H.need[i]));

/** Is car `i` still in line with its obstacle (would it hit it going straight on)? */
export const hazardBlocks = (H, i, lat) => H.of[i] >= 0 && H.side[i] * (lat - H.lat[i]) < H.need[i] - 0.15;

/** The most car `i` may cover this step (metres) so as not to run into its obstacle, braking no harder than a car can. */
export const hazardReach = (sim, i) => {
  const C = sim.crash;
  const H = C.avoid;
  const A = C.data.avoid;
  if (!hazardBlocks(H, i, sim.lat[i]) || H.gapM[i] < -sim.side.spec.carLength / 2) return Infinity;
  const vh = Math.max(0, C.vs[H.of[i]]);
  const room = Math.max(0, H.gapM[i] - A.marginM);
  // Nose to it and still in line: it waits for the steering (or for the marshals) instead of driving through.
  const crawl = H.gapM[i] > A.crawlMps * sim.dt ? A.crawlMps : 0;
  const safe = Math.max(crawl, Math.sqrt(vh * vh + 2 * A.brakeMps2 * room));
  return Math.max(safe, sim.v[i] - A.brakeMps2 * sim.dt) * sim.dt;
};
