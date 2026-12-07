/**
 * The crowd's numbers, with no three.js and no Web Audio (RF-3D-04, RNF-07, SRS §6): how full the stands are at
 * this circuit, year and session (data/balance/crowd.json density), who they cheer for and what they wear
 * (palette: team colours, the local driver, flags), where every spectator sits on a stand (seatLayout), and how
 * excited each stand is from the race log and the race clock (createExcitement). The 3D crowd (three/crowd/
 * crowdMesh.js) and the crowd's sound (three/crowd/crowdSound.js) read the same model, each its own instance.
 *
 * Everything here is deterministic (a seeded stream per circuit): the same circuit and year always seat the same
 * people in the same places.
 */

import CROWD from "../../data/balance/crowd.json";

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

/** A seeded stream in [0, 1) (mulberry32 on a string hash): visuals only, never the race's stream. */
export const seededStream = (text) => {
  let h = 1779033703 ^ String(text).length;
  for (let i = 0; i < String(text).length; i += 1) {
    h = Math.imul(h ^ String(text).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** The session kind of a weekend session name or object: practice, qualifying, sprint or race (default race). */
export const sessionKindOf = (session) => {
  const text = String((session && (session.kind || session.type || session.id || session.name)) || session || "race").toLowerCase();
  if (/^(fp|p[1-3]|practice|libre|free)/.test(text)) return "practice";
  if (/shoot|^sq|sprint.?q/.test(text)) return "qualifying";
  if (/^q|quali|clasif/.test(text)) return "qualifying";
  if (/sprint/.test(text)) return "sprint";
  return "race";
};

/**
 * How full the stands are (0-1): the circuit's race-day fill for the year (density.circuits, else default), the
 * year's restrictions (density.years: 2020-2021), times the session's share.
 */
export const fillFor = ({ circuitId = null, year = 2020, session = "race" } = {}, data = CROWD) => {
  const D = data.density;
  const rows = (circuitId && D.circuits[circuitId]) || [];
  const row = rows.find((r) => year >= r.from && year <= r.to);
  let fill = row ? row.fill : D.default;
  const restricted = D.years && D.years[String(year)];
  if (restricted) {
    if (circuitId && restricted.circuits && Number.isFinite(restricted.circuits[circuitId])) fill = restricted.circuits[circuitId];
    else if (Number.isFinite(restricted.default)) fill = restricted.default;
  }
  const share = D.sessionShare[sessionKindOf(session)] ?? 1;
  return clamp(fill * share, 0, 1);
};

/** The cars driven by someone from the Grand Prix's country (nationality = country of the GP). */
export const homeCarsOf = (cars = [], country = null) => {
  if (!country) return [];
  const c = String(country).toLowerCase();
  return cars.filter((car) => car && car.nat && String(car.nat).toLowerCase() === c).map((car) => car.id);
};

/**
 * What the crowd wears: [{ colour, weight, team }] for shirts. Street clothes (palette.neutral) keep their share
 * when nobody is boosted; each team's colour weighs 1 x its fan weight, x homeTeamBoost in its country, x
 * homeDriverBoost when one of its drivers is local - so a local hero fills the stands with his colours.
 */
export const paletteFor = ({ teams = [], cars = [], country = null } = {}, data = CROWD) => {
  const P = data.palette;
  const c = country ? String(country).toLowerCase() : null;
  const homeTeams = new Set((c && P.homeTeams[c]) || []);
  const homeCars = new Set(homeCarsOf(cars, c));
  const homeDriverTeams = new Set(cars.filter((car) => homeCars.has(car.id)).map((car) => car.teamId));
  const teamRows = teams.filter((team) => team && team.color).map((team) => {
    let weight = P.teamFanWeight[team.id] ?? 1;
    if (homeTeams.has(team.id)) weight *= P.homeTeamBoost;
    if (homeDriverTeams.has(team.id)) weight *= P.homeDriverBoost;
    return { colour: team.color, weight, team: team.id };
  });
  // The neutral weight that gives street clothes their share with no boosts (each team at its fan weight).
  const baseTeams = teams.filter((team) => team && team.color).reduce((sum, team) => sum + (P.teamFanWeight[team.id] ?? 1), 0) || 1;
  const neutralTotal = teamRows.length ? (P.neutralShare / (1 - P.neutralShare)) * baseTeams : 1;
  const neutral = P.neutral.map((colour) => ({ colour, weight: neutralTotal / P.neutral.length, team: null }));
  return [...neutral, ...teamRows];
};

/** The flags waved: the GP country's, and the local drivers' country (the same here) with its own share. */
export const flagsFor = ({ country = null, homeCars = [] } = {}, data = CROWD) => {
  const c = country ? String(country).toLowerCase() : null;
  const flag = c && data.flags[c] ? c : null;
  return { flag, share: flag ? (homeCars.length ? data.palette.homeFlagShare : data.palette.flagShare) : 0 };
};

/** Picks from [{ weight }] with a number in [0, 1). */
export const pickWeighted = (rows, roll) => {
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  let left = roll * total;
  for (let i = 0; i < rows.length; i += 1) {
    left -= rows[i].weight;
    if (left < 0) return rows[i];
  }
  return rows[rows.length - 1];
};

/**
 * Where the spectators sit (RF-3D-04): for each stand (three/crowd/stands.js descriptors: slices with a front and
 * a back point in world metres, and the tread profile), a seat every seatPitchM along each row and a row every
 * rowPitchM from the front, each taken with probability `fill`. When the stands hold more people than `maxFigures`,
 * the seats are thinned evenly (each figure then stands for several people). Returns flat typed arrays:
 * position (x, y, z of the feet), yaw (the figure faces the track), stand index, a per-figure random vec4
 * (sway phase, stand-up threshold, arms threshold, leave threshold) and the count; `chunks` lists [start, count,
 * standIndex, cx, cy, cz, radius] runs of chunkM along each stand, for the LOD and the culling.
 */
export const seatLayout = (stands, { fill = 1, maxFigures = Infinity, seed = "crowd" } = {}, data = CROWD) => {
  const S = data.seating;
  const A = data.animation;
  const random = seededStream(`${seed}::seats`);
  let capacity = 0;
  stands.forEach((stand) => {
    capacity += stand.seats || 0;
  });
  const wanted = capacity * clamp(fill, 0, 1);
  const thin = wanted > maxFigures ? maxFigures / wanted : 1;
  const take = clamp(fill, 0, 1) * thin;
  const pos = [];
  const yaw = [];
  const standOf = [];
  const rnd = [];
  const chunks = [];
  stands.forEach((stand, si) => {
    let chunkStart = pos.length / 3;
    let chunkLength = 0;
    const close = () => {
      const start = chunkStart;
      const count = pos.length / 3 - start;
      if (count > 0) {
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let k = start; k < start + count; k += 1) {
          cx += pos[k * 3];
          cy += pos[k * 3 + 1];
          cz += pos[k * 3 + 2];
        }
        cx /= count;
        cy /= count;
        cz /= count;
        let radius = 0;
        for (let k = start; k < start + count; k += 1) radius = Math.max(radius, Math.hypot(pos[k * 3] - cx, pos[k * 3 + 1] - cy, pos[k * 3 + 2] - cz));
        chunks.push([start, count, si, cx, cy, cz, radius + 2]);
      }
      chunkStart = pos.length / 3;
      chunkLength = 0;
    };
    for (let k = 0; k + 1 < stand.slices.length; k += 1) {
      const a = stand.slices[k];
      const b = stand.slices[k + 1];
      const along = Math.hypot(b.f.x - a.f.x, b.f.z - a.f.z);
      const n = Math.max(1, Math.floor(along / S.seatPitchM));
      for (let j = 0; j < n; j += 1) {
        const t = (j + 0.5) / n;
        const fx = a.f.x + (b.f.x - a.f.x) * t;
        const fy = a.f.y + (b.f.y - a.f.y) * t;
        const fz = a.f.z + (b.f.z - a.f.z) * t;
        const bx = a.b.x + (b.b.x - a.b.x) * t;
        const bz = a.b.z + (b.b.z - a.b.z) * t;
        const dx = bx - fx;
        const dz = bz - fz;
        const depth = Math.hypot(dx, dz);
        if (depth < 0.5) continue;
        const facing = Math.atan2(-dx, -dz);
        for (let d = S.firstRowM; d <= depth + 1e-6; d += S.rowPitchM) {
          if (random() >= take) continue;
          const k2 = d / depth;
          pos.push(fx + dx * k2, fy + profileAt(stand, d), fz + dz * k2);
          yaw.push(facing);
          standOf.push(si);
          const phase = random();
          rnd.push(phase, A.standAt[0] + (A.standAt[1] - A.standAt[0]) * random(), A.armsAt[0] + (A.armsAt[1] - A.armsAt[0]) * random(), random());
        }
        chunkLength += along / n;
      }
      if (chunkLength >= S.chunkM) close();
    }
    close();
  });
  return {
    count: pos.length / 3,
    capacity,
    thin,
    position: Float32Array.from(pos),
    yaw: Float32Array.from(yaw),
    stand: Float32Array.from(standOf),
    random: Float32Array.from(rnd),
    chunks,
  };
};

/** Height of a stand's tread `d` metres behind its front row (its profile, linear between samples). */
export const profileAt = (stand, d) => {
  const p = stand.profile;
  if (!p || !p.length) return 0;
  const x = d / (stand.profileStepM || 0.5);
  const i = Math.floor(x);
  if (i >= p.length - 1) return p[p.length - 1];
  if (i < 0) return p[0];
  return p[i] + (p[i + 1] - p[i]) * (x - i);
};

/** The nearest distance (metres, on the ground) from (x, z) to a stand's front and back rows. */
export const standDistance = (stand, x, z) => {
  let best = Infinity;
  stand.slices.forEach((slice) => {
    best = Math.min(best, Math.hypot(slice.f.x - x, slice.f.z - z), Math.hypot(slice.b.x - x, slice.b.z - z));
  });
  return best;
};

/** Race-log event types that lift the crowd (engine/race.js, engine/sim): the same mapping as the sound's. */
export const CROWD_SWELL_OF = { pass: "pass", lead: "lead", contact: "contact", flag: "finish" };

/**
 * Each stand's excitement (0-1) from the race (RF-3D-04): `step(frame)` with { tau (race seconds), events (the race
 * log so far), positionOf(carId) -> {x, z} | null, homeCarIds, lightsOut, lastLap } returns { levels (one per
 * stand, reused), leave (the share of the crowd gone after the flag), flagged, cheer }. Swells rise over attackSec
 * and fall over decaySec of race time, so a pause holds them, x16 runs them 16 times faster and nothing piles up
 * (each level saturates at 1, at most maxSwells live); a jump of the clock (skipSec, or backwards) starts afresh.
 * A pass or a contact lifts the stands within nearM of the car (farShare further away); a new leader, the start,
 * the last lap and the flag lift every stand. A local driver's moments count homeBoost times.
 */
export const createExcitement = (stands, data = CROWD) => {
  const E = data.excitement;
  const AF = data.afterFlag;
  const n = stands.length;
  const levels = new Float32Array(n);
  const cap = E.maxSwells;
  // A ring of swells: when, how much, how long it holds at its top, and its share per stand.
  const at = new Float64Array(cap);
  const amount = new Float32Array(cap);
  const hold = new Float32Array(cap);
  const share = new Float32Array(cap * n);
  let live = 0;
  let head = 0;
  let seen = -1;
  let lastTau = null;
  let wasOut = false;
  let wasLast = false;
  let flagAt = null;
  const globalKinds = new Set(E.global);
  const out = { levels, leave: 0, flagged: false, cheer: 0 };

  const push = (tau, kind, value, x = null, z = null) => {
    const slot = head;
    head = (head + 1) % cap;
    live = Math.min(cap, live + 1);
    at[slot] = tau;
    amount[slot] = value;
    hold[slot] = (E.holdSec && E.holdSec[kind]) || 0;
    const local = !globalKinds.has(kind) && Number.isFinite(x) && Number.isFinite(z);
    for (let i = 0; i < n; i += 1) {
      if (!local) share[slot * n + i] = 1;
      else {
        const d = standDistance(stands[i], x, z);
        share[slot * n + i] = d <= E.nearM ? 1 : Math.max(E.farShare, 1 - (d - E.nearM) / E.nearM);
      }
    }
  };

  const reset = (events) => {
    live = 0;
    head = 0;
    seen = events ? events.length : -1;
  };

  const step = ({ tau = null, events = [], positionOf = null, homeCarIds = null, lightsOut = false, lastLap = false } = {}) => {
    if (!Number.isFinite(tau)) return out;
    if (lastTau !== null && (tau < lastTau || tau - lastTau > E.skipSec)) {
      reset(events);
      // A jump past the flag: the stands are already emptying, no fresh ovation.
      wasOut = Boolean(lightsOut);
      wasLast = Boolean(lastLap);
      if (flagAt !== null && tau < flagAt) flagAt = null;
    }
    lastTau = tau;
    if (seen < 0 || seen > events.length) seen = events.length;
    const home = homeCarIds instanceof Set ? homeCarIds : new Set(homeCarIds || []);
    for (let k = seen; k < events.length; k += 1) {
      const event = events[k];
      const kind = event && CROWD_SWELL_OF[event.type];
      if (!kind) continue;
      let value = E.swell[kind] ?? 0;
      if (event.carId != null && home.has(event.carId)) value *= E.homeBoost;
      const p = positionOf && event.carId != null ? positionOf(event.carId) : null;
      push(tau, kind, value, p ? p.x : null, p ? p.z : null);
      if (kind === "finish" && flagAt === null) flagAt = tau;
    }
    seen = events.length;
    if (lightsOut && !wasOut) push(tau, "start", E.swell.start);
    if (lastLap && !wasLast) push(tau, "lastLap", E.swell.lastLap);
    wasOut = Boolean(lightsOut);
    wasLast = Boolean(lastLap);
    for (let i = 0; i < n; i += 1) levels[i] = E.base;
    for (let s = 0; s < live; s += 1) {
      const since = tau - at[s];
      if (since < 0) continue;
      const rise = Math.min(1, since / E.attackSec);
      const after = since - E.attackSec - hold[s];
      const fall = after <= 0 ? 1 : Math.exp(-after / E.decaySec);
      const env = amount[s] * rise * fall;
      if (env < 1e-3) continue;
      for (let i = 0; i < n; i += 1) levels[i] += env * share[s * n + i];
    }
    for (let i = 0; i < n; i += 1) levels[i] = Math.min(1, levels[i]);
    out.flagged = flagAt !== null;
    const sinceFlag = flagAt === null ? -1 : tau - flagAt;
    out.cheer = sinceFlag >= 0 && sinceFlag <= AF.cheerSec ? 1 : 0;
    out.leave = sinceFlag <= AF.leaveFromSec ? 0 : AF.maxLeaveShare * clamp((sinceFlag - AF.leaveFromSec) / (AF.leaveFullSec - AF.leaveFromSec), 0, 1);
    return out;
  };
  return { step, levels, reset: () => reset(null), get live() {
    return live;
  } };
};
