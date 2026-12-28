import React, { useState } from "react";
import { useManager } from "./context";
import { PageHeader, TeamBadge } from "./atoms";
import { IconHeadset, IconHelmet, IconRadio, IconTyre } from "./icons";
import { AREA, PART, money, t } from "./texts";
import { ambitionText, conversation, programmes, stageName, evidenceText } from "./paddockTexts";
import { ambitionOf, lastResult, hasPromise, canPromise } from "../engine/paddockDialogue";
import { askPaddock, engineeringReport, PADDOCK, suggestedDesign } from "../engine/paddock";
import { ACADEMY, assignScout, eligibleYear, releaseJunior, scoutingCost, trainJunior } from "../engine/academy";
import { startDesign } from "../engine/development";
import { startUpgrade, upgradeQuote } from "../engine/hq";
import { seatsFor, setRole } from "../engine/market";
import useNegotiation from "./talk/useNegotiation";
import "./styles/paddock.css";

const Btn = ({ gold, ...props }) => <button type="button" className={gold ? "mn-btn mn-btn--primary" : "mn-btn"} {...props} />;

function DriverActions({ driver, run, negotiate }) {
  const { career: c } = useManager();
  if (!driver) return null;
  const id = driver.id;
  const p = c.paddock;
  const earliest = eligibleYear(c, driver);
  const closed = c.market.signed[id] || c.market.precontracts?.[id];
  const own = c.world.teams[c.teamId].drivers.includes(id);
  const memory = p.memory?.[id];
  const trust = memory?.trust || 0;
  const contacted = p.contacts.includes("agent:" + id);
  return <>
    <p>{t("Prioridad", "Priority")} · {ambitionText(ambitionOf(c, id))}
      {memory && <> · {trust < 0 ? t("Desconfianza", "Distrust") : trust > 0 ? t("Buena relación", "Good relationship") : t("Relación neutral", "Neutral relationship")}</>}
      {memory?.deal && <> · {t("Última firma", "Last signing")} {memory.deal.year}</>}
      {hasPromise(c, id) && <> · {t("Cambio de rol prometido", "Role change promised")} · {c.year}</>}
    </p>
    <div className="mn-pd-row">
    {own && (driver.contract?.role === "second" || lastResult(c, id)) &&
      <Btn onClick={() => run(x => askPaddock(x, x.teamId, "debrief", id))}>{t("Hablar con el piloto", "Talk to driver")}</Btn>}
    {canPromise(c, driver) &&
      <Btn onClick={() => run(x => askPaddock(x, x.teamId, "promise", id))}>{t("Prometer igualdad antes de fin de temporada", "Promise equal status by season end")}</Btn>}
    {own && hasPromise(c, id) && driver.contract?.role === "second" &&
      <Btn onClick={() => run(x => { setRole(x, id, "equal"); return { ok: true }; })}>{t("Dar igualdad ahora", "Grant equal status now")}</Btn>}
    {closed ? <strong>{t("Acuerdo firmado", "Agreement signed")}</strong> : <>
    <Btn disabled={contacted || p.contacts.length >= PADDOCK.contacts} onClick={() => run(x => askPaddock(x, x.teamId, "agent", id))}>
      {contacted ? t("Contactado", "Contacted") : t("Hablar con el agente", "Talk to agent")}
    </Btn>
    {p.rapport[id] && !c.market.talks[id]?.agreed && !c.market.talks[id]?.walked &&
      <Btn onClick={() => run(x => askPaddock(x, x.teamId, "role", id))}>{t("¿Y con otro rol?", "What about a different role?")}</Btn>}
    {!c.customSeason && <Btn gold disabled={earliest > c.year + 1 || c.market.talks[id]?.walked} onClick={() => negotiate(id)}>
      {earliest > c.year + 1 ? t("Disponible en ", "Eligible in ") + earliest : c.market.talks[id]?.agreed ? t("Revisar acuerdo", "Review deal") : t("Negociar", "Negotiate")}
    </Btn>}
    </>}
    </div>
  </>;
}

/** Whom to call and what to offer him. `chosen` and `choose` belong to the screen. */
export function NegotiationDesk({ run, negotiate, chosen, choose }) {
  const { career: c } = useManager();
  const pool = Object.values(c.world.drivers).filter(d => d.status !== "retired").sort((a, b) => b.rating - a.rating);
  const d = c.world.drivers[chosen] || pool[0];
  const seats = seatsFor(c, "next");
  return <section>
      <h2><IconHelmet /> {t("Mesa de negociación", "Negotiation desk")}</h2>
      <p>{t(`${c.year + 1} · ${seats.race}/2 titulares y ${seats.reserve}/1 reservas comprometidos`,
        `${c.year + 1} · ${seats.race}/2 race seats and ${seats.reserve}/1 reserve seats committed`)}</p>
      <select aria-label={t("Piloto", "Driver")} value={d?.id} onChange={e => choose(e.target.value)}>
        {pool.map(driver => <option key={driver.id} value={driver.id}>{driver.name} · {c.world.teams[driver.teamId]?.name || t("Sin equipo", "Unattached")}</option>)}
      </select>
      <DriverActions driver={d} run={run} negotiate={negotiate} />
    </section>;
}

function Transfers({ run, negotiate }) {
  const { career: c, go } = useManager();
  const [id, setId] = useState("");
  const p = c.paddock;
  const leads = Object.values(c.world.teams).filter(team => p.teams[team.id].lead);
  return <>
    <NegotiationDesk run={run} negotiate={negotiate} chosen={id} choose={setId} />
    <section>
      <h2><IconRadio /> {t("En el paddock", "Around the paddock")}</h2>
      {!leads.length && <p>{c.market.ai ? t("Los equipos han anunciado sus decisiones. Consulta los acuerdos en el historial.", "Teams have announced their decisions. See the deals in your history.") : t("Sin acercamientos por ahora.", "No approaches yet.")}</p>}
      {leads.map(team => {
        const lead = p.teams[team.id].lead;
        const driver = c.world.drivers[lead.driverId];
        const done = p.contacts.includes("verify:" + team.id);
        return <article key={team.id} className="mn-pd-lead">
          <TeamBadge team={team} />
          <div><small>{team.name} · {stageName(lead.stage)}</small><strong>{driver.name}</strong><small>{evidenceText(lead.stage)}</small></div>
          <div className="mn-pd-row">
            <Btn disabled={done || p.contacts.length >= PADDOCK.contacts} onClick={() => run(x => askPaddock(x, team.id, "verify"))}>{done ? t("Consultado", "Checked") : t("Contrastar", "Verify")}</Btn>
            <Btn onClick={() => setId(driver.id)}>{t("Seleccionar piloto", "Select driver")}</Btn>
          </div>
        </article>;
      })}
      <Btn onClick={() => go("market")}>{t("Ir al mercado", "Open market")}</Btn>
    </section>
  </>;
}

function Engineering({ run }) {
  const { career: c, go } = useManager();
  const [selection, select] = useState(c.teamId);
  const team = c.world.teams[selection] || c.world.teams[c.teamId];
  const own = team.id === c.teamId;
  const r = engineeringReport(c, team.id);
  const q = own && suggestedDesign(c, r.focus);
  const commission = x => startDesign(x, { part: q.part });
  return <>
    <section>
      <h2><IconTyre /> {t("Evolución del monoplaza", "Car development")}</h2>
      <select aria-label={t("Equipo", "Team")} value={team.id} onChange={e => select(e.target.value)}>
        {Object.values(c.world.teams).map(entry => <option key={entry.id} value={entry.id}>{entry.name} · {AREA[c.paddock.teams[entry.id].focus]()}</option>)}
      </select>
      <div className="mn-pd-row"><TeamBadge team={team} /><strong>{team.name}</strong> · {own ? t("Prioridad sugerida", "Suggested priority") : t("Prioridad rival", "Rival focus")} · {AREA[r.focus]()}</div>
      {r.seats.map(s => <article className="mn-pd-car" key={s.driverId}>
        <strong>{c.world.drivers[s.driverId].name}</strong>
        {Object.keys(AREA).map(key => <div key={key} className={key === r.focus ? "is-focus" : ""}>
          <small>{AREA[key]()}</small><meter min="0" max="100" value={s.car[key]} aria-label={AREA[key]()} /><b>{s.car[key].toFixed(1)}</b>
        </div>)}
      </article>)}
      <Btn onClick={() => run(x => askPaddock(x, team.id, "factory"))}>{t("¿Cómo va el desarrollo?", "How is development going?")}</Btn>
      {q && <div className="mn-pd-quote">
        <strong>{PART[q.part]()} · {q.target === "next" ? c.year + 1 : c.year}</strong>
        <p>{money(q.cost)} · {q.rounds} GP · {t("Riesgo", "Risk")} {Math.round(q.failure * 100)}% · {t("Ganancia prevista", "Expected gain")} +{q.expected.areas[r.focus] || 0}</p>
        {q.aeroCost && <p>{q.aeroCost.windTunnelRuns} {t("ensayos", "runs")} · {q.aeroCost.cfdItems} CFD</p>}
        <div className="mn-pd-row">
          {!q.blocked.length && <Btn gold onClick={() => run(commission)}>{t("Autorizar diseño", "Approve design")}</Btn>}
          <Btn onClick={() => go("car")}>{t("Revisar I+D", "Review R&D")}</Btn>
        </div>
      </div>}
    </section>
    <section>
      <h2>{t("Pruebas aerodinámicas", "Aero testing")}</h2>
      <p>{r.aero.active ? t(`Cupo del ${r.aero.percent}% · quedan ${r.aero.left.windTunnelRuns} ensayos y ${r.aero.left.cfdItems} geometrías CFD`,
        `${r.aero.percent}% allocation · ${r.aero.left.windTunnelRuns} runs and ${r.aero.left.cfdItems} CFD items left`) : t("Sin reparto por posición", "No position-based allocation")}</p>
      {[["windTunnel", t("Túnel de viento", "Wind tunnel"), r.tunnel], ["cfd", t("CPD · Simulación CFD", "Data centre · CFD"), r.cfd]].map(([key, label, value]) => {
        if (value === null) return null;
        const quote = own && upgradeQuote(c, key);
        const building = own && c.hq.buildings[key];
        return <div className="mn-pd-quote" key={key}>
          <strong>{label} · {value}%</strong>
          {own && <p>{t("Nivel", "Level")} {building.level} · {Math.round(building.condition)}% {t("estado", "condition")} {building.upgrade && " · " + building.upgrade.roundsLeft + " GP"}</p>}
          {quote && !quote.error && <Btn onClick={() => run(x => startUpgrade(x, key))}>{t("Ampliar", "Upgrade")} · {money(quote.cost)} · {quote.rounds} GP</Btn>}
        </div>;
      })}
      <Btn onClick={() => run(x => askPaddock(x, team.id, "resources"))}>{t("Consultar a aerodinámica", "Ask the aero department")}</Btn>
    </section>
  </>;
}

function Academy({ run, negotiate }) {
  const { career: c } = useManager();
  const a = c.paddock.academy;
  const [target, setTarget] = useState("");
  const [scout, setScout] = useState(0);
  const pool = Object.values(c.world.drivers).filter(d => d.teamId !== c.teamId && d.status !== "retired" && !a.reports[d.id])
    .sort((x, y) => Number(y.status === "junior") - Number(x.status === "junior") || x.age - y.age);
  const id = pool.some(d => d.id === target) ? target : pool[0]?.id;
  const reports = Object.keys(a.reports).filter(key => c.world.drivers[key]);
  const rivals = Object.entries(c.paddock.teams).filter(([, team]) => team.prospect && c.world.drivers[team.prospect.driverId]);
  return <>
    <section>
      <h2><IconHeadset /> {t("Red de ojeadores", "Scouting network")}</h2>
      <p>{t(`Cada informe necesita ${ACADEMY.observations} GP. El intervalo de potencial se afina con cada visita.`, `Each report takes ${ACADEMY.observations} GP. Each visit narrows the potential range.`)}</p>
      <select aria-label={t("Ojeador", "Scout")} value={scout} onChange={e => setScout(Number(e.target.value))}>
        {a.scouts.map((s, i) => <option key={i} value={i}>{s.name} · {Math.round(s.quality * 100)}% · {c.world.drivers[s.assignment]?.name || t("Libre", "Available")}</option>)}
      </select>
      <select aria-label={t("Piloto a observar", "Scouting target")} value={id || ""} onChange={e => setTarget(e.target.value)}>
        {pool.map(d => <option key={d.id} value={d.id}>{d.name} · {d.age} · {d.status === "junior" ? t("Promesa", "Prospect") : c.world.teams[d.teamId]?.name || t("Libre", "Free agent")}</option>)}
      </select>
      <Btn gold disabled={!id || !!a.scouts[scout].assignment || c.round >= c.world.races.length} onClick={() => run(x => assignScout(x, id, scout))}>
        {t("Encargar informe", "Commission report")} · {money(scoutingCost(c))}
      </Btn>
    </section>
    <section>
      <h2>{t("Academia", "Academy")} · {Object.keys(a.members).length}/{ACADEMY.capacity}</h2>
      <p>{t("Puedes incorporar promesas libres de hasta ", "You can enrol free prospects aged up to ")}{ACADEMY.maxAge}{t(" años tras el informe. Para competir necesitan un contrato.", " after scouting. A race contract is required to compete.")}</p>
      {c.mode === "strict" && <p>{t("En histórico, un piloto puede marcharse si recibe una oferta de su equipo real.", "In historical mode, a prospect can leave for their historical team.")}</p>}
      {reports.map(key => {
        const d = c.world.drivers[key], report = a.reports[key], member = a.members[key];
        return <article className="mn-pd-quote" key={key}>
          <strong>{d.name} · {d.age}</strong>
          <p>{a.scouts[report.scout].name} · {report.visits}/{ACADEMY.observations} GP</p>
          <p>{t("Nivel", "Rating")} {d.rating} · {t("Potencial", "Potential")} {report.complete ? Math.round(d.talent) : report.visits ? report.low + "–" + report.high : "?"}</p>
          {member ? <>
            <select aria-label={t("Entrenamiento", "Training")} value={member.focus} onChange={e => run(x => trainJunior(x, key, e.target.value))}>
              {Object.entries(programmes()).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
            <p>{member.sessions} GP · Δ {(d.rating - member.initial).toFixed(1)} · {member.sessions >= ACADEMY.readiness ? t("Evaluación completa", "Assessment complete") : t("En formación", "Training")}</p>
            <Btn onClick={() => run(x => releaseJunior(x, key))}>{t("Dar de baja", "Release prospect")}</Btn>
          </> : report.complete && !d.teamId && d.age <= ACADEMY.maxAge && !c.market.signed[key] && !c.market.precontracts?.[key] &&
            <Btn gold onClick={() => run(x => trainJunior(x, key, "pace"))}>{t("Incorporar a la academia", "Enrol in academy")} · {money(scoutingCost(c, true))}</Btn>}
          {report.complete && <DriverActions driver={d} run={run} negotiate={negotiate} />}
        </article>;
      })}
    </section>
    {!!rivals.length && <section>
      <h2>{t("Academias rivales", "Rival academies")}</h2>
      {rivals.map(([teamId, { prospect }]) => <article key={teamId} className="mn-pd-lead">
        <TeamBadge team={c.world.teams[teamId]} />
        <div><small>{c.world.teams[teamId].name} · {prospect.sessions} GP</small>
          <strong>{c.world.drivers[prospect.driverId].name}</strong> · {programmes()[prospect.focus]}</div>
        {!a.reports[prospect.driverId] && <Btn onClick={() => setTarget(prospect.driverId)}>{t("Seleccionar", "Select")}</Btn>}
      </article>)}
    </section>}
  </>;
}

/** What was said in private, and the contacts left to say more. */
export function ContactLog() {
  const { career: c } = useManager();
  const p = c.paddock;
  return <section className="mn-pd-chat">
    <h2><IconHeadset /> {t("Conversaciones", "Conversations")}</h2>
    <p>{t("Contactos privados disponibles", "Private contacts available")} · {PADDOCK.contacts - p.contacts.length}/{PADDOCK.contacts} {t("por GP", "per GP")}</p>
    {!p.history.length && <p>{t("Pregunta al equipo o llama a un representante para iniciar una conversación.", "Ask the team or call an agent to start a conversation.")}</p>}
    <div aria-live="polite" className="mn-pd-thread" key={p.history.length + "-" + p.history[0]?.topic}>
      {p.history.map((entry, i) => {
        const [question, author, reply] = conversation(c, entry);
        return <article key={i}>
          <small>{entry.year} · {entry.round ? "GP " + entry.round : t("Pretemporada", "Preseason")}</small>
          {question && <div className="mn-pd-ask">{question}</div>}
          <div className="mn-pd-reply"><strong>{author}</strong>{reply}</div>
        </article>;
      })}
    </div>
  </section>;
}

export default function Paddock() {
  const { career: c, act, section } = useManager();
  const [tab, setTab] = useState(section?.params?.tab || (c.customSeason ? "engineering" : "transfers"));
  const [negotiate, form] = useNegotiation();
  const [feedback, setFeedback] = useState("");
  const p = c.paddock;
  const run = fn => {
    const result = act(fn);
    const errors = { money: t("Saldo insuficiente.", "Insufficient funds."), full: t("Academia completa.", "Academy full."),
      slots: t("No quedan plazas de trabajo.", "No work slots available."), cap: t("Supera el techo de gasto.", "Exceeds the spending cap.") };
    setFeedback(result?.error ? errors[result.error] || t("Esta opción ya no está disponible.", "This option is no longer available.") : "");
  };
  const tabs = { ...(!c.customSeason && { transfers: t("Fichajes", "Transfers") }), engineering: t("Ingeniería", "Engineering"), academy: t("Ojeo y academia", "Scouting & academy") };
  if (!p) return null;
  const View = { transfers: Transfers, engineering: Engineering, academy: Academy }[tab] || Engineering;
  return <div className="mn-pd">
    <PageHeader title="Paddock" meta={t("Semilla", "Seed") + " · " + c.seed} />
    <div className="mn-pd-tabs">
      {Object.entries(tabs).map(([key, label]) => <button type="button" aria-pressed={tab === key} key={key} onClick={() => { setTab(key); setFeedback(""); }}>{label}</button>)}
    </div>
    {feedback && <p className="mn-error" role="alert">{feedback}</p>}
    <div className="mn-pd-grid">
      <div><View run={run} negotiate={negotiate} /></div>
      <ContactLog />
    </div>
    {form}
  </div>;
}
