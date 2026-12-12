/**
 * RF-SIM-11, RF-SIM-03, RNF-01/05/07. Local equivalent water film in the units
 * of race-weather.json. Simulation time only, no renderer or wall clock.
 *
 * mm[row * width + col] lives at lap fraction row/n, with the ideal line at
 * the central column. The state is plain JSON. Rebuildable terrain and scratch
 * space stay outside saves and worker snapshots. A single field can be shared
 * by cars, tyre strategy, radar and shaders without any render-side feedback.
 */

import { clamp, createStream } from "../../../overcutTrayectoria/engine/rng";
import W from "../../data/balance/race-weather.json";
import H from "../../data/balance/hydrology.json";

const { water: A } = W;
const { grid: G, drainage: D, traffic: T, evaporation: E } = H;
const count = W.sectors.count;
const depth = (x) => Number.isFinite(x) ? clamp(x, 0, A.maxMm) : 0;
const wrap = (x) => x - Math.floor(x);
const mix = (a, b, t) => a + (b - a) * t;
const noRain = () => 0;

// A row belongs to the sector containing its sample j/n. Never admit an
// empty sector, even when a circuit pack has missing or co-located timing lines.
const validCuts = (n, cuts) => {
  const a = Math.ceil(cuts?.[0] * n);
  const b = Math.ceil(cuts?.[1] * n);
  return a > 0 && b > a && b < n ? [cuts[0], cuts[1]] : [1 / count, 2 / count];
};

export const createSurface = ({ line = 0, off, sectors, offSectors, seed = "", elevations, cuts } = {}) => {
  const n = G.rowsPerSector * count;
  const mid = G.columnsPerSide;
  const width = 2 * mid + 1;
  const mm = new Array(n * width);
  const surface = { n, width, halfM: G.halfM, seed: String(seed), mm, rain: new Array(n).fill(0) };
  surface.cuts = validCuts(n, cuts);
  // Only keep the sampled profile, not the input spline. Heights in metres.
  if (elevations && elevations.length >= count) {
    surface.elevations = Array.from({ length: n }, (_, j) => {
      const t = (j * elevations.length) / n;
      const i = Math.floor(t);
      const h = mix(elevations[i], elevations[(i + 1) % elevations.length], t - i);
      return Number.isFinite(h) ? h : 0;
    });
  }
  for (let j = 0; j < n; j += 1) {
    const k = j / n < surface.cuts[0] ? 0 : j / n < surface.cuts[1] ? 1 : 2;
    const on = depth(sectors?.[k] ?? line);
    const outer = depth(offSectors?.[k] ?? off ?? on);
    const base = j * width;
    mm.fill(outer, base, base + width);
    mm[base + mid] = on;
    mm[base + mid - 1] = mm[base + mid + 1] = mix(outer, on, T.shoulder);
  }
  return surface;
};

/** Bilinear, periodic along the lap and clamped at both verges. Lateral is in [-1,1]. */
export const waterAt = ({ n, width, mm }, fraction, lateral = 0) => {
  const row = wrap(fraction) * n;
  const j = Math.floor(row);
  const col = (clamp(lateral, -1, 1) + 1) * ((width - 1) / 2);
  const c = Math.min(width - 2, Math.floor(col));
  const a = (j % n) * width + c;
  const b = ((j + 1) % n) * width + c;
  return mix(mix(mm[a], mm[a + 1], col - c), mix(mm[b], mm[b + 1], col - c), row - j);
};

// Heights in road meshes cannot resolve sub-mm texture. A deterministic small
// depression map supplements broad valleys. Pick ONE downhill outlet per cell,
// so even multiple neighbouring puddles cannot spend the same runoff twice.
const terrain = new WeakMap();
const prepare = (surface) => {
  const { n, width, seed, elevations } = surface;
  const size = n * width;
  const stream = createStream(seed + "::microrelief");
  const rate = new Float64Array(size);
  const basin = new Float64Array(size);
  const outlet = new Int32Array(size).fill(-1);
  const transfer = new Float64Array(size);
  const incoming = new Float64Array(size);
  for (let j = 0; j < n; j += 1) {
    const dip = elevations ? (elevations[(j + n - 1) % n] + elevations[(j + 1) % n]) / 2 - elevations[j] : 0;
    const valley = D.valleyMm * clamp(dip / D.valleyScaleM, 0, 1);
    const slope = stream.range(-D.variation, D.variation);
    for (let c = 0; c < width; c += 1) {
      const i = j * width + c;
      rate[i] = 1 + slope * (2 * c / (width - 1) - 1);
      const low = Math.max(0, stream.next() - D.basinThreshold) / (1 - D.basinThreshold);
      basin[i] = valley + D.basinMm * low * low;
    }
  }
  for (let i = 0; i < size; i += 1) {
    let sink = i;
    if (i % width > 0 && basin[i - 1] > basin[sink]) sink = i - 1;
    if (i % width < width - 1 && basin[i + 1] > basin[sink]) sink = i + 1;
    const prev = (i - width + size) % size;
    const next = (i + width) % size;
    if (basin[prev] > basin[sink]) sink = prev;
    if (basin[next] > basin[sink]) sink = next;
    if (sink !== i) {
      outlet[i] = sink;
      transfer[i] = D.intercept * Math.min(1, (basin[sink] - basin[i]) / D.basinMm);
    }
  }
  const map = { rate, basin, outlet, transfer, incoming };
  terrain.set(surface, map);
  return map;
};

const saturation = (c) => 0.6108 * Math.exp((17.27 * c) / (237.3 + c));
const reference = saturation(A.refTrackC) - E.refHumidity * saturation(E.refAirC);
const evaporation = (airC, trackC, humidity, wind) => {
  const deficit = Math.max(0, saturation(trackC) - clamp(humidity, 0, 1) * saturation(airC));
  const ventilation = mix(1, Math.sqrt(Math.max(0, wind) / E.refWind), E.windShare);
  return Math.min(E.maxMmHour / 60, A.evaporationMmPerMin * ventilation * deficit / reference);
};

// The base car-removal coefficient is per minute for the entire field. Convert
// to one complete crossing of a row at reference speed. A partial crossing
// removes only the corresponding fraction in the exponent, never a full pass.
const perPass = A.kPerMin * A.carShare * (W.grip.fallbackBaseLap / 60) / A.refCars;
const sweep = ({ mm, n, width, halfM }, { from, to, lateral = 0, speed, compound }, incoming) => {
  if (!(speed > 0)) return;
  const distance = to - from;
  // Handle wrapped fractions or cumulative lap counters. Ignore small backwards
  // corrections instead of interpreting them as a lap in one simulation tick.
  const travel = distance < -0.5 ? distance + 1 : distance;
  if (!(travel > 0 && travel <= 1)) return;
  const mid = (width - 1) / 2;
  const centre = (1 + clamp(lateral, -1, 1)) * mid;
  const splash = Math.max(1, Math.round(T.splashM * mid / halfM));
  const pickup = compound === "wet" ? T.pickup.wet : compound === "inter" ? T.pickup.inter : T.pickup.slick;
  const strength = perPass * pickup * Math.min(T.maxSpeedFactor, speed / T.refSpeed);
  const start = wrap(from) * n + 0.5;
  const end = start + travel * n;
  const first = Math.max(0, Math.floor(centre) - 1);
  const last = Math.min(width - 1, Math.ceil(centre) + 1);
  for (let j = Math.floor(start); j < end; j += 1) {
    const length = Math.min(j + 1, end) - Math.max(j, start);
    const base = (j % n) * width;
    for (let c = first; c <= last; c += 1) {
      const i = base + c;
      if (!(mm[i] > 0)) continue;
      const d = Math.abs(c - centre);
      const weight = d <= 1 ? mix(1, T.shoulder, d) : T.shoulder * (2 - d);
      const removed = -mm[i] * Math.expm1(-strength * weight * length);
      mm[i] -= removed;
      const splashMm = removed * T.redeposit / 2;
      if (c >= splash) incoming[i - splash] += splashMm;
      if (c + splash < width) incoming[i + splash] += splashMm;
    }
  }
};

/**
 * dt in seconds. rainAt(lapFraction) in mm/h. RH as a fraction, wind and car
 * speeds in m/s. One pass per moving car segment. Operator splitting at the
 * engine's 0.25/0.5 s cadence. Inflow uses the same fitted equivalent-depth
 * scale as waterStep, not a literal rain gauge. Only external inflow adds
 * water. Evaporation, drains, off-track spray and overflow are sinks.
 */
export const stepSurface = (surface, {
  dt, rainAt = noRain, airC = E.refAirC, trackC = A.refTrackC,
  humidity = E.refHumidity, wind = E.refWind, passes = [],
}) => {
  if (!(dt > 0 && Number.isFinite(dt))) return surface;
  const { n, width, mm, rain } = surface;
  let raining = false;
  for (let j = 0; j < n; j += 1) {
    const intensity = rainAt(j / n);
    rain[j] = Number.isFinite(intensity) && intensity > 0 ? intensity : 0;
    if (rain[j] > 0) raining = true;
  }
  if (!raining && !mm.some(Boolean)) return surface;

  const { rate, basin, outlet, transfer, incoming } = terrain.get(surface) || prepare(surface);
  const minutes = dt / 60;
  const loss = evaporation(airC, trackC, humidity, wind) * minutes;
  const drained = -Math.expm1(-A.kPerMin * A.runoffShare * D.runoffScale * minutes);
  for (let j = 0; j < n; j += 1) {
    const input = rain[j] > 0 ? A.inflowPerMin * minutes * rain[j] ** A.inflowExponent : 0;
    const change = input - loss;
    const end = (j + 1) * width;
    for (let i = end - width; i < end; i += 1) {
      const h = Math.max(0, mm[i] + change);
      const held = Math.min(h, basin[i]) * D.retention;
      const runoff = (h - held) * Math.min(1, drained * rate[i]);
      mm[i] = h - runoff;
      const sink = outlet[i];
      if (sink >= 0) incoming[sink] += runoff * transfer[i];
    }
  }
  // Returns are delayed until all tyres have swept the field. No immediate
  // recirculation within a single tick, independent of edge traversal order.
  for (let i = 0; i < passes.length; i += 1) sweep(surface, passes[i], incoming);
  for (let i = 0; i < mm.length; i += 1) {
    mm[i] = Math.min(A.maxMm, mm[i] + incoming[i]);
    incoming[i] = 0;
  }
  return surface;
};

/** Three sector averages on the line and over both outer strips. */
export const surfaceStats = ({ mm, n, width, cuts }) => {
  const sectors = new Array(count).fill(0);
  const offSectors = new Array(count).fill(0);
  const mid = (width - 1) / 2;
  const outer = Math.floor(mid / 2) + 1;
  const [a, b] = validCuts(n, cuts);
  const edges = [0, Math.ceil(a * n), Math.ceil(b * n), n];
  let line = 0;
  let off = 0;
  for (let k = 0; k < count; k += 1) {
    const rows = edges[k + 1] - edges[k];
    for (let j = edges[k]; j < edges[k + 1]; j += 1) {
      const i = j * width;
      sectors[k] += mm[i + mid];
      for (let c = 0; c < outer; c += 1) offSectors[k] += mm[i + c] + mm[i + width - 1 - c];
    }
    line += sectors[k];
    off += offSectors[k];
    sectors[k] /= rows;
    offSectors[k] /= rows * 2 * outer;
  }
  return { line: line / n, off: off / (n * 2 * outer), sectors, offSectors };
};
