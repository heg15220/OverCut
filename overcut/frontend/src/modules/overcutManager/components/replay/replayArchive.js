/** RF-SIM-09/10, RF-3D-04. Record from engine time, independently of the TV
 * director, banner queue and rendering cadence. A late steward decision must
 * point back to the original action, never to the lap of the verdict. */
import { REPLAY, createReplayBuffer, recordReplay, replaySpan, stopOver } from "./replayBuffer";

const incidentTypes = new Set(["impact", "contact", "partLost", "failure", "dnf"]);
const supported = new Set([...incidentTypes, "pass", "mistake", "pit", "finished", "fastest", "flag"]);
const otherOf = (event) => event.otherId ?? event.other ?? null;
const involved = (clip, id) => clip.carId === id || (id != null && clip.otherId === id);
const caseId = (event) => event.caseId ?? JSON.stringify([event.carId, event.offence]);

export const createReplayArchive = (source, config = REPLAY) => {
  const ring = createReplayBuffer(config);
  const cars = new Map(source.current.cars.map((car) => [car.id, car]));
  const ids = [...cars.keys()];
  const sample = (id, t) => source.sample(cars.get(id), t);
  const clips = [];
  const pending = new Map();
  const links = new WeakMap();
  const usualTail = Math.max(config.postSec, config.incidentPostSec || 0);
  // A pit stop is kept until the car has left its box (replay.pit), waitSec at most.
  const tailOf = (event) => (event.type === "pit" && config.pit ? config.pit.waitSec : usualTail);
  const keep = Math.max(config.preSec, config.incidentPreSec || 0);
  const record = (tau, seek = false) => {
    if (seek) {
      // Do not sample a skipped interval from a worker which has already discarded it.
      ring.frames.length = 0;
      ring.lastTick = null;
    }
    const before = ring.lastTick;
    recordReplay(ring, tau, ids, sample);
    if (before === ring.lastTick) return;
    for (const clip of clips) {
      if (clip.sealed) continue;
      const last = clip.frames[clip.frames.length - 1]?.tau ?? -Infinity;
      if (seek || last < ring.frames[0].tau - 1 / ring.hz - 1e-6) {
        clip.sealed = true;
        continue;
      }
      for (let i = ring.frames.length - 1; i >= 0; i -= 1) {
        if (ring.frames[i].tau <= last) {
          clip.frames.push(...ring.frames.slice(i + 1));
          break;
        }
      }
      clip.sealed = tau >= clip.at + clip.tail || (clip.tail > usualTail && tau >= clip.at + usualTail && stopOver(clip, clip.carId, clip.at, config));
    }
  };

  const remember = (event, at) => {
    if (links.has(event)) return links.get(event);
    const key = caseId(event);
    if (event.type === "penalty" || event.type === "no-action") {
      const investigations = pending.get(key);
      const original = investigations?.shift();
      if (!investigations?.length) pending.delete(key);
      if (original) links.set(event, original);
      return original;
    }
    const other = otherOf(event);
    if (event.type === "investigation") {
      const pass = event.offence === "yellowPass";
      if (event.tia && !pass && event.offence !== "collision") return null;
      const match = clips.slice().reverse().find((clip) =>
        (pass ? clip.type === "pass" && clip.carId === event.carId : clip.type === "contact" || clip.type === "impact") &&
        involved(clip, event.carId) &&
        (other == null || involved(clip, other)) && Math.abs(clip.at - at) <= config.postSec);
      if (match && (event.offence === "collision" || other != null)) {
        if (!pending.has(key)) pending.set(key, []);
        pending.get(key).push(match);
        links.set(event, match);
        return match;
      }
      return null;
    }
    if (!supported.has(event.type) || !Number.isFinite(at)) return null;
    const moment = Number.isFinite(event.t) && event.t >= 0 ? event.t : at;
    const span = replaySpan(ring);
    if (!span || moment < span.from || moment > span.to + 1 / ring.hz) return null;
    const tail = tailOf(event);
    const frames = ring.frames.filter((frame) => frame.tau >= moment - keep - (tail > usualTail && Number.isFinite(event.stationary) ? event.stationary : 0) - 1 / ring.hz && frame.tau <= moment + tail + 1 / ring.hz);
    const clip = {
      type: event.type, carId: event.carId, otherId: other, lap: event.lap, at: moment, tail, frames,
      sealed: span.to >= moment + tail,
    };
    clips.push(clip);
    links.set(event, clip);
    // Share samples, not copies. Reserve space for clips awaiting a verdict.
    if (clips.length > config.archiveSize) {
      const pinned = new Set([...pending.values()].flat());
      const i = clips.findIndex((entry) => !pinned.has(entry));
      const [old] = clips.splice(i >= 0 && i < clips.length - 1 ? i : 0, 1);
      old.frames = [];
    }
    return clip;
  };

  const find = (event) => links.get(event) || null;
  const resolve = (id, at) => clips.slice().reverse().find((clip) =>
    incidentTypes.has(clip.type) && involved(clip, id) && Math.abs(clip.at - at) <= 1 / ring.hz);
  return { ring, record, remember, find, resolve };
};

export const hasAction = (clip) => {
  const span = clip && replaySpan(clip);
  return Boolean(span && span.from < clip.at && span.to >= clip.at);
};
