/**
 * The symbols of the logo editor (RF-CAR-06, data/own-team.json logo.symbols). Original OverCut drawings on one rule:
 * a heavy angular silhouette, details cut out of it so the field shows through (even-odd), and one darker facet that
 * the layout drops at tiny sizes. Heads look straight ahead or to the right, the way the car runs.
 *
 * `d` is the silhouette with its cuts, `shade` the facet, `body` the silhouette alone (the keyline around it).
 */
import { circle, mirrored, pair, points, polar, poly, turned } from "./geometry";

/** The right half of a mirrored outline, with its own cuts: light falls from the left. */
const facet = (half, cuts = "") => poly([...points(half), [50, points(half)[0][1]]]) + cuts;
const head = (half, eyes, rest = "", restRight = "") => ({ d: mirrored(half) + pair(eyes) + rest, shade: facet(half, poly(eyes) + restRight), body: mirrored(half) });

const bull = () => head(
  "50,27 61,24 69,27 82,24 89,15 88,2 98,14 98,30 88,41 77,43 90,50 80,58 69,55 65,74 64,90 57,97 50,97",
  "56,51 67,46 65,55 58,57",
  pair("54,83 60,79 59,87 55,89") + mirrored("50,33 55,31 50,45"),
  poly("54,83 60,79 59,87 55,89") + poly("50,33 55,31 50,45"),
);

const MANE = "50,1 60,8 73,4 77,17 91,17 89,32 99,43 91,54 95,68 82,73 79,88 66,87 58,98 50,93";
const lion = () => ({
  body: mirrored(MANE),
  d: mirrored(MANE)
    + mirrored("50,20 60,25 70,20 78,30 74,40 73,56 66,74 57,84 50,86")
    + mirrored("50,26 60,30 69,26 73,31 69,40 68,54 62,70 55,79 50,80")
    + pair("55,46 66,41 64,49 57,51") + mirrored("50,60 57,60 52,67 52,72 58,74 50,76"),
  shade: poly([...points(MANE), [50, 86], ...points("57,84 66,74 73,56 74,40 78,30 70,20 60,25 50,20")])
    + poly("50,26 60,30 69,26 73,31 69,40 68,54 62,70 55,79 50,80") + poly("55,46 66,41 64,49 57,51") + poly("50,60 57,60 52,67 52,72 58,74 50,76"),
});

const wolf = () => head(
  "50,27 59,22 74,1 82,26 82,40 97,58 84,60 88,74 74,72 68,86 58,90 50,98",
  "56,50 71,42 67,52 58,56",
  pair("72,13 76,28 67,27") + mirrored("50,80 58,79 54,87 50,88") + pair("59,62 71,58 62,76"),
  poly("72,13 76,28 67,27") + poly("50,80 58,79 54,87 50,88") + poly("59,62 71,58 62,76"),
);

const eagle = () => {
  const outline = "24,16 46,5 66,9 79,23 92,29 98,42 95,62 86,51 76,50 67,57 71,68 66,79 72,97 53,85 46,98 36,82 22,92 21,74 5,76 13,60 1,50 14,43 6,28 20,30";
  return {
    body: poly(outline),
    d: poly(outline) + poly("54,27 71,32 65,38 57,35") + poly("76,24 80,26 75,45 67,52 71,43"),
    shade: poly("24,16 20,30 34,40 48,46 60,52 67,57 71,68 66,79 72,97 53,85 46,98 36,82 22,92 21,74 5,76 13,60 1,50 14,43 6,28 20,30"),
  };
};

const horse = () => {
  const outline = "51,1 58,15 69,24 93,57 95,68 86,77 77,74 70,67 60,66 58,76 73,98 25,98 27,86 10,84 21,71 7,61 22,54 12,38 28,37 24,20 38,22 41,9";
  return {
    body: poly(outline),
    d: poly(outline) + poly("56,32 67,38 63,43 57,40") + poly("85,62 90,63 86,68") + poly("44,20 48,21 41,42 40,62 47,98 41,98 34,62 36,40"),
    shade: poly("44,20 36,40 34,62 41,98 25,98 27,86 10,84 21,71 7,61 22,54 12,38 28,37 24,20 38,22"),
  };
};

const shark = () => {
  const outline = "99,43 80,33 62,29 47,5 42,31 25,41 3,17 13,45 1,72 25,54 40,63 32,86 58,68 74,69 84,64 71,56 91,55";
  return {
    body: poly(outline),
    d: poly(outline) + poly("77,40 85,43 78,46") + poly("63,42 66,42 62,56 59,56") + poly("56,41 59,41 55,55 52,55"),
    shade: poly("1,72 13,45 25,47 45,55 51,58 71,56 84,64 74,69 58,68 32,86 40,63 25,54"),
  };
};

// Symmetric wings and tail under a head that looks to the right.
const PHOENIX = {
  wing: "57,41 66,38 78,22 84,2 90,20 98,16 95,34 100,38 90,50 92,56 76,64 60,64",
  tail: "60,64 72,77 68,94 59,80 50,99",
  head: "43,41 43,22 39,1 49,7 58,6 66,12 76,18 63,21 57,27 57,41",
  slits: "91,20 73,47 70,44;96,35 78,56 75,53",
};
const phoenix = () => {
  const left = (list) => points(list).map(([x, y]) => [100 - x, y]).reverse();
  const body = poly([...points(PHOENIX.head), ...points(PHOENIX.wing).slice(1), ...points(PHOENIX.tail).slice(1), ...left(PHOENIX.tail).slice(1), ...left(PHOENIX.wing).slice(1, -1)]);
  const slits = PHOENIX.slits.split(";");
  return {
    body,
    d: body + slits.map(pair).join("") + poly("54,12 60,13 56,16"),
    shade: poly([[50, 52], ...points(PHOENIX.wing), ...points(PHOENIX.tail).slice(1)]) + slits.map((list) => poly(list)).join(""),
  };
};

const crown = () => ({
  body: mirrored("50,8 70,46 95,22 84,90 50,90"),
  d: mirrored("50,8 70,46 95,22 86,72 50,72") + mirrored("50,78 85,78 83,91 50,91") + poly("50,42 57,53 50,64 43,53"),
  shade: poly("50,8 70,46 95,22 86,72 50,72 50,64 57,53 50,42") + poly("50,78 85,78 83,91 50,91"),
});

const star = () => {
  const outer = [0, 1, 2, 3, 4].map((k) => polar(50, 53, 51, k * 72 - 90));
  const inner = [0, 1, 2, 3, 4].map((k) => polar(50, 53, 21.5, k * 72 - 54));
  const d = poly(outer.flatMap((point, k) => [point, inner[k]]));
  return { d, body: d, shade: outer.map((point, k) => poly([[50, 53], point, inner[k]])).join("") };
};

const helmet = () => {
  const shell = "M9 84C-1 48 14 10 52 10C76 10 91 25 95 45L97 63L90 85L66 90L58 84Z";
  return {
    body: shell,
    d: `${shell}M45 37L93.4 39L96.4 59L60 59C48 58 41 48 45 37Z${poly("76,70 90,70 88,75 75,75")}M20 40C26 25 38 18 54 18L55 24C41 24 31 30 26 42Z`,
    shade: `M9 84C5 69 5 54 9 42C18 62 36 70 60 70L70 70L66 90L58 84Z`,
  };
};

const piston = () => {
  const crownPart = "20,4 80,4 80,50 68,50 62,40 38,40 32,50 20,50";
  const rod = "44,46 56,46 60,70 40,70";
  return {
    body: poly(crownPart) + poly(rod) + circle(50, 80, 18),
    d: poly(crownPart) + poly("20,13 80,13 80,18 20,18") + poly("20,24 80,24 80,29 20,29") + poly("44,45 56,45 59,64 41,64") + circle(50, 80, 18) + circle(50, 80, 9),
    shade: poly("50,4 80,4 80,13 50,13") + poly("50,18 80,18 80,24 50,24") + poly("50,29 80,29 80,50 68,50 62,40 50,40") + poly("50,45 56,45 59,64 50,64")
      + "M50 62A18 18 0 0 1 50 98V89A9 9 0 0 0 50 71Z",
  };
};

const gear = () => {
  const teeth = [];
  for (let k = 0; k < 8; k += 1) teeth.push(polar(50, 50, 36, k * 45 - 15), polar(50, 50, 49, k * 45 - 9), polar(50, 50, 49, k * 45 + 9), polar(50, 50, 36, k * 45 + 15));
  const right = teeth.filter(([x]) => x > 50).sort((a, b) => Math.atan2(a[1] - 50, a[0] - 50) - Math.atan2(b[1] - 50, b[0] - 50));
  return {
    body: poly(teeth),
    d: poly(teeth) + circle(50, 50, 24) + circle(50, 50, 13),
    shade: `${poly([[50, right[0][1]], ...right, [50, right[right.length - 1][1]]])}M50 26A24 24 0 0 1 50 74ZM50 37A13 13 0 0 1 50 63Z`,
  };
};

const wheel = () => {
  let windows = "";
  for (let k = 0; k < 5; k += 1) {
    const at = k * 72 - 90;
    windows += poly([polar(50, 50, 11, at - 20), polar(50, 50, 28, at - 27), polar(50, 50, 29, at), polar(50, 50, 28, at + 27), polar(50, 50, 11, at + 20)]);
  }
  return {
    body: circle(50, 50, 48),
    d: circle(50, 50, 48) + circle(50, 50, 36) + circle(50, 50, 33) + windows + circle(50, 50, 4),
    shade: "M50 2A48 48 0 0 1 50 98V86A36 36 0 0 0 50 14Z",
  };
};

const flag = () => {
  // A 5 x 4 chequered cloth with one wave in it, leaning the way the car runs.
  const at = (u, v) => [14 + u * 82 + (1 - v) * 4, 10 + v * 54 + Math.sin(u * Math.PI * 1.6) * 8];
  const strip = (u0, u1, v0, v1) => {
    const [top, bottom] = [[], []];
    for (let k = 0; k <= 4; k += 1) {
      top.push(at(u0 + ((u1 - u0) * k) / 4, v0));
      bottom.unshift(at(u0 + ((u1 - u0) * k) / 4, v1));
    }
    return poly([...top, ...bottom]);
  };
  let cells = "";
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 4; col += 1) if ((row + col) % 2) cells += strip(0.05 + col * 0.225, 0.05 + (col + 1) * 0.225, 0.07 + row * 0.287, 0.07 + (row + 1) * 0.287);
  let cloth = "";
  const edge = [];
  const back = [];
  for (let k = 0; k <= 16; k += 1) {
    edge.push(at(k / 16, 0));
    back.unshift(at(k / 16, 1));
  }
  cloth = poly([...edge, ...back]);
  const pole = poly("6,4 13,4 13,98 6,98");
  return { body: cloth + pole, d: cloth + cells + pole, shade: "" };
};

const wings = () => {
  const feathers = ["57,30 99,17 91,37 58,46", "58,50 88,41 79,57 59,62", "59,66 76,61 67,75 58,79"];
  const core = "50,18 54,26 54,78 50,88";
  return { body: feathers.map(pair).join("") + mirrored(core), d: feathers.map(pair).join("") + mirrored(core), shade: feathers.map((list) => poly(list)).join("") + facet(core) };
};

const arrow = () => {
  const [one, two] = ["1,10 27,10 57,50 27,90 1,90 31,50", "43,10 69,10 99,50 69,90 43,90 73,50"];
  return { body: poly(one) + poly(two), d: poly(one) + poly(two), shade: poly("57,50 27,90 1,90 31,50") + poly("99,50 69,90 43,90 73,50") };
};

const mountain = () => ({
  body: poly("0,88 38,12 58,48 68,34 100,88"),
  d: poly("0,88 38,12 58,48 68,34 100,88") + poly("29,37 34,42 39,36 44,44 51,42 52,45 45,53 38,46 33,52 25,45"),
  shade: poly("38,12 58,48 68,34 100,88 72,88 60,66 52,72 46,56 45,53 52,45 51,42 44,44 39,36"),
});

const wave = () => ({
  body: "M0 88V66C18 64 24 14 62 12C84 11 97 28 97 46C88 34 74 34 68 44C62 56 74 66 100 66V88Z",
  d: "M0 66C18 64 24 14 62 12C84 11 97 28 97 46C88 34 74 34 68 44C62 56 74 66 100 66V74H0ZM0 79H100V89H0Z",
  shade: "M20 74C40 66 42 32 70 24C60 34 54 44 58 56C61 66 74 72 88 74ZM50 79H100V89H50Z",
});

const flame = () => ({
  body: "M56 1C60 22 87 36 87 64C87 86 70 99 50 99C30 99 13 86 13 64C13 46 25 38 28 21C36 27 40 34 40 42C51 33 57 18 56 1Z",
  d: "M56 1C60 22 87 36 87 64C87 86 70 99 50 99C30 99 13 86 13 64C13 46 25 38 28 21C36 27 40 34 40 42C51 33 57 18 56 1ZM53 50C54 62 67 66 67 78C67 87 60 92 50 92C40 92 33 87 33 78C33 70 38 67 39 60C43 62 44 64 45 68C50 63 53 58 53 50Z",
  shade: "M56 1C60 22 87 36 87 64C87 86 70 99 50 99V92C60 92 67 87 67 78C67 66 54 62 53 50C58 40 60 20 56 1Z",
});

const comet = () => {
  const tail = turned("68,31 6,36 46,43 -8,50 46,57 6,64 68,69 58,60 55,50 58,40", -40);
  const [cx, cy] = turned([[80, 50]], -40)[0].map((value) => Math.round(value * 10) / 10);
  const half = turned("55,50 -8,50 46,57 6,64 68,69 58,60", -40);
  return { body: poly(tail) + circle(cx, cy, 19), d: poly(tail) + circle(cx, cy, 19), shade: poly(half) };
};

const bolt = () => ({ body: poly("58,1 14,56 42,56 30,99 86,38 57,38 74,1"), d: poly("58,1 14,56 42,56 30,99 86,38 57,38 74,1"), shade: poly("86,38 57,38 42,56 30,99") });

/** "none" and "monogram" have no drawing of their own: the layout writes the short code instead of the second. */
export const SYMBOLS = {
  bolt: bolt(), bull: bull(), horse: horse(), eagle: eagle(), lion: lion(), wolf: wolf(), shark: shark(), phoenix: phoenix(),
  crown: crown(), star: star(), helmet: helmet(), piston: piston(), gear: gear(), wheel: wheel(), flag: flag(), wings: wings(),
  arrow: arrow(), mountain: mountain(), wave: wave(), flame: flame(), comet: comet(),
};
