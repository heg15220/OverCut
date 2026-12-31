/**
 * Factory & R&D (RF-DEV-01..08, RF-HQ-02, RNF-08, RNF-09): the car on the stage with a button on every part, the brief of the
 * new design at its side - what, how, and the price always in sight - and under it what is being designed, the stores and what
 * the office knows. The room changes with the work: workshop, wind tunnel, CFD.
 */

import React, { useMemo, useState } from "react";
import { designQuote, developmentCapLeft, manufactureParts, officeOf, startDesign, unitCostOf, loadoutOf, sparesOf } from "../../engine/development";
import { PACES, designScore, latestDesign, unitsOfDesign } from "../../engine/development/design";
import { DEV, isBodyPart } from "../../engine/development/parts";
import { MIXES, SQUADS } from "../../engine/development/programme";
import { isRegulationReset } from "../../engine/car";
import { buildingAvailable } from "../../engine/hq";
import { canRender3D } from "../../three/support";
import { Badge, Meter, PageHeader, Segmented } from "../atoms";
import { CONDITION_TONE, Expertise, SupplyAndAero, fieldOfParts, gainText, isWinterOf, signed } from "../Car";
import { useManager } from "../context";
import { CONDITION, PACE, PART, STAT, money, raceName, t } from "../texts";
import Programme from "./Programme";
import { ERRORS, MIX, ROOM, SQUAD, gps } from "./texts";
import "../styles/car.css";
import "../styles/facilities.css";
import "../styles/factory.css";

const FactoryStage = React.lazy(() => import(/* webpackChunkName: "manager-factory-stage" */ "../../three/factory/FactoryStage"));

/** Cards that are really radios. */
const Choice = ({ label, value, onChange, options, columns = 3 }) => (
  <div className="mn-fact-choice" role="radiogroup" aria-label={label} style={{ "--cols": columns }}>
    {options.map((option) => (
      <button type="button" key={option.value} role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}>
        <b>{option.label}</b>
        {option.hint && <span>{option.hint}</span>}
      </button>
    ))}
  </div>
);

const PartState = ({ career, part, field }) => {
  const { parts, id } = career.world.teams[career.teamId];
  const design = latestDesign(parts, part);
  if (!design) return null;
  const learnt = parts.expertise?.[part] || {};
  return (
    <ul className="mn-fact-stats">
      {Object.entries(design.stats).map(([stat, value]) => {
        const best = field.stats[stat];
        const share = (x) => `${Math.min(100, Math.max(3, ((x - best.min + 4) / (best.best - best.min + 6)) * 100))}%`;
        return (
          <li key={stat}>
            <span>{STAT[stat]()}</span>
            <b>{value.toFixed(1)}</b>
            <i><em style={{ width: share(value) }} /><u style={{ left: share(best.best) }} /></i>
            <small>{best.team?.id === id || value >= best.best - 0.05 ? t("Mejor de la parrilla", "Best on the grid") : `${signed(value - best.best)} ${t("frente a", "against")} ${best.team?.name}`}{learnt[stat] !== undefined ? `, ${t("saber", "know-how")} ${Math.round(learnt[stat])}` : ""}</small>
          </li>
        );
      })}
    </ul>
  );
};

function Brief({ career, act, part, field, step, setStep, plan, setPlan, onDone }) {
  const [error, setError] = useState(null);
  const winter = isWinterOf(career);
  const aero = Boolean(DEV.parts[part].aero);
  const cfd = buildingAvailable("cfd", career.year);
  const target = winter ? "next" : plan.target;
  const request = { part, pace: plan.pace, target, focus: DEV.parts[part].stats[plan.focus] !== undefined ? plan.focus : null, squad: plan.squad, mix: aero && cfd ? plan.mix : "balanced" };
  const quote = designQuote(career, request);
  const set = (key) => (value) => {
    setError(null);
    setPlan({ ...plan, [key]: value });
  };
  const own = career.world.teams[career.teamId].parts;
  const design = latestDesign(own, part);
  const capLeft = developmentCapLeft(career);
  const blocked = quote.error || quote.blocked?.[0] || (quote.cost > career.finances.balance ? "money" : capLeft !== null && quote.cost > capLeft ? "cap" : null);
  const race = career.world.races[career.round + quote.rounds - 1];
  const go = () => {
    const result = act((c) => startDesign(c, request));
    if (result?.ok) onDone(t(`${PART[part]()}: diseño encargado`, `${PART[part]()}: design commissioned`));
    else setError(result?.error || "invalid");
  };
  return (
    <section className="mn-fact-brief" aria-label={PART[part]()}>
      <header>
        <h3>{PART[part]()}</h3>
        <p>{design ? t(`Versión ${design.version}, puntuación ${designScore(design).toFixed(1)}`, `Version ${design.version}, score ${designScore(design).toFixed(1)}`) : ""}</p>
      </header>
      <nav aria-label={t("Pasos del encargo", "Steps of the brief")}>
        {[["state", t("Estado", "State")], ["what", t("Qué", "What")], ["how", t("Cómo", "How")]].map(([id, label]) => <button type="button" key={id} aria-current={step === id ? "step" : undefined} onClick={() => setStep(id)}>{label}</button>)}
      </nav>
      <div className="mn-fact-brief__body" key={`${part}-${step}`}>
        {step === "state" && <PartState career={career} part={part} field={field} />}
        {step === "what" && (
          <>
            <h4>{t("Para qué coche", "For which car")}</h4>
            <Choice label={t("Para qué coche", "For which car")} columns={2} value={target} onChange={set("target")} options={[
              ...(winter ? [] : [{ value: "now", label: `${career.year}`, hint: t("Se nota en cuanto se monta", "Pays as soon as it is fitted") }]),
              { value: "next", label: `${career.year + 1}`, hint: isRegulationReset(career.year + 1) ? t("Reglamento nuevo: rinde un 50 % más", "New rules: pays 50% more") : t("Rinde un 25 % más, en el coche nuevo", "Pays 25% more, on the new car") },
            ]} />
            <h4>{t("Prioridad del diseño", "Design priority")}</h4>
            <Choice label={t("Prioridad del diseño", "Design priority")} columns={2} value={request.focus || ""} onChange={set("focus")} options={[{ value: "", label: t("Equilibrado", "Balanced") }, ...Object.keys(DEV.parts[part].stats).map((stat) => ({ value: stat, label: STAT[stat]() }))]} />
            {quote.expected && (
              <ul className="mn-fact-gains">
                {Object.entries(quote.expected.stats).map(([stat, gain]) => <li key={stat}><span>{STAT[stat]()}</span><i><em style={{ width: `${Math.min(100, Math.max(0, gain) * 18)}%` }} /></i><b>{signed(gain)}</b></li>)}
              </ul>
            )}
          </>
        )}
        {step === "how" && (
          <>
            {aero && cfd && (
              <>
                <h4>{t("Pruebas", "Testing")}</h4>
                <Choice label={t("Pruebas", "Testing")} columns={3} value={plan.mix} onChange={set("mix")} options={MIXES.map((value) => ({ value, label: MIX[value].label() }))} />
                <p className="mn-fact-note">{MIX[plan.mix].hint()}.</p>
              </>
            )}
            <h4>{t("Grupo de ingenieros", "Engineering group")}</h4>
            <Choice label={t("Grupo de ingenieros", "Engineering group")} columns={3} value={plan.squad} onChange={set("squad")} options={SQUADS.map((value) => ({ value, label: SQUAD[value].label(), hint: SQUAD[value].hint() }))} />
            <h4>{t("Ritmo", "Pace")}</h4>
            <Choice label={t("Ritmo", "Pace")} columns={2} value={plan.pace} onChange={set("pace")} options={PACES.map((value) => ({ value, label: PACE[value](), hint: t(`Coste ×${DEV.paces[value].cost}`, `Cost ×${DEV.paces[value].cost}`) }))} />
          </>
        )}
      </div>
      {step !== "state" && !quote.error && (
        <dl className="mn-fact-price">
          <div><dt>{t("Ganancia", "Gain")}</dt><dd>{gainText(quote.expected.areas)}</dd></div>
          <div><dt>{t("Lista", "Ready")}</dt><dd>{winter ? t("Antes de la 1.ª carrera", "Before round 1") : race ? `${raceName(race.name)} (${gps(quote.rounds)})` : gps(quote.rounds)}</dd></div>
          <div><dt>{t("Riesgo de fallo", "Failure risk")}</dt><dd>{Math.round(quote.failure * 100)}%</dd></div>
          {quote.aeroCost && <div><dt>{t("Túnel y CFD", "Tunnel and CFD")}</dt><dd>{quote.aeroCost.windTunnelRuns} / {quote.aeroCost.cfdItems}</dd></div>}
        </dl>
      )}
      <footer>
        {step === "state" && <button type="button" className="mn-btn mn-btn--primary" onClick={() => setStep("what")} disabled={quote.blocked?.includes("customer")}>{t("Nuevo diseño", "New design")}</button>}
        {step === "what" && <button type="button" className="mn-btn mn-btn--primary" onClick={() => setStep("how")}>{t("Elegir pruebas y equipo", "Choose tests and team")}</button>}
        {step === "how" && <button type="button" className="mn-btn mn-btn--primary" onClick={go} disabled={Boolean(blocked)}>{t("Encargar diseño", "Commission design")}<span>{money(quote.cost)}</span></button>}
        {(error || (blocked && (step !== "state" || blocked === "customer"))) && <p className="mn-error">{(ERRORS[error || blocked] || ERRORS.invalid)()}</p>}
      </footer>
    </section>
  );
}

function Stores({ career, act, onPick }) {
  const [error, setError] = useState(null);
  const team = career.world.teams[career.teamId];
  const { parts } = team;
  const winter = isWinterOf(career);
  const cars = [loadoutOf(career, 0), loadoutOf(career, 1)];
  const names = team.drivers.map((id) => career.world.drivers[id]?.name.split(" ").slice(-1)[0]);
  const build = (designId, count, fit) => {
    const result = act((c) => manufactureParts(c, { designId, count, fit }));
    setError(result?.ok ? null : (ERRORS[result?.error] || ERRORS.invalid)());
  };
  return (
    <section className="mn-fact-block" aria-label={t("Almacén", "Stores")}>
      <header><h3>{t("Almacén", "Stores")}</h3><p>{t("Lo que llevan los coches, los repuestos y lo que falta por fabricar", "What the cars carry, the spares and what is left to build")}</p></header>
      <div className="mn-fact-scroll">
        <table className="mn-fact-stores">
          <thead><tr><th scope="col">{t("Pieza", "Part")}</th>{[0, 1].map((car) => <th scope="col" key={car}>{names[car] || t(`Coche ${car + 1}`, `Car ${car + 1}`)}</th>)}<th scope="col">{t("Repuestos", "Spares")}</th><th scope="col">{t("Último diseño", "Latest design")}</th><th scope="col"><span className="mn-sr">{t("Fabricar", "Build")}</span></th></tr></thead>
          <tbody>
            {parts.list.map((part, row) => ({ part, row })).filter(({ part }) => isBodyPart(part)).map(({ part, row }) => {
              const newest = latestDesign(parts, part);
              const units = newest ? unitsOfDesign(parts, career.rd.built, newest.id) : 0;
              const max = DEV.parts[part].maxUnits;
              const old = [0, 1].some((car) => cars[car][row].design?.id !== newest?.id);
              const pair = old && units + 2 <= max;
              return (
                <tr key={part}>
                  <th scope="row"><button type="button" onClick={() => onPick(part)}>{PART[part]()}</button></th>
                  {[0, 1].map((car) => <td key={car}><Badge tone={CONDITION_TONE[cars[car][row].condition]} dot>v{cars[car][row].design?.version ?? "—"}</Badge><small>{CONDITION[cars[car][row].condition]()}</small></td>)}
                  <td>{sparesOf(parts, part).length}</td>
                  <td>v{newest?.version ?? "—"}<small>{t(`${units} de ${max} hechas`, `${units} of ${max} built`)}</small></td>
                  <td>{!winter && newest && units < max && <button type="button" className="mn-btn mn-btn--sm" onClick={() => build(newest.id, pair ? 2 : 1, pair ? "both" : null)}>{pair ? t("Fabricar 2 y montar", "Build 2 and fit") : t("Fabricar repuesto", "Build a spare")}<span>{money(unitCostOf(career, part) * (pair ? 2 : 1))}</span></button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {error && <p className="mn-error">{error}</p>}
    </section>
  );
}

export default function Factory({ params = {} }) {
  const { career, act, go } = useManager();
  const team = career.world.teams[career.teamId];
  const { parts } = team;
  const teams = Object.values(career.world.teams);
  const [part, setPart] = useState(parts.list.includes(params.part) ? params.part : null);
  const [step, setStepOf] = useState(parts.list.includes(params.part) ? "what" : "state");
  const [plan, setPlan] = useState({ target: "now", focus: "", mix: "balanced", squad: "standard", pace: "normal" });
  const [room, setRoom] = useState(null);
  const [message, setMessage] = useState(null);
  const field = useMemo(() => fieldOfParts(teams, parts.list), [teams, parts]);
  const office = officeOf(career);
  const solid = canRender3D();
  const cfd = buildingAvailable("cfd", career.year);
  const aero = part && DEV.parts[part].aero;
  const auto = step === "how" && aero ? (plan.mix === "cfd" && cfd ? "cfd" : "tunnel") : "workshop";
  const mode = room || auto;
  const setStep = (next) => {
    setRoom(null);
    setMessage(null);
    setStepOf(next);
  };
  const pickPart = (id) => {
    setPart(id === part ? null : id);
    setStep("state");
  };
  const show = (id) => {
    setPart(id);
    setStep("state");
    document.querySelector(".mn-fact__top")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const busy = new Set(career.rd.designs.map((entry) => entry.part));
  const pins = parts.list.map((id) => ({ id, name: PART[id](), busy: busy.has(id) }));
  const gap = (id) => {
    const best = field[id].bestScore;
    return best.team?.id === team.id ? 0 : designScore(latestDesign(parts, id)) - best.value;
  };

  return (
    <div className="mn-fact">
      <PageHeader title={t("Fábrica e I+D", "Factory & R&D")} meta={t(`${office.capacity - office.used} plazas de ingenieros libres`, `${office.capacity - office.used} engineers' places free`)}
        actions={<button type="button" className="mn-btn" onClick={() => go("factory", { tab: "engineering" })}>{t("Informe de ingeniería", "Engineering report")}</button>} />
      <div className={`mn-fact__top${solid ? "" : " is-flat"}`}>
        {solid && (
          <React.Suspense fallback={<div className="mn-fact-stage" aria-busy="true" />}>
            <FactoryStage year={career.year} team={team} mode={mode} part={part} pins={pins} onPick={pickPart} shift={0.3} />
          </React.Suspense>
        )}
        {solid && <div className="mn-fact__rooms"><Segmented label={t("Sala", "Room")} value={mode} onChange={setRoom} options={["workshop", "tunnel", ...(cfd ? ["cfd"] : [])].map((value) => ({ value, label: ROOM[value]() }))} /></div>}
        <aside className="mn-fact__side" key={part || "all"}>
          {part ? (
            <Brief career={career} act={act} part={part} field={field[part]} step={step} setStep={setStep} plan={plan} setPlan={setPlan} onDone={(text) => { setStep("state"); setPart(null); setMessage(text); }} />
          ) : (
            <section className="mn-fact-brief" aria-label={t("Piezas", "Parts")}>
              <header><h3>{t("¿Qué mejoramos?", "What do we improve?")}</h3><p>{t("Diferencia con el mejor diseño de la parrilla", "Gap to the best design on the grid")}</p></header>
              <ul className="mn-fact-parts">
                {parts.list.map((id) => {
                  const value = gap(id);
                  return (
                    <li key={id}>
                      <button type="button" onClick={() => pickPart(id)}>
                        <span>{PART[id]()}</span>
                        {busy.has(id) ? <Badge tone="accent" dot>{t("En marcha", "Under way")}</Badge> : <Meter value={Math.max(4, 100 + value * 5)} tone={value > -1.5 ? "pos" : value > -6 ? "warn" : "neg"} width="84px" label={PART[id]()} />}
                        <b>{value > -0.05 ? t("El mejor", "Best") : signed(value)}</b>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {message && <p className="mn-fac-flash" role="status">{message}</p>}
        </aside>
      </div>
      <div className="mn-fact__rest">
        <Programme career={career} act={act} onPick={show} office={office} />
        <Stores career={career} act={act} onPick={show} />
      </div>
      <div className="mn-fact__know"><SupplyAndAero /><Expertise part={part} onPick={show} /></div>
    </div>
  );
}
