/**
 * Formula 1 cars in 3D, built from the rules of their era.
 *
 * Every car is generated from a specification: wheelbase and tracks from the
 * real cars that defined each era (Maserati 250F, Lotus 25, Lotus 49, Lotus 72,
 * Lotus 79, McLaren MP4/4, Williams FW14B and on), and the shapes the technical
 * regulations allowed or forced:
 *
 *   1950-57  front-engined, wire wheels, driver sat high behind a long bonnet
 *   1958-67  rear-engined "cigars": slim tub, exposed engine, roll hoop
 *   1968-69  the first wings, high on struts above the rear wheels
 *   1970-77  wedge noses, full-width front wings, airboxes (tall ones banned
 *            from 1976), radiators moved into sidepods
 *   1978-82  ground-effect wing cars: sidepods the length of the car, skirts
 *   1983-88  flat bottoms (1983), turbo cars with no airbox, 2150 mm wide,
 *            1500 mm front wings, big three-element rear wings
 *   1989-97  atmospheric engines and the airbox back; raised noses (1991);
 *            2000 mm wide and narrower rear tyres (1993); front wing 1400 mm
 *   1998-08  1800 mm narrow track, grooved tyres, bargeboards, winglets
 *            (2005-08), shark fins (2008)
 *   2009-13  1800 mm front wing low, 750 mm tall rear wing, stepped noses
 *            (2012-13)
 *   2014-16  low "finger" noses, long hybrid cars
 *   2017-21  2000 mm wide again, wide tyres, swept wings; the halo from 2018
 *   2022-    ground effect, 18-inch wheels with covers, wheel-wake deflectors,
 *            a four-element front wing on the nose, rounded rear wing
 *
 * Space: x forward (nose +x), y up, z to the right, metres, the car's centre
 * between the axles at the origin. Parts are merged per material so a car is
 * a few draw calls; the wheels stay separate so they can turn and steer.
 */

import * as THREE from "three";
import { merge, rod, tyre } from "./geometry";
import { bodyGeometry, carSpec, eraOf, markings } from "./carBody";
import { flapEase } from "./aeroFlaps";
import cameraData from "../data/balance/cameras.json";
import TYRE_MARKINGS from "../data/balance/tyre-markings.json";
import { drawPeriodTyre, periodTyre } from "./periodTyres";
import { sidewallUvs } from "./tyreSidewall";
import { createWheelPivot, wheelFrameOf } from "./steeringRig";
import { CANVAS as WHEEL_CANVAS, drawWheelDisplay, gearText, wheelLayoutFor } from "./wheelDisplay";
import { applySuspension } from "./suspension";
import { applyDamage, restOf } from "./fx/carDamage";

export { carSpec, eraOf };

// ---------------------------------------------------------------- steering-wheel display

const WHEEL_DISPLAY = cameraData.wheelDisplay;

/** Does a car of `year` show its gear on the steering wheel (data/balance/cameras.json wheelDisplay, SRS 6.2)? */
export const hasWheelDisplay = (year) => year >= WHEEL_DISPLAY.from && year <= WHEEL_DISPLAY.to;

export { gearText };

/**
 * The matrix that takes a PlaneGeometry (facing +Z, up +Y) onto a wheel-screen pose: its face along
 * `pose.normal`, its top along `pose.up`, its centre at `pose.position` (RF-3D-05, VIEW-15).
 */
export const wheelScreenMatrix = (pose) => {
  const normal = new THREE.Vector3(...pose.normal).normalize();
  const up = new THREE.Vector3(...pose.up).normalize();
  const right = new THREE.Vector3().crossVectors(up, normal).normalize();
  up.crossVectors(normal, right);
  return new THREE.Matrix4().makeBasis(right, up, normal).setPosition(...pose.position);
};

/**
 * The steering-wheel screen (F1M24-GAMEPLAY §2.5 onboard-mounts; CAM-C4 VIEW-15): a small screen in
 * the middle of the wheel facing the driver with what its era shows (three/wheelDisplay.js: gear, revs,
 * speed, KERS/ERS, shift lights from the revs and the era's lamps - DRS, AERO, KERS, ERS, OVT, BOOST),
 * on every car from 1976 (the procedural one and the team's GLB, three/assets/assetCar.js), drawn on
 * a canvas only when something on it changes, and only once an onboard first asks for it (cheap for
 * the twenty cars nobody rides in).
 * `setDisplay(frame)` takes a wheelFrameOf frame; `setGear(gear)` is the gear alone.
 * `pose` ({ position, normal, up, size } in the car's frame, three/assets/steering.js wheelScreenPose) puts
 * the screen on a GLB car's measured wheel; without it the screen goes at `offset` from the spec's head,
 * tilted by wheelDisplay.tiltRad, as on the procedural wheel.
 */
export const attachWheelDisplay = (car, spec, offset = WHEEL_DISPLAY.offset, pose = null, pivot = null) => {
  let shown = null;
  let display = null;
  const layout = wheelLayoutFor(spec.year);
  if (!layout) return;
  const size = pose ? pose.size : layout.size || WHEEL_DISPLAY.size;
  car.userData.wheelScreen = pose;
  car.userData.setGear = (gear) => car.userData.setDisplay({ style: layout.style, gear: gearText(gear), speed: null, rpm: null, energy: null, lights: { lit: 0, count: 0, share: 0 }, lamps: [], leds: null, key: `gear|${gearText(gear)}` });
  car.userData.wheelLayout = layout;
  car.userData.setDisplay = (frame) => {
    if (!frame || frame.key === shown) return;
    if (!display) {
      if (typeof document === "undefined") return;
      const canvas = document.createElement("canvas");
      canvas.width = WHEEL_CANVAS.width;
      canvas.height = WHEEL_CANVAS.height;
      const g = canvas.getContext && canvas.getContext("2d");
      if (!g) return;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const geometry = new THREE.PlaneGeometry(size[0], size[1]);
      if (pose) geometry.applyMatrix4(wheelScreenMatrix(pose));
      else {
        // Facing the driver (-x), tilted with the wheel rim.
        geometry.rotateY(-Math.PI / 2);
        geometry.rotateZ(WHEEL_DISPLAY.tiltRad);
        geometry.translate(spec.head[0] + offset.ahead, spec.head[1] + offset.up, 0);
      }
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
      mesh.name = "wheel-display";
      // On the steering wheel's pivot (three/steeringRig.js createWheelPivot, a child of the car): the screen turns
      // with the rim. Its geometry is in the car's frame, so it goes into the pivot's rest frame.
      if (pivot) {
        geometry.applyMatrix4(new THREE.Matrix4().compose(pivot.position, pivot.userData.restQuaternion, new THREE.Vector3(1, 1, 1)).invert());
        pivot.add(mesh);
      } else car.add(mesh);
      display = { g, texture, mesh };
    }
    shown = frame.key;
    const { g, texture } = display;
    drawWheelDisplay(g, frame, WHEEL_DISPLAY.colors);
    texture.needsUpdate = true;
  };
};

// ---------------------------------------------------------------- livery

const shadeHex = (hex, amount) => {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
};

const luminance = (hex) => {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};

/**
 * The paint as a texture laid along the car: the base colour, a darker belly,
 * a second-colour flash down the flanks and a spine on top, the team name on
 * the engine cover and, in the eras that carried them, a white number roundel.
 */
const liveryTexture = ({ color, color2, name, number, era }) => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const second = color2 && color2.toLowerCase() !== color.toLowerCase() ? color2 : shadeHex(color, luminance(color) > 0.5 ? -0.35 : 0.25);
  // Rows map to height above the ground (v = (y - 0.05) / 1.0, row 0 at the top):
  // a 1 m car, so row = 512 * (1 - (y - 0.05)).
  const row = (y) => 512 * (1 - (y - 0.05));
  g.fillStyle = color;
  g.fillRect(0, 0, 1024, 512);
  // Belly: below the floor line, darker, the carbon showing through.
  const belly = g.createLinearGradient(0, row(0.2), 0, 512);
  belly.addColorStop(0, "rgba(0,0,0,0)");
  belly.addColorStop(1, "rgba(0,0,0,0.6)");
  g.fillStyle = belly;
  g.fillRect(0, row(0.2), 1024, 512 - row(0.2));
  // Flank flash: a swept band low on the sides, from the nose back along the sidepods.
  g.fillStyle = second;
  g.beginPath();
  g.moveTo(1024, row(0.3));
  g.lineTo(640, row(0.31));
  g.lineTo(360, row(0.24));
  g.lineTo(60, row(0.24));
  g.lineTo(60, row(0.19));
  g.lineTo(380, row(0.19));
  g.lineTo(660, row(0.26));
  g.lineTo(1024, row(0.25));
  g.closePath();
  g.fill();
  // Spine: the very top of the airbox and engine cover.
  g.fillRect(0, 0, 1024, row(0.9));
  // Team name on the sidepod flank, a smaller mark on the nose.
  const ink = luminance(color) > 0.55 ? "#111318" : "#f6f4ee";
  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 46px Archivo, 'Arial Black', Arial, sans-serif";
  g.fillText((name || "").toUpperCase().slice(0, 14), era === "front" ? 300 : 420, row(0.36));
  g.font = "700 22px Arial, sans-serif";
  g.globalAlpha = 0.85;
  g.fillText("OVERCUT", 820, row(0.24));
  g.globalAlpha = 1;
  if (number) {
    const x = era === "front" ? 760 : 850;
    g.fillStyle = "#f6f4ee";
    g.beginPath();
    g.arc(x, row(era === "front" ? 0.5 : 0.36), 38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#111318";
    g.font = "900 46px Arial, sans-serif";
    g.fillText(String(number), x, row(era === "front" ? 0.5 : 0.36) + 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/** Carbon fibre: a 2x2 twill of dark tows, shared by every car. */
let weave = null;
const carbonWeave = () => {
  if (weave || typeof document === "undefined") return weave;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  for (let i = 0; i < 8; i += 1) {
    for (let j = 0; j < 8; j += 1) {
      const over = (i + j) % 4 < 2;
      const grad = over ? g.createLinearGradient(i * 8, 0, i * 8 + 8, 0) : g.createLinearGradient(0, j * 8, 0, j * 8 + 8);
      grad.addColorStop(0, "#15171b");
      grad.addColorStop(0.5, over ? "#2c3038" : "#262a31");
      grad.addColorStop(1, "#15171b");
      g.fillStyle = grad;
      g.fillRect(i * 8, j * 8, 8, 8);
    }
  }
  weave = new THREE.CanvasTexture(canvas);
  weave.colorSpace = THREE.SRGBColorSpace;
  weave.wrapS = THREE.RepeatWrapping;
  weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(24, 24);
  weave.anisotropy = 4;
  return weave;
};

const materialCache = new Map();

/** The materials of one team's car. Cached: twenty cars share eleven liveries. */
export const liveryMaterials = ({ color = "#c8102e", color2, name = "", number = null, year = 2024 }) => {
  const era = eraOf(year);
  const key = `${color}|${color2}|${name}|${number}|${era}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const map = liveryTexture({ color, color2, name, number, era });
  const second = color2 && color2.toLowerCase() !== color.toLowerCase() ? color2 : shadeHex(color, luminance(color) > 0.5 ? -0.35 : 0.25);
  const modern = year >= 1983;
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({ color: map ? "#ffffff" : color, map, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide }),
    trim: new THREE.MeshPhysicalMaterial({ color: second, roughness: 0.38, metalness: 0.1, clearcoat: 0.6, side: THREE.DoubleSide }),
    carbon: new THREE.MeshPhysicalMaterial({ color: modern ? "#ffffff" : "#2a2c30", map: modern ? carbonWeave() : null, roughness: 0.42, metalness: 0.2, clearcoat: modern ? 0.7 : 0, clearcoatRoughness: 0.2, side: THREE.DoubleSide }),
    tyre: new THREE.MeshStandardMaterial({ color: "#141416", roughness: 0.92, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: year < 1970 ? "#c9ccd1" : year < 2009 ? "#9aa0a8" : "#2b2f36", roughness: 0.3, metalness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: "#a8adb5", roughness: 0.28, metalness: 0.95 }),
    black: new THREE.MeshStandardMaterial({ color: "#07080a", roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }),
    helmet: new THREE.MeshPhysicalMaterial({ color: "#f3f1e9", roughness: 0.25, clearcoat: 1 }),
    visor: new THREE.MeshPhysicalMaterial({ color: "#101418", roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#d8e6ef", roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    halo: new THREE.MeshStandardMaterial({ color: "#7d838c", roughness: 0.35, metalness: 0.85 }),
    light: new THREE.MeshStandardMaterial({ color: "#ff2a1a", emissive: "#ff1a0a", emissiveIntensity: 1.6 }),
    suit: new THREE.MeshStandardMaterial({ color: era === "front" || era === "cigar" ? "#c9c4b4" : color, roughness: 0.85 }),
  };
  materialCache.set(key, materials);
  return materials;
};

/** Compound colours, for the sidewall band. */
export const COMPOUND_COLORS = { soft: "#e10600", medium: "#ffd400", hard: "#f3f1e9", inter: "#43b02a", wet: "#2f8fdd", dry: "#e8e4d8" };

/** Who made the tyres, by season - the name moulded on the sidewall. */
export const tyreSupplier = (year) =>
  year < 1959 ? "PIRELLI" : year < 1967 ? "DUNLOP" : year < 1975 ? "FIRESTONE" : year < 1998 ? "GOODYEAR" : year < 2011 ? "BRIDGESTONE" : "PIRELLI";

const bandMaterials = new Map();

/** RF-SIM-03 (data/balance/tyre-markings.json): how a season marks its compounds on the tyre. */
export const tyreMarkingEraOf = (year) => TYRE_MARKINGS.eras.find((row) => year >= row.from && year <= row.to) || TYRE_MARKINGS.eras[0];

/**
 * What `compound` shows in `year`: the letters' colour, the sidewall band (null for none) and the painted groove
 * (null for none) - the style of its era (plain before 2007, the white groove of the softer grooved tyre in 2007-08,
 * the green band of the softer slick in 2009-10, Pirelli's coloured letters from 2011) and the wet tyres' colours.
 */
export const tyreMarkingOf = (compound, year = 2024) => {
  const era = tyreMarkingEraOf(year);
  const plain = TYRE_MARKINGS.plainLetters;
  const marked = (era.marked || []).includes(compound);
  const wet = era.wetColors && era.wetColors[compound];
  if (era.style === "letters") {
    const colour = wet || (era.colors && era.colors[compound]) || plain;
    return { letters: colour, band: colour, groove: null };
  }
  if (era.style === "stripe") return { letters: plain, band: marked ? era.stripeColor : null, groove: null };
  if (era.style === "groove") return { letters: plain, band: null, groove: marked ? era.grooveColor : null };
  return { letters: plain, band: null, groove: null };
};

/**
 * The texts round the sidewall in `year` (tyre-markings.json sidewall.labels: "P ZERO" and "PIRELLI" from 2011, in the
 * style of the Pirelli P Zero sidewall); without a row, the supplier's name twice (tyreSupplier).
 */
export const sidewallLabelsOf = (year) => {
  const row = (TYRE_MARKINGS.sidewall.labels || []).find((entry) => year >= entry.from && year <= entry.to);
  if (row) return row.texts;
  const supplier = tyreSupplier(year);
  return [supplier, supplier];
};

/**
 * Draw the sidewall on a square 2D context of side `size` (three/tyreSidewall.js: radius 1 = the tread's edge, the rim
 * at sidewall.rimShare): the coloured band (none when the era marks none) and the texts round the tyre, letters and
 * band both in the marking's colours. Exported for tests.
 */
export const drawSidewall = (g, size, marking, texts, opaque) => {
  const look = TYRE_MARKINGS.sidewall;
  const half = size / 2;
  if (opaque) {
    g.fillStyle = TYRE_MARKINGS.rubber;
    g.fillRect(0, 0, size, size);
  }
  g.save();
  g.translate(half, half);
  const letterPx = look.letters.height * half;
  g.font = look.letters.font.replace("{px}", String(Math.round(letterPx)));
  g.textAlign = "center";
  g.textBaseline = "middle";
  const radiusPx = look.letters.radius * half;
  const gap = letterPx * look.letters.spacing;
  const measure = (text) => (typeof g.measureText === "function" ? g.measureText(text).width : letterPx * 0.7 * text.length);
  // Each text centred on its own angle (texts spread evenly, the first at the top), letter by letter along the arc.
  const spans = texts.map((text, index) => {
    const widths = text.split("").map((letter) => measure(letter) + gap);
    const arc = widths.reduce((sum, w) => sum + w, 0) / radiusPx;
    return { text, widths, arc, centre: (index / texts.length) * Math.PI * 2 };
  });
  if (marking.band) {
    const bandPx = look.band.radius * half;
    g.strokeStyle = marking.band;
    g.lineWidth = look.band.width * half;
    const gapRad = (look.band.gapDeg * Math.PI) / 180;
    if (gapRad <= 0) {
      g.beginPath();
      g.arc(0, 0, bandPx, 0, Math.PI * 2);
      g.stroke();
    } else {
      spans.forEach((span, index) => {
        const next = spans[(index + 1) % spans.length];
        const from = span.centre + span.arc / 2 + gapRad;
        let to = next.centre - next.arc / 2 - gapRad;
        if (to <= from) to += Math.PI * 2;
        g.beginPath();
        g.arc(0, 0, bandPx, from - Math.PI / 2, to - Math.PI / 2);
        g.stroke();
      });
    }
  }
  g.fillStyle = marking.letters;
  spans.forEach((span) => {
    let angle = span.centre - span.arc / 2;
    span.text.split("").forEach((letter, index) => {
      const step = span.widths[index] / radiusPx;
      g.save();
      g.rotate(angle + step / 2);
      g.fillText(letter, 0, -radiusPx);
      g.restore();
      angle += step;
    });
  });
  g.restore();
};

/**
 * The sidewall: the era's texts round the tyre and the compound's marking of its era (tyreMarkingOf), drawn by
 * drawSidewall in the sidewall's own coordinates (three/tyreSidewall.js sidewallUvs). In the "letters" seasons the whole
 * marking - texts and band - takes the compound's colour. `opaque` paints the tyre's rubber under it, for the GLB
 * cars' marking surface that also hides whatever the model brings drawn in; it is drawn on both sides (the surface's
 * winding depends on the measured profile).
 */
const bandMaterial = (compound, year = 2024, opaque = false, supplier) => {
  const era = tyreMarkingOf(compound, year);
  const edition = opaque && supplier ? periodTyre(supplier, year, compound, era) : null;
  const marking = edition || era;
  const texts = edition?.labels || sidewallLabelsOf(year);
  const key = edition?.key || `${texts.join("/")}|${marking.letters}|${marking.band || "-"}|${opaque ? "opaque" : "clear"}`;
  if (bandMaterials.has(key)) return bandMaterials.get(key);
  let material;
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  let g = null;
  try {
    g = canvas && canvas.getContext("2d");
  } catch (error) {
    g = null;
  }
  if (!g) material = new THREE.MeshStandardMaterial({ color: opaque ? TYRE_MARKINGS.rubber : marking.band || marking.letters, roughness: 0.6 });
  else {
    const size = TYRE_MARKINGS.sidewall.canvasPx;
    canvas.width = size;
    canvas.height = size;
    if (edition) drawPeriodTyre(g, size, edition);
    else drawSidewall(g, size, marking, texts, opaque);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    material = opaque
      ? new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      : new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.7, depthWrite: false });
  }
  material.userData.shared = true;
  material.userData.marking = { letters: marking.letters, band: marking.band, texts };
  bandMaterials.set(key, material);
  return material;
};

/** The sidewall marking of `compound` in `year` (shared material); `opaque` for the GLB cars' own wheels (assetCar.js). */
export const compoundBandMaterial = (compound, year, opaque = false, supplier) => bandMaterial(compound, year, opaque, supplier);

/** The paint of a marked groove (2007-08), one shared material per colour. */
const grooveMaterials = new Map();
export const groovePaintMaterial = (colour) => {
  if (!grooveMaterials.has(colour)) {
    const material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
    material.userData.shared = true;
    grooveMaterials.set(colour, material);
  }
  return grooveMaterials.get(colour);
};

/** A flat decal: text on a transparent canvas, cached by content. */
const decalMaterials = new Map();
const decalMaterial = (text, { fg = "#ffffff", bg = null, width = 512, height = 96, font = "900 64px Arial, sans-serif" } = {}) => {
  const key = `${text}|${fg}|${bg}|${width}|${height}`;
  if (decalMaterials.has(key)) return decalMaterials.get(key);
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, width, height);
  }
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = parseInt(font.match(/(\d+)px/)?.[1] || "64", 10);
  while (g.measureText(text).width > width * 0.92 && size > 12) {
    size -= 4;
    g.font = font.replace(/\d+px/, `${size}px`);
  }
  g.fillText(text, width / 2, height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.FrontSide });
  material.userData.shared = true;
  decalMaterials.set(key, material);
  return material;
};

/** A plane laid out by its basis: `right` is where the text runs, `up` the text's up, `normal` where it faces. */
const decalPlane = (width, height, right, up, normal, position) => {
  const geometry = new THREE.PlaneGeometry(width, height);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...up), new THREE.Vector3(...normal));
  geometry.applyMatrix4(basis);
  geometry.translate(...position);
  return geometry;
};

// ------------------------------------------------------------- the build

/** Geometry is cached per era and season: every car of a year shares it. */
const geometryCache = new Map();

/** A wheel: tyre, rim and (by era) wire spokes, cast spokes or a flat cover. Axle along z. */
const wheelGeometry = (t, spec) => {
  const parts = { tyre: [], rim: [], carbon: [], dark: [] };
  parts.tyre.push(tyre({ r: t.r, w: t.w, rim: t.rim, segments: 48 }));
  // Grooves of the 1998-2008 tyres.
  if (t.grooves) {
    for (let i = 0; i < t.grooves; i += 1) {
      const z = -t.w / 2 + (t.w * (i + 1)) / (t.grooves + 1);
      const ring = new THREE.TorusGeometry(t.r - 0.002, 0.005, 4, 48);
      ring.translate(0, 0, z);
      parts.dark.push(ring);
    }
  }
  // Rim barrel and the lip at the outer face.
  const barrel = new THREE.CylinderGeometry(t.rim, t.rim, t.w * 0.9, 32, 1, true);
  barrel.rotateX(Math.PI / 2);
  parts.rim.push(barrel);
  [-1, 1].forEach((side) => {
    const lip = new THREE.TorusGeometry(t.rim, 0.008, 6, 40);
    lip.translate(0, 0, side * t.w * 0.45);
    parts.rim.push(lip);
  });
  const face = t.w * 0.4;
  const nut = (z) => {
    const hub = new THREE.CylinderGeometry(0.035, 0.045, 0.06, 6);
    hub.rotateX(Math.PI / 2);
    hub.translate(0, 0, z);
    return hub;
  };
  if (spec.wheel === "cover") {
    // 2022-: 18-inch rims under a slightly dished carbon cover, the nut showing.
    [-1, 1].forEach((side) => {
      // A shallow dish: flush with the rim lip at the edge, sunk 25 mm at the hub.
      const dish = new THREE.LatheGeometry([new THREE.Vector2(0.05, -0.025), new THREE.Vector2(t.rim * 0.6, -0.012), new THREE.Vector2(t.rim * 0.99, 0)], 40);
      dish.rotateX(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      dish.translate(0, 0, side * t.w * 0.45);
      parts.carbon.push(dish);
      parts.rim.push(nut(side * (t.w * 0.44 + 0.01)));
    });
  } else if (spec.wheel === "wire") {
    // 1950s: laced wire wheels with a knock-off spinner.
    for (let i = 0; i < 32; i += 1) {
      const a = (i / 32) * Math.PI * 2;
      const z = (i % 2 ? 1 : -1) * t.w * 0.22;
      parts.rim.push(rod([0, 0, z * 1.5], [Math.cos(a) * t.rim, Math.sin(a) * t.rim, z * 0.5], 0.003, 3));
    }
    const hub = new THREE.CylinderGeometry(0.05, 0.06, t.w * 0.8, 10);
    hub.rotateX(Math.PI / 2);
    parts.rim.push(hub);
    [-1, 1].forEach((side) => {
      [0, Math.PI / 2].forEach((turn) => parts.rim.push(new THREE.BoxGeometry(0.16, 0.022, 0.02).rotateZ(Math.PI / 4 + turn).translate(0, 0, side * t.w * 0.42)));
    });
  } else {
    // Cast magnesium (1960s-90s, few wide spokes) or machined (1998-2021, ten thin ones), behind them the brake disc.
    const count = spec.wheel === "machined" ? 10 : spec.spokes || 6;
    const width = spec.wheel === "machined" ? 0.022 : (Math.PI * t.rim) / count * 0.55;
    [-1, 1].forEach((side) => {
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2;
        const spoke = new THREE.BoxGeometry(t.rim * 0.9, width, 0.018);
        spoke.translate(t.rim * 0.5, 0, 0);
        spoke.rotateZ(a);
        spoke.translate(0, 0, side * face);
        parts.rim.push(spoke);
      }
      parts.rim.push(nut(side * (face + 0.02)));
      const disc = new THREE.CylinderGeometry(t.rim * 0.82, t.rim * 0.82, 0.03, 32);
      disc.rotateX(Math.PI / 2);
      disc.translate(0, 0, side * face * 0.4);
      parts.dark.push(disc);
    });
  }
  // A compound-coloured band on the sidewall, both faces.
  const bands = [-1, 1].map((side) => {
    const ring = new THREE.RingGeometry(t.rim * 1.05, t.r * 0.985, 64);
    if (side < 0) ring.rotateY(Math.PI);
    ring.translate(0, 0, side * (t.w / 2 + 0.001));
    // The sidewall's own texture coordinates (three/tyreSidewall.js): the same canvas as the GLB cars' surface.
    return sidewallUvs(ring, { axis: "z", up: "y", side, rimR: t.rim * 1.05, outerR: t.r * 0.985 });
  });
  // RF-SIM-03 (tyre-markings.json groove): the painted groove of the softer grooved tyre, shown only when marked.
  let groove = null;
  if (t.grooves) {
    const era = TYRE_MARKINGS.eras.find((row) => row.style === "groove");
    const index = Math.min(t.grooves, era ? era.grooveIndex : 2);
    const z = -t.w / 2 + (t.w * index) / (t.grooves + 1);
    groove = new THREE.CylinderGeometry(t.r + 0.0015, t.r + 0.0015, 0.012, 48, 1, true);
    groove.rotateX(Math.PI / 2);
    groove.translate(0, 0, z);
  }
  return { tyre: merge(parts.tyre), rim: merge(parts.rim), carbon: merge(parts.carbon), dark: merge(parts.dark), band: merge(bands), groove };
};

/**
 * The driver's helmet: shell, visor (open face with goggles before 1970) and a stripe. The primitive the
 * driver wears until his own helmet is painted on it or its GLB arrives (three/assets/helmets.js, RF-3D-02).
 * The shell's texture seam is at the nape (phiStart pi): u = 0 is the front and 0.25 the driver's left, as in
 * the helmet design contract (docs/manager/helmets/DESIGN-SCHEMA.md).
 */
const helmetGeometry = (spec) => {
  const [hx, hy] = spec.head;
  const shell = new THREE.SphereGeometry(0.135, 28, 20, Math.PI);
  shell.scale(1.1, 1, 0.95);
  shell.translate(hx, hy, 0);
  const open = spec.year < 1970;
  const visor = open ? new THREE.TorusGeometry(0.1, 0.022, 6, 20, Math.PI) : new THREE.SphereGeometry(0.138, 24, 8, -0.95, 1.9, 1.2, 0.45);
  if (open) {
    visor.rotateZ(Math.PI / 2);
    visor.rotateY(Math.PI / 2);
    visor.scale(1, 0.4, 1.2);
    visor.translate(hx + 0.07, hy - 0.01, 0);
  } else {
    visor.rotateY(Math.PI / 2);
    visor.translate(hx, hy, 0);
  }
  const stripe = new THREE.TorusGeometry(0.128, 0.02, 8, 32);
  stripe.rotateX(Math.PI / 2);
  stripe.scale(1.08, 1, 0.96);
  stripe.translate(hx - 0.01, hy + 0.045, 0);
  return { shell, visor, stripe };
};

const geometryFor = (year) => {
  const spec = carSpec(year);
  const key = `${spec.era}|${year}`;
  if (!geometryCache.has(key)) {
    geometryCache.set(key, {
      spec,
      body: bodyGeometry(spec),
      helmet: helmetGeometry(spec),
      front: wheelGeometry(spec.tf, spec),
      rear: wheelGeometry(spec.tr, spec),
    });
  }
  return geometryCache.get(key);
};

/**
 * A complete car for a season and a livery. Returns a THREE.Group with
 * `userData.wheels` (four pivots that spin about z; the front two also steer
 * about y) and `userData.setCompound(compound)`.
 */
export const buildCar = ({ year = 2024, color = "#c8102e", color2, name = "", number = null, compound = null, shadows = true, tcam = "#111318" }) => {
  const { spec, body, helmet, front, rear } = geometryFor(year);
  const m = liveryMaterials({ color, color2, name, number, year });
  const car = new THREE.Group();
  car.name = "car";
  const add = (geometry, material) => {
    if (!geometry) return null;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    car.add(mesh);
    return mesh;
  };
  add(body.paint, m.paint);
  add(body.trim, m.trim);
  add(body.carbon, m.carbon);
  add(body.black, m.black);
  add(body.metal, m.metal);
  add(body.glass, m.glass);
  add(body.halo, spec.year >= 2019 ? m.carbon : m.halo);
  // VIEW-19 (three/lighting/carLights.js): the rain light, named so the live view can give each car its own material.
  const rainLight = add(body.light, m.light);
  if (rainLight) rainLight.name = "rain-light";
  add(body.belt, m.suit);
  // INCIDENTS INC-5 (RF-DEV-08, RF-3D-02): the front wing on its own pivot (the middle of its trailing edge, where it
  // meets the nose) with each endplate apart, like a GLB's `front_wing` node: three/fx/carDamage.js takes an endplate
  // off, tilts it or hides it.
  let wingGroup = null;
  const wingPlates = { l: null, r: null };
  if (body.frontWing) {
    const fw = body.frontWing;
    wingGroup = new THREE.Group();
    wingGroup.name = "front_wing";
    wingGroup.position.set(fw.pivot[0], fw.pivot[1], 0);
    const part = (geometry, material, name) => {
      if (!geometry) return null;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(-fw.pivot[0], -fw.pivot[1], 0);
      mesh.castShadow = shadows;
      wingGroup.add(mesh);
      return mesh;
    };
    part(fw.trim, m.trim, "front_wing_mesh");
    part(fw.carbon, m.carbon, "front_wing_carbon");
    wingPlates.l = part(fw.plateL, m.carbon, "front_wing_ep_l");
    wingPlates.r = part(fw.plateR, m.carbon, "front_wing_ep_r");
    car.add(wingGroup);
  }
  // RF-3D-05 / RF-SIM-08 (aeroFlaps.js): the moving flaps of the year on their own pivots at the hinge (the front ones
  // ride on the front wing, so they go with it).
  const flaps = (body.flaps || []).map((flap) => {
    const pivot = new THREE.Group();
    pivot.name = `flap-${flap.part}`;
    const mesh = new THREE.Mesh(flap.geometry, m[flap.material] || m.carbon);
    mesh.castShadow = shadows;
    pivot.add(mesh);
    if (flap.part === "front" && wingGroup) {
      pivot.position.set(flap.hinge[0] - wingGroup.position.x, flap.hinge[1] - wingGroup.position.y, 0);
      wingGroup.add(pivot);
    } else {
      pivot.position.set(flap.hinge[0], flap.hinge[1], 0);
      car.add(pivot);
    }
    return { part: flap.part, pivot, maxAngle: flap.maxAngle };
  });
  // The driver's head (RF-3D-04): its own group, so a camera from the driver's eyes can hide it, and the
  // primitive helmet's meshes by name, for three/assets/helmets.js to paint the driver's design on them.
  const head = new THREE.Group();
  head.name = "driver-head";
  car.add(head);
  const headMesh = (geometry, material, name) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadows;
    head.add(mesh);
    return mesh;
  };
  car.userData.head = head;
  car.userData.helmet = {
    shell: headMesh(helmet.shell, m.helmet, "helmet-shell"),
    visor: headMesh(helmet.visor, m.visor, "helmet-visor"),
    stripe: headMesh(helmet.stripe, m.trim, "helmet-stripe"),
  };

  // Decals: the team's name on the rear wing (where the cameras behind see it)
  // and on the endplates, the number on the nose, the T-camera on the airbox.
  const second = color2 && color2.toLowerCase() !== color.toLowerCase() ? color2 : null;
  const ink = (hex) => (new THREE.Color(hex).getHSL({}).l > 0.6 ? "#111318" : "#ffffff");
  const label = (name || "").toUpperCase().slice(0, 16);
  const decal = (geometry, material) => {
    if (!geometry || !material) return;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    car.add(mesh);
  };
  if (label && spec.rw) {
    const rw = spec.rw;
    const panel = second || color;
    decal(decalPlane(rw.span * 0.86, 0.11, [0, 0, 1], [0, 1, 0], [-1, 0, 0], [rw.x - rw.chord * 0.62, rw.y - 0.075, 0]), decalMaterial(label, { fg: ink(panel), bg: panel }));
    if (rw.plate) {
      [-1, 1].forEach((side) => {
        decal(
          decalPlane(rw.plate[0] * 0.8, rw.plate[1] * 0.32, side > 0 ? [1, 0, 0] : [-1, 0, 0], [0, 1, 0], [0, 0, side], [rw.x + rw.chord * 0.55 - rw.plate[0] * 0.5, rw.y - rw.plate[1] * 0.5, side * (rw.span / 2 + 0.012)]),
          decalMaterial(label, { fg: "#ffffff" }),
        );
      });
    }
  }
  if (label && spec.highWing) {
    const hw = spec.highWing;
    decal(decalPlane(hw.span * 0.85, 0.14, [0, 0, 1], [0, 1, 0], [-1, 0, 0], [hw.x - hw.chord * 0.4, hw.y + 0.02, 0]), decalMaterial(label, { fg: ink(second || color), bg: second || color }));
  }
  const marks = markings(spec);
  if (number !== null && number !== undefined) {
    if (spec.numberNose || spec.numberSide) {
      decal(decalPlane(0.2, 0.2, [0, 0, 1], [1, 0, 0], [0, 1, 0], [marks.number[0], marks.number[1], 0]), decalMaterial(String(number), { fg: "#111318", bg: spec.numberSide ? "#f6f4ee" : null, width: 128, height: 128, font: "900 96px Arial, sans-serif" }));
    }
  }
  if (spec.tcam && marks.tcam) {
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.12), new THREE.MeshStandardMaterial({ color: tcam, roughness: 0.4 }));
    cam.position.set(marks.tcam[0], marks.tcam[1] + 0.06, 0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.02), m.carbon);
    post.position.set(marks.tcam[0], marks.tcam[1] + 0.025, 0);
    car.add(cam, post);
  }

  const wheels = [];
  const bands = [];
  const grooves = [];
  [
    [spec.front, spec.ft, spec.tf, front, true],
    [spec.rear, spec.rt, spec.tr, rear, false],
  ].forEach(([x, track, t, geometry, steer]) => {
    [-1, 1].forEach((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, t.r, side * (track / 2));
      const spin = new THREE.Group();
      pivot.add(spin);
      const tyreMesh = new THREE.Mesh(geometry.tyre, m.tyre);
      tyreMesh.castShadow = shadows;
      spin.add(tyreMesh);
      if (geometry.rim) spin.add(new THREE.Mesh(geometry.rim, m.rim));
      if (geometry.carbon) spin.add(new THREE.Mesh(geometry.carbon, m.carbon));
      if (geometry.dark) spin.add(new THREE.Mesh(geometry.dark, m.black));
      const band = new THREE.Mesh(geometry.band, bandMaterial(compound, year));
      spin.add(band);
      bands.push(band);
      if (geometry.groove) {
        const paint = tyreMarkingOf(compound, year).groove;
        const groove = new THREE.Mesh(geometry.groove, groovePaintMaterial(paint || TYRE_MARKINGS.plainLetters));
        groove.name = "groove-paint";
        groove.visible = Boolean(paint);
        spin.add(groove);
        grooves.push(groove);
      }
      car.add(pivot);
      wheels.push({ pivot, spin, steer, radius: t.r });
    });
  });
  car.userData.wheels = wheels;
  // RF-3D-05 (three/suspension.js): the body pitches and rolls over wheels that keep to the road.
  const suspension = wheels.map((w) => ({ node: w.pivot, x: w.pivot.position.x, z: w.pivot.position.z, up: { x: 0, y: 1, z: 0 }, applied: 0 }));
  car.userData.setSuspension = (pitch, roll, offsets) => applySuspension(suspension, pitch, roll, offsets);
  // INCIDENTS INC-5 (RF-DEV-08): the damage the engine reports, drawn on the wing group and the wheel pivots.
  const damageNodes = {
    frame: "car",
    wing: wingGroup ? { node: wingGroup, rest: restOf(wingGroup) } : null,
    plates: wingPlates,
    flaps: [],
    wheels: Object.fromEntries(wheels.map((w) => [`${w.pivot.position.x >= 0 ? "f" : "r"}${w.pivot.position.z >= 0 ? "r" : "l"}`, { node: w.pivot, side: Math.sign(w.pivot.position.z) || 1, applied: 0 }])),
  };
  car.userData.damageNodes = damageNodes;
  car.userData.frontWingNode = wingGroup;
  car.userData.setDamage = (look) => applyDamage(damageNodes, look);
  car.userData.spec = spec;
  car.userData.flaps = flaps;
  car.userData.aero = { rear: 0, front: 0 };
  /**
   * The flaps' opening (0..1 each, already eased per frame by the caller, aeroFlaps.flapStep): the
   * angle follows flapEase of it. A year without moving flaps ignores it. No allocation (RNF-02).
   */
  car.userData.setAero = (rear, front) => {
    car.userData.aero.rear = rear;
    car.userData.aero.front = front;
    for (let k = 0; k < flaps.length; k += 1) {
      const flap = flaps[k];
      flap.pivot.rotation.z = flap.maxAngle * flapEase(flap.part === "rear" ? rear : front);
    }
  };
  // RF-3D-05 / RF-SIM-01 (three/steeringRig.js): the steering wheel on its own pivot, turned by `setSteer(angle)` (rad,
  // + = clockwise from the driver: engine/sim/steering.js steerWheel); the screen rides on it.
  if (body.steering) {
    const frame = wheelFrameOf(body.steering);
    const pivot = createWheelPivot(frame);
    const rim = new THREE.Mesh(body.steering.geometry, m.black);
    rim.name = "steering-wheel";
    rim.castShadow = shadows;
    pivot.add(rim);
    car.add(pivot);
    car.userData.steering = { frame, pivot };
    car.userData.setSteer = (angle) => pivot.userData.turn(angle);
  }
  if (hasWheelDisplay(year)) attachWheelDisplay(car, spec, WHEEL_DISPLAY.offset, null, car.userData.steering?.pivot || null);
  // The compound it was built with (an asset car that replaces it starts painted with it, assetCar.js).
  car.userData.compound = compound;
  car.userData.setCompound = (next) => {
    car.userData.compound = next;
    bands.forEach((band) => {
      band.material = bandMaterial(next, year);
    });
    const paint = tyreMarkingOf(next, year).groove;
    grooves.forEach((groove) => {
      groove.visible = Boolean(paint);
      if (paint) groove.material = groovePaintMaterial(paint);
    });
  };
  return car;
};
