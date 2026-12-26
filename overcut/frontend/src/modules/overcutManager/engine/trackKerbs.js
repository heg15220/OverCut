/**
 * Kerbs of a calibrated circuit (kerbs-wind, OVERTAKE-AI §5.4.2; RF-3D-03, RF-3D-04, RF-SIM-07):
 * data/circuits/<splineId>/kerbs.json, generated from the GLB mesh by tools/assets/blender/extract_kerbs.py (never
 * edited by hand). Each kerb runs from `fromM` to `toM` metres along the spline from the line, on the `left` or `right`
 * of the direction of travel, its inner edge `edgeM` from the spline (the painted edge). A circuit without the file
 * (procedural or not extracted) has no kerbs. The engine owns this data: the step race lets a car in a fight onto a
 * kerb (engine/sim/lateral.js), the view keeps it drawn there (engine/trackData.js lineAt) and the kerb rumble reads
 * it (three/audio/kerbs.js re-exports it).
 * An Atlas circuit reads data/atlasKerbs.json instead: rows [side, from, to, edgeM] in shares of the lap, taken from
 * its own built kerb mesh by tools/assets/atlas/trackside/kerb_zones.py.
 */

import physicsData from "../data/balance/race-physics.json";
import atlasKerbs from "../data/atlasKerbs.json";
import bahrain1 from "../data/circuits/bahrain-1/kerbs.json";
import hungaroring3 from "../data/circuits/hungaroring-3/kerbs.json";
import interlagos2 from "../data/circuits/interlagos-2/kerbs.json";
import monaco6 from "../data/circuits/monaco-6/kerbs.json";
import montreal6 from "../data/circuits/montreal-6/kerbs.json";
import monza7 from "../data/circuits/monza-7/kerbs.json";
import nurburgring4 from "../data/circuits/nurburgring-4/kerbs.json";
import shanghai1 from "../data/circuits/shanghai-1/kerbs.json";
import silverstone7 from "../data/circuits/silverstone-7/kerbs.json";
import spaFrancorchamps4 from "../data/circuits/spa-francorchamps-4/kerbs.json";
import suzuka2 from "../data/circuits/suzuka-2/kerbs.json";
import austin1 from "../data/circuits/austin-1/kerbs.json";
import hockenheimring4 from "../data/circuits/hockenheimring-4/kerbs.json";
import imola3 from "../data/circuits/imola-3/kerbs.json";
import istanbul1 from "../data/circuits/istanbul-1/kerbs.json";
import melbourne1 from "../data/circuits/melbourne-1/kerbs.json";
import nurburgring3 from "../data/circuits/nurburgring-3/kerbs.json";
import sepang1 from "../data/circuits/sepang-1/kerbs.json";
import spaFrancorchamps2 from "../data/circuits/spa-francorchamps-2/kerbs.json";
import yasMarina1 from "../data/circuits/yas-marina-1/kerbs.json";
import yeongam1 from "../data/circuits/yeongam-1/kerbs.json";
import silverstone8 from "../data/circuits/silverstone-8/kerbs.json";
import catalunya4 from "../data/circuits/catalunya-4/kerbs.json";
import catalunya6 from "../data/circuits/catalunya-6/kerbs.json";
import yasMarina2 from "../data/circuits/yas-marina-2/kerbs.json";
import marinaBay1 from "../data/circuits/marina-bay-1/kerbs.json";
import valencia1 from "../data/circuits/valencia-1/kerbs.json";
import spielberg3 from "../data/circuits/spielberg-3/kerbs.json";
import suzuka1 from "../data/circuits/suzuka-1/kerbs.json";
import magnyCours3 from "../data/circuits/magny-cours-3/kerbs.json";
import indianapolis2 from "../data/circuits/indianapolis-2/kerbs.json";
import jerez2 from "../data/circuits/jerez-2/kerbs.json";

/**
 * Mesh circuits whose kerbs the pipeline cannot read (tools/assets/blender/extract_kerbs.py finds 5 or fewer painted
 * kerbs): they keep the generic kerbs, as before they had a GLB. jeddah-1 is only the asphalt ribbon (0 found);
 * hockenheimring-2 (1982-91) and monza-6 (1976-99) are low-detail models whose kerbs are not painted (2 and 3 found).
 */
export const KERBLESS = { "jeddah-1": "asphalt ribbon only", "hockenheimring-2": "kerbs not painted in the model", "monza-6": "kerbs not painted in the model" };

/** splineId → kerbs.json. */
export const KERB_FILES = Object.fromEntries(
  [bahrain1, hungaroring3, interlagos2, monaco6, montreal6, monza7, nurburgring4, shanghai1, silverstone7, spaFrancorchamps4, suzuka2, austin1, hockenheimring4, imola3, istanbul1, melbourne1, nurburgring3, sepang1, spaFrancorchamps2, yasMarina1, yeongam1, silverstone8, catalunya4, catalunya6, yasMarina2, marinaBay1, valencia1, spielberg3, suzuka1, magnyCours3, indianapolis2, jerez2].map((data) => [data.splineId, data]),
);

export const splineIdOf = (circuit) => {
  if (!circuit) return null;
  if (circuit.splineId) return circuit.splineId;
  return typeof circuit.id === "string" && circuit.id.startsWith("spline:") ? circuit.id.slice(7) : null;
};

const cache = new Map();

/**
 * The kerbs of a circuit as lap shares: [{ from, to, side: +1 right / -1 left, edgeM }],
 * `to` < `from` for a kerb across the line. Empty without data.
 */
export const kerbZonesFor = (circuit, files = KERB_FILES) => {
  if (circuit?.atlasId) {
    const key = `atlas:${circuit.atlasId}`;
    if (!cache.has(key)) cache.set(key, (atlasKerbs[circuit.atlasId] || []).map(([side, from, to, edgeM]) => ({ from, to, side, edgeM, stripeM: null })));
    return cache.get(key);
  }
  const id = splineIdOf(circuit);
  const data = id ? files[id] : null;
  if (!data || !(data.lengthM > 0)) return [];
  if (files === KERB_FILES && cache.has(id)) return cache.get(id);
  // AUD-C8: the pitch of each kerb's bumps measured on the mesh (extract_kerbs.py v2), else the
  // circuit's measured median, else null (the reader falls back on audio.json ambience.kerb).
  const circuitStripe = Number.isFinite(data.stripeM) && data.stripeM > 0 ? data.stripeM : null;
  const zones = data.kerbs.map((kerb) => ({
    from: (kerb.fromM / data.lengthM) % 1,
    to: (kerb.toM / data.lengthM) % 1,
    side: kerb.side === "right" ? 1 : -1,
    edgeM: kerb.edgeM,
    stripeM: Number.isFinite(kerb.stripeM) && kerb.stripeM > 0 ? kerb.stripeM : circuitStripe,
  }));
  if (files === KERB_FILES) cache.set(id, zones);
  return zones;
};

/**
 * Per centreline sample k of a circuit with `m` samples (the cell [k/m, (k+1)/m) of the lap, as lateral.js cellOf and
 * trackData.js lineAt read them), whether a kerb runs on the right (`right[k]` = 1) and on the left (`left[k]` = 1).
 * Empty arrays (all 0) without kerb data. Pure.
 */
export const kerbSidesFor = (circuit, m, files = KERB_FILES) => {
  const left = new Uint8Array(m);
  const right = new Uint8Array(m);
  kerbZonesFor(circuit, files).forEach((zone) => {
    const mark = zone.side > 0 ? right : left;
    const spans = zone.from <= zone.to ? [[zone.from, zone.to]] : [[zone.from, 1], [0, zone.to]];
    spans.forEach(([a, b]) => {
      // A hair of tolerance: 0.14 · 100 is 14.000000000000002 in floating point, which is not the next cell.
      const k0 = Math.max(0, Math.floor(a * m + 1e-9));
      const k1 = Math.min(m - 1, Math.ceil(b * m - 1e-9) - 1);
      for (let k = k0; k <= k1; k += 1) mark[k] = 1;
    });
  });
  return { left, right };
};

/**
 * OVERTAKE-AI §5.4.2 (petición del usuario del 06/12/2026; RF-SIM-07, RNF-07): how far beyond the painted edge a car's
 * centre may go on a kerb in `year` with at least one wheel on the track - the track-side rear wheel (the widest) whole
 * inside the line: carWidth/2 − rearTyreM (race-physics.json lateral.eras, lateral.trackLimits.eras). Null with the
 * flag duel.tactics.features.kerbsInFight off (read when called: a race reads it once, at its setup). Pure.
 */
export const kerbReachOf = (year, lateral = physicsData.lateral, on = physicsData.duel.tactics.features.kerbsInFight === true) => {
  const limits = lateral.trackLimits;
  if (!limits || !on) return null;
  const pick = (rows) => rows.find((row) => year >= row.from && year <= row.to) || (year < rows[0].from ? rows[0] : rows[rows.length - 1]);
  return Math.max(0, pick(lateral.eras).carWidth / 2 - pick(limits.eras).rearTyreM);
};

/** Is the flag duel.tactics.features.kerbsInFight on now (OVERTAKE-AI §5.4.2)? */
export const kerbsInFightOn = () => physicsData.duel.tactics.features.kerbsInFight === true;

/** The widest kerbReachOf over the eras (the view's bound, which does not know the year), or null when disabled. */
export const maxKerbReach = (lateral = physicsData.lateral, on = physicsData.duel.tactics.features.kerbsInFight === true) => {
  if (!lateral.trackLimits || !on) return null;
  const years = lateral.eras.flatMap((row) => [row.from, row.to]).concat(lateral.trackLimits.eras.flatMap((row) => [row.from, row.to]));
  return Math.max(...years.map((year) => kerbReachOf(year, lateral, true)));
};
