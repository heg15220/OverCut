/**
 * The outlines and painted fields of the logo editor (RF-CAR-06, data/own-team.json logo.shapes and logo.fields).
 * Original OverCut drawings in a 100 x 100 box: straight cuts, heavy corners, no real team's badge.
 */
import { circle, mirrored, polar, poly } from "./geometry";

/** `d` is the outline; the symbol sits centred on `cy`, inside a square of side 2r. */
export const SHAPES = {
  none: { d: "", cy: 50, r: 47 },
  shield: { d: "M50 3L91 11V48C91 72 74 88 50 98C26 88 9 72 9 48V11Z", cy: 47, r: 30 },
  circle: { d: circle(50, 50, 47), cy: 50, r: 30 },
  hexagon: { d: mirrored("50,2 92,26 92,74 50,98"), cy: 50, r: 31 },
  diamond: { d: mirrored("50,1 99,50 50,99"), cy: 50, r: 25 },
  crest: { d: mirrored("50,3 80,3 96,17 88,34 88,63 50,98"), cy: 45, r: 30 },
  badge: { d: "M27 14H73A25 36 0 0 1 98 50A25 36 0 0 1 73 86H27A25 36 0 0 1 2 50A25 36 0 0 1 27 14Z", cy: 50, r: 28 },
  wing: { d: mirrored("50,8 64,15 99,9 95,29 89,29 87,47 81,47 79,65 73,65 50,96"), cy: 43, r: 26 },
  square: { d: "M12 5H95V80L80 95H5V20L20 5Z", cy: 50, r: 33 },
  pentagon: { d: mirrored("50,2 98,39 80,96 50,96"), cy: 54, r: 30 },
};

const rays = () => {
  let d = "";
  for (let k = 0; k < 12; k += 1) d += poly([[50, 50], polar(50, 50, 90, k * 30 - 7.5), polar(50, 50, 90, k * 30 + 7.5)]);
  return d;
};

// Two chequered rows across the foot of the badge, where they leave the symbol clear.
const chequers = () => {
  let d = "";
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 8; col += 1) if ((row + col) % 2) d += poly([[col * 12.5, 68 + row * 11], [col * 12.5 + 12.5, 68 + row * 11], [col * 12.5 + 12.5, 79 + row * 11], [col * 12.5, 79 + row * 11]]);
  return d;
};

const band = (x, width) => poly([[x, 0], [x + width, 0], [x + width, 100], [x, 100]]);

/** What the second colour covers, over a shape filled with the first one and clipped to it. */
export const FIELDS = {
  solid: "",
  halves: band(50, 50),
  quarters: poly("50,0 100,0 100,50 50,50") + poly("0,50 50,50 50,100 0,100"),
  diagonal: poly("100,0 100,100 0,100"),
  stripes: band(9, 12) + band(33, 10) + band(57, 10) + band(79, 12),
  chevron: poly("0,46 50,84 100,46 100,68 50,106 0,68") + poly("0,2 50,40 100,2 100,-20 0,-20"),
  sunburst: rays(),
  checker: chequers(),
};

