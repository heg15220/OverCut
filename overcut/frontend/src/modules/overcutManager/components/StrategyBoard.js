import React, { useMemo, useState } from "react";
import { strategyOutlook } from "../engine/race";
import { Tyre } from "./atoms";
import { COMPOUND, MODE, t } from "./texts";
import "./styles/strategy.css";

const color = { conserve: "#73b4ff", save: "#4be0bc", normal: "#f6f7fa", push: "#ffbf37", attack: "#ff777b" };
const delta = (n) => (n > 0.005 ? "+" : "") + n.toFixed(2) + " s";
const pct = (n) => Math.round(n * 100) + "%";
const lapText = (n) => t("V", "L") + n;
const reason = (item) => ({
  pace: t("Ritmo de carrera", "Race pace"), cover: t("Cubrir parada", "Cover stop"),
  undercut: "Undercut", overcut: "Overcut", clearAir: t("Buscar aire limpio", "Find clean air"),
  traffic: t("Evitar tráfico", "Avoid traffic"), neutral: t("Parada bajo neutralización", "Neutralised stop"),
  weather: t("Cambio de condiciones", "Weather crossover"),
}[item.reason]);

// Include the current plan and preserve diversity across numbers of stops
// before showing tiny variations of the same stop.
function shortlist(view) {
  const list = [];
  const types = new Set();
  for (const choice of view.choices) {
    if (choice.current) continue;
    const type = choice.reason + choice.plan.stops.length + choice.plan.compounds.join();
    if (!types.has(type)) list.push(choice);
    types.add(type);
  }
  for (const choice of view.choices) if (!choice.current && !list.includes(choice)) list.push(choice);
  return [view.reference, ...list.slice(0, 3)];
}

function LifeChart({ view, selected }) {
  const span = Math.max(1, ...view.trends.map((row) => row.curve.length - 1));
  const stop = view.reference.plan.stops[0] - view.lap;
  const x = (n) => (n * 400) / span;
  return (
    <div className="oc-st__chart">
      <svg viewBox="0 0 400 88" preserveAspectRatio="none" role="img" aria-label={t("Vida restante por vuelta y ritmo", "Remaining life by lap and pace")}>
        {[2, 23, 44, 65, 86].map((y) => <path key={y} d={`M0 ${y}H400`} stroke="#ffffff22" />)}
        {view.trends.map(({ mode, curve }) => (
          <polyline key={mode} points={curve.map((v, i) => x(i) + "," + (86 - v * 84)).join(" ")}
            vectorEffect="non-scaling-stroke" fill="none" stroke={color[mode]} opacity={mode === selected ? 1 : 0.65} strokeWidth={mode === selected ? 3 : 1.4} />
        ))}
        {stop >= 0 && stop <= span && <path d={`M${x(stop)} 0V88`} stroke="#ffca05" strokeDasharray="4 3" />}
      </svg>
      <div><span>{pct(view.trends[0].curve[0])}</span>
        {stop >= 0 && <b>BOX · {lapText(stop + view.lap)}</b>}
        <span>+{span} {t("vueltas", "laps")}</span></div>
    </div>
  );
}

export default function StrategyBoard({ state, car, grid = false, firstCompound = null, fuelLocked = false,
  lap = 0, earliest = 1, progress, tyreLife, onApply, savedMode }) {
  const [picked, setPicked] = useState(null);
  const selected = picked || car.mode;
  // The held TV frame rebuilds the progress map on every paint. Recalculate
  // only when the simulation snapshot or the actual positions change.
  const positions = progress && JSON.stringify(progress);
  const view = useMemo(() => strategyOutlook(state, car, { grid, lap, earliest, mode: selected, firstCompound, fuelLocked,
    progress: positions && JSON.parse(positions) }),
    [state, car, grid, lap, earliest, selected, firstCompound, fuelLocked, positions]);
  const trend = view.trends.find((row) => row.mode === selected);
  const unavailable = !grid && (car.pitRequest || car.stopPlan || car.pitCommitted || state.safetyCar?.wetStart && state.wetStart?.mandatory);
  const changedMode = picked && (grid ? savedMode !== picked : car.auto?.pace || picked !== car.mode);
  const after = view.horizon;
  const transition = view.cross[0];
  return (
    <div className="oc-st">
      <div className="oc-st__top">
        <strong>{t("Muro de estrategia", "Strategy desk")}</strong>
        <span>{view.trackTemp.toFixed(1)} °C · {t("Agua", "Wetness")} {pct(view.wetness)}</span>
        <span>{state.safetyCar ? state.safetyCar.virtual ? "VSC" : "SC" : "BOX"} +{(state.safetyCar ? view.loss : view.reference.exitLoss || view.loss).toFixed(1)} s</span>
      </div>
      <div className="oc-st__meta">
        <Tyre compound={car.compound} /> <b>{pct(tyreLife ?? trend.curve[0])}</b>
        <span>{t("Vida útil", "Tyre life")} · {trend.cliff == null ? t("Hasta meta", "To finish") : lapText(view.lap + trend.cliff)}</span>
        {transition && <strong>{t("Previsión", "Forecast")} · {lapText(transition.n + 1)} {COMPOUND[transition.target || "dry"]()}</strong>}
      </div>
      <LifeChart view={view} selected={selected} />
      <div className="oc-st__row oc-st__labels">
        <span>{t("Ritmo", "Pace")}</span><span>Δ 1 {t("v", "lap")}</span><span>Δ {after} {t("v", "laps")}</span><span>{t("Vida", "Life")} +{after}</span><span>{t("Límite", "Limit")}</span>
      </div>
      {view.trends.map((row) => (
        <button type="button" className="oc-st__row" key={row.mode} style={{ "--line": color[row.mode] }}
          aria-pressed={selected === row.mode} onClick={() => setPicked(row.mode)}>
          <span>{MODE[row.mode]()}</span><span>{delta(row.delta)}</span><span>{delta(row.net)}</span>
          <span>{pct(row.curve[after])}</span><span>{row.cliff == null ? t("Meta", "Flag") : lapText(view.lap + row.cliff)}</span>
        </button>
      ))}
      <p>{t("Diferencia frente a Normal sin parar. Un tiempo negativo es más rápido. Límite estimado al agotar la goma.", "Compared with Standard without stopping. Negative is faster. Limit estimates when the tyre runs out.")}
        {" "}{t("Combustible", "Fuel")} Δ {trend.fuelDelta.toFixed(2)} {t("v", "laps")}</p>
      <div className="oc-st__meta">
        <b>{t("Hasta meta", "To the flag")} · {MODE[selected]()}</b>
        <span>{t("Δ frente al plan actual", "Δ vs current plan")}</span>
        {grid && savedMode && <button type="button" onClick={() => { setPicked(null); onApply(view.reference.plan, null); }}>{t("Volver a automático", "Restore auto")}</button>}
      </div>
      {!view.valid && <p className="oc-st__warn">{t("Revisa el plan actual. Comprueba los compuestos obligatorios, el combustible y las vueltas de parada.", "Review your current plan. Check mandatory compounds, fuel and stop laps.")}</p>}
      {view.reference.reserve < 0 && <p className="oc-st__warn">
        {t("Déficit previsto de combustible", "Projected fuel deficit")} · {(-view.reference.reserve).toFixed(2)} {t("vueltas con la mezcla actual. Reduce el consumo o cambia el ritmo.", "laps at the current mix. Save fuel or change pace.")}
      </p>}
      {shortlist(view).map((item, index) => {
        const { plan, exit } = item;
        const current = index === 0;
        return (
          <div className={"oc-st__plan" + (item === view.best ? " is-best" : "")} key={index}>
            <div className="oc-st__meta">
              {item === view.best && <b>{t("Recomendado", "Recommended")}</b>}
              <strong>{current ? t("Plan actual", "Current plan") : reason(item)}</strong>
              {item.target && <span>{item.target} · {delta(item.margin)}</span>}
              {!current && <strong className={item.delta < 0 ? "oc-st__gain" : ""}>{delta(item.delta)}</strong>}
            </div>
            <div className="oc-st__sequence">
              {plan.compounds.map((c, i) => <span key={i}>{i > 0 && lapText(plan.stops[i - 1])}<Tyre compound={c} size={19} />{COMPOUND[c]?.()}</span>)}
            </div>
            <p>{plan.stops.length ? t("Vida al entrar", "Life at pit entry") : t("Vida en meta", "Life at finish")} {pct(item.atStop)}
              {item.atRisk > 0 && <span className="oc-st__warn"> · {item.atRisk} {t("v al límite", "laps at limit")}</span>}
              {exit && <> · P{exit.position} · {exit.train ? t("Tráfico", "Traffic") : t("Aire limpio", "Clean air")}
                {exit.name && ` · ${exit.name} +${exit.gap.toFixed(1)} s`}
                {exit.queue > 0 && ` · ${t("Espera", "Queue")} +${exit.queue.toFixed(1)} s`}</>}
            </p>
            {(!current || changedMode) && !unavailable && (!current || view.valid) && (
              <button type="button" className="oc-st__apply" onClick={() => onApply(plan, picked || savedMode)}>
                {current ? t("Aplicar ritmo", "Apply pace") : picked ? t("Aplicar plan y ritmo", "Apply plan and pace") : t("Aplicar plan", "Apply plan")}
              </button>
            )}
          </div>
        );
      })}
      <p>{unavailable ? t("Parada comprometida o salida neutralizada. Solo consulta.", "Stop committed or neutralised start. Preview only.") :
        t("Estimación con el ritmo seleccionado y la previsión de pista. Solo se estima el tráfico cercano. Elegir un ritmo y aplicarlo desactiva el ritmo automático.", "Estimate at the selected pace and forecast track conditions. Only nearby traffic is projected. Applying a pace turns off automatic pace.")}</p>
    </div>
  );
}
