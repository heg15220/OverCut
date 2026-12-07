/**
 * The steering-wheel display (CAM-C4, VIEW-15, F1M24-CHINA §2.4 and §1.5 «Volante»; RF-3D-04, RF-SIM-05,
 * SRS §6, RNF-07).
 *
 * One source each: what the screen shows by era is data/balance/cameras.json wheelDisplay.byEra (gear,
 * speed, KERS or ERS - nothing of energy before 2009, none in 2010, KERS 2009/2011-2013, ERS from 2014),
 * the shift lights come on from the engine's `pose.rpm` against the era's (or the maker's) `shiftRpm` of
 * data/balance/race-powertrain.json (engine/sim/powertrain.js, read only). The view draws the frame of
 * the same pose it places the car with - the pose of the race clock the sound also reads - so the lights
 * change on the frame the revs change (≤ 1 frame, under the ≤ 0,1 s of VIEW-15 / AUD-C12). Pure apart
 * from `drawWheelDisplay`, which paints a 2D canvas context.
 */

import cameraData from "../data/balance/cameras.json";
import hudData from "../data/balance/hud.json";
import { eraOf, manufacturerOf } from "../engine/sim/powertrain";

export const WHEEL_DISPLAY = cameraData.wheelDisplay;

/** The byEra row of `year` (null before the wheel had a screen, SRS §6). */
export const wheelLayoutFor = (year) => {
  if (!Number.isFinite(year) || year < WHEEL_DISPLAY.from || year > WHEEL_DISPLAY.to) return null;
  return (WHEEL_DISPLAY.byEra || []).find((row) => year >= row.from && year <= row.to) || null;
};

/** The rpm the lights fill at: the maker's measured shift point when the era has one, else the era's. */
export const shiftRpmFor = (year, manufacturer = null) => {
  const era = eraOf(Number.isFinite(year) ? year : 2020);
  const maker = manufacturer ? manufacturerOf(era, manufacturer) : null;
  return maker ? maker.shiftRpm : era.engine.shiftRpm;
};

/**
 * The shift lights for `rpm`: { lit, count, share }. None lit below `leds.startShare` of `shiftRpm`,
 * all of them from `shiftRpm` up, a straight fill between (floored to whole lights).
 */
export const shiftLightsOf = (rpm, shiftRpm, leds) => {
  if (!leds || !(leds.count > 0)) return { lit: 0, count: 0, share: 0 };
  const count = leds.count;
  if (!Number.isFinite(rpm) || !(shiftRpm > 0)) return { lit: 0, count, share: 0 };
  const start = Number.isFinite(leds.startShare) ? leds.startShare : 0;
  const fill = Math.min(1, Math.max(0, (rpm / shiftRpm - start) / Math.max(1e-6, 1 - start)));
  const lit = rpm >= shiftRpm ? count : Math.min(count, Math.floor(fill * count + 1e-9));
  return { lit, count, share: lit / count };
};

/** The colour of light `i` of `count`: leds.colors spread in equal bands from left to right. */
export const ledColourOf = (leds, i) => {
  const colours = leds.colors;
  const band = Math.min(colours.length - 1, Math.floor((i * colours.length) / leds.count));
  return colours[band];
};

/** What the display reads for a gear from the power unit: N in neutral, R in reverse. */
export const gearText = (gear) => (!Number.isFinite(gear) ? "" : gear === 0 ? "N" : gear < 0 ? "R" : String(Math.round(gear)));

const MS_TO_KMH = 3.6;

/** Labels of the indicator lamps: technical names, the same in Spanish and English (RNF-08). */
export const INDICATOR_LABELS = { drs: "DRS", aero: "AERO", kers: "KERS", ers: "ERS", ovt: "OVT", boost: "BOOST" };

/** HUD-PIT HP-1: the deadband of "deploying" (kW), the band's own (hud.json broadcast.telemetry.energy, RNF-07). */
const DEPLOY_DEADBAND_KW = hudData.broadcast.telemetry.energy.dirDeadbandKw;

/** The overtake mode's lamp state (HUD-PIT HP-1 §2.6 test 4): the engine's armed / active, else the pit wall's order. */
export const overtakeLampOf = (overtake = null, ersMode = null) => {
  if (overtake && typeof overtake === "object") return overtake.active ? "active" : overtake.armed ? "armed" : "off";
  return ersMode === "overtake" ? "armed" : "off";
};

/**
 * Which lamps of `indicators` are lit this frame (SRS §6: a row only lists its era's): drs / aero with the
 * rear flap open (pose.wingOpen, the engine's DRS or active aero), kers / ers while the store deploys (HUD-PIT
 * HP-1: the store's own power `storeDeployKw` above the band's deadband when the trail carries it - never the
 * MGU-H's direct feed; else car.ersMode deploy or overtake), ovt in the overtake mode with its state (HUD-PIT HP-1:
 * `overtake` { armed, active } from the engine - car.energyLive overtakeArmed / overtakeActive - "armed" drawn as an
 * outline, "active" filled; without it, the pit wall's order reads as armed), boost with a turbo pressure above the
 * race one (`boostShare` > 1, engine/turboBoost.js boostEffectOf). [{ id, label, on, state? }].
 */
export const indicatorsOf = (indicators = [], { wingOpen = null, ersMode = null, boostShare = null, overtake = null, storeDeployKw = null } = {}) =>
  indicators.map((id) => {
    let on = false;
    let state;
    if (id === "drs" || id === "aero") on = Number.isFinite(wingOpen) && wingOpen > 0.5;
    else if (id === "kers" || id === "ers") on = Number.isFinite(storeDeployKw) ? storeDeployKw > DEPLOY_DEADBAND_KW : ersMode === "deploy" || ersMode === "overtake";
    else if (id === "ovt") {
      state = overtakeLampOf(overtake, ersMode);
      on = state !== "off";
    } else if (id === "boost") on = Number.isFinite(boostShare) && boostShare > 1;
    return state === undefined ? { id, label: INDICATOR_LABELS[id] || id.toUpperCase(), on } : { id, label: INDICATOR_LABELS[id] || id.toUpperCase(), on, state };
  });

/**
 * What the wheel shows this frame: { style, gear, speed, rpm, energy, lights, lamps, key } for a car of
 * `year` with the pose of the race clock (`pose.gear`, `pose.rpm`, `pose.v` m/s, `pose.wingOpen`).
 * `battery` is the car's charge in % (null when the engine gives none: no energy bar, not a made-up
 * one); `ersMode` and `boostShare` light the lamps. `key` changes only when something drawn changes
 * (the revs in steps of 100), so the canvas repaints only then. null without a display.
 */
export const wheelFrameOf = ({ year, pose = {}, battery = null, shiftRpm = null, ersMode = null, boostShare = null, overtake = null, layout = wheelLayoutFor(year) } = {}) => {
  if (!layout) return null;
  const fields = layout.fields || [];
  const gear = fields.includes("gear") ? gearText(pose.gear) : "";
  const speed = fields.includes("speed") && Number.isFinite(pose.v) ? Math.round(pose.v * MS_TO_KMH) : null;
  const rpm = fields.includes("rpm") && Number.isFinite(pose.rpm) ? Math.max(0, Math.round(pose.rpm / 100) * 100) : null;
  const energyField = fields.find((field) => field === "kers" || field === "ers") || null;
  // HUD-PIT HP-1: the store's share from the trail (pose.soc, every frame) when there is one, else the tick's %.
  const charge = Number.isFinite(battery) ? (Number.isFinite(pose.soc) ? pose.soc * 100 : battery) : null;
  const energy = energyField && Number.isFinite(charge) ? { label: energyField.toUpperCase(), share: Math.min(1, Math.max(0, charge / 100)) } : null;
  const lights = shiftLightsOf(pose.rpm, shiftRpm ?? shiftRpmFor(year), layout.leds);
  const lamps = indicatorsOf(layout.indicators, { wingOpen: pose.wingOpen, ersMode, boostShare, overtake, storeDeployKw: pose.storeDeployKw });
  const style = layout.style || "classic";
  const key = `${style}|${gear}|${speed ?? ""}|${rpm ?? ""}|${energy ? `${energy.label}${Math.round(energy.share * 20)}` : ""}|${lights.lit}|${lamps.map((lamp) => (lamp.state ? lamp.state.charAt(0) : lamp.on ? 1 : 0)).join("")}`;
  return { style, gear, speed, rpm, energy, lights, lamps, leds: layout.leds, key };
};

/** Canvas size (px) of the screen texture. */
export const CANVAS = { width: 256, height: 128 };

const LAMP_COLOURS = { drs: "#2fd34a", aero: "#2fd34a", kers: "#ffd21f", ers: "#ffd21f", ovt: "#c04dff", boost: "#ff8a1f" };

/**
 * Paint a frame on a 2D context `g` of CANVAS size. Both styles: the shift lights in a row on top, the
 * gear big in the middle, the revs and the era's lamps (DRS, AERO, KERS, ERS, OVT, BOOST) along the
 * bottom. `classic` (to 2013): a black panel, revs to the right of the gear. `screen` (from 2014): the
 * speed to the left, the revs to the right and the energy bar under the gear. Only numbers and technical
 * names (the same in Spanish and English, RNF-08).
 */
export const drawWheelDisplay = (g, frame, colors = WHEEL_DISPLAY.colors) => {
  const { width, height } = CANVAS;
  g.fillStyle = colors.bg;
  g.fillRect(0, 0, width, height);
  if (!frame) return;
  const leds = frame.leds;
  if (leds && frame.lights?.count > 0) {
    const step = width / frame.lights.count;
    for (let i = 0; i < frame.lights.count; i += 1) {
      g.fillStyle = i < frame.lights.lit ? ledColourOf(leds, i) : leds.offColor || "#1b1f26";
      g.fillRect(i * step + 2, 3, step - 4, 14);
    }
  }
  const screen = frame.style === "screen";
  g.fillStyle = colors.fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 64px Arial, sans-serif";
  if (frame.gear) g.fillText(frame.gear, width / 2, 62);
  g.font = "700 22px Arial, sans-serif";
  if (frame.rpm !== null && frame.rpm !== undefined) g.fillText(String(frame.rpm), screen ? width - 44 : width - 52, screen ? 50 : 62);
  if (screen && frame.speed !== null && frame.speed !== undefined) g.fillText(String(frame.speed), 44, 50);
  else if (!screen && frame.speed !== null && frame.speed !== undefined) g.fillText(String(frame.speed), 52, 62);
  if (frame.energy) {
    g.font = "700 13px Arial, sans-serif";
    g.fillText(frame.energy.label, screen ? 44 : width - 52, screen ? 78 : 84);
    g.fillStyle = "#2a2f38";
    g.fillRect(screen ? 96 : width - 76, screen ? 92 : 92, screen ? 64 : 48, 6);
    g.fillStyle = "#ffd21f";
    g.fillRect(screen ? 96 : width - 76, 92, (screen ? 64 : 48) * frame.energy.share, 6);
  }
  const lamps = frame.lamps || [];
  if (lamps.length) {
    const w = width / lamps.length;
    g.font = "800 14px Arial, sans-serif";
    lamps.forEach((lamp, i) => {
      // HUD-PIT HP-1: the overtake mode armed (available) is an outlined lamp, active a filled one.
      const outlined = lamp.state === "armed";
      const colour = LAMP_COLOURS[lamp.id] || "#ffffff";
      g.fillStyle = lamp.on && !outlined ? colour : "#1b1f26";
      g.fillRect(i * w + 4, 104, w - 8, 20);
      if (outlined && typeof g.strokeRect === "function") {
        g.strokeStyle = colour;
        g.lineWidth = 2;
        g.strokeRect(i * w + 5, 105, w - 10, 18);
      }
      g.fillStyle = outlined ? colour : lamp.on ? "#0c0e12" : "#5b6270";
      g.fillText(lamp.label, i * w + w / 2, 115);
    });
  }
};
