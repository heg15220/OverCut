import React, { lazy, Suspense, useMemo, useState } from "react";
import { titleResult } from "../engine/titleRace";
import { soberRace } from "../engine/celebration";
import { canRender3D } from "../three/support";
import { IconFlagWave, IconStar, IconTrophy } from "./icons";
import { raceName, t } from "./texts";
import { categoryName, Crest, PointsTable, TitleMark } from "./TitleTable";
import WorldCup from "./WorldCup";
import "./styles/titleResult.css";

const TitleFilm = lazy(() => import(/* webpackChunkName: "manager-title-film" */ "../three/celebration/TitleFilm"));

class FilmBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function ChampionMark({ result }) {
  const { ctx, kind, tables } = result;
  const champion = kind === "constructors" ? tables.constructors.winner : tables.drivers.winner;
  return <div className="tc-banner" aria-hidden="true">
    <div><IconStar filled size={23} />{kind === "double" && <IconStar filled size={23} />}</div>
    <Crest row={champion} ctx={ctx} size={80} />
    <strong>{champion.name}</strong>
    <b>{ctx.career.year}</b>
  </div>;
}

function Laurel({ year, double }) {
  return <span className="tc-laurel">
    <svg viewBox="0 0 202 48" width="202" height="48" aria-hidden="true">
      {[-1, 1].map(side => <g key={side} transform={`translate(101 5) scale(${side} 1)`} fill="currentColor">
        {Array.from({ length: 5 }, (_, i) =>
          <path key={i} transform={`translate(${42 + i * 10} ${27 - i * i}) rotate(${20 - 11 * i})`}
              d="M0 4Q2 -6 15 -7Q9 3 0 4Z" />)}
      </g>)}
    </svg>
    <b>{year}</b>
    <span><IconStar filled size={15} />{double && <IconStar filled size={15} />}</span>
  </span>;
}

function Award({ result, heading }) {
  const { ctx, kind, won, tables } = result;
  const { career } = ctx;
  const [unavailable, setUnavailable] = useState(false);
  const race = career.world.races[career.round];
  const sober = soberRace(race, career.year);
  const film = !sober && !unavailable && canRender3D();
  const fallback = <ChampionMark result={result} />;
  return <div className="tc-win" data-kind={kind} data-sober={sober || undefined}>
    <div className="tc-plaque">
      <WorldCup />
      <div>
        <Laurel year={career.year} double={kind === "double"} />
        <h2>{heading}</h2>
        {won.map(category => {
          const winner = tables[category].winner;
          return <div className="tc-winner" key={category}>
            <Crest ctx={ctx} row={winner} size={30} />
            <div><strong>{winner.name}</strong>
              <small>{categoryName(category)} · {winner.total} pts · {winner.wins} {winner.wins === 1 ? t("victoria", "win") : t("victorias", "wins")}</small>
            </div>
          </div>;
        })}
        <p><IconFlagWave size={16} /> {raceName(race.name)} {ctx.sprint && "· Sprint"}</p>
      </div>
    </div>
    <div className="tc-show">
      {film ? <FilmBoundary fallback={fallback}><Suspense fallback={fallback}>
        <TitleFilm result={result} onFail={setUnavailable} />
      </Suspense></FilmBoundary> : fallback}
    </div>
  </div>;
}

function Status({ result, category }) {
  const { ctx, tables } = result;
  const table = tables[category];
  const { winner, focus } = table;
  const remaining = ctx.left - (ctx.sprint ? 0 : 1);
  const mine = table.own.filter(row => ctx.start[category].own.some(r => r.id === row.id && r.alive));
  return <section>
    <header className="tc-kicker"><TitleMark category={category} /> {categoryName(category)}
      <span>{winner ? t("Título decidido", "Title decided") : remaining === 1 ? t("Queda 1 GP", "1 GP left") :
        t(`Quedan ${remaining} GP`, `${remaining} GPs left`)}</span>
    </header>
    <PointsTable table={table} ctx={ctx} official />
    {mine.map(row => {
      const chance = row.limit.max - row.total;
      const eliminated = !row.alive && !winner;
      const label = winner ? (winner.id === row.id ? t("Título asegurado", "Title secured") :
        t(`A ${row.gap} pts del campeón`, `${row.gap} pts behind champion`)) :
        eliminated ? t("Sin opciones de título", "Out of contention") :
        t(`Puede sumar ${chance} pts más`, `${chance} more pts available`);
      return <p className="tc-aftermath" key={row.id}><b>P{row.position} {row.name}</b>
        <span>{label}</span>
      </p>;
    })}
    {!focus && <p className="tc-aftermath">{t("Sin clasificación", "Unclassified")}</p>}
  </section>;
}

export default function TitleResult({ career, sprint = false }) {
  const result = useMemo(() => titleResult(career, { sprint }), [career, sprint]);
  if (!result) return null;
  const { kind, ctx, tables } = result;
  const heading = {
    double: t("Doble corona", "Double crown"),
    drivers: t("Campeón del mundo", "World champion"),
    constructors: t("Campeones del mundo", "World champions"),
  }[kind];
  const alive = ctx.titles.some(key => tables[key].contested);
  return <section className="wk-c12 tc-block tc-results" data-title-result={kind || (alive ? "open" : "decided")}
      aria-label={t("Resultado del Mundial", "Championship result")}>
    {kind && <Award result={result} heading={heading} />}
    <div className="tc-endhead">
      <IconTrophy size={20} />
      <strong>{kind ? t("Así se decidió", "How it was won") :
        alive ? t("La lucha por el Mundial", "The title race") : t("Desenlace del Mundial", "Title outcome")}</strong>
      <span>{t("Resultado oficial", "Official result")} · {sprint ? "Sprint" : "GP"} {career.round + 1}/{career.world.races.length}</span>
    </div>
    <div className="tc-ledgers">
      {ctx.titles.map(category => <Status key={category} category={category} result={result} />)}
    </div>
  </section>;
}
