/** What the factory has in hand (RF-DEV-02, RF-DEV-04): every design with its phases, what the tests say and what can still be changed. */

import React, { useState } from "react";
import { cancelDesign, designOptions, overtimeDesign, reworkDesign } from "../../engine/development";
import { lastReport, phaseOf, phasesOf, progressOf } from "../../engine/development/programme";
import { buildingAvailable } from "../../engine/hq";
import { Badge, EmptyState } from "../atoms";
import { gainText } from "../Car";
import { AREA, PACE, PART, money, raceName, t } from "../texts";
import { ERRORS, PHASE, gps } from "./texts";

const TOP = 1.8;
const at = (share) => `${(Math.min(TOP, Math.max(0, share)) / TOP) * 100}%`;
const percent = (value) => `${Math.round(value * 100)}%`;

/** What the part will give against what was promised: a band that narrows race after race. */
const Forecast = ({ entry }) => {
  const report = lastReport(entry);
  if (!report) return <p className="mn-fact-forecast__none">{entry.truth ? t("El primer informe llega tras la próxima carrera.", "The first report arrives after the next race.") : t("Sin informes de este diseño.", "No reports on this design.")}</p>;
  return (
    <div className="mn-fact-forecast" role="img" aria-label={t(`Se espera entre el ${percent(report.low)} y el ${percent(report.high)} de la ganancia prometida`, `Between ${percent(report.low)} and ${percent(report.high)} of the promised gain expected`)}>
      {entry.reports.slice(-4, -1).map((old, n) => <i key={old.round} className="is-old" style={{ left: at(old.low), right: `calc(100% - ${at(old.high)})`, opacity: 0.12 + n * 0.08 }} />)}
      <i className={report.warned ? "is-warned" : ""} style={{ left: at(report.low), right: `calc(100% - ${at(report.high)})` }} />
      <b style={{ left: at(report.mid) }} />
      <em style={{ left: at(1) }}><span>{t("Prometido", "Promised")}</span></em>
      <small>{percent(report.low)} – {percent(report.high)}</small>
    </div>
  );
};

const Phases = ({ entry, year }) => {
  const opts = { cfd: buildingAvailable("cfd", year), tunnel: buildingAvailable("windTunnel", year) };
  const share = progressOf(entry);
  const now = phaseOf(entry, opts);
  return (
    <ol className="mn-fact-phases">
      {phasesOf(entry.part, opts).map((phase) => {
        const done = Math.min(1, Math.max(0, (share - phase.from) / (phase.to - phase.from)));
        return (
          <li key={phase.id} style={{ flexGrow: phase.to - phase.from }} aria-current={phase.id === now ? "step" : undefined}>
            <i><b style={{ transform: `scaleX(${done})` }} /></i>
            <span>{PHASE[phase.id]()}</span>
          </li>
        );
      })}
    </ol>
  );
};

function Design({ career, entry, act, onPick }) {
  const [message, setMessage] = useState(null);
  const [sure, setSure] = useState(false);
  const options = designOptions(career, entry.id);
  const race = career.world.races[career.round + entry.roundsLeft - 1];
  const warned = lastReport(entry)?.warned;
  const run = (fn) => {
    const result = act((c) => fn(c, entry.id));
    setMessage(result?.ok ? null : (ERRORS[result?.error] || ERRORS.invalid)());
  };
  const act1 = (id, label, title, fn, price) => (
    <button type="button" className="mn-btn mn-btn--sm" disabled={Boolean(options[id].error)} title={options[id].error ? ERRORS[options[id].error]?.() : title} onClick={() => run(fn)}>{label}<span>{price}</span></button>
  );
  return (
    <li className="mn-fact-design">
      <div className="mn-fact-design__head">
        <button type="button" onClick={() => onPick(entry.part)}>{PART[entry.part]()}</button>
        <span>{t(`Coche ${entry.season}`, `${entry.season} car`)}, {PACE[entry.pace]().toLowerCase()}</span>
        {warned && <Badge tone="warn" dot>{t("Los datos no cuadran", "Data does not add up")}</Badge>}
        <em>{entry.winter ? t("Antes de la 1.ª carrera", "Before round 1") : race ? `${raceName(race.name)} (${gps(entry.roundsLeft)})` : gps(entry.roundsLeft)}</em>
      </div>
      <Phases entry={entry} year={career.year} />
      <div className="mn-fact-design__body">
        <div>
          <Forecast entry={entry} />
          <p className="mn-fact-design__gain">{gainText(entry.expected.areas)}</p>
        </div>
        <div className="mn-fact-design__acts">
          {act1("rework", t("Repetir pruebas", "Test again"), t("Un GP más y mucho menos riesgo de fallo", "One more GP and far less risk of failure"), reworkDesign, money(options.rework.cost))}
          {act1("overtime", t("Horas extra", "Overtime"), t("Un GP menos y algo menos de ganancia", "One GP less and slightly less gain"), overtimeDesign, money(options.overtime.cost))}
          {sure
            ? <button type="button" className="mn-btn mn-btn--sm mn-btn--danger" onClick={() => run(cancelDesign)} onBlur={() => setSure(false)}>{t(`Cancelar y recuperar ${money(options.cancel.refund)}`, `Cancel, ${money(options.cancel.refund)} back`)}</button>
            : <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={() => setSure(true)}>{t("Cancelar", "Cancel")}</button>}
        </div>
      </div>
      {message && <p className="mn-error">{message}</p>}
    </li>
  );
}

export default function Programme({ career, act, onPick, office }) {
  const { designs, projects, built, done } = career.rd;
  const makes = Object.values(built.reduce((list, entry) => {
    const key = `${entry.design}:${entry.roundsLeft}`;
    return { ...list, [key]: { ...entry, key, count: (list[key]?.count || 0) + 1, fits: [...(list[key]?.fits || []), entry.fit] } };
  }, {}));
  return (
    <section className="mn-fact-block" aria-label={t("En marcha", "Under way")}>
      <header><h3>{t("En marcha", "Under way")}</h3><p>{t(`${office.used} de ${office.capacity} plazas de ingenieros ocupadas`, `${office.used} of ${office.capacity} engineers' places taken`)}</p></header>
      {!designs.length && !projects.length && !makes.length && <EmptyState compact title={t("La fábrica está parada", "The factory is idle")} body={t("Tus rivales sí desarrollan. Elige una pieza en el coche y encarga un diseño.", "Your rivals are developing. Pick a part on the car and commission a design.")} />}
      <ul className="mn-fact-designs">{designs.map((entry) => <Design key={entry.id} career={career} entry={entry} act={act} onPick={onPick} />)}</ul>
      {(projects.length > 0 || makes.length > 0) && (
        <ul className="mn-fact-makes">
          {projects.map((entry) => <li key={entry.id}><b>{AREA[entry.area]()}</b><span>{t("Proyecto", "Project")}</span><em>{gps(entry.roundsLeft)}</em></li>)}
          {makes.map((entry) => {
            const cars = entry.fits.filter((fit) => fit !== null);
            return <li key={entry.key}><b>{PART[entry.part]()}</b><span>{t(`${entry.count} en fabricación`, `${entry.count} being built`)}, {cars.length ? (cars.length === 2 ? t("para los dos coches", "for both cars") : t(`para el coche ${cars[0] + 1}`, `for car ${cars[0] + 1}`)) : t("al almacén", "to stores")}</span><em>{gps(entry.roundsLeft)}</em></li>;
          })}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <h4>{t("Últimos resultados", "Latest results")}</h4>
          <ul className="mn-fact-done">
            {done.slice(0, 6).map((entry) => (
              <li key={entry.id}>
                <b>{entry.part ? PART[entry.part]() : AREA[entry.area]()}</b>
                <span>{entry.year}, R{entry.round}</span>
                {entry.failed ? <Badge tone="neg">{t("Fallido", "Failed")}</Badge> : <em>{entry.areas ? gainText(entry.areas) : `+${Number(entry.gain || 0).toFixed(1)}`}</em>}
                {entry.factor !== undefined && !entry.failed && <small className={entry.factor >= 1 ? "is-pos" : "is-neg"}>{t(`${percent(entry.factor)} de lo prometido`, `${percent(entry.factor)} of the promise`)}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
