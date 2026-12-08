/**
 * The height of a calibrated circuit's road under a car (RF-3D-03, RF-3D-05): pure functions over the
 * spline's 2 m samples, no three.js, so the pipeline (tools/assets/grid_height.mjs) measures exactly what
 * the view draws. three/assets/assetCircuit.js re-exports them.
 */

/**
 * The spline's heights with the spikes taken out: where the pipeline's ray
 * from above met a gantry, a banner or a roof over the road instead of the
 * asphalt (Bahrain's main straight has 4.5 m bumps every 52 m), a car would
 * jump onto it (Monaco's tunnel roof is 17 samples long). Samples more than
 * 3 m from the running median of the 82 m around them are replaced by that
 * median; then a 30 m running median removes what is left of any short bump
 * and a 14 m running mean softens the joins. A median keeps a real climb as it
 * is, and the vertical curves of a circuit (radius above ~100 m) move by well
 * under the 3 m threshold.
 */
const runningMedian = (values, window) => {
  const n = values.length;
  const half = Math.floor(window / 2);
  const out = new Float64Array(n);
  const buffer = new Array(2 * half + 1);
  for (let i = 0; i < n; i += 1) {
    for (let k = -half; k <= half; k += 1) buffer[k + half] = values[(i + k + n) % n];
    buffer.sort((a, b) => a - b);
    out[i] = buffer[half];
  }
  return out;
};

export const roadHeights = (pts) => {
  const n = pts.length;
  const raw = pts.map((p) => p[1]);
  if (n < 41) return raw;
  const base = runningMedian(raw, 41);
  const clean = raw.map((h, i) => (Math.abs(h - base[i]) > 3 ? base[i] : h));
  const median = runningMedian(clean, 15);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    for (let k = -3; k <= 3; k += 1) sum += median[(i + k + n) % n];
    out[i] = sum / 7;
  }
  return out;
};

/** Index of the last cumulative distance in `s` at or below `target` (binary search). */
const segmentOf = (s, target, n) => {
  let lo = 0;
  let hi = n;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= target) lo = mid;
    else hi = mid;
  }
  return lo;
};

/**
 * Where each point of the engine's circuit falls along the spline, in metres of the spline (RF-3D-03): the
 * engine's lap (engine/venue.js circuitFor, from the decimetre points of data/splines.json) is the same road
 * smoothed, 0.2-1.5 % shorter than the 2 m spline, so the same share of the lap lies up to 23 m apart on the
 * two (Monza's straightened Ascari, Monaco's climb to the Casino: 9 m at 10 % is a car 0.9 m into the hill).
 * Each engine point is projected onto the spline's polyline, searching forward from the previous one (`window`
 * segments either side), so the map follows the lap and never jumps to a nearby stretch of another part of it
 * (a crossing, the two sides of a hairpin). Returns metres of the spline, unwrapped (increasing), one per engine
 * point plus the closing one, or null when the circuit has no points.
 */
export const splineMetresOf = (circuit, xz, s, { window = 60 } = {}) => {
  const P = circuit?.points;
  const n = xz.length;
  if (!P?.length || n < 2) return null;
  const total = s[n];
  const project = (p, i) => {
    const a = xz[((i % n) + n) % n];
    const b = xz[(((i + 1) % n) + n) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dz) / len2));
    const qx = a[0] + dx * t - p.x;
    const qz = a[1] + dz * t - p.y;
    return { d: qx * qx + qz * qz, t };
  };
  // The first point: the nearest segment of the whole spline.
  let best = { d: Infinity, i: 0, t: 0 };
  for (let i = 0; i < n; i += 1) {
    const q = project(P[0], i);
    if (q.d < best.d) best = { d: q.d, i, t: q.t };
  }
  const out = new Float64Array(P.length + 1);
  let lap = 0;
  let prev = best.i;
  const metresAt = (i, t) => s[((i % n) + n) % n] + (s[(((i % n) + n) % n) + 1] - s[((i % n) + n) % n]) * t;
  out[0] = metresAt(best.i, best.t);
  for (let k = 1; k < P.length; k += 1) {
    let pick = { d: Infinity, i: prev, t: 0 };
    for (let i = prev - 2; i <= prev + window; i += 1) {
      const q = project(P[k], i);
      if (q.d < pick.d) pick = { d: q.d, i, t: q.t };
    }
    prev = pick.i;
    let m = metresAt(pick.i, pick.t) + lap * total;
    while (m < out[k - 1] - total / 2) {
      lap += 1;
      m += total;
    }
    out[k] = m;
  }
  // The lap closes on its first point, one spline lap further on.
  out[P.length] = out[0] + total;
  return out;
};

/**
 * Height of the road at a distance share of the lap, from the spline's 2 m samples (spikes removed).
 * With `circuit` (the engine's lap the cars are placed on, RF-3D-03) the share is the engine's: it is taken to
 * the same place on the spline (splineMetresOf) before reading the height there, so a car is put on the road
 * where it is drawn and not where the spline's own share of the lap lies. Without it, the spline's own share.
 */
export const heightSampler = (spline, circuit = null) => {
  const raw = spline?.points || [];
  const n = raw.length;
  if (!n) return () => 0;
  const heights = roadHeights(raw);
  const pts = raw.map((p, i) => [p[0], heights[i], p[2]]);
  const s = new Float64Array(n + 1);
  for (let i = 1; i <= n; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % n];
    s[i] = s[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]);
  }
  const total = s[n];
  const atMetres = (metres) => {
    const target = ((metres % total) + total) % total;
    const lo = segmentOf(s, target, n);
    const k = (target - s[lo]) / (s[lo + 1] - s[lo] || 1);
    return pts[lo][1] + (pts[(lo + 1) % n][1] - pts[lo][1]) * k;
  };
  const map = circuit?.points?.length && circuit.dist?.length > circuit.points.length && circuit.length > 0 ? splineMetresOf(circuit, pts.map((p) => [p[0], p[2]]), s) : null;
  if (!map) return (share) => atMetres((((share % 1) + 1) % 1) * total);
  const m = circuit.points.length;
  const dist = circuit.dist;
  return (share) => {
    const target = (((share % 1) + 1) % 1) * circuit.length;
    const lo = segmentOf(dist, target, m);
    const k = (target - dist[lo]) / (dist[lo + 1] - dist[lo] || 1);
    return atMetres(map[lo] + (map[lo + 1] - map[lo]) * k);
  };
};

/**
 * The road's height across the track (RF-3D-03, RF-3D-05): the cross profile measured on the circuit's GLB by
 * tools/assets/road_profile.mjs (data/circuits/<splineId>/road-profile.json) - at every point of the engine's
 * circuit, the asphalt's height on the centreline (baseCm) and at `acrossM` metres either side (deltaCm, relative
 * to the centre) - read bilinearly: along the lap between the engine's points, across between the offsets (held
 * flat beyond the outermost). Returns (share, axis) => metres, `axis` the car's distance from the centreline (+ to
 * the right of travel), or null when the profile is not this circuit's (another point count, a malformed file).
 */
export const roadSurfaceSampler = (profile, circuit) => {
  const n = circuit?.points?.length || 0;
  const across = profile?.acrossM;
  if (!n || !Array.isArray(across) || across.length < 2 || profile.points !== n || profile.baseCm?.length !== n || profile.deltaCm?.length !== n * across.length) return null;
  const k = across.length;
  const dist = circuit.dist;
  const heightAcross = (i, axis) => {
    const row = i * k;
    if (axis <= across[0]) return (profile.baseCm[i] + profile.deltaCm[row]) / 100;
    if (axis >= across[k - 1]) return (profile.baseCm[i] + profile.deltaCm[row + k - 1]) / 100;
    let j = 0;
    while (j < k - 2 && across[j + 1] < axis) j += 1;
    const t = (axis - across[j]) / (across[j + 1] - across[j]);
    return (profile.baseCm[i] + profile.deltaCm[row + j] + (profile.deltaCm[row + j + 1] - profile.deltaCm[row + j]) * t) / 100;
  };
  return (share, axis = 0) => {
    const target = (((share % 1) + 1) % 1) * circuit.length;
    const lo = segmentOf(dist, target, n);
    const t = (target - dist[lo]) / (dist[lo + 1] - dist[lo] || 1);
    const a = heightAcross(lo % n, axis);
    const b = heightAcross((lo + 1) % n, axis);
    return a + (b - a) * t;
  };
};

/**
 * Distance (m, + to the right of travel) of the point (x, z) from the centreline pose `centre` ({ x, y, heading }
 * of engine/trackGeometry.js poseAt, whose y is three.js z): where across the road a drawn car is.
 */
export const axisOffsetOf = (centre, x, z) => -(x - centre.x) * Math.sin(centre.heading) + (z - centre.y) * Math.cos(centre.heading);

/**
 * How a car sits on the road (RF-3D-05): `surfaceAt(share, axis)` the road's height (roadSurfaceSampler, or the
 * centreline's heightSampler when the circuit has no profile: then it ignores `axis`), the car's centre (the middle
 * of its wheelbase, three/assets/assetCar.js levelFrom) at distance share `share` and `axis` m from the centreline
 * on a lap of `length` m. `y` the road under the centre; `slope` the rise along the road over ±`alongM` (rad of
 * pitch: atan); `bank` the rise to the right over ±`acrossM` (rad of roll: atan). The view turns the car by them so
 * its four wheels stand on the asphalt; tools/assets/grid_height.mjs measures with the same numbers.
 */
export const carOnRoad = (surfaceAt, share, axis, length, { alongM = 3, acrossM = 0.8 } = {}) => {
  const y = surfaceAt(share, axis);
  const slope = (surfaceAt(share + alongM / length, axis) - surfaceAt(share - alongM / length, axis)) / (2 * alongM);
  const bank = (surfaceAt(share, axis + acrossM) - surfaceAt(share, axis - acrossM)) / (2 * acrossM);
  return { y, pitch: Math.atan(slope), roll: Math.atan(bank) };
};
