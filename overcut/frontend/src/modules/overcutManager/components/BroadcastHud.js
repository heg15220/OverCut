/**
 * The broadcast graphics over the live picture (RF-3D-04, RF-WKD-07, RNF-02, RNF-09, RNF-08, SRS §6):
 * OverCut's own design - the brand's bone, gold and navy, Archivo and Chivo Mono, and the brand's cut
 * corner as the one signature of every plate. components/broadcastModel.js computes what they read;
 * data/balance/hud.json broadcast decides where they show and their sizes.
 *
 *   useTelemetryBus()   a per-frame channel: the view's animation loop publishes the on-air car's
 *                       telemetry frame, the band and the speed readout repaint their own nodes - no
 *                       React render at 60 fps (RNF-02), only when the frame's key changes
 *   TelemetryBand       onboard: the rev arc of the era with its marks, speed (two units), gear,
 *                       pedals and the era's chips (DRS, active aero, overtake mode, KERS / ERS)
 *   LowerThird          TV and exterior cameras: position, team rail, name and number, the running lap
 *                       and the reference (the race's fastest lap or the session's P1), the lap just
 *                       done with its delta and tone (in words too), and the live speed and gear
 *   RadioPlate          your team's radio with its words and a waveform
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { readableOn } from "./atoms";
import { t } from "./texts";
import { BROADCAST, arcPath, arcPoint, deltaText, lapToneOf, rpmTicksOf, runningText, waveOf } from "./broadcastModel";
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

const W = 440;
const H = 148;
const GEO = { cx: W / 2, cy: 168, r: 150 };
const PEDAL = { top: 66, height: 60 };

const chipWords = () => ({ straight: t("Aero recta", "Straight mode"), corner: t("Aero curva", "Corner mode"), overtake: t("Adelantar", "Overtake") });
export { chipWords };

const MODE_WORD = {
  harvest: () => t("recarga", "harvest"),
  balanced: () => t("neutro", "neutral"),
  deploy: () => t("despliega", "deploy"),
  overtake: () => t("adelanta", "overtake"),
};

/**
 * The onboard band. `scale` the era's rev range (broadcastModel.rpmScaleOf), `who` { position, code,
 * color } of the car on air, `frame` a telemetryFrameOf frame (or `bus` to follow the animation loop).
 */
export const TelemetryBand = ({ bus = null, frame = null, scale, who = null, config = BROADCAST.telemetry }) => {
  const geometry = useMemo(() => ({ ...GEO, arcDeg: config.arcDeg }), [config.arcDeg]);
  const ticks = useMemo(() => rpmTicksOf(scale, config), [scale, config]);
  const shiftShare = scale.max > scale.min ? (scale.shift - scale.min) / (scale.max - scale.min) : 1;
  const nodes = useRef({});
  const ref = (name) => (node) => {
    nodes.current[name] = node;
  };

  useFrame(bus, frame, (next) => {
    const n = nodes.current;
    if (!n.root) return;
    n.revs?.setAttribute("d", arcPath(0, Math.min(next.share, shiftShare), geometry));
    n.over?.setAttribute("d", next.share > shiftShare ? arcPath(shiftShare, next.share, geometry) : "");
    n.root.dataset.shift = next.shifting ? "on" : "off";
    setText(n.speed0, next.speeds[0]?.value === null || next.speeds[0] === undefined ? "—" : String(next.speeds[0].value));
    if (next.speeds[1]) setText(n.speed1, next.speeds[1].value === null ? "" : `${next.speeds[1].value} ${UNIT[next.speeds[1].unit]}`);
    setText(n.gear, next.gear || "—");
    setText(n.rpm, next.rpm === null ? "" : (next.rpm / 1000).toFixed(1));
    n.throttle?.setAttribute("y", String(PEDAL.top + PEDAL.height * (1 - next.throttle)));
    n.throttle?.setAttribute("height", String(PEDAL.height * next.throttle));
    n.brake?.setAttribute("y", String(PEDAL.top + PEDAL.height * (1 - next.brake)));
    n.brake?.setAttribute("height", String(PEDAL.height * next.brake));
    n.root.setAttribute(
      "aria-label",
      [next.speeds[0]?.value !== null && next.speeds[0] ? `${next.speeds[0].value} ${UNIT[next.speeds[0].unit]}` : "", next.gear ? t(`marcha ${next.gear}`, `gear ${next.gear}`) : "", next.rpm !== null ? `${next.rpm} rpm` : ""]
        .filter(Boolean)
        .join(", "),
    );
    // The chips: rebuilt only when their set changes (era, energy); their state on every frame.
    const box = n.chips;
    if (box) {
      const ids = next.chips.map((chip) => chip.id).join(",");
      if (box.dataset.ids !== ids) {
        box.dataset.ids = ids;
        box.replaceChildren(
          ...next.chips.map((chip) => {
            const el = document.createElement("span");
            el.className = "bc-chip";
            el.dataset.chip = chip.id;
            const label = document.createElement("b");
            el.appendChild(label);
            if (chip.share !== undefined) {
              const bar = document.createElement("i");
              bar.className = "bc-chip__bar";
              bar.appendChild(document.createElement("i"));
              el.appendChild(bar);
              const value = document.createElement("span");
              value.className = "bc-chip__value";
              el.appendChild(value);
            }
            return el;
          }),
        );
      }
      next.chips.forEach((chip, index) => {
        const el = box.children[index];
        if (!el) return;
        el.dataset.on = chip.on ? "on" : "off";
        setText(el.firstChild, chip.label);
        if (chip.share !== undefined) {
          el.querySelector(".bc-chip__bar > i")?.style.setProperty("--share", String(chip.share));
          setText(el.querySelector(".bc-chip__value"), chip.value);
          el.title = chip.mode && MODE_WORD[chip.mode] ? `${chip.label} ${chip.value} · ${MODE_WORD[chip.mode]()}` : `${chip.label} ${chip.value}`;
        } else el.title = `${chip.label} · ${chip.on ? t("activo", "on") : t("cerrado", "off")}`;
      });
    }
  });

  const outer = { ...geometry, r: geometry.r + 14 };
  const left = arcPoint(0, outer);
  const right = arcPoint(1, outer);
  return (
    <div className="bc-band" data-testid="telemetry-band" style={who?.color ? { "--rail": readableOn(who.color, "#0e1520") } : undefined}>
      <svg ref={ref("root")} className="bc-band__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("Telemetría a bordo", "Onboard telemetry")} data-shift="off">
        <path className="bc-band__plate" d={`M ${left.x} ${H} L ${left.x} ${left.y} A ${geometry.r + 14} ${geometry.r + 14} 0 0 1 ${right.x} ${right.y} L ${right.x} ${H} Z`} />
        <rect className="bc-band__plate" x={4} y={PEDAL.top - 12} width={36} height={H - PEDAL.top + 12} rx={8} />
        <rect className="bc-band__plate" x={W - 40} y={PEDAL.top - 12} width={36} height={H - PEDAL.top + 12} rx={8} />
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
        <text ref={ref("speed0")} className="bc-band__speed" x={GEO.cx} y={98} textAnchor="middle">
          —
        </text>
        <text className="bc-band__unit" x={GEO.cx} y={116} textAnchor="middle">
          {UNIT[(config.units || ["kmh"])[0]]}
        </text>
        <text ref={ref("speed1")} className="bc-band__speed2" x={GEO.cx} y={136} textAnchor="middle" />
        <g className="bc-band__gearbox">
          <rect x={GEO.cx - 100} y={86} width={36} height={36} rx={6} />
          <text ref={ref("gear")} x={GEO.cx - 82} y={113} textAnchor="middle">
            —
          </text>
          <text className="bc-band__caption" x={GEO.cx - 82} y={138} textAnchor="middle">
            {t("Marcha", "Gear")}
          </text>
        </g>
        <g className="bc-band__rpmbox">
          <text ref={ref("rpm")} x={GEO.cx + 82} y={112} textAnchor="middle" />
          <text className="bc-band__caption" x={GEO.cx + 82} y={138} textAnchor="middle">
            {t("rpm × 1000", "rpm × 1000")}
          </text>
        </g>
        <g className="bc-band__pedal" data-pedal="brake">
          <rect className="bc-band__pedal-track" x={18} y={PEDAL.top} width={8} height={PEDAL.height} rx={2} />
          <rect ref={ref("brake")} className="bc-band__pedal-fill" x={18} y={PEDAL.top + PEDAL.height} width={8} height={0} rx={2} />
          <text className="bc-band__caption" x={22} y={PEDAL.top + PEDAL.height + 16} textAnchor="middle">
            {t("Freno", "Brake")}
          </text>
        </g>
        <g className="bc-band__pedal" data-pedal="throttle">
          <rect className="bc-band__pedal-track" x={W - 26} y={PEDAL.top} width={8} height={PEDAL.height} rx={2} />
          <rect ref={ref("throttle")} className="bc-band__pedal-fill" x={W - 26} y={PEDAL.top + PEDAL.height} width={8} height={0} rx={2} />
          <text className="bc-band__caption" x={W - 22} y={PEDAL.top + PEDAL.height + 16} textAnchor="middle">
            {t("Gas", "Throttle")}
          </text>
        </g>
      </svg>
      <div className="bc-band__chips">
        {who && (
          <span className="bc-chip bc-chip--who" data-on="on">
            <b>{who.position}</b>
            <i aria-hidden="true" />
            {who.code}
          </span>
        )}
        <span ref={ref("chips")} className="bc-band__systems" role="group" aria-label={t("Sistemas de la era", "Era systems")} />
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
        <small>{unit}</small>
      </span>
      <span>
        <b ref={gear}>—</b>
        <small>{t("marcha", "gear")}</small>
      </span>
    </span>
  );
};

const TONE_WORD = { best: () => t("Mejor vuelta", "Fastest"), pb: () => t("Mejor propia", "Personal best"), slow: () => "" };

/**
 * The lower third. `who` { position, name, number, team, color }; `clock` a lapClockOf result;
 * `reference` { label, code, time } (the race's fastest lap, or the session's P1) or null; `ownBest`
 * the car's own best; `speed` { bus, frame } for the live readout, or null in eras / views without it.
 */
export const LowerThird = ({ who, clock, reference = null, ownBest = null, speed = null }) => {
  if (!who || !clock) return null;
  const tone = clock.showLast ? lapToneOf(clock.last, reference?.time, ownBest) : null;
  return (
    <section className="bc-lower" data-testid="lower-third" aria-label={t("Coche en pantalla", "Car on air")} style={{ "--rail": readableOn(who.color || "#808080", "#0e1520") }}>
      <span className="bc-lower__pos">{who.position}</span>
      <i className="bc-lower__rail" aria-hidden="true" />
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
export const RadioPlate = ({ radio, name, color, text, bars = BROADCAST.radio.bars }) => {
  const wave = useMemo(() => (radio ? waveOf(`${radio.at}-${radio.message?.carId ?? ""}-${radio.message?.kind ?? ""}`, bars) : []), [radio, bars]);
  if (!radio) return null;
  return (
    <section className="bc-radio" data-testid="radio-plate" role="status" aria-live="polite" style={{ "--rail": readableOn(color || "#808080", "#0e1520") }}>
      <header className="bc-radio__head">
        <i aria-hidden="true" />
        <span>{t("Radio", "Radio")}</span>
        <b>{name}</b>
      </header>
      <p className="bc-radio__text">{text}</p>
      <span className="bc-radio__wave" aria-hidden="true">
        {wave.map((value, index) => (
          <i key={index} style={{ "--h": value, "--d": `${(index % 6) * 70}ms` }} />
        ))}
      </span>
    </section>
  );
};
