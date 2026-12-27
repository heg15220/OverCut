/**
 * Path building for the logo drawings (RF-CAR-06). Every drawing of `shapes.js` and `symbols.js` lives in a 100 x 100
 * box and is a plain SVG path string, which both an SVG <path> and a canvas Path2D read.
 */
const round = (value) => Math.round(value * 100) / 100;

/** "x,y x,y ..." as a list of points. */
export const points = (text) => text.trim().split(/\s+/).map((pair) => pair.split(",").map(Number));

/** A closed polygon. */
export const poly = (list) => {
  const all = typeof list === "string" ? points(list) : list;
  return `M${all.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z`;
};

/** The points of the right half, top to bottom, closed with their reflection about x = 50. */
export const mirrored = (half) => {
  const right = points(half);
  const left = right.filter(([x]) => x !== 50).map(([x, y]) => [100 - x, y]).reverse();
  return poly([...right, ...left]);
};

/** The same small polygon on both sides (eyes, ears, nostrils). */
export const pair = (list) => poly(list) + poly(points(list).map(([x, y]) => [100 - x, y]));

export const circle = (cx, cy, r) => `M${round(cx - r)} ${cy}A${r} ${r} 0 1 1 ${round(cx + r)} ${cy}A${r} ${r} 0 1 1 ${round(cx - r)} ${cy}Z`;

export const polar = (cx, cy, r, degrees) => [cx + r * Math.cos((degrees * Math.PI) / 180), cy + r * Math.sin((degrees * Math.PI) / 180)];

/** Points turned about the centre of the box. */
export const turned = (list, degrees) => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return (typeof list === "string" ? points(list) : list).map(([x, y]) => [50 + (x - 50) * cos - (y - 50) * sin, 50 + (x - 50) * sin + (y - 50) * cos]);
};
