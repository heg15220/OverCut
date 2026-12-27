/**
 * The catalogue's patterns (data/own-team.json patterns), drawn as a mask in metres of the car (RF-CAR-06): red is the
 * second colour, green the accent, black the zone's own. Colours are the shader's, so a new one needs no repaint.
 *
 * A pattern belongs to one projection. "side" patterns are cut through the whole car like a stencil held against its
 * flank, "top" ones lie on what faces up; neither has a seam where the flank turns into the top. "both" are textures
 * (dots, facets) whose change along the car is the same in the two drawings.
 */
import CONFIG from "../../data/balance/own-livery.json";

export const PROJECTION = {
  solid: "side", split: "side", stripe: "top", twin: "top", chevron: "side", sweep: "side", blocks: "side", fade: "side", halftone: "both", facet: "both", ribbon: "side", retro: "side",
};

const SECOND = "#ff0000";
const ACCENT = "#00ff00";
const hash = (x, y) => {
  let h = Math.imul(x + 1013, 374761393) ^ Math.imul(y + 577, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const red = (share) => `rgb(${Math.round(255 * share)},0,0)`;

const poly = (g, points) => {
  g.beginPath();
  points.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};
const FAR = 12;

const leanOf = (angle) => Math.tan((angle * Math.PI) / 180);
const EVERYWHERE = [-1, 1];
/** Where each pattern happens, in metres ahead of `mid`: the edge between its two colours, or the stretch it draws. */
const HAPPENS = {
  split: () => ({ edge: 0 }),
  sweep: () => ({ edge: 0.3 }),
  blocks: () => ({ edge: 0 }),
  fade: () => ({ edge: 0 }),
  halftone: () => ({ edge: 0 }),
  facet: () => ({ edge: 0 }),
  retro: () => ({ edge: 0.1 }),
  // Leant, the band crosses the car's height within a few metres of the middle and is off it beyond.
  ribbon: (k, lean) => ({ from: -1 / (Math.abs(lean) + 0.01), to: 1 / (Math.abs(lean) + 0.01) }),
  chevron: (k) => ({ from: 0.35 - 0.2 * k * 6.6, to: 0.55 }),
};
/** `offset` 1 moves a pattern this share of the car's length. */
const TRAVEL = 0.45;

/**
 * The offsets [min, max], inside -1..1, at which `livery` (its pattern, scale and angle) still shows on the bodywork: past them
 * only a wing or the tip of the nose would carry it. Pure; `extent` is the measured car's, or a usual one without it.
 */
export const offsetRange = ({ pattern, scale = 1, angle = 0 }, extent = null) => {
  const happens = HAPPENS[pattern]?.(scale, leanOf(angle));
  if (!happens) return EVERYWHERE;
  const { body, flank, edgeM, shapeM, usual } = CONFIG.patternReach;
  const [s0, s1] = extent ? [extent.s0, extent.s1] : usual;
  const length = s1 - s0;
  const at = (share) => s0 + share * length;
  let [from, to] = [0, 0]; // where `mid` may be
  if (happens.edge !== undefined) [from, to] = [at(body[0]) + edgeM - happens.edge, at(body[1]) - edgeM - happens.edge];
  else {
    const show = Math.min(shapeM, happens.to - happens.from);
    [from, to] = [at(flank[0]) + show - happens.to, at(flank[1]) - show - happens.from];
  }
  const offset = (mid) => Math.min(1, Math.max(-1, ((mid - s0) / length - 0.5) / TRAVEL));
  return [offset(from), offset(to)];
};

/**
 * The frame of a pattern from the measured car and the player's sliders: `mid` where it turns, `k` its size, `lean` the
 * metres it moves forward for each metre up.
 */
export const patternFrame = (livery, extent) => {
  const length = extent.s1 - extent.s0;
  const [least, most] = offsetRange(livery, extent);
  const shift = Math.min(most, Math.max(least, livery.offset));
  return { s0: extent.s0, s1: extent.s1, length, mid: extent.s0 + length * (0.5 + shift * TRAVEL), k: livery.scale, lean: leanOf(livery.angle), shift };
};

/** Side view: x is s, y is up. Top view: x is s, y is the distance from the centreline. */
const DRAW = {
  solid: () => {},
  split: (g, f) => {
    const lean = f.lean + 0.45;
    const line = (off) => [[f.mid + off - lean * 0.5 - lean, -1], [f.mid + off - lean * 0.5 + lean * 2, 2]];
    const [a, b] = line(0);
    g.fillStyle = SECOND;
    poly(g, [a, b, [-FAR, 2], [-FAR, -1]]);
    const [c, d] = line(0.09 * f.k);
    g.fillStyle = ACCENT;
    poly(g, [a, b, d, c]);
  },
  stripe: (g, f) => {
    const at = Math.abs(f.shift) * 0.25;
    const w = 0.09 * f.k;
    g.fillStyle = ACCENT;
    g.fillRect(-FAR, at - w - 0.028, 2 * FAR, 2 * w + 0.056);
    g.fillStyle = SECOND;
    g.fillRect(-FAR, at - w, 2 * FAR, 2 * w);
  },
  twin: (g, f) => {
    const at = 0.085 + Math.abs(f.shift) * 0.25;
    const w = 0.032 * f.k;
    g.fillStyle = SECOND;
    g.fillRect(-FAR, at - w, 2 * FAR, 2 * w);
    g.fillStyle = ACCENT;
    g.fillRect(-FAR, at + w + 0.012, 2 * FAR, 0.014);
  },
  chevron: (g, f) => {
    const y = 0.42;
    const arm = 0.62;
    const w = 0.2 * f.k;
    [0, 1, 2, 3].forEach((k) => {
      const tip = f.mid + 0.55 - k * w * 1.75;
      const lean = f.lean;
      g.fillStyle = k === 0 ? ACCENT : SECOND;
      const width = k === 0 ? w * 0.4 : w;
      const front = k === 0 ? tip - w * 0.6 : tip - w * 0.35;
      poly(g, [[front, y], [front - arm + lean, y + 1], [front - arm - width + lean, y + 1], [front - width, y], [front - arm - width - lean, y - 1], [front - arm - lean, y - 1]]);
    });
  },
  sweep: (g, f) => {
    const { mid, length } = f;
    // A curve that leaves the floor near the front axle and climbs over the sidepod to the top of the car.
    const path = (d) => {
      const p = (s, y) => [mid + s * length * 0.5 + f.lean * (y - 0.45), y];
      g.moveTo(...p(0.98, -0.12 + d));
      g.bezierCurveTo(...p(0.42, 0.08 + d), ...p(0.12, 0.2 + d), ...p(-0.02, 0.52 + d));
      g.bezierCurveTo(...p(-0.1, 0.74 + d), ...p(-0.16, 1.0 + d), ...p(-0.2, 1.5 + d));
    };
    const fill = (d, colour) => {
      g.fillStyle = colour;
      g.beginPath();
      path(d);
      g.lineTo(-FAR, 1.6 + d);
      g.lineTo(-FAR, -1);
      g.closePath();
      g.fill();
    };
    const w = 0.07 * f.k;
    fill(w * 2.1, SECOND);
    fill(w * 1.45, "#000000");
    fill(w, ACCENT);
    fill(0, SECOND);
  },
  blocks: (g, f) => {
    const d = 0.17 * f.k;
    for (let c = Math.floor(f.s0 / d) - 2; c * d < f.s1 + 1; c += 1) {
      for (let r = -4; r * d < 1.6; r += 1) {
        const s = c * d + f.lean * (r * d - 0.4);
        const share = Math.min(1, Math.max(0, 0.5 - (s - f.mid) / (0.9 * f.k + 0.5)));
        const h = hash(c, r);
        if (h < share) {
          g.fillStyle = h < share * 0.16 && share < 0.98 ? ACCENT : SECOND;
          const a = f.lean * d;
          // A hair over the edge, so neighbours leave no line between them.
          poly(g, [[s - 0.002, r * d - 0.002], [s + d + 0.002, r * d - 0.002], [s + d + a + 0.002, r * d + d + 0.002], [s + a - 0.002, r * d + d + 0.002]]);
        }
      }
    }
  },
  fade: (g, f) => {
    const reach = 0.95 * f.k;
    // Perpendicular to the lean, so the slider turns the whole fade.
    const n = Math.hypot(1, f.lean);
    const dx = reach / n;
    const dy = (-f.lean * reach) / n;
    const gradient = g.createLinearGradient(f.mid - dx, 0.45 - dy, f.mid + dx, 0.45 + dy);
    for (let k = 0; k <= 8; k += 1) {
      const x = k / 8;
      gradient.addColorStop(x, red(1 - x * x * (3 - 2 * x)));
    }
    g.fillStyle = gradient;
    g.fillRect(-FAR, -1, 2 * FAR, 4);
  },
  halftone: (g, f, view) => {
    const d = 0.062 * f.k;
    const row = d * 0.866;
    g.fillStyle = SECOND;
    const lean = view === "top" ? 0 : f.lean;
    for (let r = -2; r * row < 1.5; r += 1) {
      for (let c = Math.floor((f.s0 - 1) / d); c * d < f.s1 + 1; c += 1) {
        const s = c * d + (r & 1 ? d / 2 : 0);
        const y = r * row;
        const share = Math.min(1, Math.max(0, 0.5 - (s - f.mid - lean * (y - 0.45)) / 2.6));
        const radius = d * 0.72 * Math.sqrt(share);
        if (radius > d * 0.1) {
          g.beginPath();
          g.arc(s, y, radius, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  },
  facet: (g, f, view) => {
    const d = 0.3 * f.k;
    const seed = view === "top" ? 40 : 0;
    const lean = view === "top" ? 0 : f.lean;
    const node = (c, r) => [(c + (hash(c, r + seed) - 0.5) * 0.7 + (r & 1 ? 0.5 : 0)) * d, (r + (hash(c + 91, r + seed) - 0.5) * 0.7) * d];
    for (let r = -3; r * d < 1.8; r += 1) {
      for (let c = Math.floor((f.s0 - 1) / d); c * d < f.s1 + 1; c += 1) {
        const off = r & 1 ? 1 : 0;
        [[[c, r], [c + 1, r], [c + off, r + 1]], [[c + 1, r], [c + off, r + 1], [c + off + 1, r + 1]]].forEach((corners, k) => {
          const points = corners.map(([x, y]) => node(x, y));
          const s = (points[0][0] + points[1][0] + points[2][0]) / 3;
          const y = (points[0][1] + points[1][1] + points[2][1]) / 3;
          const share = Math.min(1, Math.max(0, 0.5 - (s - f.mid - lean * (y - 0.45)) / 2.4));
          const h = hash(c * 2 + k + 7, r + seed + 13);
          if (h > share * 1.05) return;
          g.fillStyle = h > share * 0.9 && share < 0.9 ? ACCENT : red(0.55 + 0.45 * hash(c + k * 17, r + seed + 5));
          g.strokeStyle = g.fillStyle;
          g.lineWidth = 0.004;
          poly(g, points);
          g.stroke();
        });
      }
    }
  },
  ribbon: (g, f) => {
    const band = (phase, thick, colour) => {
      g.fillStyle = colour;
      const wave = (s) => 0.46 + f.lean * 0.4 * (s - f.mid) + 0.2 * Math.sin(((s - f.mid) / 2.2) * Math.PI + phase);
      const width = (s) => thick * f.k * (0.55 + 0.45 * Math.cos(((s - f.mid) / 1.9) * Math.PI + phase * 0.7));
      const points = [];
      for (let k = 0; k <= 120; k += 1) {
        const s = f.s0 - 0.3 + ((f.length + 0.6) * k) / 120;
        points.push([s, wave(s) + width(s)]);
      }
      for (let k = 120; k >= 0; k -= 1) {
        const s = f.s0 - 0.3 + ((f.length + 0.6) * k) / 120;
        points.push([s, wave(s) - width(s)]);
      }
      poly(g, points);
    };
    band(0, 0.125, SECOND);
    band(1.1, 0.05, ACCENT);
  },
  retro: (g, f) => {
    // Three pinstripes along the waist that kick up behind the driver.
    const w = 0.052 * f.k;
    const gap = w * 1.5;
    const rise = 0.62 + f.lean * 0.6;
    const bend = f.mid - 0.25;
    [[0, SECOND, 1.9], [1, ACCENT, 1], [2, SECOND, 1]].forEach(([k, colour, thick]) => {
      const y = 0.36 + (k ? w * 0.95 + (k - 1) * gap + gap * 0.62 : 0);
      g.strokeStyle = colour;
      g.lineWidth = w * thick;
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(FAR, y);
      g.lineTo(bend + y * 0.2, y);
      g.lineTo(bend - 0.75 - y * 0.2, y + rise);
      g.lineTo(-FAR, y + rise);
      g.stroke();
    });
  },
};

export const drawPattern = (g, livery, extent, view) => DRAW[livery.pattern](g, patternFrame(livery, extent), view);
