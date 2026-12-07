/**
 * Our own figure atlas for the crowd (RF-3D-04, RNF-03: drawn at load, no image files): eight poses side by side,
 * each cell a card of FIGURE_CARD metres seen from the front. The channels are masks, not colours, so every
 * spectator can wear their own: R = shirt, G = skin, B = flag (where B is 1, R and G carry the flag's own u, v),
 * alpha = coverage; what is left (opaque, no mask) is trousers and hair. The shader (crowdMesh.js) colours them.
 *
 *   0 seated            1 seated, clapping       2 standing           3 standing, both arms up
 *   4 standing, waving  5 seated, flag up        6 standing, flag     7 seated, cap and arms crossed
 *
 * And a small texture of the flags of crowd.json (8 x 8 texels per flag, one under another).
 */

import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";

export const ATLAS_CELLS = 8;
export const CELL_PX = [64, 128];
/** Card size in metres (width, height): the cell's aspect. */
export const FIGURE_CARD = CROWD.figure.cardM;
export const POSE = { seated: 0, clap: 1, stand: 2, armsUp: 3, wave: 4, flagSeated: 5, flagStand: 6, seatedCap: 7 };

const SHIRT = "rgb(255,0,0)";
const SKIN = "rgb(0,255,0)";
const OTHER = "rgb(0,0,0)";

/** Draws one pose in a cell whose origin is the card's bottom centre; metres to pixels with `m`. */
const drawPose = (g, pose, m) => {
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
    blob(SKIN, 0, y, 0.095, 0.115);
    // Hair (or a cap) over the top of the head.
    g.fillStyle = cap ? SHIRT : OTHER;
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
  torso(SHIRT, hip - 0.04, shoulder, 0.44);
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
      arm(-1, [[-0.27, shoulder + 0.2], [-0.3, shoulder + 0.44]]);
      arm(1, [[0.27, shoulder + 0.2], [0.3, shoulder + 0.44]]);
      break;
    case POSE.seatedCap:
      limb(SHIRT, 0.1, [[-0.2, shoulder - 0.05], [-0.18, shoulder - 0.3], [0.14, shoulder - 0.26]]);
      limb(SHIRT, 0.1, [[0.2, shoulder - 0.05], [0.18, shoulder - 0.3], [-0.14, shoulder - 0.24]]);
      break;
    default:
      arm(-1, [[-0.25, shoulder - 0.3], [-0.24, seated ? shoulder - 0.48 : shoulder - 0.6]]);
      arm(1, [[0.25, shoulder - 0.3], [0.24, seated ? shoulder - 0.48 : shoulder - 0.6]]);
  }
  head(headY, pose === POSE.seatedCap);
  if (pose === POSE.flagSeated || pose === POSE.flagStand) {
    // The flag above the head, held at its two top corners: marked for the pixel pass (u, v in R and G).
    return { flag: [X(-0.34), Y(Math.min(FIGURE_CARD[1] - 0.03, shoulder + 0.62)), X(0.34), Y(headY + 0.1)] };
  }
  return null;
};

/** The atlas as a CanvasTexture (null where there is no 2D canvas, as in the tests). */
export const createFigureAtlas = () => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const [cw, ch] = CELL_PX;
  canvas.width = cw * ATLAS_CELLS;
  canvas.height = ch;
  const g = canvas.getContext && canvas.getContext("2d");
  if (!g) return null;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const m = ch / FIGURE_CARD[1];
  const flags = [];
  for (let cell = 0; cell < ATLAS_CELLS; cell += 1) {
    g.save();
    g.translate(cell * cw + cw / 2, ch);
    const out = drawPose(g, cell, m);
    g.restore();
    if (out && out.flag) flags.push([cell * cw + cw / 2 + out.flag[0], ch + out.flag[1], cell * cw + cw / 2 + out.flag[2], ch + out.flag[3]]);
  }
  // Flags: each pixel carries its u, v across the flag and B = 1, so the shader paints any country's.
  if (flags.length) {
    const image = g.getImageData(0, 0, canvas.width, canvas.height);
    flags.forEach(([x0, y0, x1, y1]) => {
      for (let y = Math.round(y0); y < Math.round(y1); y += 1) {
        for (let x = Math.round(x0); x < Math.round(x1); x += 1) {
          const k = (y * canvas.width + x) * 4;
          const u = (x - x0) / (x1 - x0);
          const v = 1 - (y - y0) / (y1 - y0);
          // A little sag: the free bottom corners hang lower.
          if (v < 0.08 * Math.sin(u * Math.PI)) continue;
          image.data[k] = Math.round(u * 255);
          image.data[k + 1] = Math.round(v * 255);
          image.data[k + 2] = 255;
          image.data[k + 3] = 255;
        }
      }
    });
    g.putImageData(image, 0, 0);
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
 * The flags of crowd.json as one texture, 8 x 8 texels per flag (its stripes, vertical or horizontal), stacked;
 * returns { texture, rows: { country: row } }.
 */
const flagCodesOf = (flags) => Object.keys(flags).filter((code) => code !== "$comment" && flags[code] && Array.isArray(flags[code].colours));

/** country -> row of createFlagTexture's texture. */
export const flagRowsOf = (flags) => Object.fromEntries(flagCodesOf(flags).map((code, row) => [code, row]));

export const createFlagTexture = (flags) => {
  const codes = flagCodesOf(flags);
  const rows = {};
  const size = 8;
  const data = new Uint8Array(size * size * Math.max(1, codes.length) * 4);
  const colour = new THREE.Color();
  codes.forEach((code, row) => {
    rows[code] = row;
    const { dir, colours } = flags[code];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const t = dir === "v" ? x / size : 1 - (y + 0.5) / size;
        colour.set(colours[Math.min(colours.length - 1, Math.floor(t * colours.length))]);
        const k = ((row * size + y) * size + x) * 4;
        data[k] = Math.round(colour.r * 255);
        data[k + 1] = Math.round(colour.g * 255);
        data[k + 2] = Math.round(colour.b * 255);
        data[k + 3] = 255;
      }
    }
  });
  const texture = new THREE.DataTexture(data, size, size * Math.max(1, codes.length), THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return { texture, rows, count: Math.max(1, codes.length) };
};
