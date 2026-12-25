/**
 * The strategy desk (RF-SIM-13, RF-CMD-01, RF-CMD-02, RNF-07, RNF-08, RNF-09): what to do first, in plain words and
 * with the race drawn as tyre stints; the figures behind it stay one click away, under "Ver los números".
 * It only reads engine/race.js strategyOutlook, so nothing here changes the race (RNF-05).
 */
import React, { useMemo, useState } from "react";
import { rulesOf, strategyOutlook } from "../engine/race";
import HUD from "../data/balance/hud.json";
import { IconAlert, IconCheck, IconDroplet } from "./icons";
import { Tyre, TYRE_COLORS } from "./atoms";
import { COMPOUND, MODE, ordinal, t } from "./texts";
import "./styles/strategy.css";

const CONFIG = HUD.strategyBoard;
const color = { conserve: "#73b4ff", save: "#4be0bc", normal: "#f6f7fa", push: "#ffbf37", attack: "#ff777b" };
const delta = (n) => (n > 0.005 ? "+" : "") + n.toFixed(2) + " s";
const pct = (n) => Math.round(n * 100) + "%";
const lapText = (n) => t("V", "L") + n;
const compoundName = (c) => (COMPOUND[c]?.() ?? c).toLowerCase();
const secondsText = (n) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));

/** How worn a set is, in words: the share of life left against hud.json strategyBoard.tyreWords. */
export const tyreWord = (life, cuts = CONFIG.tyreWords) =>
  life >= cuts.fresh ? { id: "fresh", text: t("Como nuevo", "Like new") }
    : life >= cuts.good ? { id: "good", text: t("En buen estado", "In good shape") }
      : life >= cuts.worn ? { id: "worn", text: t("Gastado", "Worn") }
        : { id: "gone", text: t("Al límite", "At the limit") };

/** What the plan asks for, as an order: before the race the whole plan, once racing only the next stop. */
export const planHeadline = (plan, { lap = 0, grid = false, fuelOnly = false } = {}) => {
  const { stops, compounds } = plan;
  if (!stops.length) return t("Hasta la meta sin parar", "To the flag without stopping");
  if (grid && stops.length > 1) {
    const last = stops[stops.length - 1];
    const first = stops.slice(0, -1).join(", ");
    return t(`${stops.length} paradas: vueltas ${first} y ${last}`, `${stops.length} stops: laps ${first} and ${last}`);
  }
  const now = !grid && stops[0] <= lap;
  if (fuelOnly) return now ? t("Entra ya a repostar", "Pit now to refuel") : t(`Reposta en la vuelta ${stops[0]}`, `Refuel on lap ${stops[0]}`);
  const fit = compoundName(compounds[1]);
  return now ? t(`Entra ya y monta el ${fit}`, `Pit now and fit the ${fit}`) : t(`Para en la vuelta ${stops[0]} y monta el ${fit}`, `Stop on lap ${stops[0]} and fit the ${fit}`);
};

/** The time against the current plan, in words. */
export const gainText = (value, same = CONFIG.sameSec) =>
  Math.abs(value) < same ? t("Igual de rápido que tu plan", "As fast as your plan")
    : value < 0 ? t(`${secondsText(-value)} s más rápido que tu plan`, `${secondsText(-value)} s faster than your plan`)
      : t(`${secondsText(value)} s más lento que tu plan`, `${secondsText(value)} s slower than your plan`);

const lapsText = (n) => t(`${n} ${n === 1 ? "vuelta" : "vueltas"}`, `${n} ${n === 1 ? "lap" : "laps"}`);

// The engine never trades finished tyres for a few seconds: say so when that is why it prefers a plan.
const why = ({ reason, target, atRisk, delta: against }, reference) => reason === "pace" && reference.atRisk > atRisk && against > -CONFIG.sameSec
  ? t(`Más seguro: tu plan rueda ${lapsText(reference.atRisk)} con el neumático agotado.`, `Safer: your plan runs ${lapsText(reference.atRisk)} on finished tyres.`) : ({
  pace: t("Es el reparto de neumáticos más rápido.", "It is the fastest way to share out the tyres."),
  cover: t(`Responde a la parada de ${target} para no perder el puesto.`, `Answers ${target}'s stop to keep the place.`),
  undercut: t(`Parando antes que ${target} puedes pasarle en boxes.`, `Stopping before ${target} can get you past in the pits.`),
  overcut: t(`Alargando más que ${target} puedes salir por delante.`, `Staying out longer than ${target} can put you ahead.`),
  clearAir: t("Sales del tráfico y ruedas con pista libre.", "Gets you out of traffic and into clear track."),
  traffic: t("Evitas volver a pista detrás de un grupo.", "Avoids rejoining behind a group."),
  neutral: t("Con la carrera neutralizada, parar cuesta menos.", "With the race neutralised, a stop costs less."),
  weather: t("Se adelanta al cambio de tiempo previsto.", "Gets ahead of the forecast change in the weather."),
}[reason]);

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
  return list.slice(0, CONFIG.alternatives);
}

/** The race as a strip of tyres: what is done, then every stint with its compound, its letter and its laps. */
function StintBar({ plan, lap, laps }) {
  const ends = [...plan.stops, laps];
  return (
    <div className="oc-st__race">
      {lap > 0 && <span className="is-done" style={{ flexGrow: lap }} title={t(`${lap} vueltas hechas`, `${lap} laps done`)} />}
      {plan.compounds.map((compound, i) => {
        const from = i ? plan.stops[i - 1] : lap;
        const length = Math.max(0, ends[i] - from);
        return (
          <span key={i} className={`oc-st__stint${length < laps * CONFIG.shortStintShare ? " is-short" : ""}`} style={{ flexGrow: Math.max(length, laps * CONFIG.minStintShare), "--tyre": TYRE_COLORS[compound] }}
            title={`${COMPOUND[compound]?.()} · ${t(`vueltas ${from} a ${ends[i]}`, `laps ${from} to ${ends[i]}`)}`}>
            {i > 0 && <i>{lapText(plan.stops[i - 1])}</i>}
            <Tyre compound={compound} size={20} />
            <b>{length}<small> {t("v", "laps")}</small></b>
          </span>
        );
      })}
    </div>
  );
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

function PlanCard({ item, view, laps, lead = false, fuelOnly, grid, action, onAction }) {
  const { plan, exit, current, atRisk } = item;
  const best = item === view.best;
  return (
    <article className={`oc-st__plan${lead ? " is-lead" : ""}${best ? " is-best" : ""}`}>
      <div className="oc-st__tags">
        {best && <span className="oc-st__tag is-best"><IconCheck size={13} /> {t("Recomendado", "Recommended")}</span>}
        {current && <span className="oc-st__tag">{t("Tu plan actual", "Your current plan")}</span>}
        {!current && <span className={`oc-st__gain${item.delta < -CONFIG.sameSec ? " is-faster" : item.delta > CONFIG.sameSec && !best ? " is-slower" : ""}`}>{gainText(item.delta)}</span>}
      </div>
      <h4>{planHeadline(plan, { lap: view.lap, grid, fuelOnly })}</h4>
      <StintBar plan={plan} lap={view.lap} laps={laps} />
      {(lead || item.target) && <p>{why(item, view.reference)}</p>}
      <ul>
        {exit && <li>{t(`Volverías a pista ${ordinal(exit.position)}`, `You would rejoin ${ordinal(exit.position)}`)}, {exit.train ? t("con tráfico delante", "in traffic") : t("con pista libre", "in clear track")}</li>}
        {exit?.queue > 0 && <li>{t(`Esperas ${exit.queue.toFixed(1)} s en boxes a tu compañero`, `You wait ${exit.queue.toFixed(1)} s in the box for your team-mate`)}</li>}
        {atRisk > 0 && <li className="oc-st__warn"><IconAlert size={14} /> {t(`${lapsText(atRisk)} con el neumático agotado`, `${lapsText(atRisk)} on finished tyres`)}</li>}
      </ul>
      {action && <button type="button" className="oc-st__apply" onClick={onAction}>{action}</button>}
    </article>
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
  const unavailable = !grid && (car.pitRequest || car.stopPlan || car.pitCommitted || (state.safetyCar?.wetStart && state.wetStart?.mandatory));
  const changedMode = Boolean(picked && (grid ? savedMode !== picked : car.auto?.pace || picked !== car.mode));
  const after = view.horizon;
  const transition = view.cross[0];
  const fuelOnly = !rulesOf(state.era, state.year).tyres.changesInRace;
  const life = tyreLife ?? trend.curve[0];
  const word = tyreWord(life);
  const others = shortlist(view);
  // The recommendation leads; without a better one, the plan already in hand does.
  const lead = view.best && !view.best.current ? view.best : view.reference;
  const rest = [...(lead === view.reference ? [] : [view.reference]), ...others.filter((item) => item !== lead)];
  const actionOf = (item) => {
    if (unavailable || (item.current && (!changedMode || !view.valid))) return null;
    if (item.current) return t("Usar este ritmo", "Use this pace");
    return picked ? t("Usar este plan y ritmo", "Use this plan and pace") : t("Usar este plan", "Use this plan");
  };
  const card = (item, isLead) => (
    <PlanCard key={item.plan.stops.join() + item.plan.compounds.join()} item={item} view={view} laps={state.laps} lead={isLead} fuelOnly={fuelOnly} grid={grid}
      action={actionOf(item)} onAction={() => onApply(item.plan, picked || savedMode)} />
  );
  const lasts = trend.cliff == null ? t("Aguanta hasta la meta", "Lasts to the flag") : t(`Aguanta hasta la vuelta ${view.lap + trend.cliff}`, `Lasts until lap ${view.lap + trend.cliff}`);
  const normal = view.trends.find((row) => row.mode === "normal");
  const paceDelta = trend.delta - normal.delta;
  const paceText = Math.abs(paceDelta) < 0.05
    ? t("Ritmo de referencia: equilibrio entre velocidad y desgaste.", "The reference pace: speed and wear in balance.")
    : paceDelta < 0
      ? t(`Gana ${(-paceDelta).toFixed(1)} s por vuelta a cambio de gastar más neumático.`, `Gains ${(-paceDelta).toFixed(1)} s a lap at the cost of more wear.`)
      : t(`Pierde ${paceDelta.toFixed(1)} s por vuelta y cuida el neumático.`, `Loses ${paceDelta.toFixed(1)} s a lap and saves the tyre.`);

  return (
    <div className="oc-st">
      <section className="oc-st__tyre" data-wear={word.id} aria-label={t("Neumático", "Tyre")}>
        <Tyre compound={car.compound} size={44} />
        <div>
          <strong>{COMPOUND[car.compound]?.()} · {word.text}</strong>
          <div className="oc-st__life" role="img" aria-label={t(`Vida del neumático: ${pct(life)}`, `Tyre life: ${pct(life)}`)}><i style={{ width: pct(life) }} /></div>
          <span>{lasts}</span>
        </div>
        <b>{pct(life)}</b>
      </section>

      {transition && (
        <p className="oc-st__notice"><IconDroplet size={16} /> {transition.target
          ? t(`Prevemos montar ${compoundName(transition.target)} hacia la vuelta ${transition.n + 1}`, `We expect to need ${compoundName(transition.target)} tyres around lap ${transition.n + 1}`)
          : t(`Prevemos volver a neumáticos de seco hacia la vuelta ${transition.n + 1}`, `We expect to go back to dry tyres around lap ${transition.n + 1}`)}</p>
      )}
      {!view.valid && <p className="oc-st__notice is-warn"><IconAlert size={16} /> {t("Tu plan actual no se puede cumplir. Elige otro o revisa los compuestos obligatorios, el combustible y las vueltas de parada.", "Your current plan cannot be run. Pick another or check mandatory compounds, fuel and stop laps.")}</p>}
      {view.reference.reserve < 0 && <p className="oc-st__notice is-warn"><IconAlert size={16} /> {t(`Te faltarían ${(-view.reference.reserve).toFixed(1)} vueltas de combustible. Baja el ritmo o ahorra mezcla.`, `You would be ${(-view.reference.reserve).toFixed(1)} laps short of fuel. Slow down or save fuel.`)}</p>}
      {unavailable && <p className="oc-st__notice">{t("La parada ya está en marcha: ahora solo puedes consultar.", "The stop is already under way: for now you can only look.")}</p>}

      {card(lead, true)}

      <section className="oc-st__pace" aria-label={t("Ritmo del piloto", "Driver's pace")}>
        <h4>{t("¿A qué ritmo?", "At what pace?")}</h4>
        <div role="group">
          {view.trends.map((row, i) => (
            <button type="button" key={row.mode} style={{ "--line": color[row.mode] }} aria-pressed={selected === row.mode} onClick={() => setPicked(row.mode)}>
              <span className="oc-st__bars" aria-hidden="true">{view.trends.map((_, n) => <i key={n} className={n <= i ? "is-on" : ""} />)}</span>
              {MODE[row.mode]()}
            </button>
          ))}
        </div>
        <p>{paceText} {lasts}.</p>
        {grid && savedMode && <button type="button" className="oc-st__link" onClick={() => { setPicked(null); onApply(view.reference.plan, null); }}>{t("Que decida el ingeniero", "Let the engineer decide")}</button>}
      </section>

      <section className="oc-st__others" aria-label={t("Otras opciones", "Other options")}>
        <h4>{t("Otras opciones", "Other options")}</h4>
        {rest.map((item) => card(item, false))}
      </section>

      <details className="oc-st__numbers">
        <summary>{t("Ver los números", "See the numbers")}</summary>
        <p>{view.trackTemp.toFixed(1)} °C · {t("Agua", "Wetness")} {pct(view.wetness)} · {state.safetyCar ? state.safetyCar.virtual ? "VSC" : "SC" : t("Parar cuesta", "A stop costs")} {(state.safetyCar ? view.loss : view.reference.exitLoss || view.loss).toFixed(1)} s</p>
        <LifeChart view={view} selected={selected} />
        <table>
          <thead><tr><th>{t("Ritmo", "Pace")}</th><th>{t("1 vuelta", "1 lap")}</th><th>{t(`${after} vueltas`, `${after} laps`)}</th><th>{t(`Vida +${after}`, `Life +${after}`)}</th><th>{t("Se agota", "Runs out")}</th></tr></thead>
          <tbody>{view.trends.map((row) => (
            <tr key={row.mode} className={row.mode === selected ? "is-on" : ""}>
              <th style={{ color: color[row.mode] }}>{MODE[row.mode]()}</th><td>{delta(row.delta)}</td><td>{delta(row.net)}</td><td>{pct(row.curve[after])}</td><td>{row.cliff == null ? t("Meta", "Flag") : lapText(view.lap + row.cliff)}</td>
            </tr>
          ))}</tbody>
        </table>
        <p>{t("Diferencia frente a Normal sin parar: un tiempo negativo es más rápido.", "Compared with Standard without stopping: negative is faster.")} {t("Combustible", "Fuel")} {trend.fuelDelta.toFixed(2)} {t("v", "laps")}.</p>
        <p>{t("Estimación con el ritmo elegido y la previsión de pista. Solo cuenta el tráfico cercano. Al usar un ritmo, el ingeniero deja de cambiarlo por su cuenta.", "Estimated at the chosen pace and forecast track. Only nearby traffic counts. Once you use a pace, the engineer stops changing it.")}</p>
      </details>
    </div>
  );
}
