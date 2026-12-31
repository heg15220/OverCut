/**
 * Our own figure atlas for the crowd (RF-3D-04, RNF-03: drawn at load, no image files): eight poses side by side,
 * each cell a card of FIGURE_CARD metres seen from the front. The channels are masks, not colours, so every
 * spectator can wear their own: R = shirt, G = skin, B = hair,
 * alpha = coverage; what is left (opaque, no mask) is trousers. The shader (crowdMesh.js) colours them.
 *
 *   0 seated            1 seated, clapping       2 standing           3 standing, both arms up
 *   4 standing, waving  5 seated, flag up        6 standing, flag     7 seated, cap and arms crossed
 *
 * Flags use their own articulated mesh. Variants add caps, glasses and longer hair.
 */

import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";

export const ATLAS_CELLS = 8;
export const CELL_PX = [96, 192];
export const VARIANTS = 4;
/** Card size in metres (width, height): the cell's aspect. */
export const FIGURE_CARD = CROWD.figure.cardM;
export const POSE = { seated: 0, clap: 1, stand: 2, armsUp: 3, wave: 4, flagSeated: 5, flagStand: 6, seatedCap: 7 };

const SHIRT = "rgb(255,0,0)";
const SKIN = "rgb(0,255,0)";
const HAIR = "rgb(0,0,255)";
const OTHER = "rgb(0,0,0)";

/** Draws one pose in a cell whose origin is the card's bottom centre; metres to pixels with `m`. */
const drawPose = (g, pose, m, variation) => {
  const X = (x) => x * m;
  const Y = (y) => -y * m;
  const limb = (style, width, points) => {
    g.strokeStyle = style;
    g.lineWidth = width * m;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.stroke();
  };
  const blob = (style, x, y, rx, ry) => {
    g.fillStyle = style;
    g.beginPath();
    g.ellipse(X(x), Y(y), rx * m, ry * m, 0, 0, Math.PI * 2);
    g.fill();
  };
  const torso = (style, bottom, top, width) => {
    g.fillStyle = style;
    g.beginPath();
    g.moveTo(X(-width * 0.42), Y(bottom));
    g.lineTo(X(width * 0.42), Y(bottom));
    g.lineTo(X(width / 2), Y(top - 0.06));
    g.quadraticCurveTo(X(width / 2), Y(top), X(width / 2 - 0.06), Y(top));
    g.lineTo(X(-width / 2 + 0.06), Y(top));
    g.quadraticCurveTo(X(-width / 2), Y(top), X(-width / 2), Y(top - 0.06));
    g.closePath();
    g.fill();
  };
  const head = (y, cap = false) => {
    if (variation === 2) blob(HAIR, 0, y - 0.032, 0.117, 0.164);
    blob(SKIN, 0, y, 0.095, 0.115);
    if (variation === 3) limb(OTHER, 0.036, [[-0.074, y], [0.074, y]]);
    // Hair (or a cap) over the top of the head.
    g.fillStyle = cap ? SHIRT : HAIR;
    g.beginPath();
    g.ellipse(X(0), Y(y + 0.03), 0.1 * m, 0.09 * m, 0, Math.PI, Math.PI * 2);
    g.fill();
    if (cap) g.fillRect(X(-0.13), Y(y + 0.035), 0.26 * m, 0.03 * m);
  };
  const seated = pose === POSE.seated || pose === POSE.clap || pose === POSE.flagSeated || pose === POSE.seatedCap;
  const hip = seated ? 0.5 : 0.92;
  const shoulder = seated ? 1.02 : 1.44;
  const headY = shoulder + 0.2;
  // Legs: seated, the shins straight down and the knees towards us; standing, two straight legs.
  if (seated) {
    limb(OTHER, 0.15, [[-0.11, 0.04], [-0.12, 0.5]]);
    limb(OTHER, 0.15, [[0.11, 0.04], [0.12, 0.5]]);
    blob(OTHER, 0, 0.52, 0.22, 0.09);
  } else {
    limb(OTHER, 0.15, [[-0.1, 0.03], [-0.09, hip]]);
    limb(OTHER, 0.15, [[0.1, 0.03], [0.09, hip]]);
  }
  torso(SHIRT, hip - 0.04, shoulder, variation === 2 ? 0.38 : 0.43);
  limb(SKIN, 0.1, [[0, shoulder], [0, headY - 0.09]]);
  if (variation === 1) limb(OTHER, 0.03, [[-0.18, shoulder - 0.1], [0.18, shoulder - 0.14]]);
  for (const side of [-1, 1]) {
    limb(OTHER, 0.075, [[0.08 * side, 0.05], [0.17 * side, 0.05]]);
  }
  const sx = 0.2;
  const arm = (side, points) => {
    limb(SHIRT, 0.1, [[side * sx, shoulder - 0.04], ...points.slice(0, 1)]);
    limb(SKIN, 0.085, points);
  };
  switch (pose) {
    case POSE.clap:
      arm(-1, [[-0.2, shoulder - 0.3], [-0.03, shoulder - 0.12]]);
      arm(1, [[0.2, shoulder - 0.3], [0.03, shoulder - 0.12]]);
      break;
    case POSE.armsUp:
      arm(-1, [[-0.33, shoulder + 0.24], [-0.38, shoulder + 0.5]]);
      arm(1, [[0.33, shoulder + 0.24], [0.38, shoulder + 0.5]]);
      break;
    case POSE.wave:
      arm(-1, [[-0.25, shoulder - 0.28], [-0.22, shoulder - 0.52]]);
      arm(1, [[0.3, shoulder + 0.22], [0.36, shoulder + 0.48]]);
      break;
    case POSE.flagSeated:
    case POSE.flagStand:
      arm(-1, [[-0.23, shoulder - 0.26], [-0.18, shoulder - 0.43]]);
      arm(1, [[0.224, shoulder + 0.2], [0.192, shoulder + 0.493]]);
      break;
    case POSE.seatedCap:
      limb(SHIRT, 0.1, [[-0.2, shoulder - 0.05], [-0.18, shoulder - 0.3], [0.14, shoulder - 0.26]]);
      limb(SHIRT, 0.1, [[0.2, shoulder - 0.05], [0.18, shoulder - 0.3], [-0.14, shoulder - 0.24]]);
      break;
    default:
      arm(-1, [[-0.25, shoulder - 0.3], [-0.24, seated ? shoulder - 0.48 : shoulder - 0.6]]);
      arm(1, [[0.25, shoulder - 0.3], [0.24, seated ? shoulder - 0.48 : shoulder - 0.6]]);
  }
  head(headY, pose === POSE.seatedCap || variation === 1);
};

/** The atlas as a CanvasTexture (null where there is no 2D canvas, as in the tests). */
export const createFigureAtlas = () => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const [cw, ch] = CELL_PX;
  canvas.width = cw * ATLAS_CELLS;
  canvas.height = ch * VARIANTS;
  const g = canvas.getContext && canvas.getContext("2d");
  if (!g) return null;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const m = ch / FIGURE_CARD[1];
  for (let variation = 0; variation < VARIANTS; variation++) {
    for (let cell = 0; cell < ATLAS_CELLS; cell++) {
      g.save();
      g.translate(cell * cw + cw / 2, ch * (VARIANTS - variation));
      drawPose(g, cell, m, variation);
      g.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  return texture;
};

/**
 * The flags of crowd.json as one texture, 64 x 40 texels per flag, stacked;
 * returns { texture, rows: { country: row } }.
 */
const flagCodesOf = (flags) => Object.keys(flags).filter((code) => code !== "$comment" && flags[code] && Array.isArray(flags[code].colours));

/** country -> row of createFlagTexture's texture. */
export const flagRowsOf = (flags) => Object.fromEntries(flagCodesOf(flags).map((code, row) => [code, row]));

// Small original motifs in texture coordinates, with the hoist at the left.
// Tiny emblems resolve as colour fields at the grandstand's viewing distance.
const unionJack = (u, v) => {
  const x = Math.abs(u - 0.5);
  const y = Math.abs(v - 0.5);
  if (x < 0.056 || y < 0.094) return 1;
  if (x < 0.089 || y < 0.15) return 2;
  const diagonal = Math.abs(y - x);
  if (diagonal < 0.034) return 1;
  return diagonal < 0.091 ? 2 : 0;
};

const flagInk = (code, u, v, band) => {
  const x = (u - 0.5) * 1.6;
  const y = v - 0.5;
  const r = x * x + y * y;
  switch (code) {
    case "gb": return unionJack(u, v);
    case "jp": return r < 0.09 ? 1 : 0;
    case "br":
      if (r < 0.055) return Math.abs(y - 0.24 * x) < 0.025 ? 3 : 2;
      return Math.abs(x) + 1.56 * Math.abs(y) < 0.66 ? 1 : 0;
    case "au":
      if (u < 0.5 && v < 0.5) return unionJack(2 * u, 2 * v);
      return (x + 0.4) ** 2 + (y - 0.24) ** 2 < 0.008 ||
        (x - 0.38) ** 2 + (Math.abs(y) - 0.31) ** 2 < 0.003 ||
        (Math.abs(x - 0.38) - 0.22) ** 2 + y * y < 0.003 ? 2 : 0;
    case "us":
      if (u < 0.43 && v < 7 / 13) return Math.cos(u * 73) * Math.cos(v * 52) > 0.46 ? 1 : 2;
      return Math.floor(v * 13) % 2;
    case "bh":
    case "qa": return u < 0.28 + 0.104 * Math.abs(2 * ((v * (code === "qa" ? 9 : 5)) % 1) - 1) ? 0 : 1;
    case "ae": return u < 0.25 ? 3 : Math.floor(v * 3);
    case "ca":
      if (Math.abs(x) > 0.4) return 0;
      if (Math.abs(x) < 0.024 && y > 0 && y < 0.31) return 0;
      return Math.abs(x) + Math.abs(y) < 0.27 + 0.076 * Math.cos(8 * Math.atan2(y, x)) ? 0 : 1;
    case "kr":
      if (r < 0.066) return y < 0.071 * Math.sin(x * 13) ? 1 : 2;
      return Math.abs(Math.abs(x) + Math.abs(y) - 0.76) < 0.083 && Math.abs(Math.abs(x) - 0.45) < 0.12 ? 3 : 0;
    case "cn":
      if ((x + 0.51) ** 2 + (y + 0.23) ** 2 < 0.013) return 2;
      return (x + 0.27) ** 2 + (Math.abs(y + 0.24) - 0.14) ** 2 < 0.003 ? 2 : 0;
    case "sg":
    case "my":
    case "tr": {
      const turkey = code === "tr";
      const dx = x + (turkey ? 0.21 : 0.46);
      const dy = y + (turkey ? 0 : 0.24);
      const scale = turkey ? 0.267 : 0.17;
      const crescent = dx * dx + dy * dy < scale ** 2 && (dx - 0.066) ** 2 + dy * dy > (scale * 0.81) ** 2;
      const mark = (dx - scale * 1.14) ** 2 + dy * dy < (scale * 0.32) ** 2;
      if (code === "my") {
        if (u < 0.5 && v < 0.53) return crescent || mark ? 3 : 2;
        return Math.floor(v * 14) % 2;
      }
      return crescent || mark || (!turkey && v >= 0.5) ? 1 : 0;
    }
    // Three equal bands with something over them (their other inks come after the third).
    case "pt":
      if ((u - 0.4) ** 2 * 2.56 + y * y < 0.03) return (u - 0.4) ** 2 * 2.56 + y * y < 0.008 ? 4 : 3;
      return u < 0.4 ? 0 : 1;
    case "ar": return r < 0.0075 ? 3 : Math.floor(v * 3);
    case "in": return r < 0.02 && (r > 0.0145 || r < 0.0008 || Math.cos(12 * Math.atan2(y, x)) > 0.8) ? 3 : Math.floor(v * 3);
    case "co":
    case "ve": return v < 0.5 && code === "co" ? 0 : code === "co" ? (v < 0.75 ? 1 : 2) : Math.floor(v * 3);
    // Crosses: the Nordic ones towards the hoist, the Swiss one in the middle.
    case "fi":
    case "se":
    case "dk": {
      const arm = code === "dk" ? 0.07 : code === "se" ? 0.1 : 0.135;
      return Math.abs(y) < arm || Math.abs((u - 0.36) * 1.6) < arm ? 1 : 0;
    }
    case "ch": return (Math.abs(x) < 0.1 && Math.abs(y) < 0.31) || (Math.abs(y) < 0.1 && Math.abs(x) < 0.31) ? 1 : 0;
    case "nz": {
      if (u < 0.5 && v < 0.5) return unionJack(2 * u, 2 * v);
      const star = Math.min(...[[0.38, -0.3], [0.38, 0.29], [0.2, -0.05], [0.54, -0.1]].map(([sx, sy]) => (x - sx) ** 2 + (y - sy) ** 2));
      return star < 0.0022 ? 1 : star < 0.0042 ? 2 : 0;
    }
    case "za": {
      const wedge = 0.5 - Math.abs(y) - x - 0.8;
      if (wedge > 0.14) return 5;
      if (wedge > 0.07) return 4;
      const from = Math.abs(Math.abs(y) - Math.max(0, 0.5 - (x + 0.8) * 1));
      if (Math.abs(y) < 0.1 || from < 0.12) return 1;
      if (Math.abs(y) < 0.165 || from < 0.18) return 3;
      return y < 0 ? 0 : 2;
    }
    default: return band;
  }
};

export const createFlagTexture = (flags) => {
  const codes = flagCodesOf(flags);
  const rows = {};
  const width = 64;
  const height = 40;
  const data = new Uint8Array(width * height * Math.max(1, codes.length) * 4);
  const colour = new THREE.Color();
  codes.forEach((code, row) => {
    rows[code] = row;
    const { dir, colours } = flags[code];
    const inks = colours.map((hex) => new THREE.Color(hex).convertLinearToSRGB());
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const u = (x + 0.5) / width;
        const v = 1 - (y + 0.5) / height;
        const band = Math.floor((dir === "v" ? u : v) * inks.length);
        colour.copy(inks[flagInk(code, u, v, band)]);
        const k = ((row * height + y) * width + x) * 4;
        data[k] = Math.round(colour.r * 255);
        data[k + 1] = Math.round(colour.g * 255);
        data[k + 2] = Math.round(colour.b * 255);
        data[k + 3] = 255;
      }
    }
  });
  const texture = new THREE.DataTexture(data, width, height * Math.max(1, codes.length), THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, rows, count: Math.max(1, codes.length) };
};
