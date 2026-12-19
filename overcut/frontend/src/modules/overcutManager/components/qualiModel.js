/**
 * Q-HUD (docs/manager/QUALI-DRIVERS.md §2, DESIGN.md §6.6; RF-WKD-03, RF-WKD-07, RF-3D-04, RNF-07, RNF-08, RNF-09): the
 * qualifying HUD's data, pure (no React). It reads the session engine's snapshot (engine/sessionSim carStatus, the lap
 * records and their sector times, the event log) and never writes to it; every threshold is in data/balance/hud.json
 * `quali`.
 *
 *   qualiVariantOf     practice, knockout (Q1/Q2 with a cut, Q3 without), shootout, single lap or open session
 *   runStateOf         a car's state on the board: garage, leaving, out lap, preparing, flying, cool-down, aborted,
 *                      in lap, pit lane (from tower.runPhaseOf and the lap record)
 *   runStateText       its words, long and short (never a colour alone, RNF-09)
 *   personalBestSectors / lapLightsOf   the purple / green / yellow lights of the lap under way (or of the lap just
 *                      finished, for hud.json quali.sectors.holdSec)
 *   liveDeltaOf        the running delta of a flying lap against a reference lap's sectors: exact at each sector line,
 *                      between them the reference sector spread over the circuit's own time share of the distance
 *   flyingLapOf        the flying lap of a car: clock, lights, delta to its own best and to the pole, projected place
 *   qualiBoardOf       the tower: rows by best lap, gap to P1, the cut (keep / drop), knocked-out cars apart
 *   qualiFoldOf        the rows the folded tower keeps: the top, the cut window, yours and the one you follow
 *   qualiClockOf       the session clock: running, the chequered flag with laps still under way, over, single lap;
 *                      the "drop zone" tension in the last hud.json quali.clock.tensionSec
 *   qualiBannerOf      provisional pole, improves to Pn, lap deleted, knocked out: the banner due now
 *   tyreSetsOf         new and used sets of each compound left
 */

import HUD from "../data/balance/hud.json";
import { runPhaseOf, sectorTone } from "./tower";
import { t } from "./texts";

export const QUALI = HUD.quali;

const finite = (value) => Number.isFinite(value);
const round3 = (value) => Math.round(value * 1000) / 1000;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const sum = (list) => list.reduce((total, value) => total + value, 0);

// ------------------------------------------------------------------ the session's kind

/**
 * The variant of the HUD for a session segment: "practice" (no cut), "knockout" (a segment that drops cars), "final"
 * (the last knockout segment: the fight for pole), "shootout" (the sprint shootout's segments with a cut), "single"
 * (one flying lap each, in run order) or "open" (one-hour or two-session qualifying: best time, nobody drops).
 */
export const qualiVariantOf = ({ kind, segment = {}, format = null } = {}) => {
  if (kind === "practice") return "practice";
  if (segment.singleLap) return "single";
  if (segment.drop > 0) return kind === "shootout" ? "shootout" : "knockout";
  if (kind === "shootout" || format === "KNOCKOUT" || format === "shootout") return "final";
  return "open";
};

/** Does the variant draw a cut line? */
export const hasCut = (variant) => variant === "knockout" || variant === "shootout";

/** Does this session kind use the qualifying HUD (hud.json quali.kinds)? */
export const usesQualiHud = (kind, hud = HUD) => Boolean(hud.quali?.enabled && hud.quali.kinds.includes(kind));

// ------------------------------------------------------------------ a car's state

export const RUN_STATES = ["garage", "exit", "out", "prep", "flying", "cool", "aborted", "in", "pit"];

/** The state of a car on the board, from the engine's §1.7 phase (SES-2) and its lap record. */
export const runStateOf = (status) => {
  if (!status) return "garage";
  if (status.garageWork) return "working";
  if (status.phase === "pitlane") return "pit";
  const phase = runPhaseOf(status);
  const record = status.record;
  if (phase === "GARAGE") return status.phase === "queued" ? "exit" : "garage";
  if (phase === "GARAGE_EXIT") return "exit";
  if (phase === "IN_LAP" || phase === "PIT_LANE") return "in";
  if (phase === "PUSH") return "flying";
  if (record?.aborted) return "aborted";
  if (record && (record.kind === "cool" || record.kind === "burn")) return "cool";
  if (phase === "COOL") return "cool";
  if (phase === "PUSH_PREP") return "prep";
  return "out";
};

/** Words of a state: long (the card, the plate) or short (the tower's column). */
export const runStateText = (state, short = false) =>
  (short
    ? {
        garage: () => t("Box", "Garage"),
        working: () => t("Taller", "Crew"),
        exit: () => t("Sale", "Leaving"),
        out: () => t("Salida", "Out lap"),
        prep: () => t("Prepara", "Prepping"),
        flying: () => t("Lanzada", "Flying"),
        cool: () => t("Enfría", "Cool-down"),
        aborted: () => t("Aborta", "Aborted"),
        in: () => t("Entra", "In lap"),
        pit: () => t("Calle", "Pit lane"),
      }
    : {
        garage: () => t("En el garaje", "In the garage"),
        working: () => t("Preparando coche", "Preparing car"),
        exit: () => t("Saliendo del garaje", "Leaving the garage"),
        out: () => t("Vuelta de salida", "Out lap"),
        prep: () => t("Preparando la vuelta", "Preparing the lap"),
        flying: () => t("Vuelta lanzada", "Flying lap"),
        cool: () => t("Vuelta de enfriamiento", "Cool-down lap"),
        aborted: () => t("Vuelta abortada", "Lap aborted"),
        in: () => t("Vuelta de entrada", "In lap"),
        pit: () => t("En la calle de boxes", "In the pit lane"),
      })[state]?.() ?? "";

// ------------------------------------------------------------------ sectors

// RF-WKD-03. A purple split can be beaten before either driver finishes
// the lap. carStatus.sectors contains only lines already crossed.
export const visibleSectorBests = (completed, statuses) => {
  const best = [...completed];
  for (const status of statuses) {
    if (runStateOf(status) !== "flying" || status.record?.aborted) continue;
    (status.sectors || []).forEach((value, i) => {
      if (finite(value) && value < best[i]) best[i] = value;
    });
  }
  return best;
};

/** A car's best time in each sector over the laps finished by `tau` (Infinity where it has none). */
export const personalBestSectors = (car, tau) => {
  const best = [Infinity, Infinity, Infinity];
  (car?.history || []).forEach((entry) => {
    if (!Array.isArray(entry.sectors) || entry.end > tau) return;
    entry.sectors.forEach((value, index) => {
      if (index < 3 && value < best[index]) best[index] = value;
    });
  });
  return best;
};

// RF-WKD-03, RNF-05. Only the reference lap already known at the
// viewer's clock may supply splits, even if the worker has crossed the line.
export const referenceSectors = (car, best, now) => {
  if (!car || !finite(best)) return null;
  const entry = car.history?.find((lap) => lap.end <= now && lap.flying === best && !lap.deleted && !lap.aborted);
  if (entry) return entry.sectors ?? null;
  return car.best === best ? car.bestSectors ?? null : null;
};

/** The last timed lap a car finished by `tau` (sector times and all), or null. */
const lastTimedLapOf = (car, tau) => {
  const history = car?.history || [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const entry = history[index];
    if (entry.end > tau) continue;
    if (Array.isArray(entry.sectors) && entry.sectors.length && finite(entry.flying)) return entry;
    if (entry.end <= tau) return null;
  }
  return null;
};

/**
 * The three lights of the board for a car: the sectors of its flying lap passed so far (`live`), or for
 * hud.json quali.sectors.holdSec after the line the three of the lap it has just finished (`done`), each with its
 * tone - purple session best, green personal best, yellow slower - and its words. Null otherwise: the board stays quiet.
 */
export const lapLightsOf = ({ car, status, now, sessionBest = [], hud = HUD }) => {
  const holdSec = hud.quali.sectors.holdSec;
  const before = personalBestSectors(car, now);
  if (status && runStateOf(status) === "flying") {
    const done = status.sectors || [];
    return {
      mode: "live",
      cells: [0, 1, 2].map((index) => {
        const value = done[index];
        return finite(value) ? { value, ...sectorTone(value, sessionBest[index], before[index]) } : { value: null, tone: "", text: "" };
      }),
    };
  }
  const last = lastTimedLapOf(car, now);
  if (!last || now - last.end > holdSec) return null;
  // The lap just finished is in `before` already: a sector is green when it is the car's best (equal counts).
  return { mode: "done", cells: [0, 1, 2].map((index) => ({ value: last.sectors[index], ...sectorTone(last.sectors[index], sessionBest[index], before[index]) })) };
};

// ------------------------------------------------------------------ the live delta

/**
 * The delta of a flying lap against a reference lap `ref` (its three sector times): `elapsed` seconds into the lap,
 * `share` the distance share of the lap the car has reached (the pose's progress), `done` the sector times already
 * passed. Exact at each sector line (the sum of the passed sectors against the reference's); inside a sector the
 * reference sector is spread over `timeShareAt(distance)` - the circuit's own speed trace (trackGeometry
 * timeShareAtDistance) - between the sector's lines (`starts`, distance shares: circuit.sectors). Negative = faster.
 * Null without a reference, or before the first line without a share.
 */
export const liveDeltaOf = ({ elapsed, share = null, done = [], ref = null, starts = null, timeShareAt = (value) => value }) => {
  if (!Array.isArray(ref) || ref.length < 3 || !ref.every(finite) || !finite(elapsed)) return null;
  const passed = done.filter(finite).slice(0, 2);
  const k = passed.length;
  const split = sum(passed) - sum(ref.slice(0, k));
  const lines = Array.isArray(starts) && starts.length >= 3 ? starts.map((value) => value - Math.floor(value)) : [0, 1 / 3, 2 / 3];
  if (!finite(share)) return k ? round3(split) : null;
  const from = lines[k];
  const to = k < 2 ? lines[k + 1] : 1;
  const a = timeShareAt(from);
  const b = timeShareAt(to);
  const at = timeShareAt(clamp(share - Math.floor(share), from, to));
  const frac = b > a ? clamp((at - a) / (b - a), 0, 1) : 0;
  const inOwn = Math.max(0, elapsed - sum(passed));
  return round3(split + inOwn - ref[k] * frac);
};

/**
 * The flying lap of a car for the plate: the running clock, its lights, the delta to its own best and to the pole's
 * lap (null when it has none, or when it is the pole), and where the lap would put it if it held the delta (`projected`,
 * 1-based) among `bests` (every other car's best). `pole` is { id, best, sectors }.
 */
export const flyingLapOf = ({ car, status, now, share = null, circuit = null, timeShareAt, pole = null, bests = [], sessionBest = [], hud = HUD }) => {
  if (!car || !status || runStateOf(status) !== "flying" || !finite(status.elapsed)) return null;
  const starts = circuit?.sectors || null;
  const common = { elapsed: status.elapsed, share, done: status.sectors || [], starts, timeShareAt };
  const best = status.best === undefined ? car.best : status.best;
  const own = liveDeltaOf({ ...common, ref: referenceSectors(car, best, now) });
  const toPole = pole && pole.id !== car.id && finite(pole.best) ? liveDeltaOf({ ...common, ref: pole.sectors }) : null;
  let projectedTime = null;
  if (own !== null) projectedTime = best + own;
  else if (toPole !== null) projectedTime = pole.best + toPole;
  const projected = projectedTime === null ? null : 1 + bests.filter((entry) => entry.id !== car.id && finite(entry.best) && entry.best < projectedTime).length;
  const active = Math.min(2, common.done.length);
  const sectorClock = Math.max(0, status.elapsed - sum(common.done));
  const progress = finite(share) ? clamp(share, 0, 1) : null;
  return { elapsed: status.elapsed, lights: lapLightsOf({ car, status, now, sessionBest, hud }),
    own, pole: toPole, projected, projectedTime, active, sectorClock, progress };
};

/** Live attempts first, followed by recent finishes. Deltas compare only
 * completed sectors with the same splits on the actual P1 lap. No eventual
 * lap time, future sector or predicted traffic enters the monitor. */
export const timedAttemptsOf = ({ board, statuses, lights, now, leaderSectors }) => {
  const attempts = [];
  for (const row of board.rows) {
    const status = statuses[row.id];
    if (!status || row.knocked !== null) continue;
    const flying = row.state === "flying" && finite(status.elapsed);
    const last = flying ? null : lastTimedLapOf(status.car, now);
    if (!flying && (!last || now - last.end > QUALI.plate.resultHoldSec)) continue;
    const done = flying ? status.sectors || [] : last.sectors;
    const ref = leaderSectors?.slice(0, done.length);
    const delta = done.length && ref?.length === done.length && ref.every(finite)
      ? round3(sum(done) - sum(ref)) : null;
    attempts.push({ ...row, flying, time: flying ? status.elapsed : last.flying,
      cells: lights[row.id]?.cells, delta, passed: done.length, end: last?.end });
  }
  return attempts.sort((a, b) => Number(b.flying) - Number(a.flying) ||
    (a.flying ? b.passed - a.passed || b.time - a.time : b.end - a.end) || a.position - b.position);
};

// ------------------------------------------------------------------ the board

/**
 * The tower. `entries` are the cars still in the segment ({ id, index, best, status, user }) and `out` those knocked
 * out earlier ({ id, best, segmentName }). Rows by best lap (cars without a time after, in entry order), gap to P1, the
 * state of each car, and in a segment with a cut: `keep` (the places that go through), the zone of each row ("safe",
 * "drop", or "out" once the segment is over) and the cut time (the last place through). Knocked-out cars come last,
 * with the segment they fell in.
 */
export const qualiBoardOf = ({ entries = [], out = [], drop = 0, variant = "open", over = false }) => {
  const ranked = [...entries].sort((a, b) => {
    if (finite(a.best) && finite(b.best)) return a.best - b.best || a.index - b.index;
    if (finite(a.best)) return -1;
    if (finite(b.best)) return 1;
    return a.index - b.index;
  });
  const cut = hasCut(variant) && drop > 0 ? Math.max(0, ranked.length - drop) : null;
  const p1 = finite(ranked[0]?.best) ? ranked[0].best : null;
  const rows = ranked.map((entry, index) => {
    const position = index + 1;
    const zone = cut === null ? null : position > cut ? (over ? "out" : "drop") : "safe";
    return {
      id: entry.id,
      position,
      best: finite(entry.best) ? entry.best : null,
      gapSec: finite(entry.best) && p1 !== null && index > 0 ? round3(entry.best - p1) : null,
      state: runStateOf(entry.status),
      zone,
      user: Boolean(entry.user),
      knocked: null,
    };
  });
  const knocked = out.map((entry, index) => ({
    id: entry.id,
    position: rows.length + index + 1,
    best: finite(entry.best) ? entry.best : null,
    gapSec: null,
    state: "garage",
    zone: "out",
    user: Boolean(entry.user),
    knocked: entry.segmentName || "",
  }));
  const cutTime = cut !== null && cut > 0 && finite(ranked[cut - 1]?.best) ? ranked[cut - 1].best : null;
  return { rows: [...rows, ...knocked], keep: cut, cutTime, live: rows.length, danger: rows.filter((row) => row.zone === "drop").map((row) => row.id) };
};

/**
 * The rows the folded tower keeps (a Set of ids): the first hud.json quali.tower.foldTop, and with a cut the window
 * from foldAbove places above the line to the end of the drop zone; without one the first layout.blocks.tower.foldedRows;
 * always yours and the one you follow. Knocked-out cars only when they are yours.
 */
export const qualiFoldOf = (board, { focusId = null, hud = HUD } = {}) => {
  const cfg = hud.quali.tower;
  const keep = new Set();
  board.rows.forEach((row, index) => {
    const live = index < board.live;
    if (row.user || row.id === focusId) keep.add(row.id);
    if (!live) return;
    if (board.keep === null || board.keep === undefined) {
      if (index < hud.layout.blocks.tower.foldedRows) keep.add(row.id);
      return;
    }
    if (index < cfg.foldTop || index >= board.keep - cfg.foldAbove) keep.add(row.id);
  });
  return keep;
};

// ------------------------------------------------------------------ the clock

const mmss = (seconds) => {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/**
 * The session clock: "running" (the time left), "chequered" (the clock has run out and `onLap` cars are still on a
 * timed lap that counts), "over" (the segment is classified), or "single" (single-lap qualifying: `toGo` cars still to
 * run). `tension` in the last hud.json quali.clock.tensionSec of a segment with a cut (or a final): the drop zone.
 */
export const qualiClockOf = ({ segment = {}, now = 0, flag = false, over = false, onLap = 0, toGo = 0, variant = "open", hud = HUD }) => {
  const cfg = hud.quali.clock;
  if (over) return { mode: "over", text: t("Fin", "End"), remaining: 0, tension: false, onLap: 0 };
  if (variant === "single") return { mode: "single", text: String(toGo), remaining: null, tension: false, onLap };
  const remaining = Math.max(0, (segment.duration || 0) - now);
  if (flag || remaining <= 0) return { mode: "chequered", text: "0:00", remaining: 0, tension: false, onLap };
  const tension = cfg.tensionIn.includes(variant) && remaining <= cfg.tensionSec;
  return { mode: "running", text: mmss(remaining), remaining, tension, onLap };
};

/** The clock's line of words under the figures. */
export const qualiClockWords = (clock, { segmentName = "", keep = null, drop = 0, variant = "open" } = {}) => {
  if (clock.mode === "over") return hasCut(variant) && keep !== null ? t(`${segmentName} · pasan ${keep}, caen ${drop}`, `${segmentName} · ${keep} through, ${drop} out`) : t(`${segmentName} · bandera a cuadros`, `${segmentName} · chequered flag`);
  if (clock.mode === "single") return t(`${clock.text} por salir · una vuelta cada uno`, `${clock.text} to run · one lap each`);
  if (clock.mode === "chequered") return clock.onLap ? t(`Bandera · ${clock.onLap} en vuelta lanzada`, `Flag · ${clock.onLap} on a flying lap`) : t("Bandera a cuadros", "Chequered flag");
  if (hasCut(variant) && keep !== null) return clock.tension ? t(`Zona de eliminación · pasan ${keep}`, `Drop zone · top ${keep} go through`) : t(`Caen ${drop} · pasan ${keep}`, `${drop} drop out · top ${keep} go through`);
  if (variant === "final") return t("Por la pole", "For pole");
  if (variant === "practice") return t("Libres", "Practice");
  return t("Mejor vuelta", "Best lap");
};

// ------------------------------------------------------------------ banners

/**
 * The banner due at `now` from the session's log (`events`, engine/sessionSim state.events) of segment `segment`:
 * candidates are the kinds of hud.json quali.banners.kinds within holdSec session seconds -
 *   pole       a timed lap that puts its car first (lapComplete improved, position 1); "fastest" in practice
 *   improve    one of your cars improves (lapComplete improved), with its new place
 *   deleted    one of your cars has a lap deleted (lapDeleted)
 *   knockedOut the cars knocked out at the end of a segment (eliminated), yours named first
 * the highest priority wins, then the newest. Null when none.
 */
export const qualiBannerOf = ({ events = [], now = 0, segment = 0, userIds = [], variant = "open", hud = HUD }) => {
  const cfg = hud.quali.banners;
  if (!cfg.enabled) return null;
  const mine = new Set(userIds);
  const fresh = (event) => event.segment === segment && finite(event.t) && event.t <= now + 1e-9 && now - event.t <= cfg.holdSec;
  const found = [];
  const knocked = [];
  events.forEach((event, index) => {
    if (!fresh(event)) return;
    if (event.type === "lapComplete" && event.improved && !event.deleted) {
      if (event.position === 1) found.push({ kind: variant === "practice" ? "fastest" : "pole", carId: event.carId, time: event.time, position: 1, at: event.t, index });
      else if (mine.has(event.carId)) found.push({ kind: "improve", carId: event.carId, time: event.time, position: event.position, dropZone: Boolean(event.dropZone), at: event.t, index });
    } else if (event.type === "lapDeleted" && mine.has(event.carId)) found.push({ kind: "deleted", carId: event.carId, time: event.time, reason: event.reason, at: event.t, index });
    else if (event.type === "eliminated") knocked.push(event);
  });
  if (knocked.length) {
    const ids = knocked.map((event) => event.carId).sort((a, b) => Number(mine.has(b)) - Number(mine.has(a)));
    found.push({ kind: "knockedOut", carId: ids[0], carIds: ids, user: ids.some((id) => mine.has(id)), at: knocked[0].t, index: Infinity });
  }
  const allowed = found.filter((banner) => cfg.kinds.includes(banner.kind));
  if (!allowed.length) return null;
  allowed.sort((a, b) => (cfg.priority[b.kind] ?? 0) - (cfg.priority[a.kind] ?? 0) || b.at - a.at || b.index - a.index);
  const top = allowed[0];
  return { ...top, key: `${top.kind}-${top.carId}-${top.at}` };
};

// ------------------------------------------------------------------ tyres

/** The sets left of each compound, in the allocation's order: { compound, fresh, used, youngest } (laps on the least used). */
export const tyreSetsOf = (tyres = []) => {
  const order = [];
  const by = {};
  tyres.forEach((set) => {
    if (!by[set.compound]) {
      by[set.compound] = { compound: set.compound, fresh: 0, used: 0, youngest: null };
      order.push(set.compound);
    }
    const row = by[set.compound];
    if (set.laps === 0) row.fresh += 1;
    else {
      row.used += 1;
      row.youngest = row.youngest === null ? set.laps : Math.min(row.youngest, set.laps);
    }
  });
  return order.map((compound) => by[compound]);
};

/** A delta in seconds with its sign, "−0.123" / "+0.045". */
export const deltaText = (value) => (finite(value) ? `${value <= 0 ? "−" : "+"}${Math.abs(value).toFixed(3)}` : "—");
