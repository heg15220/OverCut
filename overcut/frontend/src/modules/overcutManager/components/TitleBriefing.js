import React, { useId, useMemo, useState } from "react";
import { projectTitles, titleContext } from "../engine/titleRace";
import { changeFinish, scenarioGrid } from "../engine/titleScenario";
import { IconArrowDown, IconArrowUp, IconFlagWave, IconTrophy } from "./icons";
import { categoryName, Crest, marginText, PointsTable, TitleMark } from "./TitleTable";
import { t } from "./texts";
import TitleTargets from "./TitleTargets";
import WorldCup from "./WorldCup";

function Outlook({ ctx, category }) {
  const table = ctx.start[category];
  const { focus, leader } = table;
  const leading = focus.position === 1;
  const candidates = table.own.filter(row => row.alive);
  const names = candidates.length ? candidates : [focus];
  const opponent = leading ? table.entries[1] : leader;
  return <section className="tc-outlook">
    <div className="tc-kicker"><TitleMark category={category} /> {categoryName(category)}
      <span>{table.winner ? t("Título decidido", "Title decided") : names.some(row => row.canSeal) ? t("Opción de título", "Title chance") :
        t(`${table.entries.filter(row => row.alive).length} aspirantes`, `${table.entries.filter(row => row.alive).length} contenders`)}</span>
    </div>
    {names.map(row => <div key={row.id} className="tc-racer">
      <Crest row={row} ctx={ctx} size={29} />
      <strong><em>P{row.position}</em> {row.name}</strong>
      <b>{row.total} <small>pts</small></b>
    </div>)}
    <p>{opponent && <><b>{opponent.name}</b> {opponent.total} pts · </>}
      {!table.margin && (leading || !focus.gap) ? marginText(table) :
        leading ? marginText(table) : t(`A ${focus.gap} pts del líder`, `${focus.gap} pts off the lead`)}</p>
    <div className="tc-limits">
      <span>{ctx.sprint ? t("Máx. sprint", "Sprint max") : t("Máx. GP", "GP max")} <b>+{focus.available}</b></span>
      <span>{t("Máximo final", "Season ceiling")} <b>{focus.limit.max}</b></span>
    </div>
  </section>;
}

function Calculator({ ctx, grid }) {
  const [rows, setRows] = useState(() => scenarioGrid(ctx, grid));
  const [fastest, setFastest] = useState("");
  const tables = useMemo(() => projectTitles(ctx, rows, fastest), [ctx, rows, fastest]);
  const positions = rows.filter(row => row.status === "finished").length;
  const lapRule = !ctx.sprint && ctx.current.era.fastestLap;
  const fastestChoices = rows.filter(row => row.status === "finished" && (!lapRule?.requiresTopTen || row.position <= 10));
  const update = (id, place) => {
    const next = changeFinish(rows, id, Number(place));
    const lap = next.find(row => row.driverId === fastest);
    if (lap && (lap.status !== "finished" || (lapRule?.requiresTopTen && lap.position > 10))) setFastest("");
    setRows(next);
  };
  return <div className="tc-calc">
    <section>
      <header className="tc-kicker"><IconFlagWave size={16} />{t("Orden de llegada", "Finishing order")}
        <button type="button" className="tc-link" onClick={() => { setRows(scenarioGrid(ctx, grid)); setFastest(""); }}>
          {t("Restablecer", "Reset")}
        </button>
      </header>
      <p>{t("Prueba posiciones o abandonos. Esta simulación no cambia la partida.", "Try finishing positions or retirements. This simulation does not affect your save.")}</p>
      {lapRule?.point > 0 && <label className="tc-fl">{t("Vuelta rápida", "Fastest lap")}
        <select value={fastest} onChange={event => setFastest(event.target.value)}>
          <option value="">{t("Sin asignar", "Unassigned")}</option>
          {fastestChoices.map(r => <option key={r.driverId} value={r.driverId}>{r.name}</option>)}
        </select>
      </label>}
      <div className="tc-order">
        {rows.map(row => <label key={row.driverId} data-mine={row.teamId === ctx.career.teamId || undefined}>
          <span style={{ borderColor: ctx.career.world.teams[row.teamId]?.color }}>{row.name}</span>
          <select aria-label={t(`Resultado de ${row.name}`, `${row.name} finish`)}
              value={row.status === "finished" ? row.position : 0} onChange={e => update(row.driverId, e.target.value)}>
            {Array.from({ length: positions + Number(row.status !== "finished") }, (_, i) =>
              <option key={i} value={i + 1}>P{i + 1}</option>)}
            <option value={0}>{t("Abandono", "DNF")}</option>
          </select>
        </label>)}
      </div>
    </section>
    <section className="tc-scenario">
      <header className="tc-kicker"><IconTrophy size={17} />{t("Si termina así", "As it stands")}</header>
      {ctx.titles.map(category => <div key={category}>
        <PointsTable ctx={ctx} table={tables[category]} />
        <TitleTargets ctx={ctx} category={category} rows={rows} fastest={fastest} />
      </div>)}
      <div className="tc-scenario__verdict" aria-live="polite">
        {ctx.titles.map(key => <p key={key}><b>{categoryName(key)}</b>{" · "}
          {tables[key].own.map(row => {
            const result = tables[key].winner?.id === row.id ? t("campeón", "champion") :
              !row.alive ? t("sin opciones", "out of contention") : t("sigue en la lucha", "still in contention");
            return `${row.name} P${row.position} · ${result}`;
          }).join(" / ")}</p>)}
      </div>
    </section>
  </div>;
}

export default function TitleBriefing({ career, grid, sprint = false }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const ctx = useMemo(() => titleContext(career, { sprint }), [career, sprint]);
  if (!ctx) return null;
  const { left, current } = ctx;
  const finalGP = left === 1 && !sprint;
  const chance = ctx.titles.some(key => !ctx.start[key].winner && ctx.start[key].own.some(row => row.canSeal));
  return <section className="wk-c12 tc-block tc-brief" aria-labelledby={id + "name"} data-titles={ctx.titles.length}>
    <div className="tc-brief__head">
      <WorldCup />
      <div>
        <div className="tc-kicker">{career.year} <i /> {sprint ? "Sprint" : "GP"} {career.round + 1}/{career.world.races.length}</div>
        <h2 id={id + "name"}>{finalGP ? t("La gran final", "Grand finale") : t("En juego", "Title race")}{" "}
          <span>{finalGP ? t("del Mundial", "for the title") : t("el Mundial", "is on")}</span>
        </h2>
        <p>{current.factor === 2 && !sprint ? t("Puntuación doble", "Double points") :
          chance ? t("Puedes ser campeón aquí", "You can clinch it here") :
          left === 1 ? t("Último fin de semana", "Final weekend") : t(`Quedan ${left} Grandes Premios`, `${left} Grands Prix left`)}</p>
      </div>
    </div>
    {ctx.titles.map(category => <Outlook key={category} category={category} ctx={ctx} />)}
    <div className="tc-brief__tail">
      <span>{t("Los máximos incluyen los puntos y descartes del reglamento de esta temporada.", "Maximum scores include this season’s bonuses and dropped results.")}</span>
      <button type="button" className="tc-action" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        {expanded ? t("Cerrar simulador", "Close simulator") : t("Simular desenlace", "Simulate the finish")}
        {expanded ? <IconArrowUp size={16} /> : <IconArrowDown size={16} />}
      </button>
    </div>
    <div id={id} hidden={!expanded}>{expanded && <Calculator ctx={ctx} grid={grid} />}</div>
  </section>;
}
