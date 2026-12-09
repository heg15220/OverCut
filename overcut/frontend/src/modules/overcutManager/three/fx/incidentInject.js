/**
 * Development only (INCIDENTS INC-5 §5; RF-3D-04 QA): synthetic §3 poses and events injected into the live view, to
 * see and measure the incident visuals in the running app before the engine side (INC-1..INC-3) sends them.
 *
 *   window.__ocInjectIncident({ kind, carId?, carIndex?, at?, side?, smoke? })  → { id, carId, at }
 *   window.__ocInjectIncident.clear()                                              drop every script
 *   window.__ocInjectIncident.list()                                               the scripts on
 *
 * kind: "spin" (the reference's spin: ≈ 200 °/s, tyre smoke, stops across the run-off, rejoins), "crash" (into the
 * wall: impact, lost front wing, debris, marshals with a double yellow, crashed), "multi" (the focus car and the two
 * behind it pile up: impacts car-to-car and with the wall, fragments, three cars stopped facing everywhere), "engine"
 * (smoke: "steam" | "oil" | "fire": loses power, limps, parks on the side, marshals; fire with the extinguisher),
 * "puncture" (deflated rear right, rim sparks, limps), "wing" (front wing tilted, then lost on the track),
 * "suspension" (front right broken: camber, the corner drags), "lockup" (the engine's lock-up for 1.5 s).
 *
 * Every pose is a function of the race clock since `at` (RNF-05): the same instant draws the same picture in a
 * replay or after a seek. Never in a production build (Race3D installs the hook only when NODE_ENV !== "production").
 */

import { poseAt } from "../../engine/trackGeometry";
import { lineAt, roadRoomAt } from "../../engine/trackData";

const DEG = Math.PI / 180;
const scripts = [];
let nextId = 1;

/** The scripts on now (tests and the hook). */
export const injectedScripts = () => scripts;
/** Drop every script. */
export const clearInjected = () => {
  scripts.length = 0;
};

/** Register a script; `base` = { progress, lateral, v } of the car when it starts (Race3D fills it on its first frame). */
export const injectIncident = (spec) => {
  const script = { id: nextId, kind: spec.kind || "spin", carId: spec.carId ?? null, carIndex: spec.carIndex ?? 0, at: Number.isFinite(spec.at) ? spec.at : null, side: spec.side === -1 ? -1 : 1, smoke: spec.smoke || "steam", base: null, others: [] };
  nextId += 1;
  scripts.push(script);
  return script;
};

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const SMOKE = { steam: 2, oil: 3, fire: 4 };

/**
 * The synthetic §3 state of a script's car `t` s after it started (pure): { along (m from the start), lateral (m,
 * off the racing line like the engine's), v (m/s), motion, yaw (rad from the road's tangent), surface, smoke, damage,
 * limp } plus `done` once the script is over (the engine's pose is drawn again). `edge` = the road's half width on
 * the script's side (m), `v0` the car's speed when it started, `k` the car's place in a pile-up (0, 1, 2).
 */
export const scriptStateAt = (script, t, { edge = 6, v0 = 45, l0 = 0, k = 0 } = {}) => {
  const side = script.side;
  const v = Math.min(Math.max(10, v0), 48);
  const out = { along: 0, lateral: l0, v: 0, motion: 0, yaw: 0, surface: 0, smoke: null, damage: null, limp: null, done: false };
  if (script.kind === "spin") {
    const a = 9;
    const tStop = v / a;
    const ts = Math.min(t, tStop);
    out.along = v * ts - 0.5 * a * ts * ts;
    const drift = (edge + 4 - l0 * side) * ease(ts / tStop);
    out.lateral = l0 + side * drift;
    // ≈ 200 °/s decaying (the reference: 180° in 0,8-1 s, ≈ 360° by the time it stops).
    const rate = 200 * DEG;
    const kd = 0.55;
    out.yaw = side * (rate / kd) * (1 - Math.exp(-kd * ts));
    out.v = Math.max(0, v - a * ts);
    out.motion = t < tStop ? 1 : t < tStop + 1.2 ? 3 : 2;
    out.surface = Math.abs(out.lateral) > edge ? 4 : 0;
    out.smoke = t < Math.min(2.2, tStop) ? { kind: 1, rate: 100 } : null;
    if (t >= tStop + 1.2) {
      // Rejoin: turn back to the road at 60 °/s, roll back to the edge at 25 km/h.
      const u = Math.min(1, (t - tStop - 1.2) / 3);
      const yaw0 = out.yaw;
      const target = Math.round(yaw0 / (2 * Math.PI)) * 2 * Math.PI;
      out.yaw = yaw0 + (target - yaw0) * ease(u);
      out.lateral = l0 + side * drift * (1 - ease(Math.max(0, (u - 0.3) / 0.7)));
      out.along += 7 * (t - tStop - 1.2);
      out.v = 7;
      out.surface = Math.abs(out.lateral) > edge ? 4 : 0;
      if (u >= 1) out.done = true;
    }
    return out;
  }
  if (script.kind === "crash" || script.kind === "multi") {
    // A pile-up: the cars behind stop short of the first and further in, each on its own patch (no two in one place).
    const stagger = { along: -k * 7, lateral: -k * 2.6 };
    const tHit = 0.7 + k * 0.25;
    const a = 10;
    const yawRate = (k === 0 ? 120 : 260 + 60 * k) * DEG;
    if (t < tHit) {
      out.along = v * t - 0.5 * a * t * t;
      out.lateral = l0 + side * (edge + 1.5 - l0 * side) * ease(t / tHit);
      out.yaw = side * 18 * DEG * ease(t / tHit);
      out.v = v - a * t;
      out.motion = 1;
      out.smoke = { kind: 1, rate: 100 };
    } else {
      const vHit = Math.max(0, v - a * tHit);
      const after = Math.min(t - tHit, 1.6);
      const along0 = v * tHit - 0.5 * a * tHit * tHit;
      out.along = along0 + vHit * 0.35 * after - 0.5 * 0.35 * vHit * (after * after) / 1.6 + stagger.along * ease(after / 1.6);
      out.lateral = l0 + side * (edge + 1.5 - l0 * side + (1.2 + stagger.lateral) * ease(after / 1.6));
      out.yaw = side * (18 * DEG + yawRate * (1 - Math.exp(-1.6 * after)) / 1.6);
      out.v = Math.max(0, vHit * 0.35 * (1 - after / 1.6));
      out.motion = after < 1.6 ? 1 : 4;
      out.smoke = after < 0.9 ? { kind: 1, rate: 80 } : k === 0 && script.kind === "crash" && t > tHit + 4 ? { kind: 2, rate: 40 } : null;
      out.damage = { frontWing: k === 2 ? 2 : 3, rearWing: 0, floor: 1, susp: k === 1 ? [0, 2, 0, 0] : [2, 0, 0, 0], puncture: k === 1 ? [false, false, false, true] : [false, false, false, false] };
    }
    out.surface = Math.abs(out.lateral) > edge ? 3 : 0;
    return out;
  }
  if (script.kind === "engine") {
    const kind = SMOKE[script.smoke] || 2;
    const tPark = 9;
    const vNow = v * Math.max(0.12, 1 - t / 4) * (t < tPark ? 1 : 0);
    const tt = Math.min(t, tPark);
    out.along = v * (tt - (tt * tt) / 8) * (tt < 4 ? 1 : 0) + (tt >= 4 ? v * 2 + v * 0.12 * (tt - 4) : 0);
    out.lateral = l0 + side * (edge + 2.5 - l0 * side) * ease((tt - 3) / 6);
    out.yaw = side * 10 * DEG * Math.sin(Math.PI * Math.max(0, Math.min(1, (tt - 3) / 6)));
    out.v = vNow;
    out.motion = t < tPark ? 5 : 6;
    out.limp = Math.max(0.1, 1 - t / 5);
    out.surface = Math.abs(out.lateral) > edge ? 2 : 0;
    const fade = t < tPark ? 100 : Math.max(0, 100 - (t - tPark) * (kind === 4 ? 4 : 12));
    out.smoke = fade > 0 ? { kind, rate: fade } : null;
    return out;
  }
  const limping = script.kind === "puncture" || script.kind === "suspension";
  out.along = (limping ? 0.55 : 1) * v * t;
  out.v = (limping ? 0.55 : 1) * v;
  out.motion = limping ? 5 : 0;
  out.lateral = l0;
  if (script.kind === "puncture") out.damage = { frontWing: 0, rearWing: 0, floor: 0, susp: [0, 0, 0, 0], puncture: [false, false, false, true] };
  if (script.kind === "suspension") out.damage = { frontWing: 0, rearWing: 0, floor: 0, susp: [0, 2, 0, 0], puncture: [false, false, false, false] };
  if (script.kind === "wing") out.damage = { frontWing: t < 1.5 ? 2 : 3, rearWing: 0, floor: 0, susp: [0, 0, 0, 0], puncture: [false, false, false, false] };
  if (script.kind === "lockup") {
    out.lockup = t < 1.5;
    out.done = t > 1.5;
  }
  if (t > 30) out.done = true;
  return out;
};

/**
 * The synthetic events of a script (pure): impacts, the lost wing, the debris and the marshals of a crash or a pile-up,
 * the marshals of an engine failure. `base` = the script's start ({ progress, lateral }), `length` the lap's metres.
 */
export const scriptEvents = (script, length, edge = 6) => {
  if (!script.base) return [];
  const t0 = script.at;
  const side = script.side;
  const s0 = script.base.progress;
  const share = (along) => (((s0 + along / length) % 1) + 1) % 1;
  const v = Math.min(Math.max(10, script.base.v || 45), 48);
  const events = [];
  if (script.kind === "crash" || script.kind === "multi") {
    const cars = [script.carId, ...script.others.map((o) => o.carId)];
    cars.forEach((carId, k) => {
      const tHit = 0.7 + k * 0.25;
      const along = v * tHit - 5 * tHit * tHit;
      const sk = side;
      events.push({ type: "impact", carId, other: k > 0 ? cars[k - 1] : undefined, kind: k === 0 ? "wall" : "car", speedKmh: Math.max(40, (v - 10 * tHit) * 3.6), s: share(along), lat: sk * (edge + 1.5), nx: 0, nz: 0, severity: k === 0 ? 0.85 : 0.65, t: t0 + tHit });
      if (k !== 2) events.push({ type: "partLost", carId, part: "frontWing", s: share(along), lat: sk * (edge + 1), vx: 0, vz: 0, t: t0 + tHit + 0.05 });
    });
    events.push({ type: "debris", id: `inj-${script.id}`, s: share(v * 0.75), lat: side * (edge - 2), pieces: script.kind === "multi" ? 26 : 12, part: "frontWing", until: t0 + 240, t: t0 + 1.0 });
    events.push({ type: "marshals", post: `inj-${script.id}`, s: share(v * 0.9), side, flag: "double", carId: script.carId, t: t0 + 1.2 });
    events.push({ type: "marshals", post: `inj-${script.id}-b`, s: share(-60), side, flag: "yellow", t: t0 + 1.0 });
  }
  if (script.kind === "engine") {
    events.push({ type: "failure", carId: script.carId, component: "engine", mode: "progressive", smoke: SMOKE[script.smoke] || 2, phase: "symptom", t: t0 });
    events.push({ type: "marshals", post: `inj-${script.id}`, s: share(v * 2.4), side, flag: "yellow", carId: script.carId, t: t0 + 8 });
  }
  if (script.kind === "wing") events.push({ type: "partLost", carId: script.carId, part: "frontWing", s: share(v * 1.5), lat: script.base.lateral || 0, vx: 0, vz: 0, t: t0 + 1.5 });
  if (script.kind === "spin") events.push({ type: "marshals", post: `inj-${script.id}`, s: share(40), side, flag: "yellow", t: t0 + 0.4 }, { type: "marshals", post: `inj-${script.id}`, s: share(40), side, flag: "none", t: t0 + 12 });
  return events;
};

/** Half width of the road on `side` at lap share `share` (engine/trackData roadRoomAt), 6 m without one. */
const edgeOf = (circuit, share, side) => {
  const room = roadRoomAt(circuit, share);
  if (!room) return 6;
  return side > 0 ? Math.abs(room.hi) : Math.abs(room.lo);
};

/**
 * Apply the scripts to this frame's items (Race3D, development only): starts each script on the first frame at or
 * after its `at` from the car's pose, replaces its car's pose with the synthetic one while it runs. Returns the
 * synthetic events to add to the frame's list.
 */
export const applyInjected = (items, tau, circuit) => {
  if (!scripts.length || !Number.isFinite(tau) || !circuit) return [];
  const events = [];
  scripts.forEach((script) => {
    if (script.at === null) script.at = tau;
    if (tau < script.at) return;
    const ordered = items.filter((item) => !item.pose.gone && !item.pose.inPit).sort((a, b) => (b.pose.progress ?? 0) - (a.pose.progress ?? 0));
    if (!script.base) {
      const item = script.carId !== null ? items.find((it) => it.car.id === script.carId) : ordered[Math.min(script.carIndex, ordered.length - 1)];
      if (!item) return;
      script.carId = item.car.id;
      // From the centreline (the line's offset plus the engine's lateral off it).
      const fromCentre = (item.pose.lateral ?? 0) + lineAt(circuit, item.pose.progress ?? 0, 0).line;
      script.base = { progress: item.pose.progress, lateral: fromCentre, v: Number.isFinite(item.pose.v) ? item.pose.v : 45 };
      if (script.kind === "multi") {
        const k = ordered.findIndex((it) => it.car.id === item.car.id);
        script.others = ordered.slice(k + 1, k + 3).map((it, j) => ({ carId: it.car.id, base: { progress: script.base.progress - (j + 1) * 9 / circuit.length, lateral: (j % 2 ? -1.2 : 1.2), v: script.base.v } }));
      }
    }
    const runs = [{ carId: script.carId, base: script.base, k: 0 }, ...script.others.map((o, j) => ({ ...o, k: j + 1 }))];
    const edge = edgeOf(circuit, script.base.progress, script.side);
    runs.forEach((run) => {
      const item = items.find((it) => it.car.id === run.carId);
      if (!item) return;
      const st = scriptStateAt(script, tau - script.at, { edge, v0: run.base.v, l0: run.base.lateral, k: run.k });
      if (st.done && script.kind !== "crash" && script.kind !== "multi" && script.kind !== "engine") return;
      const progress = run.base.progress + st.along / circuit.length;
      const d = ((progress % 1) + 1) % 1;
      const centre = poseAt(circuit, d);
      // The engine's lateral is off the racing line (raceClock liveCarAt, three/racingLine.js adds the line back).
      const lat = st.lateral - lineAt(circuit, d, 0).line;
      item.pose = {
        ...item.pose,
        x: centre.x - Math.sin(centre.heading) * lat,
        y: centre.y + Math.cos(centre.heading) * lat,
        heading: centre.heading,
        roadHeading: centre.heading,
        progress,
        lateral: lat,
        v: st.v,
        motion: st.motion,
        yaw: st.yaw,
        surface: st.surface,
        smoke: st.smoke,
        damage: st.damage,
        limp: st.limp,
        incident: st.lockup ? "lockup" : item.pose.incident,
        retired: st.motion === 4 || st.motion === 6,
        inPit: false,
        injected: script.id,
      };
    });
    events.push(...scriptEvents(script, circuit.length, edge));
  });
  return events;
};

/** Install window.__ocInjectIncident (development only; Race3D calls it once). */
export const installInjectHook = (target) => {
  if (!target || target.__ocInjectIncident) return;
  const hook = (spec = {}) => {
    const script = injectIncident(spec);
    return { id: script.id, kind: script.kind };
  };
  hook.clear = clearInjected;
  hook.list = () => scripts.map((s) => ({ id: s.id, kind: s.kind, carId: s.carId, at: s.at, base: s.base, others: s.others.map((o) => o.carId) }));
  target.__ocInjectIncident = hook;
};
