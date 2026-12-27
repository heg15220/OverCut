/** RF-INB-01, RF-FIN-04, RF-DEV-01, RNF-09. Live views read the current
 * career. Archived reports only read the values filed at the flag. */
import React from "react";
import { constructorStandings, entrantsFor } from "../engine/career";
import { objectiveStatus } from "../engine/board";
import { carRankOf } from "../engine/market";
import { seasonBudget } from "../engine/finance";
import { aeroResourcesOf } from "../engine/development";
import { raceRainChance } from "../engine/weather";
import { driversOf } from "../engine/world";
import { useManager } from "./context";
import { TeamBadge } from "./atoms";
import { IconFlag, IconHelmet, IconWallet, IconTrophy, IconChevronRight, IconWrench, IconBriefcase } from "./icons";
import { AREA, PART, OBJECTIVE_STATE, WEATHER, gapText, locale, money, objectiveText, raceName, shortDate, t } from "./texts";

const points = value => `${value} pts`;
const signed = value => (value > 0 ? "+" : "") + value;
const pct = value => Math.round(value * 100) + "%";
const place = row => row.status === "finished" ? "P" + row.position : gapText(row);
const label = (career, id) => career.world.drivers[id]?.name || id;
const ownResult = career => career.weekend?.result || career.season.results[career.season.results.length - 1];

export function liveBriefs(career) {
  const race = career.world.races[career.round];
  const team = career.world.teams[career.teamId];
  const rd = career.rd;
  const count = (rd.designs?.length || 0) + rd.projects.length;
  const drivers = driversOf(career.world, career.teamId);
  return [
    { id: "live-track", kind: "track", title: race ? raceName(race.name) : t("Balance de temporada", "Season review"),
      preview: race ? [shortDate(race.date), t(`${race.laps} vueltas`, `${race.laps} laps`), team.name].join(" · ") : team.name },
    { id: "live-operations", kind: "operations", title: t("Presupuesto y desarrollo", "Budget and development"),
      preview: [money(career.finances.balance), t(`Proyectos en curso · ${count}`, `Active projects · ${count}`)].join(" · ") },
    { id: "live-drivers", kind: "lineup", title: t("Contratos, ojeadores y academia", "Contracts, scouts and academy"),
      preview: drivers.map(d => d.name).join(" · ") },
  ].map(item => ({ ...item, live: true, read: true, year: career.year }));
}

function Metrics({ entries }) {
  return <dl className="mn-ib-metrics">{entries.map(([key, value]) => (
    <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
  ))}</dl>;
}

function Block({ icon: Icon, title, children }) {
  return <section className="mn-ib-block"><h3><Icon size={16} />{title}</h3>{children}</section>;
}

function Line({ name, detail, value, tone = "" }) {
  return <div className="mn-ib-line"><div><strong>{name}</strong>{detail && <small>{detail}</small>}</div>
    <b className={tone}>{value}</b></div>;
}

export function Links({ links }) {
  const { go } = useManager();
  return <footer className="mn-ib-links">{links.map(([id, title]) =>
    <button className="mn-btn mn-btn--ghost mn-btn--sm" key={id} type="button" onClick={() => go(id)}>
      {title}<IconChevronRight size={14} />
    </button>)}</footer>;
}

export function Objectives({ career }) {
  return <Block icon={IconBriefcase} title={t("Objetivos de la directiva", "Board objectives")}>
    {objectiveStatus(career).map(o => {
      let detail = null;
      if (o.type === "budget") detail = money(o.current);
      else if (o.type === "constructors" && o.state !== "pending") detail = t("Posición actual", "Current position") + " · P" + o.current;
      else if (typeof o.current === "number" && o.type !== "constructors") detail = `${o.current} / ${o.target}`;
      return <Line key={o.id} name={objectiveText(career, o)} detail={detail} value={OBJECTIVE_STATE[o.state]?.()}
        tone={["off-track", "failed"].includes(o.state) ? "is-bad" : ["done","on-track"].includes(o.state) ? "is-good" : ""} />;
    })}
  </Block>;
}

function CarResults({ rows }) {
  return rows.map(row => {
    const gain = row.grid > 0 && row.status === "finished" ? row.grid - row.position : null;
    const detail = [
      row.grid > 0 && t(`Salida P${row.grid}`, `Grid P${row.grid}`),
      gain !== null && t(`Cambio ${signed(gain)}`, `Change ${signed(gain)}`),
      Number.isFinite(row.stops) && t(`Paradas · ${row.stops}`, `Stops · ${row.stops}`),
      row.penalty > 0 && t(`Sanción +${row.penalty} s`, `Penalty +${row.penalty} s`),
      row.sprintPoints > 0 && `Sprint · ${points(row.sprintPoints)}`,
    ].filter(Boolean).join("  ·  ");
    return <Line key={row.driverId} name={row.name} detail={detail} value={place(row) + " · " + points(row.points)}
      tone={row.status !== "finished" ? "is-bad" : row.points > 0 ? "is-good" : ""} />;
  });
}

export function RaceReport({ report: r }) {
  const delta = r.change.toLocaleString(locale, { signDisplay: "exceptZero", maximumFractionDigits: 1 });
  return <>
    <Metrics entries={[
      [t("Constructores", "Constructors"), r.excluded ? t("Excluido","Excluded") : "P" + r.position],
      [t("Mundial", "Championship"), points(r.total)],
      [t("Directiva", "Board"), `${Math.round(r.confidence)}% (${delta} pp)`],
    ]} />
    <Block icon={IconFlag} title={t("Clasificación del equipo", "Team classification")}>
      <CarResults rows={r.rows} />
      {r.chase && <p>{r.chase.gap === 0
        ? t(`Empate a puntos con ${r.chase.team}. El desempate les da la posición.`, `Level with ${r.chase.team}. They lead on countback.`)
        : t(`${r.chase.team} ocupa la posición anterior con ${r.chase.gap} puntos de ventaja.`, `${r.chase.team} are one place ahead by ${r.chase.gap} points.`)}</p>}
    </Block>
    <Block icon={IconTrophy} title={t("Datos de carrera", "Race facts")}>
      <Line name={WEATHER[r.weather]?.() || t("Carrera","Race")} detail={t(`${r.laps} vueltas`, `${r.laps} laps`)} value={`Safety car × ${r.safetyCars}`} />
      {r.pole && <Line name="Pole" value={r.pole} />}
      {r.fastest && <Line name={t("Vuelta rápida", "Fastest lap")} value={r.fastest} />}
    </Block>
    <Block icon={IconWallet} title={t("Liquidación del GP", "GP settlement")}>
      <Line name={t("Ingresos", "Income")} value={money(r.income)} />
      <Line name={t("Gastos", "Expenses")} value={money(r.costs)} />
      <Line name={t("Neto del GP", "GP net")} value={money(r.income - r.costs)} tone={r.income < r.costs ? "is-bad" : "is-good"} />
      <Line name={t("Caja al cierre", "Closing balance")} value={money(r.balance)} />
    </Block>
    <Links links={[["championship", t("Mundial", "Standings")], ["budget", t("Presupuesto", "Budget")]]} />
  </>;
}

function TrackBrief({ career }) {
  const race = career.world.races[career.round];
  const last = ownResult(career);
  const weekend = career.weekend;
  const team = career.world.teams[career.teamId];
  const own = constructorStandings(career).find(row => row.teamId === team.id);
  const rank = carRankOf(career, team.id);
  const target = career.board.objectives.find(o => o.type === "constructors")?.target;
  const entrants = race && !career.ended ? entrantsFor(career).filter(row => row.isUser) : [];
  return <>
    <div className="mn-ib-hero"><TeamBadge team={team} size={46} /><div>
      <strong>{team.name} · {career.year}</strong>
      <span>{race ? [shortDate(race.date), t(`Ronda ${career.round + 1} de ${career.world.races.length}`, `Round ${career.round + 1} of ${career.world.races.length}`)].join(" · ") : t("Temporada cerrada","Season complete")}</span>
    </div></div>
    <Metrics entries={[
      [t("Ritmo del coche", "Car pace"), `P${rank} / ${Object.keys(career.world.teams).length}`],
      [t("Constructores", "Constructors"), own?.excluded ? t("Excluido","Excluded") : last && own ? `P${own.position} · ${points(own.total)}` : t("Sin disputar","Not started")],
      [t("Confianza", "Confidence"), Math.round(career.board.confidence) + "%"],
    ]} />
    {target && !own?.excluded && <p className="mn-ib-note">{!last
      ? t(`El coche es P${rank} por ritmo. La directiva pide terminar entre los ${target} primeros en constructores.`, `The car ranks P${rank} on pace. The board wants a top-${target} constructors’ finish.`)
      : own?.position > target
        ? t(`Nos separan ${own.position - target} posiciones del objetivo de la directiva (P${target}).`, `We are ${own.position - target} places short of the board's P${target} target.`)
        : t(`Estamos dentro del objetivo de la directiva (P${target} o mejor).`, `We are meeting the board's target of P${target} or better.`)}</p>}
    {last && <Block icon={IconTrophy} title={raceName(last.name)}>
      <Line name={t("Ganador", "Winner")} value={last.rows.find(r => r.position === 1 && r.status === "finished")?.name || "—"} />
      <CarResults rows={last.rows.filter(r => r.teamId === team.id)} />
    </Block>}
    {race && !weekend?.result && <>
      <Block icon={IconFlag} title={t("Ficha del circuito","Circuit brief")}>
        <Line name={t(`${race.laps} vueltas`, `${race.laps} laps`)}
          detail={t("Riesgo de lluvia según el clima del circuito","Rain risk from circuit climate")} value={pct(raceRainChance(race))} />
        {race.profile && <div className="mn-ib-bars">{[["power",t("Motor","Power")],["aero",t("Carga","Downforce")],["overtaking",t("Adelantar","Overtaking")]].map(([key,title]) =>
          <span key={key}>{title}<meter min="0" max="1" value={race.profile[key]} />{pct(race.profile[key])}</span>)}</div>}
      </Block>
      <Block icon={IconHelmet} title={t("Pilotos inscritos", "Entered drivers")}>
        {entrants.map(row => {
          const index = weekend?.qualifying?.order?.indexOf(row.id) ?? -1;
          const score = weekend?.feedback?.[row.id]?.score;
          const driver = career.world.drivers[row.id];
          return <Line key={row.id} name={row.driverName}
            detail={[Number.isFinite(score) && t(`Ajuste ${score}%`, `Setup ${score}%`), index >= 0 && t(`Clasificación P${index + 1}`, `Qualifying P${index + 1}`)].filter(Boolean).join(" · ")}
            value={driver?.morale != null ? t(`Moral ${Math.round(driver.morale)}%`, `Morale ${Math.round(driver.morale)}%`) : "—"} />;
        })}
        {!entrants.length && <p>{t("Sin inscripciones para esta ronda.", "No entries for this round.")}</p>}
      </Block>
    </>}
    <Objectives career={career} />
    <Links links={[["agenda",t("Agenda","Agenda")],["championship",t("Mundial","Standings")]]} />
  </>;
}

function Operations({ career }) {
  const { finances, rd } = career;
  const plan = seasonBudget(career);
  const aero = aeroResourcesOf(career);
  const jobs = [...rd.projects, ...(rd.designs || [])].sort((a,b) => a.roundsLeft - b.roundsLeft);
  const offers = finances.sponsorOffers || [];
  return <>
    <Metrics entries={[
      [t("Caja", "Cash"), money(finances.balance)],
      [t("Margen de I+D", "R&D room"), money(plan.developmentRoom)],
      [t("Reserva prevista", "Planned reserve"), money(plan.reserve)],
    ]} />
    <Block icon={IconWallet} title={t("Previsión hasta final de año","Forecast to year end")}>
      <Line name={t("Ingresos pendientes","Projected income")} value={money(plan.projectedIncome)} />
      <Line name={t("Gastos previstos","Projected costs")} value={money(plan.projectedCosts)} />
      {plan.cap.active && <Line name={t("Margen bajo el techo de gasto","Cost cap headroom")} value={money(plan.cap.left)} />}
      {offers.length > 0 && <p>{t("Ofertas de patrocinio sin firmar","Unsigned sponsorship offers")}</p>}
      {offers.map(o => <Line key={o.id} name={o.name} detail={t(`Duración · ${o.years} temporadas`, `Term · ${o.years} seasons`)} value={money(o.perRace) + " / GP"} />)}
    </Block>
    <Block icon={IconWrench} title={t("Fábrica e I+D","Factory and R&D")}>
      {aero.active && <Line name={t("Recursos disponibles","Remaining allowance")}
        detail={t("Túnel de viento · CFD","Wind tunnel · CFD")} value={`${aero.left.windTunnelRuns} · ${aero.left.cfdItems}`} />}
      {jobs.map(j => <Line key={j.id} name={j.part ? PART[j.part]() : AREA[j.area]()} detail={j.target === "next" ? t("Próxima temporada","Next season") : t("Coche actual","Current car")}
        value={t(`Faltan ${j.roundsLeft} GP`, `${j.roundsLeft} GPs left`)} />)}
      {!jobs.length && <p>{t("No hay proyectos de diseño en curso.","No design projects are underway.")}</p>}
    </Block>
    <Links links={[["car",t("Coche","Car")],["budget",t("Presupuesto","Budget")]]} />
  </>;
}

function Lineup({ career }) {
  const drivers = driversOf(career.world, career.teamId);
  const academy = career.paddock?.academy;
  const members = Object.keys(academy?.members || {});
  return <>
    <Block icon={IconHelmet} title={t("Pilotos del equipo","Team drivers")}>
      {drivers.map(d => {
        const until = d.contract?.until;
        const leaving = career.market.leaving.includes(d.id);
        const expires = until === career.year && !career.market.signed[d.id];
        const contract = leaving ? t("Salida prevista","Leaving") : career.market.signed[d.id] ? t("Renovado","Renewed")
          : expires ? t("Vence este año","Expires this year") : until ? t(`Hasta ${until}`, `Through ${until}`) : "—";
        return <Line key={d.id} name={d.name} value={contract} tone={leaving || expires ? "is-bad" : ""}
          detail={d.contract?.salary != null ? money(d.contract.salary) + t(" al año"," a year") : null} />;
      })}
    </Block>
    {academy && <Block icon={IconBriefcase} title={t("Seguimiento y academia","Scouting and academy")}>
      <Line name={t("Ojeadores disponibles","Available scouts")} value={`${academy.scouts.filter(s => !s.assignment).length} / ${academy.scouts.length}`} />
      {Object.entries(academy.reports).map(([id,r]) =>
        <Line key={id} name={label(career,id)} detail={t(`Visitas · ${r.visits}`, `Visits · ${r.visits}`)}
          value={r.complete ? t("Informe listo","Report ready") : t("En seguimiento","Scouting")} />)}
      <Line name={t("Academia","Academy")} detail={members.map(id => label(career,id)).join(" · ")} value={members.length} />
    </Block>}
    <Links links={[["drivers",t("Pilotos","Drivers")],["market",t("Mercado","Market")],["paddock",t("Rumores","Rumours")]]} />
  </>;
}

export function LiveBrief({ career, kind }) {
  if (kind === "track") return <TrackBrief career={career} />;
  return kind === "operations" ? <Operations career={career} /> : <Lineup career={career} />;
}
