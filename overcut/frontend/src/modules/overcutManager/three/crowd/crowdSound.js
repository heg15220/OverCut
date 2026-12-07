/**
 * The crowd's own sound (RF-3D-04, RNF-07), synthesised (no recordings) and placed on the stands: one voice per
 * nearby stand (audio.json ambience.crowd.stands.voices, the nearest and biggest), each a murmur and a roar of
 * band-passed noise from the shared seeded buffer on its own panner at the stand, louder with its seats and its
 * excitement (three/crowd/crowdModel.js, published by the 3D view), quieter with the distance to the ear and under
 * the engines when cars pass close (`duck`); on top, one-shots on that stand: claps (short noise grains) as the
 * stand warms up, whistles and - from airHorn.fromYear, never before (SRS §6) - air horns on the big moments.
 * The single stereo crowd bed of ambience.js stays as the far crowd under them (bedShare when the stands sound).
 *
 * Grains come from a seeded stream (RF-SIM-15) and are counted per real second with a cap per frame, so a skip or
 * x16 never schedules a backlog; nothing is scheduled while the race is paused.
 */

import audioData from "../../data/balance/audio.json";

const CFG = audioData.ambience.crowd.stands;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

/** Distance gain of a stand: the inverse law from refDistanceM, nothing past maxDistanceM. */
export const standDistanceGain = (metres, cfg = CFG) => {
  if (metres >= cfg.maxDistanceM) return 0;
  const d = Math.max(cfg.refDistanceM, metres);
  return cfg.refDistanceM / (cfg.refDistanceM + cfg.rolloff * (d - cfg.refDistanceM));
};

/** How loud a stand of `seats` people is at `fill` (0-1) relative to the reference stand (seats^exponent). */
export const standSizeGain = (seats, fill, cfg = CFG) => Math.pow(Math.max(0, seats * fill) / cfg.refSeats, cfg.seatsExponent);

/**
 * The stands that get a voice: the `count` loudest at the ear (size x distance), as indices into `sources`
 * ({ x, y, z } world metres, y up; the ear is { x, y } on the ground in the simulation's plane = world x, z).
 */
export const pickStandVoices = (sources, ear, fill, count = CFG.voices, cfg = CFG) => {
  const scored = [];
  for (let i = 0; i < sources.length; i += 1) {
    const s = sources[i];
    const metres = Math.hypot(s.x - ear.x, s.z - ear.y, (s.y || 0) - (ear.z || 0));
    const loud = standSizeGain(s.seats, fill, cfg) * standDistanceGain(metres, cfg);
    if (loud > 0) scored.push([loud, i, metres]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, count).map(([loud, index, metres]) => ({ index, loud, metres }));
};

/**
 * Murmur and roar levels of one stand voice: `loud` (size x distance), the stand's excitement (0-1, base included),
 * the engines' duck (0-1 of the nearest car's loudness at the ear) and whether a local driver is racing.
 */
export const standVoiceLevels = ({ loud, excite, duck = 0, home = false, base = audioData.ambience.crowd.base }, cfg = CFG) => {
  const g = cfg.gain * loud * (home ? cfg.homeLouder : 1) * (1 - cfg.duck.depth * clamp(duck / cfg.duck.fullGain, 0, 1));
  const lift = clamp((excite - base) / Math.max(1e-6, 1 - base), 0, 1);
  return { murmur: g * cfg.murmur.level * (0.6 + 0.4 * clamp(excite, 0, 1)), cheer: g * cfg.cheer.level * lift };
};

/**
 * The one-shots of a frame for the voiced stands (seeded `random`): claps at a rate that grows with the excitement
 * past clap.from (and with the stand's size), whistles past whistle.from and air horns past airHorn.from (from
 * airHorn.fromYear only), plus a burst of horns and whistles where a level jumped by burst.rise since the last
 * frame. `dt` real seconds; at most maxShotsPerFrame. Returns [{ voice, kind, delay, gain, hz, duration }].
 */
export const crowdShots = (random, voices, { dt = 0, year = 2020, playing = true } = {}, cfg = CFG) => {
  const shots = [];
  const claps = [];
  if (!playing || !(dt > 0)) return shots;
  const span = Math.min(dt, 0.1);
  const horns = year >= cfg.airHorn.fromYear;
  const pick = (range) => range[0] + (range[1] - range[0]) * random();
  voices.forEach((voice, v) => {
    const e = voice.excite;
    const size = clamp(voice.loud * 4, 0.2, 2);
    const rate = (kind) => {
      const k = cfg[kind];
      return e <= k.from ? 0 : k.ratePerSec * ((e - k.from) / (1 - k.from)) * size;
    };
    const roll = (kind, expected) => {
      let n = 0;
      let left = expected * span;
      while (left > 0 && n < 8) {
        if (random() < Math.min(1, left)) shots.push(shotOf(kind, v, voice, random, pick, span, cfg));
        left -= 1;
        n += 1;
      }
    };
    // The rare sounds first (a burst, horns, whistles), so the cap per frame never drops them for claps.
    if (voice.jump >= cfg.burst.rise) {
      if (horns) shots.push(shotOf("airHorn", v, voice, random, pick, span, cfg));
      shots.push(shotOf("whistle", v, voice, random, pick, span, cfg));
    }
    if (horns) roll("airHorn", rate("airHorn"));
    roll("whistle", rate("whistle"));
    claps.push([v, voice, rate("clap")]);
  });
  claps.forEach(([v, voice, expected]) => {
    let n = 0;
    let left = expected * span;
    while (left > 0 && n < 8) {
      if (random() < Math.min(1, left)) shots.push(shotOf("clap", v, voice, random, pick, span, cfg));
      left -= 1;
      n += 1;
    }
  });
  return shots.slice(0, cfg.maxShotsPerFrame);
};

const shotOf = (kind, v, voice, random, pick, span, cfg) => {
  const k = cfg[kind];
  return {
    voice: v,
    kind,
    delay: random() * span,
    gain: k.gain * clamp(voice.loud * 3, 0.15, 1.5) * (0.6 + 0.4 * random()),
    hz: k.hz ? pick(k.hz) : 0,
    duration: Array.isArray(k.durationSec) ? pick(k.durationSec) : k.durationSec,
    offset: random(),
  };
};

/**
 * The Web Audio graph of the stand voices on `bus` (the ambience bus): `count` voices, each the shared noise loop
 * (its own offset) through a murmur band-pass and a roar band-pass (with a slow swell), on its own panner (no
 * built-in distance law: standDistanceGain sets the level). { update({ time, voices: [{ x, y, z, murmur, cheer }] }),
 * shot(shot, time), stop() }.
 */
export const createStandVoices = (ctx, bus, noise, count = CFG.voices, cfg = CFG) => {
  const duration = Number.isFinite(noise && noise.duration) && noise.duration > 0 ? noise.duration : 2;
  const biquad = (type, hz, q) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    return filter;
  };
  const set = (param, value, at, tau = cfg.smoothingSec) => {
    if (param && typeof param.setTargetAtTime === "function") param.setTargetAtTime(value, at, tau);
  };
  const voices = Array.from({ length: count }, (_, index) => {
    const panner = typeof ctx.createPanner === "function" ? ctx.createPanner() : null;
    if (panner) {
      panner.panningModel = "equalpower";
      panner.distanceModel = "linear";
      panner.rolloffFactor = 0;
      panner.refDistance = 1;
      panner.maxDistance = 1e5;
      panner.connect(bus);
    }
    const out = panner || bus;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const murmur = ctx.createGain();
    murmur.gain.value = 0;
    const cheer = ctx.createGain();
    cheer.gain.value = 0;
    src.connect(biquad("bandpass", cfg.murmur.bandHz, cfg.murmur.q)).connect(murmur).connect(out);
    src.connect(biquad("bandpass", cfg.cheer.bandHz, cfg.cheer.q)).connect(cheer).connect(out);
    src.start(0, ((index + 1) * 0.29) % duration);
    // The roar breathes: a slow LFO on the roar's gain, deeper the louder it is.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = cfg.cheer.roarHz * (1 + index * 0.13);
    const depth = ctx.createGain();
    depth.gain.value = 0;
    lfo.connect(depth).connect(cheer.gain);
    lfo.start();
    return { panner, out, src, murmur, cheer, lfo, depth };
  });

  const place = (voice, x, y, z, at) => {
    const p = voice.panner;
    if (!p) return;
    if (p.positionX) {
      set(p.positionX, x, at, 0.05);
      set(p.positionY, z, at, 0.05);
      set(p.positionZ, y, at, 0.05);
    } else if (p.setPosition) p.setPosition(x, z, y);
  };

  return {
    /** `voices[i]`: { x, y (the simulation's plane), z (height), murmur, cheer } or null (silent). */
    update({ time, voices: frameVoices = [] }) {
      voices.forEach((voice, i) => {
        const v = frameVoices[i];
        if (!v) {
          set(voice.murmur.gain, 0, time);
          set(voice.cheer.gain, 0, time);
          set(voice.depth.gain, 0, time);
          return;
        }
        place(voice, v.x, v.y, v.z || 0, time);
        set(voice.murmur.gain, v.murmur, time);
        set(voice.cheer.gain, v.cheer, time);
        set(voice.depth.gain, v.cheer * cfg.cheer.roarDepth, time);
      });
    },
    /** One one-shot (crowdShots) on its voice's panner at `time` + its delay. */
    shot(s, time) {
      const voice = voices[s.voice];
      if (!voice || !(s.gain > 0)) return false;
      const at = time + (s.delay || 0);
      const env = ctx.createGain();
      env.gain.value = 0;
      if (s.kind === "clap") {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const hp = biquad("highpass", cfg.clap.highpassHz, 0.7);
        src.connect(hp).connect(env).connect(voice.out);
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(s.gain, at + 0.0015);
        env.gain.exponentialRampToValueAtTime(0.0001, at + s.duration);
        src.start(at, ((s.offset || 0) * duration) % duration);
        src.stop(at + s.duration + 0.02);
        return true;
      }
      if (s.kind === "whistle") {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(s.hz * (1 - cfg.whistle.glide), at);
        osc.frequency.linearRampToValueAtTime(s.hz, at + s.duration * 0.3);
        osc.frequency.linearRampToValueAtTime(s.hz * (1 - cfg.whistle.glide * 0.6), at + s.duration);
        osc.connect(env).connect(voice.out);
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(s.gain, at + 0.03);
        env.gain.setValueAtTime(s.gain, at + s.duration * 0.8);
        env.gain.linearRampToValueAtTime(0, at + s.duration);
        osc.start(at);
        osc.stop(at + s.duration + 0.02);
        return true;
      }
      // Air horn: two detuned saws through a low-pass, a hard start and a short tail.
      const lp = biquad("lowpass", cfg.airHorn.lowpassHz, 0.8);
      [1, 1.012].forEach((ratio) => {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(s.hz * ratio, at);
        osc.connect(lp);
        osc.start(at);
        osc.stop(at + s.duration + 0.05);
      });
      lp.connect(env).connect(voice.out);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(s.gain, at + 0.02);
      env.gain.setValueAtTime(s.gain, at + s.duration * 0.85);
      env.gain.linearRampToValueAtTime(0, at + s.duration);
      return true;
    },
    stop() {
      voices.forEach((voice) => {
        [voice.src, voice.lfo].forEach((node) => {
          try {
            node.stop();
          } catch (error) {
            /* already stopped */
          }
        });
      });
    },
  };
};
