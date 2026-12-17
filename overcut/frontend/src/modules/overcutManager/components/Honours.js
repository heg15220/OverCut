// RF-CAR-03, RF-WKD-07, RNF-08/09. Use the final classifications after era rules and exclusions.
import React, { useState } from "react";
import { Layer, layerStyle, TeamBadge, useLayerHost } from "./atoms";
import { IconArrowRight, IconFlagWave, IconHelmet, IconStar, IconTrophy, IconTyre } from "./icons";
import { raceName, t } from "./texts";

export function titleOf(teamId, driver, constructorRow) {
  const individual = !!teamId && driver?.teamId === teamId;
  const collective = !!teamId && constructorRow?.teamId === teamId;
  if (individual && collective) return "double";
  return individual ? "drivers" : collective ? "constructors" : null;
}

function TrophyLine({ driver, team, row }) {
  const Icon = driver ? IconHelmet : IconTyre;
  return <section className="oc-award">
    <strong><Icon size={24} />{driver ? t("Pilotos", "Drivers") : t("Constructores", "Constructors")}</strong>
    <h3>{driver ? row.name : team.name}</h3>
    <div><span>{row.total} {t("puntos", "points")}</span><span>{row.wins || 0} {t("victorias", "wins")}</span>
      <span>{row.podiums || 0} {t("podios", "podiums")}</span></div>
  </section>;
}

export function Honours({ career, driver, constructorRow, children }) {
  const [viewed, setViewed] = useState(false);
  const team = career.world.teams[career.teamId];
  const kind = titleOf(career.teamId, driver, constructorRow);
  const [anchor, host] = useLayerHost(Boolean(kind && !viewed));
  if (!kind || viewed) return children;
  const title = {
    drivers: t("Campeón de pilotos", "Drivers’ champion"),
    constructors: t("Campeones de constructores", "Constructors’ champions"),
    double: t("Doble corona", "Double champions"),
  }[kind];
  return <>
    <span ref={anchor} hidden />
    <Layer host={host}>
      <div className="oc-honours" data-title={kind} style={layerStyle} role="dialog" aria-modal="true" aria-labelledby="oc-title"
        onKeyDown={event => {
          if (event.key === "Escape") setViewed(true);
          if (event.key === "Tab") event.preventDefault();
        }}>
        <div className="oc-honours__body">
          <div className="oc-eyebrow"><IconTrophy size={22} />{career.customSeason?.name || t("Campeonato mundial", "World championship")} <i /> {career.year}</div>
          <h2 id="oc-title">{title}</h2>
          <div className="oc-honours__team"><TeamBadge team={team} size={40} />
            <strong>{team.name}</strong><IconStar size={18} /> {career.managerName}
          </div>
          {kind !== "constructors" && <TrophyLine driver team={team} row={driver} />}
          {kind !== "drivers" && <TrophyLine team={team} row={constructorRow} />}
          <button autoFocus type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={() => setViewed(true)}>
            {t("Ver resumen de temporada", "View season review")} <IconArrowRight size={20} />
          </button>
        </div>
      </div>
    </Layer>
  </>;
}

export function RacePoster({ summary, teams, name }) {
  const winner = summary.rows.find(r => r.position === 1 && r.status === "finished");
  return <div className="oc-finish">
    <div className="oc-eyebrow"><IconFlagWave size={23} /> {raceName(name || summary.name || "")}</div>
    {winner ? <>
      <span><IconTrophy size={17} /> {t("Ganador", "Winner")}</span>
      <h2>{winner.name}</h2>
      <div className="oc-finish__team"><TeamBadge team={teams[winner.teamId]} size={28} /> {teams[winner.teamId]?.name}</div>
    </> : <h2>{t("Bandera a cuadros", "Chequered flag")}</h2>}
  </div>;
}
