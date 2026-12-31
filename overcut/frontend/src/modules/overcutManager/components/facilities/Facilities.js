/**
 * Facilities (RF-HQ-01..03, RNF-02, RNF-08, RNF-09): the headquarters seen from the air, a sheet for the building you pick
 * and the whole site as a table. The view is the one moment of the screen (DESIGN.md §6.4); every number is in the table too.
 */

import React, { useMemo, useState } from "react";
import {
  HQ_BUILDINGS, HQ_MAX_LEVEL, UPKEEP_PLANS, activeUpgrades, buildingAvailable, buildingRank, ensureHq, hqEffect, hqMaintenancePerRace, repairAll, repairAllQuote, repairBuilding, repairQuote, setUpkeepPlan,
  startUpgrade, upgradeQuote, upkeepPlanOf, worksOf,
} from "../../engine/hq";
import hqData from "../../data/balance/hq.json";
import { moneyScale, roundMoney } from "../../engine/economy";
import { canRender3D } from "../../three/support";
import { inkOn } from "../../engine/identity";
import { Badge, Meter, PageHeader, Segmented } from "../atoms";
import { useManager } from "../context";
import { IconArrowRight, IconClose, IconLevelUp, IconWrench } from "../icons";
import { HQ_EFFECT_SHORT, money, ordinal, pick, t } from "../texts";
import SitePlan from "./SitePlan";
import { GROUPS, HQ_ERRORS, PLAN, PURPOSE, STAGE, formatEffect, improves, races } from "./texts";
import "../styles/facilities.css";

const Campus = React.lazy(() => import(/* webpackChunkName: "manager-campus" */ "../../three/campus/Campus"));
const GOOD = hqData.condition.goodCondition;
const toneOf = (condition) => (condition >= GOOD ? "pos" : condition >= GOOD - 20 ? "warn" : "neg");

const Levels = ({ level, next = 0 }) => (
  <span className="mn-fac-levels" role="img" aria-label={t(`Nivel ${level} de ${HQ_MAX_LEVEL}`, `Level ${level} of ${HQ_MAX_LEVEL}`)}>
    {Array.from({ length: HQ_MAX_LEVEL }, (_, index) => <i key={index} className={index < level ? "is-on" : index < next ? "is-next" : ""} />)}
  </span>
);

/** A work's four stages with the one it is in. */
const WorksBar = ({ works }) => (
  <div className="mn-fac-works">
    <div className="mn-fac-works__bar"><i style={{ transform: `scaleX(${Math.max(0.03, works.share)})` }} /></div>
    <ol>
      {hqData.works.stages.map(({ id }) => <li key={id} aria-current={id === works.stage ? "step" : undefined}>{STAGE[id]()}</li>)}
    </ol>
  </div>
);

function Sheet({ career, spec, run, onClose }) {
  const [asking, setAsking] = useState(false);
  const building = career.hq.buildings[spec.id];
  const works = worksOf(career, spec.id);
  const quote = upgradeQuote(career, spec.id);
  const repair = repairQuote(career, spec.id);
  const rank = buildingRank(career, spec.id);
  const next = building.level < HQ_MAX_LEVEL ? building.level : null;
  const scale = moneyScale(career.year);
  const count = Math.max(1, career.world.races.length);
  const upkeepAt = (level) => (level ? roundMoney((spec.maintenancePerSeason[level - 1] * hqData.upkeep.plans[upkeepPlanOf(career)].cost * scale) / count) : 0);
  const full = activeUpgrades(career).length >= hqData.maxConcurrentUpgrades;
  const block = works ? null : full ? "slots" : !quote.error && career.finances.balance < quote.cost ? "money" : null;
  return (
    <section className="mn-fac-sheet" aria-label={pick(spec)}>
      <header>
        <div>
          <h3>{pick(spec)}</h3>
          <p>{PURPOSE[spec.id]()}</p>
        </div>
        <button type="button" className="mn-fac-sheet__close" onClick={onClose} aria-label={t("Volver a toda la sede", "Back to the whole site")}><IconClose size={18} /></button>
      </header>

      <div className="mn-fac-sheet__level">
        <strong>{building.level || "0"}</strong>
        <span>
          <Levels level={building.level} next={works?.to} />
          <small>{building.level ? t(`${ordinal(rank.place)} de ${rank.of} en la parrilla, media ${String(rank.mean).replace(".", ",")}`, `${ordinal(rank.place)} of ${rank.of} on the grid, average ${rank.mean}`) : t("Solar libre", "Empty plot")}</small>
        </span>
      </div>

      <table className="mn-fac-effects">
        <thead><tr><th scope="col">{t("Efecto", "Effect")}</th><th scope="col">{t("Ahora", "Now")}</th>{next !== null && <th scope="col">{t(`Nivel ${building.level + 1}`, `Level ${building.level + 1}`)}</th>}</tr></thead>
        <tbody>
          {Object.keys(spec.effects).map((key) => {
            const now = hqEffect(career, key);
            const then = next !== null ? spec.effects[key][next] : null;
            return (
              <tr key={key} title={pick(hqData.effectKeys[key], key)}>
                <th scope="row">{HQ_EFFECT_SHORT[key]()}</th>
                <td>{formatEffect(key, now, scale)}</td>
                {next !== null && <td className={improves(key, now, then) ? "is-up" : ""}>{formatEffect(key, then, scale)}</td>}
              </tr>
            );
          })}
          <tr><th scope="row">{t("Mantenimiento por GP", "Upkeep per GP")}</th><td>{money(upkeepAt(building.level))}</td>{next !== null && <td>{money(upkeepAt(building.level + 1))}</td>}</tr>
        </tbody>
      </table>

      {building.level > 0 && (
        <div className="mn-fac-sheet__cond">
          <span>{t("Estado", "Condition")}</span>
          <Meter value={building.condition} tone={toneOf(building.condition)} width="100%" label={t("Estado", "Condition")} />
          <b>{Math.round(building.condition)}%</b>
          {building.condition < GOOD && <small>{t(`Por debajo del ${GOOD}% rinde menos.`, `Below ${GOOD}% it yields less.`)}</small>}
        </div>
      )}

      {works ? (
        <div className="mn-fac-sheet__works">
          <p><strong>{t(`En obras: nivel ${works.to}`, `Under works: level ${works.to}`)}</strong> <span>{t(`${works.roundsLeft === 1 ? "queda" : "quedan"} ${races(works.roundsLeft)}`, `${races(works.roundsLeft)} left`)}</span></p>
          <WorksBar works={works} />
        </div>
      ) : asking ? (
        <div className="mn-fac-sheet__ask" role="group" aria-label={t("Confirmar la obra", "Confirm the works")}>
          <dl>
            <div><dt>{t("Coste", "Cost")}</dt><dd>{money(quote.cost)}</dd></div>
            <div><dt>{t("Duración", "Time")}</dt><dd>{races(quote.rounds)}</dd></div>
            <div><dt>{t("Caja después", "Cash after")}</dt><dd>{money(career.finances.balance - quote.cost)}</dd></div>
          </dl>
          <div>
            <button type="button" className="mn-btn mn-btn--primary" onClick={() => { setAsking(false); run((c) => startUpgrade(c, spec.id), t(`${pick(spec)}: empiezan las obras`, `${pick(spec)}: works begin`)); }}>{t("Empezar la obra", "Start the works")}</button>
            <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setAsking(false)}>{t("Ahora no", "Not now")}</button>
          </div>
        </div>
      ) : (
        <footer>
          {!quote.error && (
            <button type="button" className="mn-btn mn-btn--primary" disabled={Boolean(block)} onClick={() => setAsking(true)}>
              <IconLevelUp size={18} />
              {building.level ? t(`Mejorar a nivel ${quote.to}`, `Upgrade to level ${quote.to}`) : t("Construir", "Build")}
              <span>{money(quote.cost)}</span>
            </button>
          )}
          {quote.error === "max" && <p>{t("No se puede mejorar más.", "It cannot be improved further.")}</p>}
          {!repair.error && repair.missing > 0 && (
            <button type="button" className="mn-btn" disabled={career.finances.balance < repair.cost} onClick={() => run((c) => repairBuilding(c, spec.id), t(`${pick(spec)}: como nuevo`, `${pick(spec)}: good as new`))}>
              <IconWrench size={18} />
              {t("Reparar", "Repair")}
              <span>{money(repair.cost)}</span>
            </button>
          )}
          {block && <p className="is-neg">{HQ_ERRORS[block]()}</p>}
        </footer>
      )}
    </section>
  );
}

function Overview({ career, run, onPick }) {
  const works = activeUpgrades(career).map(({ id }) => ({ id, ...worksOf(career, id) }));
  const all = repairAllQuote(career);
  const plan = upkeepPlanOf(career);
  const spec = (id) => HQ_BUILDINGS.find((entry) => entry.id === id);
  const built = HQ_BUILDINGS.filter((entry) => career.hq.buildings[entry.id].level > 0);
  const mean = Math.round(built.reduce((sum, entry) => sum + career.hq.buildings[entry.id].condition, 0) / Math.max(1, built.length));
  return (
    <section className="mn-fac-sheet" aria-label={t("Toda la sede", "The whole site")}>
      <header>
        <div>
          <h3>{t("Toda la sede", "The whole site")}</h3>
          <p>{t("Elige un edificio en la vista o en la tabla.", "Pick a building in the view or in the table.")}</p>
        </div>
      </header>
      <h4>{t(`Obras ${works.length} de ${hqData.maxConcurrentUpgrades}`, `Works ${works.length} of ${hqData.maxConcurrentUpgrades}`)}</h4>
      {works.length ? works.map((entry) => (
        <button type="button" key={entry.id} className="mn-fac-job" onClick={() => onPick(entry.id)}>
          <span><strong>{pick(spec(entry.id))}</strong> {t(`nivel ${entry.to}`, `level ${entry.to}`)}<em>{races(entry.roundsLeft)}</em></span>
          <WorksBar works={entry} />
        </button>
      )) : <p className="mn-fac-note">{t("No hay ninguna obra en marcha.", "No works under way.")}</p>}
      <h4>{t("Mantenimiento", "Upkeep")}</h4>
      <Segmented label={t("Plan de mantenimiento", "Upkeep plan")} value={plan} onChange={(value) => run((c) => setUpkeepPlan(c, value))} options={UPKEEP_PLANS.map((value) => ({ value, label: PLAN[value].label() }))} />
      <p className="mn-fac-note">{PLAN[plan].hint()}: {money(hqMaintenancePerRace(career))} {t("por GP", "per GP")}.</p>
      <div className="mn-fac-sheet__cond">
        <span>{t("Estado medio", "Average condition")}</span>
        <Meter value={mean} tone={toneOf(mean)} width="100%" label={t("Estado medio", "Average condition")} />
        <b>{mean}%</b>
      </div>
      {all.list.length > 0 && (
        <footer>
          <button type="button" className="mn-btn" disabled={career.finances.balance < all.cost} onClick={() => run(repairAll, t("Toda la sede reparada", "The whole site repaired"))}>
            <IconWrench size={18} />{t("Reparar todo", "Repair everything")}<span>{money(all.cost)}</span>
          </button>
        </footer>
      )}
    </section>
  );
}

const Row = ({ career, spec, selected, onPick }) => {
  const building = career.hq.buildings[spec.id];
  const open = buildingAvailable(spec.id, career.year);
  const works = worksOf(career, spec.id);
  const quote = upgradeQuote(career, spec.id);
  const effect = Object.keys(spec.effects)[0];
  if (!open) {
    return (
      <li className="mn-fac-row is-locked"><span className="mn-fac-row__name"><strong>{pick(spec)}</strong><small>{t(`Llega en ${spec.availableFrom}`, `Arrives in ${spec.availableFrom}`)}</small></span></li>
    );
  }
  return (
    <li>
      <button type="button" className={`mn-fac-row${selected ? " is-on" : ""}`} onClick={() => onPick(spec.id)} aria-pressed={selected}>
        <span className="mn-fac-row__name"><strong>{pick(spec)}</strong><small>{HQ_EFFECT_SHORT[effect]()} {formatEffect(effect, hqEffect(career, effect), moneyScale(career.year))}</small></span>
        <Levels level={building.level} next={works?.to} />
        <span className="mn-fac-row__cond" data-tone={toneOf(building.condition)}>{building.level ? `${Math.round(building.condition)}%` : t("Solar", "Plot")}</span>
        <span className="mn-fac-row__next">{works ? <Badge tone="accent" dot>{races(works.roundsLeft)}</Badge> : quote.error === "max" ? t("Al máximo", "Top level") : money(quote.cost)}</span>
        <IconArrowRight size={16} />
      </button>
    </li>
  );
};

export default function Facilities({ params = {} }) {
  const { career, act, version } = useManager();
  ensureHq(career);
  const [selected, setSelected] = useState(HQ_BUILDINGS.some((entry) => entry.id === params.building && buildingAvailable(entry.id, career.year)) ? params.building : null);
  const [message, setMessage] = useState(null);
  const [flat, setFlat] = useState(!canRender3D());
  const team = career.world.teams[career.teamId];
  const run = (fn, done) => {
    const result = act(fn);
    if (!result?.ok) setMessage({ text: (HQ_ERRORS[result?.error] || (() => result?.error))(), bad: true });
    else if (done) setMessage({ text: done });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const state = useMemo(() => Object.fromEntries(HQ_BUILDINGS.map((spec) => [spec.id, { level: career.hq.buildings[spec.id].level, works: worksOf(career, spec.id), available: buildingAvailable(spec.id, career.year) }])), [career, version]);
  const labels = HQ_BUILDINGS.filter((spec) => state[spec.id].available).map((spec) => ({ id: spec.id, name: pick(spec), detail: <Levels level={state[spec.id].level} next={state[spec.id].works?.to} /> }));
  const choose = (id) => {
    setSelected(id);
    setMessage(null);
  };
  const fromTable = (id) => {
    choose(id);
    document.querySelector(".mn-fac__top")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const spec = HQ_BUILDINGS.find((entry) => entry.id === selected);
  const history = (career.hq.log || []).filter((entry) => entry.kind === "upgrade-done").slice(0, 6);

  return (
    <div className="mn-fac">
      <PageHeader title={t("Instalaciones", "Facilities")} meta={t(`Caja ${money(career.finances.balance)}`, `Cash ${money(career.finances.balance)}`)} />
      <div className="mn-fac__top">
        {flat ? <SitePlan state={state} labels={labels} selected={selected} onSelect={choose} /> : (
          <React.Suspense fallback={<div className="mn-fac__stage" aria-busy="true" />}>
            <Campus year={career.year} colour={team.color} colour2={team.color2} name={team.name} ink={inkOn("#e6e8ea")} winter={["offseason", "review"].includes(career.phase)} state={state} selected={selected} onSelect={choose} labels={labels} shift={0.36} />
          </React.Suspense>
        )}
        {canRender3D() && <button type="button" className="mn-btn mn-btn--sm mn-fac__mode" onClick={() => setFlat(!flat)}>{flat ? t("Ver en 3D", "View in 3D") : t("Ver el plano", "View the plan")}</button>}
        <aside className="mn-fac__side" key={selected || "all"}>
          {spec ? <Sheet career={career} spec={spec} run={run} onClose={() => choose(null)} /> : <Overview career={career} run={run} onPick={choose} />}
          {message && <p className={`mn-fac-flash${message.bad ? " is-bad" : ""}`} role="status">{message.text}</p>}
        </aside>
      </div>
      <div className="mn-fac__groups">
        {GROUPS.map((group) => (
          <section key={group.id} aria-label={group.label()}>
            <h3>{group.label()}</h3>
            <ul>{group.list.map((id) => <Row key={id} career={career} spec={HQ_BUILDINGS.find((entry) => entry.id === id)} selected={selected === id} onPick={fromTable} />)}</ul>
          </section>
        ))}
        {history.length > 0 && (
          <section aria-label={t("Obras terminadas", "Finished works")}>
            <h3>{t("Obras terminadas", "Finished works")}</h3>
            <ul className="mn-fac-log">{history.map((entry, n) => <li key={n}><b>{pick(HQ_BUILDINGS.find((item) => item.id === entry.building))}</b> {t(`nivel ${entry.to}`, `level ${entry.to}`)} <small>{entry.year}, R{entry.round + 1}</small></li>)}</ul>
          </section>
        )}
      </div>
    </div>
  );
}
