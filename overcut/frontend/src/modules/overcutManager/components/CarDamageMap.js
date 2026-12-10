/**
 * HUD-R (docs/manager/INCIDENTS.md §3, §7 moment 2; RF-DEV-08, RF-SIM-09, RF-3D-04, RNF-08, RNF-09): the player's car
 * seen from above, nose up, with every part the engine reports lit in its place - front and rear wing (0-3), floor
 * (0-2), the suspension of each corner (0-2), each tyre (punctured or not), the engine (steam, oil smoke or fire) and
 * the whole car outlined when it limps. Our own drawing (inline SVG, no asset); the parts' levels come from
 * incidentModel.damageMapOf and their words from damageWords, so the picture never says anything by colour alone.
 *
 * Levels paint by data attributes (styles/driverCard.css): 1 light = warn, 2 heavy = neg, 3 lost = the part fades
 * to a dashed outline. A part that changes level crossfades in --mn-dur-3; nothing loops.
 */

import React from "react";
import { INCIDENT } from "./texts";
import { damageWords, engineSmokeOf } from "./incidentModel";

const WHEELS = ["fl", "fr", "rl", "rr"];
// Wheel boxes and the suspension's two wishbones to the chassis, per corner (viewBox 64 × 120, nose at the top).
const WHEEL_BOX = {
  fl: { x: 2, y: 18, w: 11, h: 19 },
  fr: { x: 51, y: 18, w: 11, h: 19 },
  rl: { x: 1, y: 84, w: 13, h: 22 },
  rr: { x: 50, y: 84, w: 13, h: 22 },
};
const ARMS = {
  fl: "M13 24 27 22M13 31 27 33",
  fr: "M51 24 37 22M51 31 37 33",
  rl: "M14 91 25 88M14 99 25 100",
  rr: "M50 91 39 88M50 99 39 100",
};

/** The car's condition as a picture with its words. `map` is incidentModel.damageMapOf(car), never null here. */
const CarDamageMap = ({ map, size = 64, mini = false }) => {
  const smoke = engineSmokeOf(map);
  const words = damageWords(map);
  const label = words.length ? `${INCIDENT.mapTitle()}: ${words.map((line) => line.text).join(", ")}` : `${INCIDENT.mapTitle()}: ${INCIDENT.ok()}`;
  // The head's small map repeats what the damage row says in words, so it is decoration for screen readers.
  return (
    <svg
      className={`dc-carmap${mini ? " is-mini" : ""}`}
      viewBox="0 0 64 120"
      width={size}
      height={(size * 120) / 64}
      role={mini ? undefined : "img"}
      aria-label={mini ? undefined : label}
      aria-hidden={mini ? "true" : undefined}
      data-testid={mini ? "car-damage-mini" : "car-damage-map"}
      data-limp={map.limp !== null ? "" : undefined}
      data-motion={map.motion || undefined}
    >
      {!mini && <title>{label}</title>}
      {/* floor: the plank and the sidepods' underside, behind everything */}
      <path className="dc-carmap__part" data-part="floor" data-level={map.floor} d="M14 44h36l2 40-6 12H18l-6-12z" />
      {/* the chassis: nose, cockpit, sidepods, engine cover, gearbox */}
      <path className="dc-carmap__body" d="M29 8h6l2 18 1 10h7l3 8v30l-5 10-3 14h-16l-3-14-5-10V44l3-8h7l1-10z" />
      <ellipse className="dc-carmap__cockpit" cx="32" cy="46" rx="4" ry="7" />
      {/* the engine, lit by its smoke */}
      <rect className="dc-carmap__part" data-part="engine" data-smoke={smoke || undefined} data-level={smoke ? 2 : 0} x="26" y="62" width="12" height="18" rx="3" />
      {/* the wings */}
      <path className="dc-carmap__part" data-part="frontWing" data-level={map.frontWing} d="M5 6h54v6H5zM5 4v10M59 4v10" />
      <path className="dc-carmap__part" data-part="rearWing" data-level={map.rearWing} d="M14 108h36v7H14zM14 106v11M50 106v11" />
      {/* the suspension and the tyres of each corner */}
      {WHEELS.map((wheel, index) => (
        <g key={wheel}>
          <path className="dc-carmap__arm" data-part={`susp_${wheel}`} data-level={map.susp[index]} d={ARMS[wheel]} />
          <rect
            className="dc-carmap__tyre"
            data-part={`tyre_${wheel}`}
            data-puncture={map.puncture[index] ? "" : undefined}
            data-level={map.susp[index] === 2 ? 2 : 0}
            x={WHEEL_BOX[wheel].x}
            y={WHEEL_BOX[wheel].y}
            width={WHEEL_BOX[wheel].w}
            height={WHEEL_BOX[wheel].h}
            rx="2.5"
            transform={map.susp[index] === 2 ? `rotate(${index % 2 ? 8 : -8} ${WHEEL_BOX[wheel].x + WHEEL_BOX[wheel].w / 2} ${WHEEL_BOX[wheel].y + WHEEL_BOX[wheel].h / 2})` : undefined}
          />
          {map.puncture[index] && (
            <path
              className="dc-carmap__flat"
              d={`M${WHEEL_BOX[wheel].x + 2} ${WHEEL_BOX[wheel].y + WHEEL_BOX[wheel].h - 4}h${WHEEL_BOX[wheel].w - 4}`}
            />
          )}
        </g>
      ))}
    </svg>
  );
};

export default CarDamageMap;
