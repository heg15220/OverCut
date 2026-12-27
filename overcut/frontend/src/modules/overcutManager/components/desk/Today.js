/**
 * Today (GESTION-VIVA §9.2; RF-INB-01, RF-CAR-03): what needs the player now, first with a face, then the race that comes, the
 * car and what is being said. Nothing here is a copy of another section. In the winter the race gives its place to the year ahead.
 */

import React, { useMemo, useRef, useState } from "react";
import { PHASES, currentRace, nextAction } from "../../engine/career";
import { castable } from "../../engine/gestion/relations";
import { mattersOf } from "../../engine/gestion/matters";
import { isPendingDecision } from "../../engine/inbox";
import { defaultRegulationsFor } from "../../engine/rules";
import { carRankOf, seatsFor } from "../../engine/market";
import { currentInterval, daysBetween, pendingDecision } from "../../engine/interval";
import { designOpen, ownTeamOf } from "../../engine/ownTeam";
import { circuitFor } from "../../engine/venue";
import { raceRainChance } from "../../engine/weather";
import { pathOf, poseAt } from "../../engine/trackGeometry";
import { Flag, Livery, PageHeader, StatTile, TeamBadge, seatedDrivers } from "../atoms";
import { JobContract } from "../Contract";
import { useManager } from "../context";
import { IconChevronRight, IconFastForward, IconTyre } from "../icons";
import { useFlip } from "../motion";
import { gapText, inboxTitle, newsText, ordinal, raceName, shortDate, t } from "../texts";
import { LeadMatter, MatterRow, PersonButton } from "./parts";

/** Rows under the first matter before "see all" (GESTION-VIVA §9.2). */
const ROWS = 4;
/** Headlines: three beside a busy desk, five when nothing is waiting and there is room to read. */
const NEWS = { busy: 3, calm: 5 };

export default function Today() {
  const { career, go } = useManager();
  const matters = mattersOf(career);
  const race = currentRace(career);
  const winter = career.phase === PHASES.REVIEW || career.phase === PHASES.OFFSEASON;
  const day = currentInterval(career)?.today;
  const days = day && race?.date ? daysBetween(day, race.date) : null;
  const meta = [
    `${day ? `${shortDate(day)} ` : ""}${career.year}`,
    career.customSeason?.name,
    !winter && race && (days ? t(`${days} días para el ${raceName(race.name)}`, `${days} days to the ${raceName(race.name)}`) : t(`Semana del ${raceName(race.name)}`, `${raceName(race.name)} week`)),
  ].filter(Boolean).join(" · ");
  return (
    <div className="oc-today">
      <PageHeader title={t("Hoy", "Today")} meta={meta}
        actions={matters.length > 0 && <span className="oc-today__count">{matters.length === 1 ? t("1 asunto", "1 matter") : t(`${matters.length} asuntos`, `${matters.length} matters`)}</span>} />
      <div className="oc-today__grid">
        <div className="oc-today__main">
          <Matters matters={matters} race={winter ? null : race} />
          <SeasonDesign />
          <People />
          <Headlines limit={matters.length ? NEWS.busy : NEWS.calm} />
        </div>
        <div className="oc-today__side">
          {winter ? <Winter /> : <NextRace race={race} />}
          <CarCard onOpen={() => go("car")} />
        </div>
      </div>
    </div>
  );
}

function Matters({ matters, race }) {
  const { go } = useManager();
  const [later, setLater] = useState([]);
  const [all, setAll] = useState(false);
  const box = useRef(null);
  // "Later" only changes who is first. The date stays in sight, on its row.
  const list = useMemo(() => [...matters].sort((a, b) => later.indexOf(a.id) - later.indexOf(b.id)), [matters, later]);
  useFlip(box, list.map((entry) => entry.id).join("|"));
  const open = (entry) => go(entry.open.section, entry.open.section === "talk" ? { ...entry.open.params, matter: entry.kind } : entry.open.params);
  if (!list.length) {
    return (
      <section className="oc-first is-clear">
        <div className="oc-first__body">
          <h2>{t("Nada pendiente", "Nothing pending")}</h2>
          <p>{race?.date ? t(`Próxima fecha: ${shortDate(race.date)}, ${raceName(race.name)}.`, `Next date: ${shortDate(race.date)}, ${raceName(race.name)}.`) : t("Puedes seguir con el calendario.", "You can move the calendar on.")}</p>
        </div>
      </section>
    );
  }
  const [lead, ...rest] = list;
  const shown = all ? rest : rest.slice(0, ROWS);
  return (
    <section className="oc-matters" ref={box} aria-label={t("Lo que te espera", "What is waiting for you")}>
      <LeadMatter entry={lead} onOpen={open} onLater={rest.length ? () => setLater([...later.filter((id) => id !== lead.id), lead.id]) : null} />
      {shown.length > 0 && <ul>{shown.map((entry) => <MatterRow key={entry.id} entry={entry} onOpen={open} />)}</ul>}
      {rest.length > ROWS && <button type="button" className="mn-link" onClick={() => setAll(!all)}>{all ? t("Ver menos", "See fewer") : t(`Ver los ${list.length}`, `See all ${list.length}`)}</button>}
    </section>
  );
}

/** The people of the house, one click from a conversation. */
function People() {
  const { career } = useManager();
  if (!career.gestion) return null;
  const team = career.world.teams[career.teamId];
  const refs = [...team.drivers.map((id) => `driver:${id}`), ...Object.values(career.staff || {}).filter((person) => person?.id).map((person) => `staff:${person.id}`)].filter((ref) => castable(career, ref));
  const faces = refs.map((ref) => <PersonButton key={ref} person={ref} />);
  if (!faces.length) return null;
  return (
    <section className="oc-people" aria-labelledby="oc-people-title">
      <h2 id="oc-people-title">{t("Habla con tu gente", "Talk to your people")}</h2>
      <div>{faces}</div>
    </section>
  );
}

/** RF-CAR-06: until the first race the owner can go back to the drawing board. */
function SeasonDesign() {
  const { career, go } = useManager();
  if (career.phase === PHASES.REVIEW || career.phase === PHASES.OFFSEASON || !ownTeamOf(career) || !designOpen(career)) return null;
  return (
    <section className="oc-design">
      <TeamBadge team={career.world.teams[career.teamId]} size={44} />
      <p><strong>{t(`El coche de ${career.year} aún se puede cambiar`, `The ${career.year} car can still be changed`)}</strong>{t("Rediseñarlo es gratis hasta la primera carrera.", "Redesigning it is free until the first race.")}</p>
      <button type="button" className="mn-btn" onClick={() => go("myteam", { design: true })}><IconTyre size={16} />{t("Diseñar", "Design")}</button>
    </section>
  );
}

export function TrackMap({ race, year, facts = true }) {
  const drs = defaultRegulationsFor(year).drs;
  const circuit = useMemo(() => {
    try {
      return circuitFor(race, year);
    } catch {
      return null;
    }
  }, [race, year]);
  if (!circuit?.points?.length) return null;
  const { box } = circuit;
  const span = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const pad = span * 0.05;
  const width = span / 60;
  const start = poseAt(circuit, 0);
  const n = circuit.points.length;
  return (
    <figure className="oc-track">
      <svg viewBox={`${box.minX - pad} ${box.minY - pad} ${box.maxX - box.minX + pad * 2} ${box.maxY - box.minY + pad * 2}`} role="img" aria-label={t(`Trazado de ${raceName(race.name)}`, `${raceName(race.name)} layout`)}>
        <path d={pathOf(circuit.points)} className="oc-track__edge" strokeWidth={width * 2.6} />
        <path d={pathOf(circuit.points)} className="oc-track__road" strokeWidth={width} />
        {drs && circuit.drsZones.map((zone, index) => {
          const from = Math.floor(zone.from * n);
          const to = Math.ceil((zone.to < zone.from ? zone.to + 1 : zone.to) * n);
          return <path key={index} d={pathOf(Array.from({ length: to - from + 1 }, (_, k) => circuit.points[(from + k + n) % n]), false)} className="oc-track__drs" strokeWidth={width * 1.1} />;
        })}
        <line x1={start.x - Math.sin(start.heading) * width * 2.4} y1={start.y + Math.cos(start.heading) * width * 2.4} x2={start.x + Math.sin(start.heading) * width * 2.4} y2={start.y - Math.cos(start.heading) * width * 2.4} className="oc-track__start" strokeWidth={width * 0.9} />
      </svg>
      {facts && <figcaption>{(circuit.length / 1000).toFixed(3).replace(".", t(",", "."))} km · {circuit.corners.length} {t("curvas", "corners")}{drs && circuit.drsZones.length > 0 && ` · ${circuit.drsZones.length} DRS`}</figcaption>}
    </figure>
  );
}

function NextRace({ race }) {
  const { career, quickWeekend, go } = useManager();
  if (!race) return null;
  const action = nextAction(career);
  const last = career.season.results[career.season.results.length - 1];
  const own = last?.rows.filter((row) => row.teamId === career.teamId) || [];
  return (
    <section className="oc-next" aria-labelledby="oc-next-title">
      <button type="button" className="oc-next__open" onClick={() => go("agenda", { race: career.round })} aria-label={t(`Ver ${raceName(race.name)} en la agenda`, `See the ${raceName(race.name)} in the agenda`)}>
        <span>
          <small>{shortDate(race.date)} · {t(`${race.round} de ${career.world.races.length}`, `${race.round} of ${career.world.races.length}`)}</small>
          <strong id="oc-next-title"><Flag code={race.country} width={26} />{raceName(race.name)}</strong>
        </span>
        <TrackMap race={race} year={career.year} />
      </button>
      <dl>
        <div><dt>{t("Vueltas", "Laps")}</dt><dd>{race.laps}</dd></div>
        <div><dt>{t("Lluvia", "Rain")}</dt><dd>{Math.round(raceRainChance(race) * 100)} %</dd></div>
        {own.length > 0 && <div className="is-wide"><dt>{raceName(last.name)}</dt><dd>{own.map((row) => (row.status === "finished" ? ordinal(row.position) : gapText(row))).join(" · ")}</dd></div>}
      </dl>
      {action.kind === "race" && action.stage === "preview" && (
        <button type="button" className="mn-btn mn-btn--ghost" onClick={quickWeekend}><IconFastForward size={16} />{t("Simular el fin de semana", "Simulate the weekend")}</button>
      )}
    </section>
  );
}

function CarCard({ onOpen }) {
  const { career } = useManager();
  const team = career.world.teams[career.teamId];
  return (
    <section className="oc-car" aria-label={t("El coche", "The car")}>
      <Livery color={team.color} color2={team.color2} width={420} height={190} year={career.year} name={team.name} teamRef={team.custom ? null : team.id} drivers={seatedDrivers(career.world, team)} />
      <button type="button" className="oc-car__open" onClick={onOpen}>
        <span>{t(`${carRankOf(career, team.id)}.º coche de ${Object.keys(career.world.teams).length} en ritmo`, `Number ${carRankOf(career, team.id)} of ${Object.keys(career.world.teams).length} on pace`)}</span>
        {t("Ver el coche", "See the car")}<IconChevronRight size={16} />
      </button>
    </section>
  );
}

/** What is being said: the paddock's news, and the reports of the house while there is little. */
function Headlines({ limit }) {
  const { career, go } = useManager();
  const mail = career.inbox.filter((item) => !isPendingDecision(item)).map((item) => ({ id: `m${item.id}`, text: inboxTitle(career, item), open: () => go("messages", { id: item.id }), label: t("Leer", "Read") }));
  const news = career.news.filter((item) => item.year === career.year).map((item) => ({ id: `n${item.id}`, text: newsText(career, item) }));
  // The same story can come as news and as mail: the one that can be read stays.
  const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
  const told = new Set(mail.map((item) => plain(item.text)));
  const fresh = news.filter((item) => !told.has(plain(item.text)));
  const list = [...fresh.slice(0, 2), ...mail, ...fresh.slice(2)].slice(0, limit);
  if (!list.length) return null;
  return (
    <section className="oc-news" aria-labelledby="oc-news-title">
      <h2 id="oc-news-title">{t("Lo último", "Latest")}</h2>
      <ul>{list.map((item) => <li key={item.id}>{item.open ? <button type="button" onClick={item.open}><span>{item.text}</span><em>{item.label}<IconChevronRight size={16} /></em></button> : <p>{item.text}</p>}</li>)}</ul>
    </section>
  );
}

/** The winter: how the year ended, the seats and the car of the next one, and who else wants you (RF-CAR-03, RF-FIN-04). */
function Winter() {
  const { career, toOffseason, go, takeJob } = useManager();
  const seats = seatsFor(career, "next");
  const { review } = career;
  const gains = Object.values(career.rd.nextGains || {}).some(Boolean);
  const waiting = pendingDecision(career);
  return (
    <section className="oc-winter" aria-labelledby="oc-winter-title">
      <h2 id="oc-winter-title">{career.customSeason?.name || t(`Preparando ${career.year + 1}`, `Preparing ${career.year + 1}`)}</h2>
      {review && (
        <div className="oc-winter__review">
          <StatTile label={t("Constructores", "Constructors")} value={ordinal(review.position)} />
          <StatTile label={t("Nota", "Grade")} value={`${Math.round(review.grade * 100)}`} />
          <StatTile label={t("Reputación", "Reputation")} value={`${Math.round(career.reputation)}`} delta={`${review.reputationDelta >= 0 ? "+" : ""}${review.reputationDelta}`} trend={review.reputationDelta >= 0 ? "up" : "down"} />
        </div>
      )}
      {!career.customSeason && (
        <ul className="oc-winter__list">
          <li className={seats.race >= 2 ? "is-ok" : "is-warn"}><span>{t(`Pilotos con contrato para ${career.year + 1}: ${seats.race} de 2`, `Drivers under contract for ${career.year + 1}: ${seats.race} of 2`)}</span>
            {seats.race < 2 && <button type="button" className="mn-link" onClick={() => go("market")}>{t("Ir al mercado", "Go to the market")}</button>}</li>
          <li className={gains ? "is-ok" : ""}><span>{gains ? t("Ya hay trabajo hecho en el coche nuevo", "There is work done on the new car") : t("Aún no hay nada invertido en el coche nuevo", "Nothing invested in the new car yet")}</span>
            <button type="button" className="mn-link" onClick={() => go("factory")}>{t("Ir a la fábrica", "Go to the factory")}</button></li>
        </ul>
      )}
      {career.jobOffers.length > 0 && (
        <div className="oc-winter__offers">
          <h3>{t("Te quieren otros equipos", "Other teams want you")}</h3>
          {career.jobOffers.map((offer) => career.world.teams[offer.teamId]).filter(Boolean).map((team) => (
            <div key={team.id}><TeamBadge team={team} size={28} /><span>{team.name}</span><JobContract career={career} team={team} takeJob={takeJob} /></div>
          ))}
        </div>
      )}
      {career.phase === PHASES.REVIEW && !waiting && (career.customSeason
        ? <button type="button" className="mn-btn mn-btn--primary" onClick={() => go("championship")}>{t("Clasificación final", "Final standings")}</button>
        : <button type="button" className="mn-btn mn-btn--primary" onClick={toOffseason}>{t("Abrir el invierno", "Into the winter")}</button>)}
    </section>
  );
}
