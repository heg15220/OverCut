import React from "react";
import { decider, titleRows } from "../engine/titleScenario";
import { TeamBadge } from "./atoms";
import { IconArrowDown, IconArrowUp, IconHelmet, IconTrophy, IconTyre } from "./icons";
import HelmetProfile from "./replay/HelmetProfile";
import { t } from "./texts";
import "./styles/titleRace.css";

export const categoryName = key => key === "drivers" ? t("Pilotos", "Drivers") : t("Constructores", "Constructors");
export const sign = n => (n >= 0 ? "+" : "−") + Math.abs(+n.toFixed(3));
export const surname = name => name.trim().split(/\s+/).pop();

export function TitleMark({ category, size = 17 }) {
  const Mark = category === "drivers" ? IconHelmet : IconTyre;
  return <Mark size={size} />;
}

export function Crest({ row, ctx, size = 24 }) {
  const { world, year, round } = ctx.career;
  const team = world.teams[row.teamId] || {};
  const race = world.races[round];
  return <span className="tc-crest" aria-hidden="true">
    {row.driverId
      ? <HelmetProfile id={row.id} driver={{ driverId: row.id, teamId: row.teamId, color: team.color, color2: team.color2,
          brand: team.brand, teamShort: team.short }} year={year} round={round + 1} grandPrixId={race.grandPrixId} calendar={world.races} />
      : <TeamBadge team={team} size={size} />}
  </span>;
}

export function marginText(table, full = false) {
  const tie = decider(table);
  if (!tie) return t(`Ventaja de ${table.margin} pts`, `${table.margin} pts ahead`);
  if (!tie.position) return t("Igualados a puntos y resultados", "Level on points and finishes");
  const tag = tie.position === 1 ? t("Victorias", "Wins") : t(`Resultados en P${tie.position}`, `P${tie.position} finishes`);
  return (full ? t("Empate · ", "Level · ") : "") + tag + " " + tie.first + "–" + tie.second;
}

function Trend({ movement, first }) {
  const Icon = movement > 0 ? IconArrowUp : IconArrowDown;
  if (!movement || first) return <span className="tc-move">–</span>;
  return <span className={movement > 0 ? "tc-move up" : "tc-move down"} aria-label={
    movement > 0 ? t(`Sube ${movement}`, `Up ${movement}`) : t(`Baja ${-movement}`, `Down ${-movement}`)}>
    <Icon size={13} />{Math.abs(movement)}
  </span>;
}

function projectedLine(table) {
  const { leader, winner, focus, changed } = table;
  if (winner) return t(`${winner.name} sería campeón`, `${winner.name} would win`);
  if (changed) return t(`${leader.name} se pone líder`, `${leader.name} takes the lead`);
  if (focus && !focus.alive) return t(`${focus.name} quedaría sin opciones`, `${focus.name} would be out`);
  if (focus && !focus.position) return t("Sin clasificar", "Unclassified");
  if (focus && focus.gap) return t(`${focus.name} a ${focus.gap} pts`, `${focus.name} trails by ${focus.gap} pts`);
  return t(`${leader.name} lidera`, `${leader.name} leads`);
}

export function PointsTable({ table, ctx, official = false, expanded = false }) {
  const entries = expanded ? table.entries.filter(row => row.position <= 3 || row.mine || row.alive) : titleRows(table);
  const title = categoryName(table.category);
  const first = !ctx.base.results.length && !ctx.completedSprint;
  const net = entries.some(row => row.gross !== row.gained);
  const heading = ctx.sprint ? "Sprint" : "GP";
  const winner = table.winner;
  return <div className="tc-score" data-category={table.category}>
    <div role="table" aria-label={title}>
      <div role="row" className="tc-line tc-line--head">
        <span role="columnheader">P</span>
        <span role="columnheader">{title}</span>
        <span role="columnheader">{t("Antes", "Before")}</span>
        <span role="columnheader">{net ? t("Neto", "Net") : heading}</span>
        <span role="columnheader">{t("Total", "Total")}</span>
        <span role="columnheader" aria-label={t("Cambio de posición", "Places changed")}>±</span>
      </div>
      {entries.map(row => {
        const name = row.name;
        const team = ctx.career.world.teams[row.teamId];
        return <div role="row" key={row.id} className="tc-line" data-own={row.mine || undefined} data-lead={row.position === 1 || undefined}
            style={{ "--tc-color": team?.color || "#8da3ba" }}>
          <span role="cell" className="tc-pos">{row.position}</span>
          <span role="cell" className="tc-name" title={name}>
            <Crest row={row} ctx={ctx} size={22} />
            <strong>{name}</strong>
            {row.mine && <i aria-label={t("Tu equipo", "Your team")} />}
          </span>
          <span role="cell" className="tc-before">{row.before}</span>
          <span role="cell" className="tc-change" title={net ? t(`${row.gross} pts antes de descartes`, `${row.gross} pts before discards`) : undefined}>
            {sign(row.gained)}
          </span>
          <span role="cell" className="tc-total">{row.total}</span>
          <span role="cell"><Trend movement={row.movement} first={first} /></span>
        </div>;
      })}
    </div>
    <div className="tc-fact" data-sealed={!!winner}>
      {winner && <IconTrophy size={15} />}
      <b>{official ? (winner ? t(`Campeón · ${winner.name}`, `Champion · ${winner.name}`) :
        t(`Líder · ${table.leader.name}`, `Leader · ${table.leader.name}`)) : projectedLine(table)}</b>
      <span>{marginText(table)}</span>
    </div>
    {net && expanded && <small className="tc-detail">{t("Neto tras descartar los peores resultados.", "Net gain after dropped scores.")}</small>}
  </div>;
}
