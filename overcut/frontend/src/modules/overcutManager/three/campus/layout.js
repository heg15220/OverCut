/**
 * The site plan of the headquarters (RF-HQ-01..03): where each building stands and what every level adds to it. Metres,
 * +z towards the entrance. Pure data, no three.js: campus.test.js checks that nothing overlaps and that every level of every
 * building of hq.json brings something you can see.
 *
 * module: { shape, x, z, w, d, h, y, wall, roof, ... }, relative to the middle of the plot. A module is one level: the one
 * under way is drawn as a building site (buildings.js).
 */

const box = (x, z, w, d, h, wall, extra = {}) => ({ shape: "box", x, z, w, d, h, y: 0, wall, ...extra });
const drum = (x, z, r, h, wall, extra = {}) => ({ shape: "drum", x, z, w: r * 2, d: r * 2, r, h, y: 0, wall, ...extra });

export const PLOTS = {
  factory: {
    x: 0, z: -30, w: 84, d: 56,
    levels: [
      [box(-10, 2, 40, 32, 9, "hall", { roof: "saw", docks: 3, sign: true })],
      [box(24, 2, 26, 32, 9, "hall", { roof: "lights", docks: 2 })],
      [box(3, 22, 70, 9, 9, "glass", { roof: "deck", entrance: true, sign: true })],
      [box(3, -20, 72, 12, 12, "hall", { roof: "plant" })],
      [box(-6, 10, 44, 13, 5, "glass", { y: 9, roof: "solar" })],
    ],
  },
  designCentre: {
    x: -44, z: 36, w: 44, d: 34,
    levels: [
      [box(-2, 4, 26, 13, 8, "office", { roof: "deck", entrance: true, sign: true })],
      [box(-15, -7, 12, 20, 8, "office", { roof: "plant" })],
      [box(-2, 4, 26, 13, 4, "glass", { y: 8, roof: "garden" })],
      [box(15, -5, 11, 22, 12, "glass", { roof: "solar" })],
      [drum(3, -7, 7, 14, "glass", { roof: "dome" })],
    ],
  },
  windTunnel: {
    x: -82, z: -46, w: 56, d: 34,
    levels: [
      [box(0, 9, 34, 12, 8, "hall", { roof: "flat", sign: true, docks: 1 })],
      [{ shape: "duct", x: 0, z: -6, w: 46, d: 15, h: 7, r: 2.7, y: 0, wall: "steel" }],
      [box(-20, 9, 9, 13, 11, "hall", { roof: "plant" })],
      [box(21, 9, 10, 13, 9, "glass", { roof: "solar" })],
      [drum(23, -6, 4.6, 12, "steel", { roof: "fan" }), drum(-23, -6, 4.6, 12, "steel", { roof: "fan" })],
    ],
  },
  cfd: {
    x: -92, z: -8, w: 24, d: 20,
    levels: [
      [box(-3, 2, 14, 12, 6, "louvre", { roof: "flat" })],
      [{ shape: "chillers", x: 8, z: 2, w: 5, d: 13, h: 3, y: 0, n: 4 }],
      [box(-3, -6.5, 14, 5, 6, "louvre", { roof: "chill" })],
      [box(-3, 2, 14, 12, 4, "glass", { y: 6, roof: "chill" })],
      [{ shape: "tanks", x: 8, z: -7, w: 5, d: 4, h: 6, y: 0, n: 2 }],
    ],
  },
  simulator: {
    x: -92, z: 30, w: 26, d: 24,
    levels: [
      [box(-4, 0, 14, 13, 6, "panel", { roof: "flat", entrance: true })],
      [drum(7, -3, 5.5, 9, "panel", { roof: "dome" })],
      [box(-4, 9, 14, 5, 5, "glass", { roof: "deck", entrance: true })],
      [drum(-6, -8.5, 3.2, 10, "panel", { roof: "dome" })],
      [box(7, 7, 8, 8, 9, "glass", { roof: "solar" })],
    ],
  },
  weatherCentre: {
    x: 113, z: -42, w: 18, d: 22,
    levels: [
      [box(0, 5, 10, 8, 4, "office", { roof: "mast" })],
      [drum(0, -4, 2.6, 15, "panel", { roof: "flat" })],
      [{ shape: "radome", x: 0, z: -4, w: 9, d: 9, r: 4.5, h: 9, y: 14.5 }],
      [{ shape: "dishes", x: -6, z: -8, w: 5, d: 5, h: 3, y: 0, n: 2 }],
      [box(0, 5, 10, 8, 4, "glass", { y: 4, roof: "solar" })],
    ],
  },
  hospitality: {
    x: 14, z: 38, w: 40, d: 28,
    levels: [
      [box(-6, -4, 20, 12, 5, "glass", { roof: "deck", entrance: true, sign: true })],
      [{ shape: "terrace", x: -6, z: 8, w: 22, d: 9, h: 3, y: 0 }],
      [box(11, -3, 13, 14, 5, "glass", { roof: "garden" })],
      [box(-6, -5, 20, 9, 4, "glass", { y: 5, roof: "solar" })],
      [drum(12, 9, 4.5, 6, "glass", { roof: "dome" }), { shape: "fountain", x: -17, z: 9, w: 6, d: 6, r: 3, h: 1, y: 0 }],
    ],
  },
  pitCrewCentre: {
    x: 66, z: 23, w: 44, d: 17,
    levels: [
      [{ shape: "pitbox", x: -9, z: 4, w: 22, d: 7, h: 1, y: 0 }],
      [box(-9, -4, 22, 7, 5, "panel", { roof: "flat", garages: 3 })],
      [box(10, -3, 13, 9, 6, "office", { roof: "deck", entrance: true })],
      [{ shape: "pitbox", x: 12, z: 5.5, w: 18, d: 5, h: 1, y: 0 }],
      [box(-9, -4, 22, 7, 4, "glass", { y: 5, roof: "solar" })],
    ],
  },
  reliabilityLab: {
    x: 72, z: -14, w: 32, d: 20,
    levels: [
      [box(-5, 1, 17, 13, 7, "hall", { roof: "plant", docks: 1 })],
      [{ shape: "stacks", x: -5, z: -8, w: 14, d: 2, h: 11, y: 0, n: 3 }],
      [box(9, 1, 10, 13, 7, "hall", { roof: "lights" })],
      [{ shape: "tanks", x: 9, z: -8, w: 9, d: 3, h: 5, y: 0, n: 3 }],
      [box(-10, 1, 7, 9, 6, "steel", { y: 7, roof: "plant" })],
    ],
  },
  compositeShop: {
    x: 72, z: -46, w: 34, d: 24,
    levels: [
      [box(-4, 2, 20, 14, 7, "panel", { roof: "lights", docks: 1 })],
      [{ shape: "autoclaves", x: -4, z: -8.5, w: 18, d: 4.5, h: 4, y: 0, n: 2 }],
      [box(11, 2, 10, 14, 7, "panel", { roof: "plant" })],
      [{ shape: "tanks", x: 11, z: -8.5, w: 8, d: 4, h: 9, y: 0, n: 2 }],
      [box(-4, 5, 20, 8, 4, "glass", { y: 7, roof: "solar" })],
    ],
  },
  staffCampus: {
    x: 72, z: 53, w: 40, d: 30,
    levels: [
      [box(-9, -8, 20, 8, 8, "homes", { roof: "garden" })],
      [{ shape: "court", x: 11, z: 6, w: 15, d: 13, h: 1, y: 0 }],
      [box(-14, 5, 8, 16, 8, "homes", { roof: "deck" })],
      [box(11, -9, 16, 8, 5, "glass", { roof: "solar", entrance: true })],
      [box(-9, -8, 20, 8, 4, "homes", { y: 8, roof: "solar" }), { shape: "pool", x: -2, z: 6, w: 8, d: 10, h: 1, y: 0 }],
    ],
  },
};

/** Roads: [x1, z1, x2, z2, width]. */
export const ROADS = [
  [-122, 8, 122, 8, 8],
  [-14, 8, -14, 80, 8],
  [-118, -70, -118, 74, 6],
  [100, -70, 100, 74, 6],
  [-118, -68, 100, -68, 6],
  [-190, 84, 190, 84, 11],
];
/** Car parks: [x, z, width, depth, bays]. */
export const PARKS = [[-46, 63, 48, 13, 16], [20, 63, 44, 13, 14], [-66, -4, 16, 12, 5]];

/** The look of a season's buildings: brick sheds, clad halls, glass and white panels. */
export const styleFor = (year) => (year < 1985 ? "brick" : year < 2004 ? "clad" : "modern");

/** Modules a building shows: { built, next } - the level under way, if there is one. */
export const modulesOf = (id, level, building = false) => {
  const { levels } = PLOTS[id];
  return { built: levels.slice(0, level).flat(), next: building ? levels[Math.min(level, levels.length - 1)] : [] };
};

/** The highest point of what stands, for the label. */
export const topOf = (id, level, building = false) => {
  const { built, next } = modulesOf(id, level, building);
  return Math.max(3, ...[...built, ...next].map((entry) => entry.y + entry.h));
};
