/**
 * The overalls of an own team as one sheet: front, back and both sleeves, in metres of a standing body (RF-CAR-06,
 * RF-3D-05, SRS §6). Patterns are drawn once in body space (x = the wearer's right, y up) for each side, so they meet
 * at the side seams; three/ownKit/suitMaterial.js projects the sheet on any figure.
 */
import { inkOn, KIT, suitOf } from "./kit";
import { drawBrandLogo } from "./logo";

const S = KIT.suit;
const P = S.patterns;
const C = S.columns;
const BIG = 3;

const poly = (g, points, color) => {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};
const band = (g, y0, y1, color) => poly(g, [[-BIG, y0], [BIG, y0], [BIG, y1], [-BIG, y1]], color);

const hoops = () => {
  const out = [];
  for (let y = P.hoopFromM; y + P.hoopM < P.hoopToM; y += P.hoopM + P.hoopGapM) out.push([y, y + P.hoopM]);
  return out;
};
/** The way down a hanging sleeve (0 shoulder, 1 wrist) at a height, so a hoop meets its own half across the armpit. */
export const sleeveAt = (height) => {
  const [shoulder, elbow, wrist] = S.sleeveM;
  const way = height > elbow ? (shoulder - height) / (shoulder - elbow) / 2 : 0.5 + (elbow - height) / (elbow - wrist) / 2;
  return Math.min(1, Math.max(0, way));
};

const BODY = {
  plain: () => {},
  shoulders(g, { trim, accent }) {
    // The yoke dips a little towards the middle, with a line of the accent under it.
    const shape = (drop) => [[-BIG, BIG], [BIG, BIG], [BIG, P.yokeM + P.yokeDropM - drop], [0.09, P.yokeM - drop], [-0.09, P.yokeM - drop], [-BIG, P.yokeM + P.yokeDropM - drop]];
    poly(g, shape(P.pipingM), accent);
    poly(g, shape(0), trim);
  },
  sash(g, { trim, accent }) {
    // From the right shoulder to the left hip, front and back.
    const w = P.sashWidthM;
    const strip = (half, color) => poly(g, [[0.2 + half, S.toM], [0.2 - half, S.toM], [-0.2 - half, S.fromM + 0.1], [-0.2 + half, S.fromM + 0.1]], color);
    strip(w / 2 + P.pipingM, accent);
    strip(w / 2, trim);
  },
  sides(g, { trim, accent }) {
    [-1, 1].forEach((side) => {
      const edge = (grow) => [
        [side * (P.sideFromM - grow), S.fromM - 1], [side * (P.sideFromM - grow), 0.95], [side * (P.sideFromM - P.sideWaistM - grow), 1.1],
        [side * (P.sideFromM + 0.02 - grow), S.toM], [side * BIG, S.toM], [side * BIG, S.fromM - 1],
      ];
      poly(g, edge(P.pipingM), accent);
      poly(g, edge(0), trim);
    });
  },
  halves(g, { trim }) {
    poly(g, [[0, -BIG], [BIG, -BIG], [BIG, BIG], [0, BIG]], trim);
  },
  hoops(g, { trim }) {
    hoops().forEach(([low, high]) => band(g, low, high, trim));
  },
};

/** A sleeve, `t` from the shoulder (0) to the wrist (1); `right` is the wearer's right arm. */
const sleeve = (style, { base, trim, accent }, right) => {
  const spans = [[0, 1, base]];
  if (style === "shoulders") spans.push([0, P.yokeSleeve + 0.03, accent], [0, P.yokeSleeve, trim]);
  if (style === "sides") spans.push([0, 1, trim]);
  if (style === "halves" && right) spans.push([0, 1, trim]);
  if (style === "sash" && right) spans.push([0, 0.12, trim]);
  if (style === "hoops") hoops().forEach(([low, high]) => spans.push([sleeveAt(high), sleeveAt(low), trim]));
  spans.push([P.cuff, 1, style === "sides" || (style === "halves" && right) ? base : trim]);
  return spans;
};

const shade = (g, alpha) => {
  g.fillStyle = `rgba(0,0,0,${alpha})`;
};

/** Paint the sheet on a `size` x `size` canvas. `short` and `name`: the team's, for its logo. */
export const paintSuit = (g, size, brand, year, { short = "", name = "" } = {}) => {
  const suit = suitOf(brand, year);
  const span = S.toM - S.fromM;
  const py = size / span;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = suit.base;
  g.fillRect(0, 0, size, size);
  [["front", -1], ["back", 1]].forEach(([which, facing]) => {
    const [u0, u1] = C[which];
    const px = ((u1 - u0) * size) / (2 * S.halfWidthM);
    const midX = ((u0 + u1) / 2) * size;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(u0 * size, 0, (u1 - u0) * size, size);
    g.clip();
    // Seen from the front the wearer's right is on the left; from behind it is on the right.
    g.setTransform(facing * px, 0, 0, -py, midX, S.toM * py);
    BODY[suit.style](g, suit);
    if (suit.era.collar && !suit.neutral) band(g, 1.475, S.toM, suit.trim);
    if (which === "front") {
      // The zip, and the belt line that every overall has.
      shade(g, S.seamShade);
      g.fillRect(-0.003, S.fromM, 0.006, span);
    }
    shade(g, S.seamShade);
    g.fillRect(-1, 1.0, 2, 0.004);
    g.fillRect(-1, 1.036, 2, 0.004);

    // Upright now: x to the viewer's right, y down, metres.
    g.setTransform(px, 0, 0, py, midX, S.toM * py);
    const place = suit.era[which === "front" ? "chest" : "back"];
    // Between side panels the logo keeps to the middle one.
    const logoM = which === "back" && suit.style === "sides" ? Math.min(place.sizeM, 2 * (P.sideFromM - 2 * P.pipingM)) : place.sizeM;
    // Where the pattern runs under the logo, the logo gets a patch of the base cloth, as it would be sewn.
    if (P.patched[which].includes(suit.style)) {
      const half = place.sizeM * 0.56;
      g.fillStyle = suit.base;
      g.beginPath();
      g.roundRect((place.xM || 0) - half, -place.yM - half, half * 2, half * 2, half * 0.25);
      g.fill();
    }
    drawBrandLogo(g, brand, { x: place.xM || 0, y: -place.yM, size: logoM, year, short, name, on: suit.base });
    const from = Math.min(S.sponsorFromM, place.yM - place.sizeM / 2 - S.sponsorPitchM * 0.8);
    suit.sponsors.forEach((sponsor, k) => {
      const y = -(from - k * S.sponsorPitchM);
      const w = Math.min(0.19, 0.03 + sponsor.name.length * S.sponsorHeightM * 0.62);
      const plate = brand.colors[sponsor.color] || sponsor.color;
      const ground = /^#/.test(plate) ? plate : suit.base;
      g.fillStyle = ground;
      g.fillRect(-w / 2, y - S.sponsorHeightM / 2, w, S.sponsorHeightM);
      g.fillStyle = inkOn(ground);
      // Text in canvas units of a hundredth: browsers round fonts under one pixel to nothing.
      g.save();
      g.translate(0, y);
      g.scale(0.001, 0.001);
      g.font = `800 ${Math.round(S.sponsorHeightM * 680)}px Archivo, Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(sponsor.name.toUpperCase(), 0, 1, w * 920);
      g.restore();
    });
    g.restore();
  });
  [["sleeveLeft", false], ["sleeveRight", true]].forEach(([which, right]) => {
    const [u0, u1] = C[which];
    // To the edge of its gutter, so a smaller mip never mixes in a neighbour.
    sleeve(suit.style, suit, right).forEach(([t0, t1, color]) => {
      g.fillStyle = color;
      g.fillRect((u0 - 0.004) * size, t0 * size, (u1 - u0 + 0.008) * size, (t1 - t0) * size);
    });
  });
};
