/**
 * Engineers (RF-STF-01, RF-STF-03, RF-STF-04, RF-STF-08, RNF-08, RNF-09): who runs your factory and everybody who could. The
 * five posts on top, the catalogue under them with its search and filters, and one person's file at the side: career, sources,
 * how they compare with whoever holds the post, and the offer. Everybody can sit down to talk, always as fictional dialogue
 * (components/talk); a real person can also be sent an offer with no talk at all. Invented people are always marked.
 */

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { roundMoney } from "../../engine/economy";
import { dealError, findDeal } from "../../engine/gestion/deals";
import { businessOf } from "../../engine/gestion/parties/rival";
import { SHORTLIST, askOf, canRenew, candidatesFor, offerReal, pendingFor, rivalStaff, severanceFor, shortlistOf, staffPerson, toggleShortlist } from "../../engine/gestion/staffMarket";
import { hireStaff } from "../../engine/market";
import { careerUntil, coverageOf, peopleCount, postsFor, realPerson, teamName } from "../../engine/staffCatalog";
import { Badge, EmptyState, Flag, PageHeader, Segmented, Tabs, TeamBadge } from "../atoms";
import { ContractButton, contractAmount } from "../Contract";
import { useManager } from "../context";
import { countryName, fold } from "../ownTeam/countries";
import { problemText } from "../talk/texts";
import { nameOf } from "../talk/words";
import { STAFF, STAFF_HINT, money, t } from "../texts";
import { JOB, OFFER, POST_SHORT, SPECIALITY } from "./texts";
import "../styles/technicians.css";

const PAGE = 30;
const perYear = (value) => `${money(value || 0)}/${t("año", "yr")}`;
const weeksText = (n) => (n ? `${n} ${n === 1 ? t("semana", "week") : t("semanas", "weeks")}` : t("ya", "now"));
const initials = (name = "") => name.split(/\s+/).filter((word) => /^\p{L}/u.test(word)).map((word) => word[0]).filter((_, n, all) => n === 0 || n === all.length - 1).join("").toUpperCase();

const Monogram = ({ person, name, size = 40 }) => <span className={`mn-tec-mono${person.real ? "" : " is-invented"}`} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">{initials(name)}</span>;
const Value = ({ person }) => <span className="mn-tec-value"><b>{person.rating ?? 50}</b>{person.doubt ? <small>±{person.doubt}</small> : null}</span>;
const Against = ({ by }) => (by === 0 ? <span className="mn-tec-against">=</span> : <span className={`mn-tec-against ${by > 0 ? "is-pos" : "is-neg"}`}>{by > 0 ? "+" : "−"}{Math.abs(by)}</span>);

/** The posts of the team, side by side. */
const Posts = ({ career, posts, post, onPost, onPerson, shown }) => (
  <ul className="mn-tec-posts">
    {posts.map((key) => {
      const person = career.staff[key];
      const coming = career.gestion ? pendingFor(career, key) : null;
      return (
        <li key={key}>
          <button type="button" aria-pressed={post === key} onClick={() => { onPost(key); onPerson(person ? { id: person.id, post: key } : null); }}>
            <span>{STAFF[key]()}</span>
            {person ? (
              <>
                <strong>{person.nat && <Flag code={person.nat} width={16} />}{shown(person)}</strong>
                <i><em style={{ transform: `scaleX(${(person.rating ?? 50) / 100})` }} /></i>
                <small><Value person={person} /><span>{coming ? t(`Llega ${shown(coming.person)}`, `${shown(coming.person)} is coming`) : person.interim ? t("Interino", "Stand-in") : person.contract ? t(`Hasta ${person.contract.until}`, `Until ${person.contract.until}`) : ""}</span></small>
              </>
            ) : <strong className="is-empty">{t("Vacante", "Vacant")}</strong>}
          </button>
        </li>
      );
    })}
  </ul>
);

/** Where they worked, year by year; the jobs of the same team in a row are one bar. */
function CareerLine({ person, year }) {
  const jobs = careerUntil(realPerson(person.id), year);
  if (!jobs.length) return <p className="mn-tec-note">{t("Sin cargos conocidos antes de esta temporada.", "No known jobs before this season.")}</p>;
  const [from, to] = [jobs[0].from, Math.max(year, jobs[jobs.length - 1].to)];
  const at = (value) => `${((value - from) / (to - from + 1)) * 100}%`;
  return (
    <div className="mn-tec-career">
      <div className="mn-tec-career__line" aria-hidden="true">
        {jobs.map((job, n) => <i key={`${job.from}${job.team}${job.kind}`} className={n === jobs.length - 1 ? "is-last" : ""} style={{ left: at(job.from), width: `calc(${((job.to - job.from + 1) / (to - from + 1)) * 100}% - 2px)` }} />)}
      </div>
      <p aria-hidden="true"><span>{from}</span><span>{to}</span></p>
      <ol>
        {[...jobs].reverse().map((job) => (
          <li key={`${job.from}${job.team}${job.kind}`}>
            <span>{job.from === job.to ? job.from : `${job.from}–${job.to}`}</span>
            <b>{teamName(job.team)}</b>
            <em>{JOB[job.kind]()}{job.conf === "S" ? ` (${t("una sola fuente", "single source")})` : ""}</em>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The pages each fact comes from: fetched only when somebody opens them. */
function Sources({ id }) {
  const [data, setData] = useState(null);
  const load = () => data || import(/* webpackChunkName: "manager-staff-sources" */ "../../data/staff/people.sources.json").then((file) => setData(file.default || file));
  const list = data?.sources[id] || [];
  return (
    <details className="mn-tec-sources" onToggle={(event) => event.currentTarget.open && load()}>
      <summary>{t("Fuentes", "Sources")}</summary>
      {data && (
        <>
          <ul>{list.map((url) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{decodeURIComponent(url).replace(/^https?:\/\/(www\.)?/, "").replace(/w\/index\.php\?title=/, "").replace(/&oldid=.*$/, "").replace(/_/g, " ")}</a></li>)}</ul>
          <p>{data.credit}</p>
        </>
      )}
    </details>
  );
}

/** The offer to a real person: figures, and a yes or a no. */
function OfferForm({ career, act, person, own, onDone, shown }) {
  const ask = askOf(career, person);
  const market = roundMoney(ask.salary);
  const [salary, setSalary] = useState(market);
  const [years, setYears] = useState(ask.years);
  const [answer, setAnswer] = useState(null);
  if (ask.blocked) return <p className="mn-tec-note">{OFFER[ask.blocked]()}</p>;
  const severance = own ? 0 : severanceFor(career, person.post);
  const send = () => {
    const result = act((c) => offerReal(c, { id: person.id, post: person.post, salary, years }));
    if (result?.ok) onDone(result.renewed ? t(`${shown(person)} renueva`, `${shown(person)} renews`) : result.weeks ? t(`${shown(person)} firma y llega en ${weeksText(result.weeks)}`, `${shown(person)} signs and arrives in ${weeksText(result.weeks)}`) : t(`${shown(person)} se incorpora hoy`, `${shown(person)} joins today`));
    else setAnswer(result?.error === "low" ? t(`Rechaza la oferta. ${result.left === 1 ? "Queda un intento" : `Quedan ${result.left} intentos`} este año.`, `Turned down. ${result.left} ${result.left === 1 ? "try" : "tries"} left this year.`) : (OFFER[result?.error] || OFFER.invalid)());
  };
  return (
    <form className="mn-tec-offer" onSubmit={(event) => { event.preventDefault(); send(); }}>
      <label>
        <span>{t("Salario", "Salary")}<b>{perYear(salary)}</b></span>
        <input type="range" min={roundMoney(market * 0.6)} max={roundMoney(market * 1.6)} step={Math.max(1000, roundMoney(market * 0.02))} value={salary} onChange={(event) => setSalary(Number(event.target.value))} aria-valuetext={perYear(salary)} />
      </label>
      <div><span>{t("Duración", "Length")}</span><Segmented label={t("Duración", "Length")} value={years} onChange={setYears} options={[1, 2, 3].map((n) => ({ value: n, label: `${n} ${n === 1 ? t("año", "yr") : t("años", "yrs")}` }))} /></div>
      <p className="mn-tec-note">{t(`Espera unos ${perYear(ask.salary)} y ${ask.years} ${ask.years === 1 ? "año" : "años"}.`, `Expects about ${perYear(ask.salary)} and ${ask.years} ${ask.years === 1 ? "year" : "years"}.`)}{!own && ` ${t("Llegada", "Arrival")}: ${weeksText(ask.weeks)}.`}{severance ? ` ${t("Indemnización del actual", "Severance of the current holder")}: ${money(severance)}.` : ""}</p>
      <button type="submit" className="mn-btn mn-btn--primary">{own ? t("Ofrecer la renovación", "Offer a renewal") : t("Hacer la oferta", "Make the offer")}</button>
      {answer && <p className="mn-error" role="status">{answer}</p>}
    </form>
  );
}

function File({ career, act, openTalk, talks, person, own, shown, onDone, follow }) {
  const current = career.staff[person.post];
  const coming = talks ? pendingFor(career, person.post) : null;
  const actor = `staff:${person.id}`;
  const problem = talks ? dealError(career, { type: "staff_deal", actor }) : null;
  const canTalk = !problem || Boolean(findDeal(career, "staff_deal", actor));
  const talk = () => openTalk({ type: "staff_deal", actor });
  const sit = canTalk && <button type="button" className="mn-btn" onClick={talk}>{t("Negociar en persona", "Negotiate in person")}</button>;
  const followed = shortlistOf(career).some((entry) => entry.id === person.id && entry.post === person.post);
  const name = shown(person);
  const release = person.pending && person.from ? { kind: "staff", id: person.id } : null;
  const age = person.age ? t(`${person.age} años`, `${person.age} years old`) : t("Edad sin confirmar", "Age unconfirmed");
  return (
    <article className="mn-tec-file" aria-label={name}>
      <header>
        <Monogram person={person} name={name} size={56} />
        <div>
          <h3>{name}</h3>
          <p>{person.nat && <Flag code={person.nat} width={16} />}{[person.nat ? countryName(person.nat) : null, age].filter(Boolean).join(", ")}</p>
        </div>
        {!person.real && <Badge>{t("Ficticio", "Fictional")}</Badge>}
      </header>
      <dl>
        <div><dt>{t("Puesto", "Post")}</dt><dd>{STAFF[person.post]()}</dd></div>
        <div><dt>{t("Valoración del juego", "Game rating")}</dt><dd><Value person={person} /></dd></div>
        {!own && current && <div><dt>{t(`Frente a ${shown(current)}`, `Against ${shown(current)}`)}</dt><dd><Against by={person.rating - (current.rating ?? 50)} /></dd></div>}
        {!own && !person.pending && <div><dt>{t("Situación", "Situation")}</dt><dd>{person.house ? t("Ya trabaja contigo", "Already works for you") : person.from ? career.world.teams[person.from]?.name : t("Libre", "Free")}</dd></div>}
        {person.speciality && <div><dt>{t("Especialidad", "Speciality")}</dt><dd>{SPECIALITY[person.speciality]()}</dd></div>}
        {person.since && <div><dt>{t("En la F1 desde", "In F1 since")}</dt><dd>{person.since}</dd></div>}
        {(own || person.pending || !person.real) && <div><dt>{t("Salario", "Salary")}</dt><dd>{perYear(person.salary)}</dd></div>}
        {own && person.contract && <div><dt>{t("Contrato", "Contract")}</dt><dd>{t(`hasta ${person.contract.until}`, `until ${person.contract.until}`)}</dd></div>}
      </dl>
      <p className="mn-tec-note">{STAFF_HINT[person.post]()}</p>
      <div className="mn-tec-file__act">
        {person.pending ? (
          <>
            <p>{t(`Ha firmado y llega en ${weeksText(person.weeks)}.`, `Has signed and arrives in ${weeksText(person.weeks)}.`)}</p>
            {release && businessOf(career, `team:${person.from}`, release) && <button type="button" className="mn-btn" disabled={Boolean(dealError(career, { type: "rival_deal", actor: `team:${person.from}` })) && !findDeal(career, "rival_deal", `team:${person.from}`)} onClick={() => openTalk({ type: "rival_deal", actor: `team:${person.from}`, subject: release })}>{t(`Pagar a ${career.world.teams[person.from].name} para que venga ya`, `Pay ${career.world.teams[person.from].name} to have them now`)}</button>}
          </>
        ) : own ? (
          person.interim ? <p>{t("Cubre el puesto hasta que fiches a alguien.", "Covers the post until you sign somebody.")}</p>
            : talks && canRenew(career, { ...person, own: true }) ? (person.real ? <><OfferForm key={person.id} career={career} act={act} person={person} own onDone={onDone} shown={shown} />{sit}</> : <button type="button" className="mn-btn mn-btn--primary" disabled={!canTalk} title={!canTalk ? problemText(problem) : undefined} onClick={talk}>{t("Negociar la renovación", "Negotiate a renewal")}</button>)
              : null
        ) : coming ? <p>{t(`${shown(coming.person)} ya tiene este puesto apalabrado.`, `${shown(coming.person)} already has this post.`)}</p>
          : !talks ? (
            <ContractButton kind="staff" team={career.world.teams[career.teamId]} manager={career.managerName} year={career.year} title={t("Contrato técnico", "Staff contract")}
              onSign={() => { const result = act((c) => hireStaff(c, { ...person, role: person.post })); onDone(result?.ok ? t(`${name} se incorpora hoy`, `${name} joins today`) : OFFER.money()); }}
              party={t(`${name} se incorpora al equipo técnico con efecto inmediato.`, `${name} joins the technical team with immediate effect.`)}
              terms={[[t("Puesto", "Role"), STAFF[person.post]()], [t("Salario anual", "Annual salary"), contractAmount(person.salary)], current && [t("Sustituye a", "Replaces"), shown(current)]]}>{t("Contratar", "Hire")}</ContractButton>
          ) : person.real ? <><OfferForm key={`${person.id}${person.post}`} career={career} act={act} person={person} onDone={onDone} shown={shown} />{sit}</>
            : <button type="button" className="mn-btn mn-btn--primary" disabled={!canTalk} title={!canTalk ? problemText(problem) : undefined} onClick={talk}>{t("Negociar", "Negotiate")}</button>}
        {talks && !own && !person.pending && <button type="button" className="mn-btn mn-btn--ghost" aria-pressed={followed} onClick={() => follow(person)}>{followed ? t("Dejar de seguir", "Unfollow") : t("Seguir", "Follow")}</button>}
      </div>
      {person.real && realPerson(person.id) && (
        <>
          <h4>{t("Trayectoria", "Career")}</h4>
          <CareerLine person={person} year={career.year} />
          <Sources key={person.id} id={person.id} />
        </>
      )}
    </article>
  );
}

const SORTS = {
  rating: [() => t("Valoración", "Rating"), (a, b) => b.rating - a.rating],
  salary: [() => t("Salario, de menor a mayor", "Salary, low to high"), (a, b) => a.salary - b.salary],
  young: [() => t("Edad, de menor a mayor", "Age, youngest first"), (a, b) => (a.age ?? 999) - (b.age ?? 999)],
  name: [() => t("Nombre", "Name"), (a, b) => a.name.localeCompare(b.name)],
};

function Row({ career, person, on, onPick, shown, own }) {
  const current = career.staff[person.post];
  return (
    <li>
      <button type="button" className="mn-tec-row" aria-pressed={on} onClick={onPick}>
        <Monogram person={person} name={shown(person)} size={36} />
        <span className="mn-tec-row__who"><strong>{shown(person)}</strong><small>{person.nat && <Flag code={person.nat} width={14} />}{person.real ? JOB[person.job]?.() || POST_SHORT[person.post]() : t("Ficticio", "Fictional")}{person.speciality ? `, ${SPECIALITY[person.speciality]().toLowerCase()}` : ""}</small></span>
        <span className="mn-tec-row__where">{person.house || own ? t("Tu equipo", "Your team") : person.from ? <><TeamBadge team={career.world.teams[person.from]} size={18} />{career.world.teams[person.from]?.name}</> : t("Libre", "Free")}</span>
        <Value person={person} />
        <Against by={person.rating - (current?.rating ?? 50)} />
        <span className="mn-tec-row__pay">{money(person.salary)}</span>
      </button>
    </li>
  );
}

export default function Technicians() {
  const { career, act, version, openTalk } = useManager();
  const talks = Boolean(openTalk && career.gestion && !career.customSeason);
  const posts = postsFor(career.year);
  const [view, setView] = useState("catalogue");
  const [post, setPost] = useState(posts[0]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [nat, setNat] = useState("");
  const [sort, setSort] = useState("rating");
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState(null);
  const [message, setMessage] = useState(null);
  const text = useDeferredValue(query);
  const naming = nameOf(career);
  const shown = (person) => (person.real && career.gestion?.prefs?.realNames === false ? naming(`staff:${person.id}`, person.name) : person.name);
  // What a real person would sign for is what the list shows. `version` changes with every order: whoever signs leaves the list.
  const pool = useMemo(() => Object.fromEntries(posts.map((key) => [key, candidatesFor(career, key).map((person) => (person.real ? { ...person, salary: askOf(career, person).salary } : person))])), [career, version, career.year]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setLimit(PAGE), [post, text, kind, status, nat, sort, view]);

  const list = pool[post] || [];
  const words = fold(text).split(/\s+/).filter(Boolean);
  const rows = list.filter((person) => {
    if (kind !== "all" && Boolean(person.real) !== (kind === "real")) return false;
    if (status === "free" ? person.from || person.house : status === "team" && !person.from) return false;
    if (nat && (person.nat || "?") !== nat) return false;
    if (!words.length) return true;
    const hay = fold([shown(person), person.real ? JOB[person.job]?.() : t("ficticio", "fictional"), person.from && career.world.teams[person.from]?.name, person.speciality && SPECIALITY[person.speciality](), person.nat && countryName(person.nat), ...(person.real ? careerUntil(realPerson(person.id), career.year).map((job) => teamName(job.team)) : [])].filter(Boolean).join(" "));
    return words.every((word) => hay.includes(word));
  }).sort((a, b) => SORTS[sort][1](a, b) || b.rating - a.rating || (a.id < b.id ? -1 : 1));
  const countries = [...new Set(list.map((person) => person.nat || "?"))].map((code) => ({ code, name: code === "?" ? t("Sin confirmar", "Unconfirmed") : countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
  const teams = Object.values(career.world.teams);
  const coverage = coverageOf(career.year, teams.map((team) => team.id));
  const followed = shortlistOf(career).map(({ id, post: at }) => pool[at]?.find((person) => person.id === id)).filter(Boolean);

  const find = (entry) => {
    if (!entry) return null;
    const holder = career.staff[entry.post];
    if (holder?.id === entry.id) return { ...holder, post: entry.post, own: true, from: null, weeks: 0 };
    const listed = pool[entry.post]?.find((person) => person.id === entry.id);
    return listed || (career.gestion ? staffPerson(career, entry.id) : null);
  };
  const holder = career.staff[post];
  const person = find(picked) || find(holder && { id: holder.id, post }) || rows[0];
  const pick = (entry) => { setPicked(entry && { id: entry.id, post: entry.post }); setMessage(null); };
  const open = (entry) => {
    pick(entry);
    if (window.matchMedia?.("(max-width: 1000px)").matches) document.querySelector(".mn-tec__side")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const changePost = (key) => { setPost(key); setNat(""); };
  const follow = (entry) => {
    const result = act((c) => toggleShortlist(c, { id: entry.id, post: entry.post }));
    setMessage(result?.error ? (OFFER[result.error] || OFFER.invalid)() : null);
  };
  const payroll = posts.reduce((sum, key) => sum + (career.staff[key]?.salary || 0), 0);
  const row = (entry) => <Row key={`${entry.id}${entry.post}`} career={career} person={entry} on={person?.id === entry.id && person?.post === entry.post} onPick={() => open(entry)} shown={shown} />;

  return (
    <div className="mn-tec">
      <PageHeader title={t("Técnicos", "Engineers")} meta={t(`Nómina: ${perYear(payroll)}`, `Payroll: ${perYear(payroll)}`)} />
      <Posts career={career} posts={posts} post={post} onPost={changePost} onPerson={pick} shown={shown} />
      <div className="mn-tec__grid">
        <section aria-label={t("Catálogo", "Catalogue")}>
          <Tabs label={t("Vista", "View")} value={view} onChange={setView} options={[{ value: "catalogue", label: t("Catálogo", "Catalogue") }, ...(talks ? [{ value: "rivals", label: t("Equipos rivales", "Rival teams") }, { value: "followed", label: t("En seguimiento", "Following"), count: followed.length }] : [])]} />
          {view === "catalogue" && (
            <>
              <div className="mn-tec-filters">
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Nombre, equipo, cargo o país", "Name, team, job or country")} aria-label={t("Buscar técnicos", "Search engineers")} />
                <select value={post} onChange={(event) => { changePost(event.target.value); setPicked(null); }} aria-label={t("Puesto", "Post")}>{posts.map((key) => <option key={key} value={key}>{STAFF[key]()}</option>)}</select>
                <select value={kind} onChange={(event) => setKind(event.target.value)} aria-label={t("Origen", "Origin")}><option value="all">{t("Reales y ficticios", "Real and fictional")}</option><option value="real">{t("Solo reales", "Real only")}</option><option value="invented">{t("Solo ficticios", "Fictional only")}</option></select>
                <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label={t("Situación", "Situation")}><option value="all">{t("Libres y con equipo", "Free and employed")}</option><option value="free">{t("Libres", "Free")}</option><option value="team">{t("Con equipo", "Employed")}</option></select>
                <select value={nat} onChange={(event) => setNat(event.target.value)} aria-label={t("País", "Country")}><option value="">{t("Todos los países", "All countries")}</option>{countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select>
                <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label={t("Ordenar", "Sort")}>{Object.entries(SORTS).map(([key, [label]]) => <option key={key} value={key}>{label()}</option>)}</select>
              </div>
              <p className="mn-tec-count" role="status">{t(`${rows.length} de ${list.length} personas, ${list.filter((entry) => entry.real).length} reales`, `${rows.length} of ${list.length} people, ${list.filter((entry) => entry.real).length} real`)}</p>
              {rows.length ? <ul className="mn-tec-list">{rows.slice(0, limit).map(row)}</ul> : <EmptyState compact title={t("Nadie con esos filtros", "Nobody matches")} body={t("Quita algún filtro o cambia la búsqueda.", "Remove a filter or change the search.")} />}
              {rows.length > limit && <button type="button" className="mn-btn mn-tec-more" onClick={() => setLimit(limit + PAGE * 2)}>{t(`Ver más (quedan ${rows.length - limit})`, `Show more (${rows.length - limit} left)`)}</button>}
              <p className="mn-tec-note">{t(`Catálogo con ${peopleCount} personas reales de la F1. En ${career.year} se conocen ${coverage.known} de ${coverage.of} puestos de la parrilla. La valoración es del juego: sale de los resultados de los coches en los que trabajaron.`, `${peopleCount} real people of F1 in the catalogue. In ${career.year}, ${coverage.known} of ${coverage.of} posts on the grid are known. The rating is the game's own, from the results of the cars they worked on.`)}</p>
            </>
          )}
          {view === "followed" && (followed.length ? <><p className="mn-tec-count">{followed.length} / {SHORTLIST}</p><ul className="mn-tec-list">{followed.map(row)}</ul></> : <EmptyState compact title={t("No sigues a nadie", "You follow nobody")} body={t("Pulsa «Seguir» en la ficha de una persona para compararla aquí.", "Press “Follow” on somebody's file to compare them here.")} />)}
          {view === "rivals" && (
            <div className="mn-tec-rivals">
              {teams.filter((team) => team.id !== career.teamId).map((team) => {
                const held = rivalStaff(career, team.id);
                return (
                  <section key={team.id}>
                    <h4><TeamBadge team={team} size={22} />{team.name}</h4>
                    {held.length ? (
                      <ul>
                        {held.map(({ post: at, person: who }) => {
                          const listed = pool[at]?.find((entry) => entry.id === who.id);
                          return <li key={at}><button type="button" disabled={!listed} aria-pressed={person?.id === who.id && person?.post === at} onClick={() => open(listed)}><span>{POST_SHORT[at]()}</span><strong>{shown(who)}</strong><Value person={who} /></button></li>;
                        })}
                      </ul>
                    ) : <p className="mn-tec-note">{t("Sin datos de esta temporada.", "No data for this season.")}</p>}
                  </section>
                );
              })}
            </div>
          )}
        </section>
        <aside className={`mn-tec__side${picked ? " is-open" : ""}`}>
          <button type="button" className="mn-btn mn-btn--ghost mn-tec-close" onClick={() => { pick(null); document.querySelector(".mn-tec__grid > section")?.scrollIntoView?.({ block: "start" }); }}>{t("Volver al catálogo", "Back to the catalogue")}</button>
          {message && <p className="mn-tec-flash" role="status">{message}</p>}
          {person && <File key={`${person.id}${person.post}`} career={career} act={act} openTalk={openTalk} talks={talks} person={person} own={Boolean(person.own)} shown={shown} follow={follow} onDone={(line) => { setMessage(line); }} />}
        </aside>
      </div>
    </div>
  );
}
