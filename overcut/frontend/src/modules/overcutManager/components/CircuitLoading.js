/** RF-WKD-02, RF-3D-01/02/04, RNF-02/04/08/09, SRS §7.2.
 * Suspense covers the JS chunk only. The renderer owns the remaining
 * milestones and releases the session clock after the first real frame. */
import React, { useEffect, useMemo, useState } from "react";
import logo from "../../app/components/Resources/LogoOverCut.png";
import { pathOf } from "../engine/trackGeometry";
import { raceName, t } from "./texts";
import car from "./overcut-car.svg";
import "./styles/circuit-loading.css";

const Race3D = React.lazy(() => import("../three/Race3D"));

export function useCircuitView(in3D) {
  const [phase, setPhase] = useState("module");
  const ready = phase === "ready";
  // A cancelled load starts fresh. A completed scene stays asleep on
  // the map, including the temporary switch during fast-forward.
  useEffect(() => {
    if (!in3D && !ready) setPhase("module");
  }, [in3D, ready]);
  return { phase, onPhase: setPhase, loading: in3D && !ready, mounted: in3D || ready };
}

class SceneBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function CircuitScene({ active, onFailure, ...props }) {
  return (
    <SceneBoundary onFailure={onFailure}>
      <React.Suspense fallback={null}>
        <Race3D {...props} active={active} onFailure={onFailure} />
      </React.Suspense>
    </SceneBoundary>
  );
}

const messages = {
  engine: () => t("Preparando la carrera", "Preparing the race"),
  module: () => t("Iniciando la vista 3D", "Starting the 3D view"),
  circuit: () => t("Cargando el circuito", "Loading the circuit"),
  grid: () => t("Preparando los monoplazas", "Preparing the cars"),
  render: () => t("Preparando la iluminación y las cámaras", "Preparing lighting and cameras"),
};

// Milestones can overlap. Mark the current step separately from completed
// steps so the last GPU wait is never presented as 100% complete.
const stages = Object.keys(messages);
const count = stages.length;
const digits = (value) => String(value).padStart(2, "0");

function LoadingProgress({ stage, label }) {
  return (
    <div className="oc-load__progress" role="progressbar"
      aria-label={t("Carga de la sesión", "Session loading")}
      aria-valuemin={0} aria-valuemax={count} aria-valuenow={stage}
      aria-valuetext={label}
    >
      <div className="oc-load__lane" style={{ "--travel": stage / (count - 1) }}>
        <img src={car} alt="" width="1080" height="202" />
      </div>
      <div className="oc-load__rail">
        {stages.map((name, i) => <i key={name} className={i < stage ? "done" : i === stage ? "active" : undefined} />)}
      </div>
    </div>
  );
}

export const Track = React.memo(function Track({ circuit }) {
  const d = useMemo(() => circuit?.points?.length ? pathOf(circuit.points) : "", [circuit]);
  if (!d || !circuit.box) return null;
  const { minX, maxX, minY, maxY } = circuit.box;
  const w = maxX - minX;
  const h = maxY - minY;
  const pad = Math.max(w, h) * 0.06;
  return (
    <svg className="oc-load__track" viewBox={`${minX-pad} ${minY-pad} ${w+pad*2} ${h+pad*2}`} fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={d} stroke="var(--mn-brand-bone)" opacity=".32" strokeWidth={pad / 5} />
      <path d={d} stroke="var(--mn-accent)" strokeWidth={pad / 4} pathLength="100" strokeDasharray="18 82" />
      <circle cx={circuit.points[0].x} cy={circuit.points[0].y} r={pad / 4} fill="var(--mn-brand-bone)" />
    </svg>
  );
});

export default function CircuitLoading({ phase, race, year, session, circuit, onMap }) {
  const distance = circuit?.km;
  const stage = stages.indexOf(phase);
  const label = t(`Fase ${stage + 1} de ${count}`, `Step ${stage + 1} of ${count}`);
  return (
    <div className="oc-load" data-phase={phase}>
      <div className="oc-load__inner">
        <div className="oc-load__mast">
          <img src={logo} alt="OverCut" width="160" height="160" />
          <div className="oc-load__event">
            <div className="oc-load__series">OverCut Manager <span>/</span> {year}</div>
            <strong>{race?.name ? raceName(race.name) : t("Gran Premio", "Grand Prix")}</strong>
            <div className="oc-load__session">{session}</div>
          </div>
          <div className="oc-load__plan">
            <Track circuit={circuit} />
            {Number.isFinite(distance) && distance > 0 && <small>{distance.toFixed(3)} km</small>}
          </div>
        </div>
        <LoadingProgress stage={stage} label={label} />
        <div className="oc-load__footer">
          <div role="status" aria-live="polite">
            <span className="oc-load__step" aria-hidden="true">{digits(stage + 1)} <span>/ {digits(count)}</span></span>
            {messages[phase]()}
          </div>
          {onMap && <button type="button" onClick={onMap}>{t("Ver mapa 2D", "View 2D map")} <span aria-hidden="true">→</span></button>}
        </div>
        {circuit?.atlasId && (
          <a className="oc-load__sources" href={(process.env.PUBLIC_URL || "") + "/atlas-credits.txt"} target="_blank" rel="noreferrer">
            © OpenStreetMap · OpenMapTiles · Overture Maps · {t("Fuentes del circuito", "Circuit sources")} {circuit.atlasId}
          </a>
        )}
      </div>
    </div>
  );
}
