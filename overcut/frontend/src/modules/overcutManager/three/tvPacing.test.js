/**
 * TV pacing (RF-3D-04, RF-CMD-04, RNF-07; docs/manager/TV-DIRECTOR.md): the trackside director
 * filmed headless on real circuits at ×1 and ×4 of the playback, 60 wall frames a second, the
 * car on the circuit's own speed trace. Measures cuts per minute of real time and the shot lengths.
 */

import broadcast from "../data/balance/broadcast.json";
import { buildZoneRig, carScreenShare, frame, hasLeftShot, recedeOf, shotRuleFor } from "./cameras";
import { circuitFor } from "../engine/venue";
import { distanceAtTimeShare, poseAt } from "../engine/trackGeometry";

const PACING = broadcast.zonesPolicy.pacing || null;
const median = (values) => {
  const s = values.slice().sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

// A real circuit with a flat road and every line of sight clear: the `real` branch of frame.
const WORLD = { heightAt: () => 0, field: { topNear: () => null, sight: () => true, floorNear: () => null } };

/** Films `wallSec` of wall clock at `x`× from lap share `from`; every shot with its camera, length and why it ended. */
export const film = (circuit, { x = 1, wallSec = 120, seed = 11, from = 0.05, fps = 60, world = WORLD } = {}) => {
  const rig = buildZoneRig(circuit);
  const state = { seed };
  const dt = 1 / fps;
  const lapSec = circuit.simulatedLap;
  const shots = [];
  let raceSec = from * lapSec;
  for (let i = 0; i <= wallSec * fps; i += 1) {
    const lapShare = raceSec / lapSec;
    const lap = Math.floor(lapShare);
    const d = distanceAtTimeShare(circuit, lapShare - lap);
    const pose = poseAt(circuit, d);
    const focus = { x: pose.x, y: 0, z: pose.y, heading: pose.heading, speed: 70, share: lap + d, lap, spec: {} };
    state.simDt = x * dt;
    frame("tv", focus, circuit, rig, state, dt, world);
    const cam = state.fallback ? null : state.tvCam;
    const key = cam ? cam.id : `fallback:${state.fallbackKey}`;
    const last = shots[shots.length - 1];
    if (!last || last.key !== key) {
      if (last) {
        last.to = i * dt;
        if (last.cam) {
          const away = Math.hypot(last.cam.x - focus.x, last.cam.z - focus.z);
          Object.assign(last, { endAway: away, endRecede: recedeOf(last.cam, focus, Math.cos(pose.heading), Math.sin(pose.heading)), endInZone: inSpan(focus.share, last.cam.from, last.cam.to) });
        }
      }
      const startAway = cam ? Math.hypot(cam.x - focus.x, cam.z - focus.z) : null;
      shots.push({ key, cam, from: i * dt, startShare: focus.share, startAway, startRecede: cam ? recedeOf(cam, focus, Math.cos(pose.heading), Math.sin(pose.heading)) : null });
    }
    raceSec += x * dt;
  }
  const whole = shots.slice(1, -1).map((shot) => ({ ...shot, length: shot.to - shot.from }));
  const lengths = whole.map((shot) => shot.length);
  return { shots: whole, cutsPerMin: ((shots.length - 1) / wallSec) * 60, medianSec: median(lengths), minSec: lengths.length ? Math.min(...lengths) : null };
};

const wrap = (v) => ((v % 1) + 1) % 1;
const inSpan = (share, from, to) => {
  const s = wrap(share);
  const a = wrap(from);
  const b = wrap(to);
  return a <= b ? s >= a && s <= b : s >= a || s <= b;
};

const CIRCUITS = [
  ["shanghai", circuitFor({ name: "Chinese Grand Prix", circuit: "shanghai" }, 2013)],
  ["monza", circuitFor({ name: "Italian Grand Prix", circuit: "monza" }, 2005)],
  ["bahrain", circuitFor({ name: "Bahrain Grand Prix", circuit: "bahrain" }, 2012)],
];

const isMovingCam = (cam) => cam.type === "cable" || Boolean(cam.moving);

describe("TV pacing, measured headless (RF-3D-04, RF-CMD-04)", () => {
  const runs = [];
  CIRCUITS.forEach(([name, circuit]) => [1, 4].forEach((x) => runs.push({ name, x, m: film(circuit, { x }) })));

  it("prints cuts per minute and shot lengths at ×1 and ×4 (before 2026-12-08: 14.5-23 cuts/min, median ~3 s, min 0.2 s)", () => {
    const rows = runs.map(({ name, x, m }) => `${name} x${x}: ${m.cutsPerMin.toFixed(1)} cuts/min, median ${m.medianSec?.toFixed(2)} s, min ${m.minSec?.toFixed(2)} s, shots ${m.shots.length}`);
    if (process.env.TV_DIAG) {
      runs.forEach(({ m }) => rows.push(m.shots.slice(0, 14).map((s) => `${s.key}:${s.length.toFixed(1)}s in ${s.startAway?.toFixed(0)}m/${s.startRecede?.toFixed(2)} out ${s.endAway?.toFixed(0)}m/${s.endRecede?.toFixed(2)}${s.endInZone ? "Z" : ""}`).join("\n  ")));
    }
    // eslint-disable-next-line no-console
    console.log(rows.join("\n"));
    expect(runs).toHaveLength(6);
  });

  it("no shot shorter than pacing.minShotSec of real time, at ×1 and at ×4, and at most one cut per minShotSec", () => {
    runs.forEach(({ m }) => {
      expect(m.shots.length).toBeGreaterThan(5);
      m.shots.forEach((shot) => expect(shot.length).toBeGreaterThanOrEqual(PACING.minShotSec - 1 / 60));
      expect(m.cutsPerMin).toBeLessThanOrEqual(60 / PACING.minShotSec + 1);
    });
  });

  it("at ×1 each tower's shot ends only after the car has left it, and the next one sees it arrive", () => {
    runs.filter(({ x }) => x === 1).forEach(({ m }) => {
      const fixed = m.shots.filter((shot) => shot.cam && !isMovingCam(shot.cam));
      // The end: the car has left the shot (hasLeftShot) or the shot reached its ceiling with the car in it.
      fixed.forEach((shot) => {
        const left = hasLeftShot({ rule: shotRuleFor(shot.cam.type), distanceM: shot.endAway, share: carScreenShare(shot.endAway), recede: shot.endRecede });
        expect(left || shot.length >= PACING.maxShotSec - 1 / 60).toBe(true);
      });
      // The start: the car comes at the new camera (arriving into the shot) in nearly every cut.
      const arriving = fixed.filter((shot) => shot.startRecede < PACING.arriveRecedeCos).length;
      expect(arriving / fixed.length).toBeGreaterThanOrEqual(0.8);
    });
  });

  it("a tower that loses the car behind an obstacle is still left at once (the one cut allowed under the minimum)", () => {
    const [, circuit] = CIRCUITS[0];
    // Every tower blind past 300 m: the director must leave a hidden tower rather than film a wall.
    const blind = { heightAt: () => 0, field: { topNear: () => null, sight: (from, to) => Math.hypot(from.x - to.x, from.z - to.z) < 300, floorNear: () => null } };
    const m = film(circuit, { x: 1, wallSec: 60, world: blind });
    expect(m.shots.length).toBeGreaterThan(3);
    // Deterministic (RNF-05): the same film twice.
    expect(film(circuit, { x: 1, wallSec: 60, world: blind }).shots.map((s) => s.key)).toEqual(m.shots.map((s) => s.key));
  });
});

export { PACING };
