/**
 * The broadcast graphics over the live picture (RF-3D-04, RF-WKD-07, RNF-02, RNF-09, RNF-08, SRS §6):
 * OverCut's own design - the brand's bone, gold and navy, Archivo and Chivo Mono, and the brand's cut
 * corner as the one signature of every plate. components/broadcastModel.js computes what they read;
 * data/balance/hud.json broadcast decides where they show and their sizes.
 *
 *   useTelemetryBus()   a per-frame channel: the view's animation loop publishes the on-air car's
 *                       telemetry frame, the band and the speed readout repaint their own nodes - no
 *                       React render at 60 fps (RNF-02), only when the frame's key changes
 *   TelemetryBand       onboard (HUD-PIT HP-1 §2.2): three modules - pedals and g-forces · the rev arc
 *                       of the era with speed (two units), gear and the moving wing's chips (DRS, or
 *                       front and rear active aero, three states with words) · the shared battery /
 *                       boost gauge (energyGauge.js: KERS allowance, ERS / 2026 charge with the overtake
 *                       mode, turbo boost) and the fuel line
 *   LowerThird          TV and exterior cameras: position, team rail, name and number, the running lap
 *                       and the reference (the race's fastest lap or the session's P1), the lap just
 *                       done with its delta and tone (in words too), and the live speed and gear
 *   RadioPlate          your team's radio with its words and a waveform
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { OwnTeamMark, readableOn } from "./atoms";
import { cardWord, t } from "./texts";
import { bt } from "./broadcastTexts";
import { BROADCAST, arcPath, arcPoint, deltaText, lapToneOf, rpmTicksOf, runningText, speakingOf, waveOf } from "./broadcastModel";
import { IconBattle, IconGauge, IconGearbox, IconGapClosing, IconGapOpening, IconRadio } from "./icons";
import { EnergyGauge } from "./energyGauge";
import { RadioAvatar, radioSubject, radioTurns } from "./RadioChat";
import "./styles/broadcast.css";

/** A per-frame channel: publish(frame) from the animation loop, subscribe(fn) from the readouts. */
export const useTelemetryBus = () => {
  const bus = useRef(null);
  if (!bus.current) {
    const listeners = new Set();
    let last = null;
    bus.current = {
      publish: (frame) => {
        last = frame;
        listeners.forEach((fn) => fn(frame));
      },
      subscribe: (fn) => {
        listeners.add(fn);
        if (last) fn(last);
        return () => listeners.delete(fn);
      },
      last: () => last,
    };
  }
  return bus.current;
};

/** Subscribe `apply` to `bus` (or apply `frame` once when there is no bus: tests, the 2D view). */
const useFrame = (bus, frame, apply) => {
  const seen = useRef(null);
  const run = (next) => {
    if (!next || next.key === seen.current) return;
    seen.current = next.key;
    apply(next);
  };
  const runRef = useRef(run);
  runRef.current = run;
  useLayoutEffect(() => {
    if (frame) runRef.current(frame);
  });
  useEffect(() => (bus ? bus.subscribe((next) => runRef.current(next)) : undefined), [bus]);
};

const UNIT = { kmh: "km/h", mph: "mph" };
const setText = (node, text) => {
  if (node && node.textContent !== text) node.textContent = text;
};

/** The words LiveRace passes to telemetryFrameOf (kept for its call; the band's own words are in broadcastTexts.js). */
const chipWords = () => ({ straight: bt("wingStraight"), corner: bt("wingAvailable"), overtake: bt("overtake") });
export { chipWords };

/**
 * HUD-PIT HP-1 (§2.2): the geometry of the band from hud.json broadcast.telemetry (RNF-07): the SVG of the pedals and
 * core modules (the energy module is HTML, the shared gauge), the arc, the pedal columns and the g circle.
 */
export const bandGeometryOf = (config = BROADCAST.telemetry) => {
  const { layout, core, pedals } = config;
  const widths = layout.moduleWidthPx;
  const svgW = widths.pedals + widths.core;
  const svgH = layout.heightPx - layout.chipRowPx;
  const pedalTop = Math.max(0, svgH / 2 - pedals.heightPx / 2 - 14);
  const pedalGap = pedals.widthPx * 2;
  const brakeX = Math.round(widths.pedals * 0.06);
  const gR = Math.min(widths.pedals * 0.18, pedals.heightPx * 0.4);
  return {
    svgW,
    svgH,
    arc: { cx: core.cx, cy: core.cy, r: core.r, arcDeg: core.arcDeg },
    speedPx: core.speedPx,
    gearPx: core.gearPx,
    pedals: {
      top: pedalTop,
      height: pedals.heightPx,
      width: pedals.widthPx,
      brakeX,
      throttleX: brakeX + pedals.widthPx + pedalGap,
    },
    g: { cx: widths.pedals - gR - Math.round(widths.pedals * 0.04), cy: pedalTop + gR, r: gR, max: pedals.gMax, trail: pedals.gTrailFrames },
    columns: `${svgW}fr ${widths.energy}fr`,
    chipColumns: `${widths.pedals}fr ${widths.core}fr ${widths.energy}fr`,
  };
};

/** The shape of what the band draws (the gauge's kind and parts, the wing's chips, the fuel fields): React renders on its change only. */
const shapeOf = (frame) => {
  if (!frame) return "";
  const energy = frame.energy;
  const lap = energy && energy.lap ? energy.lap : {};
  const gauge = energy ? [energy.kind, energy.system, energy.overtake ? 1 : 0, Number.isFinite(lap.deployLimit) ? 1 : 0, Number.isFinite(lap.harvestLimit) ? 1 : 0, energy.boost ? energy.boost.levels.join("/") : ""].join(":") : "";
  return [gauge, (frame.aero || []).map((chip) => chip.id).join(","), frame.fuel ? frame.fuel.fields.join(",") : ""].join("|");
};

const pctText = (value) => `${Math.round(value * 100)} %`;

/**
 * The onboard band (HUD-PIT HP-1 §2.2; RF-3D-04, RF-SIM-05, RF-SIM-08, RNF-02, RNF-09): three modules read left to
 * right over one navy base with the brand's cut corner - pedals and g-forces · the core (rev arc of the era, speed,
 * gear, and at its foot the moving wing's chips with their three states) · energy (the shared battery / boost gauge,
 * components/energyGauge.js, and the fuel line). `scale` the era's rev range (broadcastModel.rpmScaleOf), `who`
 * { position, code, color } of the car on air, `frame` a telemetryFrameOf frame (or `bus` to follow the animation
 * loop: every frame repaints the band's own nodes, React renders only when the shape changes).
 */
export const TelemetryBand = ({ bus = null, frame = null, scale, who = null, config = BROADCAST.telemetry }) => {
  const geo = useMemo(() => bandGeometryOf(config), [config]);
  const geometry = geo.arc;
  const ticks = useMemo(() => rpmTicksOf(scale, config), [scale, config]);
  const shiftShare = scale.max > scale.min ? (scale.shift - scale.min) / (scale.max - scale.min) : 1;
  const nodes = useRef({});
  const trail = useRef([]);
  const latest = useRef(frame || (bus && bus.last ? bus.last() : null));
  const [shape, setShape] = useState(() => shapeOf(latest.current));
  const ref = (name) => (node) => {
    nodes.current[name] = node;
  };
  const P = geo.pedals;
  const G = geo.g;

  useFrame(bus, frame, (next) => {
    latest.current = next;
    const nextShape = shapeOf(next);
    if (nextShape !== shape) setShape(nextShape);
    const n = nodes.current;
    if (!n.root) return;
    n.revs?.setAttribute("d", arcPath(0, Math.min(next.share, shiftShare), geometry));
    n.over?.setAttribute("d", next.share > shiftShare ? arcPath(shiftShare, next.share, geometry) : "");
    n.root.dataset.shift = next.shifting ? "on" : "off";
    setText(n.speed0, next.speeds[0]?.value === null || next.speeds[0] === undefined ? "—" : String(next.speeds[0].value));
    if (next.speeds[1]) setText(n.speed1, next.speeds[1].value === null ? "" : `${next.speeds[1].value} ${UNIT[next.speeds[1].unit]}`);
    setText(n.gear, next.gear || "—");
    setText(n.rpm, next.rpm === null ? "" : (next.rpm / 1000).toFixed(1));
    n.throttle?.setAttribute("y", String(P.top + P.height * (1 - next.throttle)));
    n.throttle?.setAttribute("height", String(P.height * next.throttle));
    n.brake?.setAttribute("y", String(P.top + P.height * (1 - next.brake)));
    n.brake?.setAttribute("height", String(P.height * next.brake));
    setText(n.throttlePct, pctText(next.throttle));
    setText(n.brakePct, pctText(next.brake));
    // The g dot and its short trail (lateral to the right, braking up: the way the body is pushed).
    if (next.g && n.gDot) {
      // Keep diagonal loads inside the circular instrument, without clipping the numeric reading.
      const magnitude = Math.hypot(next.g.lat, next.g.lon);
      const extent = Math.max(G.max, magnitude);
      const x = G.cx + (next.g.lat / extent) * G.r;
      const y = G.cy - (next.g.lon / extent) * G.r;
      setText(n.gLoad, `${magnitude.toFixed(1)} g`);
      n.gDot.setAttribute("cx", x.toFixed(1));
      n.gDot.setAttribute("cy", y.toFixed(1));
      if (G.trail > 0) {
        trail.current.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        if (trail.current.length > G.trail) trail.current.splice(0, trail.current.length - G.trail);
        n.gTrail?.setAttribute("points", trail.current.join(" "));
      }
    }
    if (!next.g) {
      trail.current.length = 0;
      n.gTrail?.setAttribute("points", "");
      setText(n.gLoad, "—");
    }
    n.gDot?.setAttribute("visibility", next.g ? "visible" : "hidden");
    const gWords = next.g ? `${Math.abs(next.g.lat).toFixed(1)} g ${bt("gLateral")}, ${Math.abs(next.g.lon).toFixed(1)} g ${bt("gLongitudinal")}` : "";
    n.root.setAttribute(
      "aria-label",
      [
        next.speeds[0]?.value !== null && next.speeds[0] ? `${next.speeds[0].value} ${UNIT[next.speeds[0].unit]}` : "",
        next.gear ? `${bt("gearWord")} ${next.gear}` : "",
        next.rpm !== null ? `${next.rpm} rpm` : "",
        `${bt("brake")} ${pctText(next.brake)}`,
        `${bt("throttle")} ${pctText(next.throttle)}`,
        gWords,
      ]
        .filter(Boolean)
        .join(", "),
    );
    // The moving wing's chips: their state and word on every frame (the set renders with the shape).
    (next.aero || []).forEach((chip) => {
      const el = n.wing?.querySelector(`[data-chip="${chip.id}"]`);
      if (!el) return;
      if (el.dataset.state !== chip.state) el.dataset.state = chip.state;
      setText(el.querySelector("[data-part=\"word\"]"), chip.word);
      el.setAttribute("aria-label", `${chip.label}: ${chip.word}`);
    });
    // The fuel line.
    if (next.fuel) {
      setText(n.fuelKg, Number.isFinite(next.fuel.kg) ? `${next.fuel.kg.toFixed(1)} kg` : "");
      setText(n.fuelLap, Number.isFinite(next.fuel.lapKg) ? `${next.fuel.lapKg.toFixed(2)} kg/${bt("fuelLap")}` : "");
    }
  });

  const now = latest.current;
  const energyModel = (bus && bus.last && bus.last() ? bus.last().energy : null) || (now ? now.energy : null);
  const aero = now ? now.aero || [] : [];
  const fuel = now ? now.fuel : null;
  const outer = { ...geometry, r: geometry.r + 14 };
  const left = arcPoint(0, outer);
  const right = arcPoint(1, outer);
  return (
    <div
      className="bc-band"
      data-testid="telemetry-band"
      data-shape={shape}
      style={{ "--bc-columns": geo.columns, "--bc-chip-columns": geo.chipColumns, "--bc-chip-row": `${config.layout.chipRowPx}px`, ...(who?.color ? { "--rail": readableOn(who.color, "#0e1520") } : {}) }}
    >
      <div className="bc-band__base">
        <svg ref={ref("root")} className="bc-band__svg" viewBox={`0 0 ${geo.svgW} ${geo.svgH}`} preserveAspectRatio="xMidYMax meet" role="img" aria-label={bt("bandLabel")} data-shift="off">
          <path className="bc-band__dial" d={`M ${left.x} ${geo.svgH} L ${left.x} ${left.y} A ${geometry.r + 14} ${geometry.r + 14} 0 0 1 ${right.x} ${right.y} L ${right.x} ${geo.svgH} Z`} />
          <g className="bc-band__module" data-module="pedals">
            <g className="bc-band__pedal" data-pedal="brake">
              <text ref={ref("brakePct")} className="bc-band__pct" x={P.brakeX + P.width / 2} y={P.top - 6} textAnchor="middle">
                0 %
              </text>
              <rect className="bc-band__pedal-track" x={P.brakeX} y={P.top} width={P.width} height={P.height} rx={2} />
              <rect ref={ref("brake")} className="bc-band__pedal-fill" x={P.brakeX} y={P.top + P.height} width={P.width} height={0} rx={2} />
              <text className="bc-band__caption" x={P.brakeX + P.width / 2} y={P.top + P.height + 16} textAnchor="middle">
                {bt("brake")}
              </text>
            </g>
            <g className="bc-band__pedal" data-pedal="throttle">
              <text ref={ref("throttlePct")} className="bc-band__pct" x={P.throttleX + P.width / 2} y={P.top - 6} textAnchor="middle">
                0 %
              </text>
              <rect className="bc-band__pedal-track" x={P.throttleX} y={P.top} width={P.width} height={P.height} rx={2} />
              <rect ref={ref("throttle")} className="bc-band__pedal-fill" x={P.throttleX} y={P.top + P.height} width={P.width} height={0} rx={2} />
              <text className="bc-band__caption" x={P.throttleX + P.width / 2} y={P.top + P.height + 16} textAnchor="middle">
                {bt("throttle")}
              </text>
            </g>
            <g className="bc-band__g" data-testid="g-dot">
              <text ref={ref("gLoad")} className="bc-band__load" x={G.cx} y={G.cy + G.r + 33} textAnchor="middle" />
              <circle className="bc-band__g-ring" cx={G.cx} cy={G.cy} r={G.r} />
              <circle className="bc-band__g-ring is-inner" cx={G.cx} cy={G.cy} r={G.r / 2} />
              <line className="bc-band__g-axis" x1={G.cx - G.r} y1={G.cy} x2={G.cx + G.r} y2={G.cy} />
              <line className="bc-band__g-axis" x1={G.cx} y1={G.cy - G.r} x2={G.cx} y2={G.cy + G.r} />
              <polyline ref={ref("gTrail")} className="bc-band__g-trail" points="" />
              <circle ref={ref("gDot")} className="bc-band__g-dot" cx={G.cx} cy={G.cy} r={3} />
              <text className="bc-band__caption" x={G.cx} y={G.cy + G.r + 14} textAnchor="middle">
                {bt("gForce")}
              </text>
            </g>
          </g>
          <g className="bc-band__module" data-module="core">
            <path className="bc-band__track" d={arcPath(0, 1, geometry)} />
            <path className="bc-band__redline" d={arcPath(shiftShare, 1, geometry)} />
            <path ref={ref("revs")} className="bc-band__revs" d="" />
            <path ref={ref("over")} className="bc-band__over" d="" />
            {ticks.map((tick) => {
              const a = arcPoint(tick.share, { ...geometry, r: geometry.r - 6 });
              const b = arcPoint(tick.share, { ...geometry, r: geometry.r - (tick.label ? 14 : 10) });
              const l = arcPoint(tick.share, { ...geometry, r: geometry.r - 24 });
              return (
                <g key={tick.rpm} className={tick.label ? "bc-band__tick is-major" : "bc-band__tick"}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                  {tick.label && (
                    <text x={l.x} y={l.y + 4} textAnchor="middle">
                      {tick.label}
                    </text>
                  )}
                </g>
              );
            })}
            <text ref={ref("speed0")} className="bc-band__speed" x={geometry.cx} y={98} textAnchor="middle" style={{ fontSize: `${geo.speedPx}px` }}>
              —
            </text>
            <text className="bc-band__unit" x={geometry.cx} y={116} textAnchor="middle">
              {UNIT[(config.units || ["kmh"])[0]]}
            </text>
            <text ref={ref("speed1")} className="bc-band__speed2" x={geometry.cx} y={136} textAnchor="middle" />
            <g className="bc-band__gearbox">
              <rect x={geometry.cx - 100} y={86} width={36} height={36} rx={6} />
              <text ref={ref("gear")} x={geometry.cx - 82} y={113} textAnchor="middle" style={{ fontSize: `${geo.gearPx}px` }}>
                —
              </text>
              <text className="bc-band__caption" x={geometry.cx - 82} y={138} textAnchor="middle">
                {bt("gear")}
              </text>
            </g>
            <g className="bc-band__rpmbox">
              <text ref={ref("rpm")} x={geometry.cx + 78} y={109} textAnchor="middle" />
              <text className="bc-band__caption" x={geometry.cx + 78} y={130} textAnchor="middle">
                {bt("rpmThousands")}
              </text>
            </g>
          </g>
        </svg>
        <div className="bc-band__energy" data-module="energy">
          {energyModel && energyModel.kind ? <EnergyGauge model={energyModel} size="band" bus={bus} busKey="energy" /> : null}
        </div>
      </div>
      <div className="bc-band__chips">
        <span className="bc-band__who-cell">
          {who && (
            <span className="bc-chip bc-chip--who" data-on="on">
              <b>{who.position}</b>
              <i aria-hidden="true" />
              {who.code}
            </span>
          )}
        </span>
        <span ref={ref("wing")} className="bc-band__systems" role="group" aria-label={bt("wingGroup")}>
          {aero.map((chip) => (
            <span key={chip.id} className="bc-chip bc-chip--wing" data-chip={chip.id} data-state={chip.state} aria-label={`${chip.label}: ${chip.word}`}>
              <i className="bc-chip__lamp" aria-hidden="true" />
              <b>{chip.label}</b>
              <span data-part="word">{chip.word}</span>
            </span>
          ))}
        </span>
        {fuel && (
          <p className="bc-band__fuel" data-testid="band-fuel" title={`${bt("fuel")} (${bt("fuelOnBoard")})`}>
            <small>{bt("fuel")}</small>
            {fuel.fields.includes("kg") && <b ref={ref("fuelKg")}>{Number.isFinite(fuel.kg) ? `${fuel.kg.toFixed(1)} kg` : ""}</b>}
            {fuel.fields.includes("lapKg") && <span ref={ref("fuelLap")}>{Number.isFinite(fuel.lapKg) ? `${fuel.lapKg.toFixed(2)} kg/${bt("fuelLap")}` : ""}</span>}
          </p>
        )}
      </div>
    </div>
  );
};

/** The live speed and gear inside the lower third, repainted from the bus. */
const SpeedReadout = ({ bus, frame }) => {
  const speed = useRef(null);
  const gear = useRef(null);
  useFrame(bus, frame, (next) => {
    setText(speed.current, next.speeds[0]?.value === null || !next.speeds[0] ? "—" : String(next.speeds[0].value));
    setText(gear.current, next.gear || "—");
  });
  const unit = UNIT[(BROADCAST.telemetry.units || ["kmh"])[0]];
  return (
    <span className="bc-lower__speed" data-testid="live-speed">
      <span>
        <b ref={speed}>—</b>
        <small><IconGauge size={14} />{unit}</small>
      </span>
      <span>
        <b ref={gear}>—</b>
        <small><IconGearbox size={14} />{t("marcha", "gear")}</small>
      </span>
    </span>
  );
};

const TONE_WORD = { best: () => t("Mejor vuelta", "Fastest"), pb: () => t("Mejor propia", "Personal best"), slow: () => "" };

/**
 * The lower third. `who` { position, name, number, team, color, ownTeam? (a team you built, for its badge) }; `clock` a lapClockOf result;
 * `reference` { label, code, time } (the race's fastest lap, or the session's P1) or null; `ownBest`
 * the car's own best; `speed` { bus, frame } for the live readout, or null in eras / views without it.
 */
export const LowerThird = ({ who, clock, reference = null, ownBest = null, speed = null }) => {
  if (!who || !clock) return null;
  const tone = clock.showLast ? lapToneOf(clock.last, reference?.time, ownBest) : null;
  return (
    <section className="bc-lower" data-leader={who.position === 1 ? "" : undefined} data-testid="lower-third" aria-label={t("Coche en pantalla", "Car on air")} style={{ "--rail": readableOn(who.color || "#808080", "#0e1520") }}>
      <span className="bc-lower__pos">{who.position}</span>
      <i className="bc-lower__rail" aria-hidden="true" />
      <OwnTeamMark team={who.ownTeam} size={32} className="bc-lower__own" />
      <span className="bc-lower__who">
        <b>{who.name}</b>
        <small>{[who.number ? `#${who.number}` : null, who.team].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="bc-lower__lap" data-tone={tone || undefined}>
        {clock.showLast ? (
          <>
            <b data-testid="lap-time">{lapText(clock.last)}</b>
            <small>
              {reference && Number.isFinite(reference.time) ? `${deltaText(clock.last, reference.time)} ${t("con", "to")} ${reference.code}` : ""}
              {tone && TONE_WORD[tone]() ? <em> · {TONE_WORD[tone]()}</em> : null}
            </small>
          </>
        ) : (
          <>
            <b data-testid="lap-time" data-phase={clock.phase || "push"}>{runningText(clock.running)}</b>
            <small>
              {clock.phase === "out"
                ? t("Vuelta de salida", "Out lap")
                : clock.phase === "in"
                  ? t("Vuelta de entrada", "In lap")
                  : reference && Number.isFinite(reference.time)
                    ? `${reference.label} ${reference.code} ${lapText(reference.time)}`
                    : t(`Vuelta ${clock.lap}`, `Lap ${clock.lap}`)}
            </small>
          </>
        )}
      </span>
      {speed && <SpeedReadout bus={speed.bus} frame={speed.frame} />}
    </section>
  );
};

/** A full lap time, "1:27.511". */
export const lapText = (seconds) => {
  if (!Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(3).padStart(6, "0")}`;
};

/** Your team's radio: who, the words, a waveform (static with prefers-reduced-motion). */
export const RadioPlate = ({ radio, name, color, text, details, onOpen, bars = BROADCAST.radio.bars }) => {
  const wave = useMemo(() => (radio ? waveOf(`${radio.at}-${radio.message?.carId ?? ""}-${radio.message?.kind ?? ""}`, bars) : []), [radio, bars]);
  if (!radio) return null;
  // HUD-R: the waveform moves only while the message is being spoken, then holds still (no loop without life).
  const speaking = speakingOf(radio.age, text);
  const { message } = radio;
  const turns = radioTurns(message, text, name);
  const line = turns[turns.length - 1];
  return (
    <section key={radio.at} className="bc-radio rc-live" data-testid="radio-plate" data-speaking={speaking ? "" : undefined} role="status" aria-live="polite" style={{ "--rail": readableOn(color || "#808080", "#0e1520") }}>
      <RadioAvatar pilot={line.pilot} id={message.carId} details={details} />
      <header className="bc-radio__head">
        <IconRadio size={16} className="bc-radio__icon" />
        <strong>{radioSubject(message)}</strong>
        <span className="bc-radio__wave" aria-hidden="true">
          {wave.map((value, index) => (
            <i key={index} style={{ "--h": value, "--d": `${(index % 6) * 70}ms` }} />
          ))}
        </span>
      </header>
      <div className="rc-speaker">
        <b>{line.pilot ? (message.early ? t("A bordo", "On board") : t("Piloto", "Driver")) : t("Ingeniero", "Engineer")}</b>
        <span>{name}</span>
      </div>
      <p className="bc-radio__text">{line.text}</p>
      {onOpen && <button className="rc-open" type="button" onClick={onOpen} aria-label={t("Abrir conversación de radio", "Open radio conversation")} />}
    </section>
  );
};

const TREND_ICON = { closing: IconGapClosing, opening: IconGapOpening };

/**
 * HUD-R2 (DESIGN.md §6.5; hud.json broadcast.battle): the battle graphic over the picture. `position` the place they
 * fight for, `attacker` / `defender` { position, code, color }, `gap` seconds, `trend` closing | opening | steady | null
 * (broadcastModel.battleTrendOf). The chaser on the left, the car ahead on the right, the gap between them - as the
 * cars run on track; the trend with its icon and its words (RNF-09). It comes in on the brand's cut once per pair.
 */
export const BattleGraphic = ({ position, attacker, defender, gap, trend = null }) => {
  if (!attacker || !defender || !Number.isFinite(gap)) return null;
  const Trend = TREND_ICON[trend];
  const car = (who, side) => (
    <span className={`bc-battle__car is-${side}`} data-leader={who.position === 1 ? "" : undefined} style={{ "--rail": readableOn(who.color || "#808080", "#0e1520") }}>
      <b className="bc-battle__pos">{who.position}</b>
      <i className="bc-battle__rail" aria-hidden="true" />
      <span className="bc-battle__code">{who.code}</span>
    </span>
  );
  return (
    <section className="bc-battle" data-testid="battle-graphic" data-trend={trend || undefined} role="status" aria-label={t(`Lucha por P${position}`, `Battle for P${position}`)}>
      <header className="bc-battle__for">
        <IconBattle size={16} />
        {t(`Lucha por P${position}`, `Battle for P${position}`)}
      </header>
      {car(attacker, "chaser")}
      <span className="bc-battle__gap">
        <b>{gap.toFixed(2)} s</b>
        <small>
          {Trend ? <Trend size={16} /> : null}
          {trend ? cardWord(`trend.${trend}`) : null}
        </small>
      </span>
      {car(defender, "ahead")}
    </section>
  );
};
