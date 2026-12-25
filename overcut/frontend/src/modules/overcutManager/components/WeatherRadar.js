/**
 * RF-SIM-11, RF-HQ-02, RF-WKD-02/03/05, RNF-02/05/08/09.
 * One non-modal instrument for the race and the short sessions. Never advances
 * the simulation. Times shown are forecast leads, not wall-clock delays.
 */
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import R from "../data/balance/radar.json";
import WX from "../data/balance/race-weather.json";
import { chanceAtXY, radarForecast, rainAtXY } from "../engine/weather/radar";
import { t } from "./texts";
import { useRainChance } from "./useRainChance";
import { changeText, useWeatherOutlook } from "./weatherOutlook";
import "./styles/weatherRadar.css";

const W = 336;
const H = 168;
const RAIN = [R.threshold, 0.5, 1.5, 5, 12, 20];
const THRESHOLDS = [R.threshold, ...WX.states.list.filter(({ id }) => id === "light" || id === "moderate").map((s) => s.rainMmPerHour)];
const PROB = [1, 20, 40, 60, 80, 100];
const COLOURS = ["#315979", "#388bca", "#1dc2b8", "#e7c238", "#f07a39", "#ce4871"];
const RGB = COLOURS.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
const SECTORS = ["#7ad9ff", "#ffcb62", "#ddafff"];
const label = (mins) => (mins ? "+" + mins + " min" : t("Ahora", "Now"));

const boundsOf = (radar) => {
  const x = radar.xy.filter((_, i) => !(i % 2));
  const y = radar.xy.filter((_, i) => i % 2);
  const x0 = Math.min(...x);
  const x1 = Math.max(...x);
  const y0 = Math.min(...y);
  const y1 = Math.max(...y);
  const metres = Math.max(R.minSpanM / W, R.mapMargin * (x1 - x0) / W, R.mapMargin * (y1 - y0) / H);
  return { left: (x0 + x1 - W * metres) / 2, top: (y0 + y1 - H * metres) / 2, metres };
};

const projectionOf = (radar, circuit) => {
  const { left, top, metres } = boundsOf(radar);
  const points = [];
  const sectors = [];
  const add = (x, y, f) => {
    const p = [Math.round((x - left) / metres), Math.round((y - top) / metres)];
    if (!points.length || p[0] !== points[points.length - 1][0] || p[1] !== points[points.length - 1][1]) points.push(p);
    if (!sectors.length || (sectors.length < 3 && f >= radar.cuts[sectors.length - 1])) sectors.push(p);
  };
  if (circuit?.points?.length && circuit.dist && circuit.length > 0) {
    circuit.points.forEach(({ x, y }, i) => add(x, y, circuit.dist[i] / circuit.length));
  } else {
    for (let i = 0; i < radar.xy.length; i += 2) add(radar.xy[i], radar.xy[i + 1], i / radar.xy.length);
  }
  return { left, top, metres, path: "M" + points.join("L") + "Z", sectors };
};

// Rasterise into an off-screen buffer. A future sweep costs more than a live
// one, so spread it over animation frames and publish only completed scans.
const Echoes = ({ radar, projection, forecast, minutes }) => {
  const canvas = useRef(null);
  useEffect(() => {
    if (!canvas.current || typeof CanvasRenderingContext2D === "undefined") return undefined;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return undefined;
    const scale = minutes ? 4 : 2;
    const w = W / scale;
    const h = H / scale;
    const data = ctx.createImageData(w, h);
    const steps = minutes ? PROB : RAIN;
    const { left, top, metres } = projection;
    let row = 0;
    let handle;
    const draw = () => {
      const start = performance.now();
      do {
        const y = top + (row + 0.5) * metres * scale;
        for (let i = 0; i < w; i += 1) {
          const x = left + (i + 0.5) * metres * scale;
          const val = minutes ? chanceAtXY(forecast.members, x, y, forecast.threshold) : rainAtXY(radar, x, y);
          let band = steps.length - 1;
          while (band >= 0 && val < steps[band]) band -= 1;
          if (band < 0) continue;
          const k = 4 * (row * w + i);
          const rgb = RGB[band];
          data.data[k] = rgb[0];
          data.data[k + 1] = rgb[1];
          data.data[k + 2] = rgb[2];
          data.data[k + 3] = 224;
        }
        row += 1;
      } while (row < h && performance.now() - start < 3);
      if (row < h) handle = requestAnimationFrame(draw);
      else ctx.putImageData(data, 0, 0);
    };
    draw();
    return () => { if (handle !== undefined) cancelAnimationFrame(handle); };
  }, [radar, projection, forecast, minutes]);
  const scale = minutes ? 4 : 2;
  return <canvas aria-hidden="true" ref={canvas} width={W / scale} height={H / scale} />;
};

// Live values remain measurements even when viewing a future probability map.
const readSectors = (radar, surface) => {
  const bins = [0, 1, 2].map(() => ({ rate: 0, count: 0, line: 0, off: 0, rows: 0 }));
  const bin = (f) => bins[f < radar.cuts[0] ? 0 : f < radar.cuts[1] ? 1 : 2];
  const { xy } = radar;
  const samples = surface?.rain?.length || xy.length / 2;
  for (let i = 0; i < samples; i += 1) {
    const item = bin(i / samples);
    item.rate += surface?.rain?.[i] ?? rainAtXY(radar, xy[2 * i], xy[2 * i + 1]);
    item.count += 1;
  }
  if (surface?.mm) {
    const { n, width, mm } = surface;
    for (let j = 0; j < n; j += 1) {
      const base = j * width;
      const item = bin(j / n);
      item.line += mm[base + (width >> 1)];
      item.off += (mm[base] + mm[base + width - 1]) / 2;
      item.rows += 1;
    }
  }
  return bins;
};

const RadarDetails = ({ radar, surface, circuit, near, hour, minutes, setMinutes, setThreshold }) => {
  const projection = useMemo(() => projectionOf(radar, circuit), [radar, circuit]);
  const lead = minutes || R.horizons[1];
  const outlook = useMemo(() => lead === R.horizons[1] ? near : radarForecast(radar, lead, near.threshold), [near, radar, lead]);
  const wind = Math.hypot(radar.windX, radar.windY);
  const angle = Math.atan2(radar.windY, radar.windX) * 180 / Math.PI;
  const bins = readSectors(radar, surface);
  const scale = projection.metres > 22 ? 1000 : 500;
  const scaleWidth = scale / projection.metres;
  const rain = t("Lluvia", "Rain");
  const windLabel = t("Viento", "Wind");
  return (
    <div className="wx-detail">
      {hour && <Hour outlook={hour} />}
      <div className="wx-leads" role="group" aria-label={t("Horizonte del radar", "Radar lead time")}>
        {R.horizons.map((m) =>
          <button type="button" key={m} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{label(m)}</button>
        )}
      </div>
      <div className="wx-chart">
        <Echoes key={minutes + "/" + near.threshold} radar={radar} projection={projection} minutes={minutes} forecast={outlook} />
        <svg viewBox="0 0 336 168" aria-hidden="true">
          <g stroke="#c3d6e5" strokeWidth="0.7" fill="none" opacity="0.26">
            {[36, 74, 112, 150].map((r) => <circle key={r} cx="168" cy="84" r={r} />)}
            <path d="M168 0V168 M0 84H336 M84 0L252 168 M84 168L252 0" strokeDasharray="3 5" />
          </g>
          <g strokeLinejoin="round" fill="none">
            <path d={projection.path} stroke="#081017" strokeWidth="5" />
            <path d={projection.path} stroke="#fff" strokeWidth="2" />
          </g>
          {projection.sectors.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill={SECTORS[i]} stroke="#090b0f" strokeWidth="1.5" />)}
          <g transform="translate(9,159)" fill="#fff">
            <path d={"M0 -4V0H" + scaleWidth + "v-4"} stroke="#fff" strokeWidth="1.5" fill="none" />
            <text x="0" y="-7" fontSize="10">{scale} m</text>
          </g>
        </svg>
        <span className="wx-mode">{minutes ? rain + " · " + outlook.chance + "%" : t("En directo", "Live")}</span>
        <span className="wx-wind" title={windLabel} aria-label={windLabel + " " + wind.toFixed(1) + " m/s"}>
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" style={{ transform: "rotate(" + angle + "deg)" }}>
            <path d="M1 3L15 8L1 13L4 8Z" fill="currentColor" />
          </svg>
          {wind.toFixed(1)} m/s
        </span>
      </div>
      <div className="wx-legend">
        <span>{minutes ? "%" : "mm/h"}</span>
        {(minutes ? PROB : RAIN).map((mark, i) =>
          <span key={mark} style={{ borderColor: COLOURS[i] }}>{mark}</span>
        )}
      </div>
      <div className="wx-threshold" role="group" aria-label={t("Umbral del pronóstico", "Forecast threshold")}>
        <span>{t("Umbral", "Threshold")} · mm/h</span>
        {THRESHOLDS.map((rate) =>
          <button type="button" key={rate} aria-pressed={rate === near.threshold} onClick={() => setThreshold(rate)}>≥ {rate}</button>
        )}
      </div>
      <table className="wx-metrics">
        <thead>
          <tr>
            <th scope="col">{t("Zona", "Zone")}</th>
            <th scope="col">{rain}<small>mm/h</small></th>
            <th scope="col">{label(lead)}<small>{rain} %</small></th>
            <th scope="col">{t("Trazada", "Line")}<small>mm</small></th>
            <th scope="col">{t("Bordes", "Edges")}<small>mm</small></th>
          </tr>
        </thead>
        <tbody>
          {bins.map((item, i) =>
            <tr key={i}>
              <th scope="row"><i style={{ backgroundColor: SECTORS[i] }} />S{i + 1}</th>
              <td>{(item.rate / (item.count || 1)).toFixed(2)}</td>
              <td>{outlook.sectors[i]}%</td>
              <td>{item.rows ? (item.line / item.rows).toFixed(2) : "—"}</td>
              <td>{item.rows ? (item.off / item.rows).toFixed(2) : "—"}</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="wx-foot">
        {t("Probabilidad en algún punto de la pista en ese instante", "Probability anywhere on track at that moment")} ≥ {near.threshold} mm/h · {R.members} {t("escenarios", "scenarios")}
      </div>
    </div>
  );
};

/** RF-SIM-11, RNF-09: the next hour at a glance, every spell of it in words too. */
const Hour = ({ outlook }) => (
  <div className="wx-hour">
    <div className="wx-hour__bars" role="img"
      aria-label={t("Probabilidad de lluvia por minuto", "Chance of rain by minute") + ": " + outlook.bars.map((b) => `+${b.minute} min ${b.chance}%`).join(", ")}>
      {outlook.bars.map((bar) => (
        <span key={bar.minute}><b>{bar.chance}</b><i><u style={{ height: bar.chance + "%" }} /></i><small>{bar.minute ? "+" + bar.minute : t("Ya", "Now")}</small></span>
      ))}
    </div>
    <ol>
      {outlook.changes.length ? outlook.changes.map((change, i) => <li key={i} data-rain={change.rain || undefined}>{changeText(change, i < 1)}</li>) : <li>{outlook.headline}</li>}
    </ol>
  </div>
);

const Radar = ({ radar, surface, circuit }) => {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const [threshold, setThreshold] = useState(R.threshold);
  const toggle = useRef(null);
  const hour = useWeatherOutlook(radar);
  const soon = useRainChance(radar);
  const near = useMemo(() => radarForecast(radar, R.horizons[1], open ? threshold : R.threshold), [radar, open, threshold]);
  const chance = radar.guidance ? soon : near.chance;
  const close = (event) => {
    if (open && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      toggle.current?.focus();
    }
  };
  return (
    <section className="wx-radar" onKeyDown={close} aria-label={t("Radar meteorológico", "Weather radar")}>
      <button type="button" ref={toggle} className="wx-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" width="18" height="18" aria-hidden="true">
          <circle cx="10" cy="10" r="8" /><circle cx="10" cy="10" r="4" /><path d="M10 10L17 3" />
        </svg>
        Radar {!open && hour?.changes.length
          ? <em data-rain={hour.changes[0].rain || undefined}>{hour.headline}</em>
          : <><span>{label(R.horizons[1])}</span> <strong>{chance}%</strong></>}
        <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
          <path d={open ? "M1 7L6 2L11 7" : "M1 1L6 6L11 1"} stroke="currentColor" strokeWidth="1.6" fill="none" />
        </svg>
      </button>
      {open && <RadarDetails {...{ radar, surface, circuit, near, hour, minutes, setMinutes, setThreshold }} />}
    </section>
  );
};

// Collapse computation as well as paint to one sweep per simulation clock bucket.
// This works identically on pause, replay, seek and at accelerated speeds.
const WeatherRadar = memo(({ radar, surface, circuit }) => radar?.xy
  ? <Radar radar={radar} surface={surface} circuit={circuit} />
  : null,
(a, b) => a.radar?.key === b.radar?.key && a.radar?.accuracy === b.radar?.accuracy
    && a.radar?.guidance?.issued === b.radar?.guidance?.issued && a.radar?.guidance?.at === b.radar?.guidance?.at
    && a.circuit === b.circuit
    && Math.floor((a.radar?.seconds || 0) / R.refreshSeconds) === Math.floor((b.radar?.seconds || 0) / R.refreshSeconds));

export default WeatherRadar;
