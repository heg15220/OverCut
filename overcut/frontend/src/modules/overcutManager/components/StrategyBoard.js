/**
 * The strategy desk (RF-SIM-13, RF-CMD-01, RF-CMD-02, RNF-07, RNF-08, RNF-09): what to do first, in plain words and
 * the race drawn as the life of every set, up to three plans in a row each, and the five paces with what each costs. On
 * the grid a click decides; in the race it shows the plan and a button applies it. The figures stay under "Ver los números".
 * It only reads engine/race.js strategyOutlook, so nothing here changes the race (RNF-05).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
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

const lapsText = (n) => t(`${n} ${n === 1 ? "vuelta" : "vueltas"}`, `${n} ${n === 1 ? "lap" : "laps"}`);
const stopsText = (n) => n ? t(`${n} ${n === 1 ? "parada" : "paradas"}`, `${n} ${n === 1 ? "stop" : "stops"}`) : t("Sin parar", "No stops");
const keyOf = ({ plan }) => plan.stops.join() + plan.compounds.join();

/** A plan's time against the recommended one, short enough for a row. */
export const gapText = (value, { sameSec, capSec } = CONFIG) =>
  Math.abs(value) < sameSec ? t("Igual de rápido", "Just as fast")
    : value > capSec ? t(`Más de ${capSec} s más lento`, `Over ${capSec} s slower`)
      : `${value > 0 ? "+" : "−"}${secondsText(Math.abs(value))} s`;

/** Why it is worth it, when there is more to it than the fastest tyres. */
const why = ({ reason, target }) => ({
  cover: t(`Responde a la parada de ${target} para no perder el puesto.`, `Answers ${target}'s stop to keep the place.`),
  undercut: t(`Parando antes que ${target} puedes pasarle en boxes.`, `Stopping before ${target} can get you past in the pits.`),
  overcut: t(`Alargando más que ${target} puedes salir por delante.`, `Staying out longer than ${target} can put you ahead.`),
  clearAir: t("Sales del tráfico y ruedas con pista libre.", "Gets you out of traffic and into clear track."),
  traffic: t("Evitas volver a pista detrás de un grupo.", "Avoids rejoining behind a group."),
  neutral: t("Con la carrera neutralizada, parar cuesta menos.", "With the race neutralised, a stop costs less."),
  weather: t("La estrategia se adapta al agua prevista en pista.", "The strategy follows the forecast track water."),
}[reason]);

/** The few plans worth a look: the recommended one first, really different ones that are not far off, and always the player's. */
export function plansOf(view, { plans, maxSlowerSec, maxRiskLaps } = CONFIG) {
  const { best, reference, choices, lap } = view;
  if (!best) return [reference];
  const typeOf = ({ plan }) => `${plan.stops[0] <= lap}/${plan.compounds.join()}`;
  const list = [best];
  const types = new Set([typeOf(best)]);
  for (const choice of choices) {
    if (list.length >= plans) break;
    if (types.has(typeOf(choice)) || choice.delta - best.delta > maxSlowerSec || choice.atRisk > best.atRisk + maxRiskLaps) continue;
    types.add(typeOf(choice));
    list.push(choice);
  }
  if (list.includes(reference)) return list;
  // The player's plan takes the place of its twin a lap earlier or later.
  const twin = list.findIndex((item, i) => i > 0 && typeOf(item) === typeOf(reference));
  if (twin > 0) return list.map((item, i) => (i === twin ? reference : item));
  return [...(list.length >= plans ? list.slice(0, -1) : list), reference];
}

/** The laps around a plan's first stop that cost next to nothing more (null: only that lap). */
export function windowOf(view, item, limit = CONFIG.windowSec) {
  const [first, ...later] = item.plan.stops;
  if (!first) return null;
  const laps = view.choices.filter(({ plan, delta: d, atRisk }) => plan.stops.length === item.plan.stops.length
    && plan.stops.slice(1).join() === later.join() && plan.compounds.join() === item.plan.compounds.join()
    && d - item.delta <= limit && atRisk <= item.atRisk).map(({ plan }) => plan.stops[0]);
  let [from, to] = [first, first];
  while (laps.includes(from - 1)) from--;
  while (laps.includes(to + 1)) to++;
  return to > from ? [from, to] : null;
}

/** The race drawn: how much life each set has left lap by lap, the stops, the window of the first one and the risk zone. */
function RaceChart({ view, item, laps, window }) {
  const at = (n) => `${(n / laps) * 100}%`;
  const { stints, plan } = item;
  const risk = view.wornFrom * 100;
  const marks = [];
  for (let n = CONFIG.axisLaps; n <= laps - CONFIG.axisLaps / 2; n += CONFIG.axisLaps) marks.push(n);
  const ends = [...plan.stops, laps];
  const described = stints.map((stint, i) => `${COMPOUND[stint.compound]?.()}: ${t(`vueltas ${stint.from + 1} a ${ends[i]}`, `laps ${stint.from + 1} to ${ends[i]}`)}`).join(". ");
  return (
    <div className="oc-st__chart" role="img" aria-label={`${t("Vida del neumático durante la carrera", "Tyre life through the race")}. ${described}`}>
      <div className="oc-st__plot">
        <svg viewBox={`0 0 ${laps} 100`} preserveAspectRatio="none" aria-hidden="true">
          {marks.map((n) => <path key={n} d={`M${n} 0V100`} className="is-grid" />)}
          {stints.map(({ compound, from, life }, i) => {
            const line = life.map((v, k) => `${from + k},${(100 - v * 100).toFixed(1)}`);
            return (
              <g key={i} style={{ color: TYRE_COLORS[compound] }}>
                <polygon points={[`${from},100`, ...line, `${from + life.length - 1},100`].join(" ")} />
                <polyline points={line.join(" ")} />
              </g>
            );
          })}
          <rect y={100 - risk} width={laps} height={risk} className="is-risk" />
          <path d={`M0 ${100 - risk}H${laps}`} className="is-limit" />
        </svg>
        {view.lap > 0 && <span className="oc-st__done" style={{ width: at(view.lap) }} />}
        {window && <span className="oc-st__window" style={{ left: at(window[0]), width: at(window[1] - window[0]) }} />}
        {plan.stops.map((n) => <span key={n} className="oc-st__stop" style={{ left: at(n) }}><b>{lapText(n)}</b></span>)}
      </div>
      <div className="oc-st__axis" aria-hidden="true">
        {marks.map((n) => <span key={n} style={{ left: at(n) }}>{n}</span>)}
        <span className="is-end">{laps}</span>
      </div>
      <div className="oc-st__race" aria-hidden="true">
        {stints.map(({ compound, from }, i) => (
          <span key={i} style={{ left: at(from), width: at(ends[i] - from), "--tyre": TYRE_COLORS[compound] }}>
            <Tyre compound={compound} size={24} />
            {ends[i] - from >= laps * CONFIG.shortStintShare && <b>{ends[i] - from} {t("v", "laps")}</b>}
          </span>
        ))}
      </div>
    </div>
  );
}

function PlanRow({ item, letter, view, laps, picked, disabled, onPick }) {
  const { plan, current, atRisk } = item;
  const best = item === view.best;
  const gap = view.best ? item.delta - view.best.delta : 0;
  return (
    <button type="button" role="radio" aria-checked={picked} disabled={disabled} className="oc-st__plan" onClick={onPick}>
      <b className="oc-st__letter">{letter}</b>
      <span className="oc-st__seq">
        <strong>{stopsText(plan.stops.length)}</strong>
        <span>
          {plan.compounds.map((compound, i) => (
            <React.Fragment key={i}>{i > 0 && <small>{lapText(plan.stops[i - 1])}</small>}<Tyre compound={compound} size={20} /></React.Fragment>
          ))}
        </span>
      </span>
      <span className="oc-st__meta">
        {best ? <em className="is-best">{t("Recomendado", "Recommended")}</em> : <em>{gapText(gap)}</em>}
        {current && <small>{t("Tu plan", "Your plan")}</small>}
        {atRisk > 0 && <small className="oc-st__warn"><IconAlert size={12} /> {t(`${atRisk} v sin goma`, `${atRisk} laps on dead tyres`)}</small>}
      </span>
    </button>
  );
}

function LifeChart({ view, selected }) {
  const span = Math.max(1, ...view.trends.map((row) => row.curve.length - 1));
  const stop = view.reference.plan.stops[0] - view.lap;
  const x = (n) => (n * 400) / span;
  return (
    <div className="oc-st__lives">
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
  lap = 0, earliest = 1, progress, tyreLife, onApply, onAdopt = null, savedMode, savedPlan }) {
  const [pickedMode, setPickedMode] = useState(null);
  const [pickedPlan, setPickedPlan] = useState(null);
  const selected = pickedMode || car.mode;
  // The held TV frame rebuilds the progress map on every paint. Recalculate
  // only when the simulation snapshot or the actual positions change.
  const positions = progress && JSON.stringify(progress);
  const view = useMemo(() => strategyOutlook(state, car, { grid, lap, earliest, mode: selected, firstCompound, fuelLocked,
    progress: positions && JSON.parse(positions) }),
    [state, car, grid, lap, earliest, selected, firstCompound, fuelLocked, positions]);
  // Until the player picks one, the plan in hand is the recommended one. Its neighbours are looked at again after each
  // step, so it takes a few to settle; the limit keeps two near-equal plans from swapping for ever.
  const steps = useRef(0);
  useEffect(() => {
    if (!onAdopt || !view.best || steps.current >= CONFIG.adoptSteps) return;
    if (view.best.current && (!savedPlan || keyOf({ plan: savedPlan }) === keyOf(view.best))) return;
    steps.current += 1;
    onAdopt(view.best.plan);
  }, [view, onAdopt, savedPlan]);
  const trend = view.trends.find((row) => row.mode === selected);
  const unavailable = !grid && Boolean(car.pitRequest || car.stopPlan || car.pitCommitted || (state.safetyCar?.wetStart && state.wetStart?.mandatory));
  const changedMode = Boolean(pickedMode && (grid ? savedMode !== pickedMode : car.auto?.pace || pickedMode !== car.mode));
  const after = view.horizon;
  const transition = view.cross[0];
  const fuelOnly = !rulesOf(state.era, state.year).tyres.changesInRace;
  const life = tyreLife ?? trend.curve[0];
  const plans = plansOf(view);
  // On the grid a click is the decision; in the race it is a look at the plan until the button is pressed.
  const shown = plans.find((item) => keyOf(item) === pickedPlan) || view.reference;
  const window = windowOf(view, shown);
  const canApply = !grid && !unavailable && (shown !== view.reference || (changedMode && view.valid));
  const pickPlan = (item) => (grid ? onApply(item.plan, savedMode) : setPickedPlan(keyOf(item)));
  const pickMode = (mode) => {
    setPickedMode(mode);
    if (grid) onApply(view.reference.plan, mode);
  };
  const engineer = grid ? !savedMode : Boolean(car.auto?.pace && !pickedMode);
  const reason = grid && transition && shown.reason === "weather" ? null : why(shown);
  const { exit, atRisk } = shown;

  return (
    <div className="oc-st">
      <header className="oc-st__head">
        <h4>{planHeadline(shown.plan, { lap: view.lap, grid, fuelOnly })}</h4>
        {!grid && <span><Tyre compound={car.compound} size={22} /> {tyreWord(life).text} · {pct(life)}</span>}
      </header>

      <RaceChart view={view} item={shown} laps={state.laps} window={window} />

      <ul className="oc-st__facts">
        {window && <li><i className="is-window" /> {grid || shown.plan.stops.length > 1 ? t(`Primera parada: entre las vueltas ${window[0]} y ${window[1]}`, `First stop: between laps ${window[0]} and ${window[1]}`) : t(`Parada: entre las vueltas ${window[0]} y ${window[1]}`, `Stop: between laps ${window[0]} and ${window[1]}`)}</li>}
        {reason && <li>{reason}</li>}
        {exit && <li>{t(`Volverías a pista ${ordinal(exit.position)}`, `You would rejoin ${ordinal(exit.position)}`)}, {exit.train ? t("con tráfico delante", "in traffic") : t("con pista libre", "in clear track")}</li>}
        {exit?.queue > 0 && <li>{t(`Esperas ${exit.queue.toFixed(1)} s en boxes a tu compañero`, `You wait ${exit.queue.toFixed(1)} s in the box for your team-mate`)}</li>}
        {atRisk > 0
          ? <li className="oc-st__warn"><IconAlert size={14} /> {t(`${lapsText(atRisk)} con la goma agotada: serás lento y puede reventar`, `${lapsText(atRisk)} on dead tyres: you will be slow and one may blow`)}</li>
          : <li><i className="is-risk" /> {t(`Por debajo del ${pct(view.wornFrom)} pierdes ritmo y puede reventar`, `Below ${pct(view.wornFrom)} you lose pace and one may blow`)}</li>}
        {transition && <li><IconDroplet size={14} /> {transition.target
          ? t(`Prevemos pista para ${compoundName(transition.target)} desde la vuelta ${transition.n + 1}`, `We expect to need ${compoundName(transition.target)} tyres around lap ${transition.n + 1}`)
          : t(`Prevemos volver a neumáticos de seco hacia la vuelta ${transition.n + 1}`, `We expect to go back to dry tyres around lap ${transition.n + 1}`)}</li>}
      </ul>
      {!view.valid && <p className="oc-st__notice is-warn"><IconAlert size={16} /> {t("Tu plan actual no se puede cumplir. Elige otro o revisa los compuestos obligatorios, el combustible y las vueltas de parada.", "Your current plan cannot be run. Pick another or check mandatory compounds, fuel and stop laps.")}</p>}
      {view.reference.reserve < 0 && <p className="oc-st__notice is-warn"><IconAlert size={16} /> {t(`Te faltarían ${(-view.reference.reserve).toFixed(1)} vueltas de combustible. Baja el ritmo o ahorra mezcla.`, `You would be ${(-view.reference.reserve).toFixed(1)} laps short of fuel. Slow down or save fuel.`)}</p>}
      {unavailable && <p className="oc-st__notice">{t("La parada ya está en marcha: ahora solo puedes consultar.", "The stop is already under way: for now you can only look.")}</p>}

      <section className="oc-st__plans" role="radiogroup" aria-label={t("Plan de carrera", "Race plan")}>
        {plans.map((item, i) => (
          <PlanRow key={keyOf(item)} item={item} letter={String.fromCharCode(65 + i)} view={view} laps={state.laps}
            picked={item === shown} disabled={unavailable} onPick={() => pickPlan(item)} />
        ))}
      </section>

      <section className="oc-st__pace" aria-label={t("Ritmo del piloto", "Driver's pace")}>
        <div className="oc-st__sub">
          <h4>{t("Ritmo", "Pace")}</h4>
          {engineer ? <span>{t("Lo ajusta el ingeniero", "Set by the engineer")}</span>
            : grid && <button type="button" className="oc-st__link" onClick={() => { setPickedMode(null); onApply(view.reference.plan, null); }}>{t("Que decida el ingeniero", "Let the engineer decide")}</button>}
        </div>
        <div role="group">
          {view.trends.map((row, i) => (
            <button type="button" key={row.mode} style={{ "--line": color[row.mode] }} aria-pressed={selected === row.mode} onClick={() => pickMode(row.mode)}>
              <span className="oc-st__bars" aria-hidden="true">{view.trends.map((_, n) => <i key={n} className={n <= i ? "is-on" : ""} />)}</span>
              <b>{MODE[row.mode]()}</b>
              <small>{Math.abs(row.delta) < 0.05 ? t("referencia", "reference") : `${row.delta > 0 ? "+" : "−"}${Math.abs(row.delta).toFixed(1)} ${t("s/v", "s/lap")}`}</small>
              <small>{row.cliff == null ? t("goma hasta meta", "tyre to the flag") : t(`goma hasta V${view.lap + row.cliff}`, `tyre to L${view.lap + row.cliff}`)}</small>
            </button>
          ))}
        </div>
      </section>

      {canApply && <button type="button" className="oc-st__apply" onClick={() => onApply(shown.plan, pickedMode || savedMode)}>
        <IconCheck size={16} /> {shown === view.reference ? t("Usar este ritmo", "Use this pace") : pickedMode ? t("Usar este plan y ritmo", "Use this plan and pace") : t("Usar este plan", "Use this plan")}
      </button>}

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
