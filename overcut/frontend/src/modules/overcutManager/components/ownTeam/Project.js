/** The decisions that change the career (RF-CAR-06): ids, limits and effects come from engine/ownTeam. */
import React, { useMemo } from "react";
import { AMBITION_PICKS, BUDGET_ITEMS, BUDGET_TOTAL, FOUNDERS, OWN_TEAM_BALANCE, PHILOSOPHIES, ambitionsFor, budgetOf, budgetSpent, buildCustomTeam, ownTeamPreview } from "../../engine/ownTeam";
import { AREAS, fieldBestOf } from "../../engine/car";
import { BACKERS } from "../../engine/identity";
import { moneyScale } from "../../engine/economy";
import { Bar, Flag, TeamBadge } from "../atoms";
import { AREA, BACKER, TIER, money } from "../texts";
import { IconAlert, IconArrowRight, IconBriefcase, IconCheck, IconEngineSmoke, IconGauge, IconHelmet, IconStar, IconTrophy, IconWallet } from "../icons";
import { Decisions } from "./Sections";
import { radioKeys } from "./Controls";
import { shortOf, warningsOf } from "./design";
import { countryName } from "./countries";
import { AMBITION, BUDGET, FOUNDER, ISSUE, PHILOSOPHY, STAFF_ROLE, WARNING, ambitionDeadline, fansText, founderEffectText, t } from "./texts";

const Cards = ({ label, options, value, onChange, children, columns = 2 }) => (
  <div className="mt-cards" role="radiogroup" aria-label={label} onKeyDown={radioKeys} style={{ "--mt-cols": columns }}>
    {options.map((id, index) => (
      <button type="button" key={id} role="radio" aria-checked={value === id} tabIndex={value === id || (!options.includes(value) && !index) ? 0 : -1} className={value === id ? "is-active" : ""} onClick={() => onChange(id)}>
        {children(id)}
      </button>
    ))}
  </div>
);

export function ProjectSection({ custom, set, year, world, engines, engineId }) {
  const budget = budgetOf(custom.budget);
  const left = BUDGET_TOTAL - budgetSpent(budget);
  const team = useMemo(() => buildCustomTeam({ world, custom, year }), [world, custom, year]);
  const ambitions = useMemo(() => ambitionsFor({ world, year, team }), [world, year, team]);
  const chosen = custom.ambitions || [];
  const engine = engines.find((entry) => entry.id === engineId);
  const { max } = OWN_TEAM_BALANCE.budget;
  const spend = (key, value) => set({ budget: { ...budget, [key]: value } });
  const toggle = (id) => set({ ambitions: chosen.includes(id) ? chosen.filter((entry) => entry !== id) : [...chosen, id].slice(0, AMBITION_PICKS) });
  return (
    <Decisions items={[
      { id: "backer", icon: IconBriefcase, name: t("Quién paga", "Who pays"), value: BACKER[custom.backer].name(), body: (
        <Cards label={t("Quién paga", "Who pays")} columns={1} options={Object.keys(BACKERS)} value={custom.backer} onChange={(backer) => set({ backer })}>
          {(id) => <><strong>{BACKER[id].name()}</strong><span>{BACKER[id].copy()}</span></>}
        </Cards>
      ) },
      { id: "engine", icon: IconEngineSmoke, name: t("Motor", "Engine"), value: engine?.name, body: (
        <>
          <Cards label={t("Motor", "Engine")} options={engines.map((entry) => entry.id)} value={engineId} onChange={(id) => set({ engineId: id })}>
            {(id) => {
              const entry = engines.find((item) => item.id === id);
              return <><strong><Flag code={entry.country} width={18} />{entry.name}</strong><span className="mt-tier"><i className={`is-${entry.tier}`} aria-hidden="true" />{TIER[entry.tier]()}</span><em>{money(entry.price * moneyScale(year))}/{t("año", "yr")}</em></>;
            }}
          </Cards>
          <p className="mt-note">{t("El nivel de cada motor es una aproximación al historial, no una medición.", "Each engine's level is an approximation from the record books, not a measurement.")}</p>
        </>
      ) },
      { id: "philosophy", icon: IconGauge, name: t("Tipo de coche", "Type of car"), value: PHILOSOPHY[custom.philosophy || "balanced"].name(), body: (
        <Cards label={t("Tipo de coche", "Type of car")} options={PHILOSOPHIES} value={custom.philosophy || "balanced"} onChange={(philosophy) => set({ philosophy })}>
          {(id) => <><strong>{PHILOSOPHY[id].name()}</strong><span>{PHILOSOPHY[id].copy()}</span></>}
        </Cards>
      ) },
      { id: "budget", icon: IconWallet, name: t("Presupuesto", "Budget"), value: left ? t(`${left} por repartir`, `${left} to spend`) : t("Repartido", "All spent"), body: (
        <>
          <p className="mt-budget__left" aria-live="polite"><b>{left}</b>{t(left === 1 ? "punto por repartir" : "puntos por repartir", left === 1 ? "point to spend" : "points to spend")}</p>
          {left === 0 && <p className="mt-note">{t("Quita un punto de un apartado para ponerlo en otro.", "Take a point off one area to put it in another.")}</p>}
          <ul className="mt-budget">
            {BUDGET_ITEMS.map((key) => (
              <li key={key}>
                <span><strong>{BUDGET[key].name()}</strong><small>{BUDGET[key].copy()}</small></span>
                <button type="button" className="mt-icon" disabled={budget[key] <= 0} onClick={() => spend(key, budget[key] - 1)} aria-label={`${t("Quitar un punto", "Take a point off")}: ${BUDGET[key].name()}`}>−</button>
                <span className="mt-pips" role="img" aria-label={`${budget[key]} / ${max}`}>{Array.from({ length: max }, (_, index) => <i key={index} className={index < budget[key] ? "is-on" : ""} />)}</span>
                <button type="button" className="mt-icon" disabled={left <= 0 || budget[key] >= max} onClick={() => spend(key, budget[key] + 1)} aria-label={`${t("Añadir un punto", "Add a point")}: ${BUDGET[key].name()}`}>+</button>
              </li>
            ))}
          </ul>
        </>
      ) },
      { id: "founder", icon: IconHelmet, name: t("Tu pasado", "Your background"), value: FOUNDER[custom.founder]?.() || t("Sin definir", "Not set"), body: (
        <>
          <p className="mt-note">{t("Cada perfil da una ventaja y tiene un coste.", "Each background brings one advantage and one cost.")}</p>
          <Cards label={t("Tu pasado", "Your background")} options={FOUNDERS} value={custom.founder} onChange={(founder) => set({ founder: custom.founder === founder ? null : founder })}>
            {(id) => <><strong>{FOUNDER[id]()}</strong><span className="is-plus">{founderEffectText(OWN_TEAM_BALANCE.founders[id].advantage)}</span><span className="is-minus">{founderEffectText(OWN_TEAM_BALANCE.founders[id].cost)}</span></>}
          </Cards>
        </>
      ) },
      { id: "ambitions", icon: IconTrophy, name: t("Ambiciones", "Ambitions"), value: `${chosen.length} / ${AMBITION_PICKS}`, body: (
        <>
          <p className="mt-note">{t(`Elige hasta ${AMBITION_PICKS}. Cumplirlas da dinero, afición y confianza. Fallarlas resta confianza.`, `Choose up to ${AMBITION_PICKS}. Reaching them brings money, fans and trust. Missing them costs trust.`)}</p>
          <div className="mt-cards" role="group" aria-label={t("Ambiciones", "Ambitions")} style={{ "--mt-cols": 1 }}>
            {ambitions.map((entry) => {
              const on = chosen.includes(entry.id);
              return (
                <button type="button" key={entry.id} className={`mt-goal${on ? " is-active" : ""}`} aria-pressed={on} disabled={!entry.available || (!on && chosen.length >= AMBITION_PICKS)} onClick={() => toggle(entry.id)}>
                  <strong>{AMBITION[entry.id].name()}</strong>
                  <span>{entry.available ? `${AMBITION[entry.id].goal(entry)} ${ambitionDeadline(entry)}.` : t(`Este año no se corre en ${countryName(custom.country)}.`, `There is no race in ${countryName(custom.country)} this year.`)}</span>
                  {on && <i aria-hidden="true"><IconCheck size={12} /></i>}
                </button>
              );
            })}
          </div>
        </>
      ) },
    ]} />
  );
}

/** Two amounts on the same scale, so what comes in can be compared with what goes out. */
const Flow = ({ income, costs }) => {
  const top = Math.max(income, costs, 1);
  return (
    <dl className="mt-flow">
      {[[t("Ingresos previstos", "Expected income"), income, "in"], [t("Gastos fijos", "Fixed costs"), costs, "out"]].map(([label, value, tone]) => (
        <div key={tone} className={`is-${tone}`}><dt>{label}</dt><dd>{money(value)}</dd><i style={{ transform: `scaleX(${Math.max(0, value) / top})` }} /></div>
      ))}
    </dl>
  );
};

export function SummarySection({ custom, set, setBrand, year, world, engineId, team, go }) {
  const full = useMemo(() => ({ ...custom, short: shortOf(custom), engineId }), [custom, engineId]);
  const preview = useMemo(() => ownTeamPreview({ world, year, custom: full }), [world, year, full]);
  const best = useMemo(() => fieldBestOf(Object.values(world.teams)), [world]);
  const issues = preview.issues.filter((issue) => ISSUE[issue.id]?.section !== "drivers");
  const colours = warningsOf(custom.brand);
  return (
    <>
      <header className="mt-sum__head">
        <TeamBadge team={team} size={64} />
        <div><strong>{team.name}</strong><span><Flag code={custom.country} width={18} />{countryName(custom.country)}{custom.brand.motto && ` · ${custom.brand.motto}`}</span></div>
      </header>
      {(issues.length > 0 || colours.length > 0) && (
        <ul className="mt-issues">
          {issues.map((issue) => (
            <li key={issue.id} className={`is-${issue.level}`}><IconAlert size={16} /><span>{ISSUE[issue.id]?.text() || issue.id}</span>
              <button type="button" className="mn-btn mn-btn--sm" onClick={() => go(ISSUE[issue.id]?.section || "identity")}>{t("Ir", "Go")}<IconArrowRight size={14} /></button></li>
          ))}
          {colours.map((warning) => <ColourWarning key={warning.id} warning={warning} setBrand={setBrand} go={go} />)}
        </ul>
      )}
      <div className="mt-sum__pace">
        <p><b>P{preview.position}</b><span>{t(`coche de ${preview.teams} al empezar`, `car of ${preview.teams} at the start`)}</span></p>
        <div>{AREAS.map((area) => <Bar key={area} label={AREA[area]()} caption={Math.round(preview.areas[area])} value={preview.areas[area]} marker={best[area]} min={30} />)}</div>
        <small className="mt-note">{t("La marca es el mejor coche de la parrilla en cada apartado.", "The tick is the best car on the grid in each area.")}</small>
      </div>
      <div className="mt-sum__money">
        <p><IconWallet size={18} /><span>{t("Dinero para empezar", "Money to start with")}</span><b className={preview.cash.balance < 0 ? "is-bad" : ""}>{money(preview.cash.balance)}</b></p>
        <Flow income={preview.income.total + preview.income.merchandising} costs={preview.costs.total} />
      </div>
      <dl className="mt-sum__facts">
        <div><dt>{t("Motor", "Engine")}</dt><dd>{preview.team.engine.name}</dd></div>
        <div><dt>{t("Inversor", "Backer")}</dt><dd>{BACKER[preview.team.backer].name()}</dd></div>
        <div><dt><IconStar size={14} />{t("Afición", "Fans")}</dt><dd>{fansText(preview.fans)}</dd></div>
      </dl>
      <section className="mt-group">
        <header><h4>{t("Nivel de cada departamento, de 0 a 100", "Skill of each department, 0 to 100")}</h4></header>
        <dl className="mt-sum__facts">{Object.entries(preview.staff).map(([role, value]) => <div key={role}><dt>{STAFF_ROLE[role]()}</dt><dd>{value}</dd></div>)}</dl>
      </section>
    </>
  );
}

export const ColourWarning = ({ warning, setBrand, go }) => (
  <li className="is-warning"><IconAlert size={16} /><span>{WARNING[warning.id]()}</span>
    {warning.fix ? <button type="button" className="mn-btn mn-btn--sm" onClick={() => setBrand(warning.fix)}>{t("Arreglar", "Fix it")}</button>
      : go && <button type="button" className="mn-btn mn-btn--sm" onClick={() => go(warning.section)}>{t("Ir", "Go")}<IconArrowRight size={14} /></button>}</li>
);
