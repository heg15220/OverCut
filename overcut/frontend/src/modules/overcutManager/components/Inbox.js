/**
 * The inbox (RF-INB-01, RF-INB-02): messages, the decisions some of them are
 * waiting for - each answer with its typed effects - and the season's real
 * history, delivered on its date with its source. Styles: ./styles/inbox.css.
 */

import React, { useEffect, useRef, useState } from "react";
import { isPendingDecision, markAllRead, markRead } from "../engine/inbox";
import { resolveEvent } from "../engine/events";
import { raceReportOf } from "../engine/teamReports";
import { ContractButton, contractAmount } from "./Contract";
import { PersonMark } from "./talk/PersonHeader";
import Thread, { threadsOf, whenText } from "./talk/Thread";
import { lineText, personName } from "./talk/words";
import { useManager } from "./context";
import { Badge, EmptyState, PageHeader, Panel, Tabs } from "./atoms";
import { IconAlert, IconArrowDown, IconArrowUp, IconCheck, IconInbox, IconTyre, IconWallet } from "./icons";
import { IconArrowLeft, IconBook, IconExternal, IconFork, IconHelmet, IconFlag, IconTrophy } from "./icons";
import { liveBriefs, LiveBrief, RaceReport, Objectives, Links } from "./InboxReports";
import { effectsOf } from "./eventEffects";
import { AREA, FINANCE_INBOX, eventOutcome, eventText, historyLabel, inboxBody, inboxTitle, money, shortDate, t } from "./texts";
import "./styles/inbox.css";

const ALERTS = new Set(["board-warning", "investors-warning", "sacked", "investors-out", "bankrupt", "part-damage", "unit-penalty", "cost-cap-breach", "cost-cap-fine", "rd-failed", "design-failed", "design-warning"]);
const FINANCE = new Set(["sponsor-offers", "sponsor-deal", "sponsor-bonus", "board-midseason", "mandate-review", "mandate-result", "prize-instalment", "race-income", "cost-cap-breach", "objectives"]);
const CAR = new Set(["rd-done", "design-done", "parts-built", "upgrade-done", "upgrade-start", "hq-upgrade"]);

/** Which shelf a message sits on: a decision, history, a warning, or the rest of the team's mail. */
export const inboxCategory = (item) => {
  if (item.live || item.kind === "race-report") return "report";
  if (item.kind === "event") return "decision";
  if (item.kind === "history-event") return "history";
  if (ALERTS.has(item.kind)) return "alert";
  return "team";
};

const iconFor = (item) => {
  if (item.kind === "track") return IconFlag;
  if (item.kind === "operations") return IconWallet;
  if (["lineup", "talks-closed", "rival-bid", "clause-exit", "clause-option"].includes(item.kind)) return IconHelmet;
  if (item.kind === "race-report") return IconTrophy;
  const category = inboxCategory(item);
  if (category === "decision") return IconFork;
  if (category === "history") return IconBook;
  if (category === "alert") return IconAlert;
  if (FINANCE.has(item.kind)) return IconWallet;
  if (CAR.has(item.kind)) return IconTyre;
  return IconInbox;
};

const sender = item => {
  if (item.kind === "history-event") return historyLabel(item);
  if (item.kind === "event") return item.event.resolved ? t("Decidido", "Decided") : t("Decisión pendiente", "Pending decision");
  if (item.kind === "race-report") return t("Informe de carrera", "Race report");
  if (item.kind === "track") return t("Muro de boxes", "Pit wall");
  if (item.kind === "lineup" || ["expiring","market-open","talks-closed","rival-bid","clause-exit","clause-option"].includes(item.kind)) return t("Dirección deportiva", "Sporting director");
  if (["objectives","board-warning","board-midseason","mandate-review","mandate-result","welcome"].includes(item.kind)) return t("Directiva", "Board");
  if (FINANCE.has(item.kind) || item.kind === "operations") return t("Operaciones", "Operations");
  if (CAR.has(item.kind) || ["part-damage","unit-penalty","design-failed","design-warning","rd-failed"].includes(item.kind)) return t("Ingeniería", "Engineering");
  return t("Equipo", "Team");
};

/** The title without the history label in front of it (the label is drawn as a badge). */
const titleOf = (career, item) => {
  if (item.live) return item.title;
  const title = inboxTitle(career, item);
  if (item.kind !== "history-event") return title;
  const [, ...rest] = title.split(" · ");
  return rest.join(" · ") || title;
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** One effect of an answer, as a quiet chip: what moves and which way. */
export const EffectChip = ({ effect, career }) => {
  const name = (id) => career.world.drivers[id]?.name?.split(" ").slice(-1)[0] || "";
  const Arrow = effect.dir > 0 ? IconArrowUp : effect.dir < 0 ? IconArrowDown : null;
  let label;
  switch (effect.type) {
    case "money":
      label = effect.amount
        ? `${effect.dir < 0 ? "−" : "+"}${money(effect.amount)}${effect.perRace ? t(" por GP", " per GP") : effect.perYear ? t(" al año", " a year") : ""}`
        : t("Ingreso", "Income");
      break;
    case "morale":
      label = effect.who ? t(`Moral de ${name(effect.who)}`, `${name(effect.who)}'s morale`) : t("Moral de los pilotos", "Drivers' morale");
      break;
    case "confidence":
      label = t("Confianza de la directiva", "Board confidence");
      break;
    case "car":
      label = AREA[effect.area] ? AREA[effect.area]() : t("Rendimiento del coche", "Car performance");
      break;
    case "reliability":
      label = t("Fiabilidad", "Reliability");
      break;
    case "facility":
      label = t("Fábrica +1 nivel", "Factory +1 level");
      break;
    case "fans":
      label = t("Afición", "Fans");
      break;
    case "target":
      label = t("Objetivo de constructores más alto", "Higher constructors' target");
      break;
    case "uncertain":
      label = t("Resultado incierto", "Uncertain outcome");
      break;
    case "deadline":
      label = t("Se revisa a final de temporada", "Reviewed at season end");
      break;
    case "departure":
      label = effect.staff ? t("Sale el director técnico", "The technical director leaves") : t(`${name(effect.who)} se va a final de año`, `${name(effect.who)} leaves at season end`);
      break;
    case "scouting":
      label = t("Conoces su techo", "You learn his ceiling");
      break;
    case "role":
      label = t("Ambos con el mismo trato", "Equal status for both");
      break;
    default:
      label = effect.type;
  }
  const tone = effect.type === "money" ? (effect.dir < 0 ? "neg" : "pos") : effect.type === "uncertain" || effect.type === "deadline" ? "warn" : effect.type === "target" || effect.type === "departure" ? "neg" : effect.dir > 0 ? "pos" : effect.dir < 0 ? "neg" : "neutral";
  const showArrow = Arrow && !["money", "facility", "target", "departure", "scouting", "role"].includes(effect.type);
  return (
    <span className={`mn-ib-effect is-${tone}`}>
      {showArrow && <Arrow size={12} />}
      {label}
    </span>
  );
};

/** The answers to a dilemma, each with what it will change; the outcome once answered. */
export function EventChoices({ item, onDone }) {
  const { career, act } = useManager();
  const text = eventText(career, item.event);
  if (item.event.resolved) {
    const chosen = text.options[item.event.resolved.option] || item.event.resolved.option;
    return (
      <div className="mn-ib-outcome">
        <IconCheck size={16} />
        <div>
          <small>{t("Tu decisión", "Your decision")}</small>
          <strong>{chosen}</strong>
          {eventOutcome(item.event) && <p>{eventOutcome(item.event)}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="mn-ib-choices" role="group" aria-label={t("Opciones", "Options")}>
      {item.event.options.map((option) => {
        const effects = effectsOf(item.event, option);
        const decide = () => {
          act((c) => resolveEvent(c, item.id, option));
          onDone?.();
        };
        const content = (
          <>
            <strong>{text.options[option] || option}</strong>
            <span className="mn-ib-choice__effects">
              {effects.length ? effects.map((effect, index) => <EffectChip key={index} effect={effect} career={career} />) : <span className="mn-ib-effect is-neutral">{t("Sin cambios", "No change")}</span>}
            </span>
          </>
        );
        if (item.event.template === "sponsor-offer" && option !== "decline") {
          const counter = option === "negotiate";
          const amount = effects.find(effect => effect.type === "money").amount;
          return <ContractButton key={option} className="mn-ib-choice" kind="sponsor"
            team={career.world.teams[career.teamId]} manager={career.managerName} year={career.year}
            title={counter ? t("Contraoferta de patrocinio", "Sponsorship counteroffer") : t("Contrato de patrocinio", "Sponsorship agreement")}
            party={counter ? t("Si el patrocinador acepta, el acuerdo entra en vigor de inmediato. Si rechaza la propuesta, se retira.",
              "The deal takes effect immediately if the sponsor accepts. Otherwise the sponsor walks away.")
              : t("El patrocinador tendrá presencia en el monoplaza hasta final de temporada.", "The sponsor will appear on the car until the end of the season.")}
            terms={[[t("Hasta final de", "Through season"), career.year],
              [t("Por GP", "Per GP"), contractAmount(amount)]]}
            action={counter ? t("Enviar contraoferta", "Send counteroffer") : undefined}
            onSign={decide}>{content}</ContractButton>;
        }
        return <button type="button" key={option} className="mn-ib-choice" onClick={decide}>{content}</button>;
      })}
    </div>
  );
}

function Message({ career, item, onBack }) {
  const category = inboxCategory(item);
  const source = item.kind === "history-event" ? FINANCE_INBOX["history-event"].source(career, item) : null;
  const when = item.live ? t("Actualizado con tu partida", "Current save") : item.date
    ? `${shortDate(item.date)} · ${item.year}` : `${t("Ronda", "Round")} ${item.round + 1} · ${item.year}`;
  const badge = {
    decision: item.event?.resolved ? <Badge tone="neutral">{t("Decidido", "Decided")}</Badge> : <Badge tone="warn" dot>{t("Decisión pendiente", "Decision pending")}</Badge>,
    history: <Badge tone={item.sensitive ? "neutral" : "info"}>{historyLabel(item)}</Badge>,
    report: <Badge tone="accent">{sender(item)}</Badge>,
    alert: <Badge tone="neg" dot>{t("Aviso", "Warning")}</Badge>,
    team: <Badge tone="neutral">{sender(item)}</Badge>,
  }[category];
  return (
    <article className={`mn-ib-message is-${category}`}>
      <button type="button" className="mn-ib-message__back mn-btn mn-btn--ghost mn-btn--sm" onClick={onBack}>
        <IconArrowLeft size={16} />
        {t("Mensajes", "Messages")}
      </button>
      <header className="mn-ib-message__head">
        <div className="mn-ib-message__tags">
          {badge}
          <span className="mn-ib-message__when">{when}</span>
        </div>
        <h2>{titleOf(career, item)}</h2>
      </header>
      {item.live ? <LiveBrief career={career} kind={item.kind} /> :
        <p className="mn-ib-message__body">{inboxBody(career, item)}</p>}
      {item.kind === "race-report" && <RaceReport report={item.report} />}
      {item.kind === "objectives" && item.year === career.year && <Objectives career={career} />}
      {item.kind === "history-event" && !item.sensitive &&
        <aside className="mn-ib-note">{t("Esta nota describe la temporada real. Consulta los informes de carrera para ver los resultados de tu partida.",
          "This note describes the real season. Race reports show the results of your save.")}</aside>}
      {CAR.has(item.kind) && <Links links={[["car",t("Coche","Car")]]} />}
      {FINANCE.has(item.kind) && <Links links={[["budget",t("Presupuesto","Budget")]]} />}
      {["market-open","expiring","talks-closed","rival-bid","clause-exit","clause-option"].includes(item.kind) && <Links links={[["market",t("Mercado","Market")]]} />}
      {item.kind === "event" && <EventChoices item={item} />}
      {source && (
        <a className="mn-ib-source" href={source} target="_blank" rel="noopener noreferrer">
          <IconExternal size={16} />
          <span>
            {t("Fuente", "Source")}: {hostOf(source)}
          </span>
        </a>
      )}
    </article>
  );
}

const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const waitingForReply = isPendingDecision;
const previewOf = (career, item) => item.preview || inboxBody(career, item);

export default function Inbox() {
  const { career, act, section } = useManager();
  const linkedId = section?.params?.inboxId ?? section?.params?.id;
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(linkedId);
  const [reading, setReading] = useState(!!linkedId);
  const grid = useRef(null);
  useEffect(() => {
    if (!reading || !window.matchMedia) return undefined;
    const landscape = window.matchMedia("(max-width: 900px) and (max-height: 500px)");
    const showReader = () => {
      if (window.innerWidth <= 900) grid.current?.scrollIntoView?.({ block: "start" });
    };
    const frame = window.requestAnimationFrame(showReader);
    landscape.addEventListener?.("change", showReader);
    return () => {
      window.cancelAnimationFrame(frame);
      landscape.removeEventListener?.("change", showReader);
    };
  }, [reading, openId]);
  const mail = career.inbox.map(item => item.kind === "race-report" ? { ...item, report: raceReportOf(career, item) } : item);
  const linked = mail.find(item => item.id === linkedId);
  useEffect(() => {
    if (linked && !linked.read) act(c => markRead(c, linked.id));
  }, [linked, act]);

  const briefs = liveBriefs(career);
  const urgent = mail.filter(item => waitingForReply(item) || (!item.read && inboxCategory(item) === "alert"));
  const rest = mail.filter(item => !urgent.includes(item));
  const recent = rest.find(item => item.kind === "race-report" && item.year === career.year && !item.read);
  const ordered = [...urgent, ...(recent ? [recent] : []), ...briefs, ...rest.filter(item => item !== recent)];
  const term = normalize(query.trim());
  const matches = term ? ordered.filter(item => normalize([
    sender(item), titleOf(career, item), previewOf(career, item), item.year,
    item.date && shortDate(item.date), item.report?.fastest, item.report?.pole,
  ].join(" ")).includes(term)) : ordered;
  const tabs = [
    ["all", t("Todo", "All")],
    ["people", t("Personas", "People")],
    ["report", t("Informes", "Reports")],
    ["decision", t("Decisiones", "Decisions")],
    ["team", t("Equipo", "Team")],
    ["history", t("Historia", "History")],
  ];
  const byCategory = category => category === "all" ? matches : matches.filter(item =>
    inboxCategory(item) === category || (category === "team" && inboxCategory(item) === "alert"));
  // People first: what somebody said to you is not one more report (GESTION-VIVA §9.2).
  const threads = threadsOf(career).filter(({ person, parts }) => !term || normalize([personName(career, person), ...parts.flatMap(part => part.lines.map(line => lineText(career, line).text))].join(" ")).includes(term));
  const talks = ["all", "people"].includes(filter) ? threads : [];
  const list = filter === "people" ? [] : byCategory(filter);
  const waitingNow = list.filter(waitingForReply);
  const groups = [
    { id: "waiting", name: t("Por resolver", "To decide"), items: waitingNow },
    { id: "people", name: t("Personas", "People"), items: talks },
    { id: "mail", name: t("Informes y avisos", "Reports and notices"), items: list.filter(item => !waitingNow.includes(item)) },
  ].filter(group => group.items.length);
  const all = groups.flatMap(group => group.items);
  const open = all.find(item => item.id === openId) || all[0];
  const choose = item => {
    setOpenId(item.id);
    setReading(true);
    if (!item.read && !item.person) act(c => markRead(c, item.id));
  };
  const unread = mail.filter(item => !item.read).length;
  const pending = mail.filter(waitingForReply).length;
  const meta = [
    t(`${unread} sin leer`, `${unread} unread`),
    pending ? t(`${pending} por resolver`, `${pending} pending`) : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="mn-ib" data-view={reading && open ? "message" : "list"}>
      <PageHeader title={t("Mensajes", "Messages")} meta={meta} actions={
        <button type="button" className="mn-btn mn-btn--ghost mn-btn--sm" onClick={() => act(c => markAllRead(c))} disabled={!unread}>
          <IconCheck size={16} />{t("Marcar todo como leído", "Mark all as read")}
        </button>
      } />
      <div className="mn-ib__grid" ref={grid}>
        <Panel flush className="mn-ib__list">
          <div className="mn-ib__tabs">
            <input type="search" value={query} aria-label={t("Buscar en los mensajes","Search messages")}
              placeholder={t("Buscar por piloto, GP o asunto…","Search driver, GP or subject…")}
              onChange={event => { setQuery(event.target.value); setOpenId(null); setReading(false); }} />
            <Tabs label={t("Filtrar", "Filter")} value={filter}
              onChange={value => { setFilter(value); setOpenId(null); setReading(false); }}
              options={tabs.map(([value, name]) => ({ value, label: name, count: value === "people" ? threads.length : byCategory(value).length + (value === "all" ? threads.length : 0) }))} />
          </div>
          {all.length ? (
            <div className="mn-ib-rows" key={filter}>
            {groups.map(group => <section key={group.id} aria-label={group.name}>
            {groups.length > 1 && <h2>{group.name}</h2>}
            <ul>
              {group.items.map(item => {
                if (item.person) {
                  const said = lineText(career, item.last).text;
                  return (
                    <li key={item.id}>
                      <button type="button" className={`mn-ib-row is-person${open?.id === item.id ? " is-open" : ""}`} onClick={() => choose(item)} aria-current={open?.id === item.id ? "true" : undefined}>
                        <PersonMark career={career} person={item.person} size={44} />
                        <span className="mn-ib-row__copy">
                          <span className="mn-ib-row__title">{personName(career, item.person)}</span>
                          <span className="mn-ib-row__preview">{item.last.who === "me" ? `${t("Tú", "You")}: ${said}` : said}</span>
                        </span>
                        <span className="mn-ib-row__meta">{whenText(career, item.at)}</span>
                      </button>
                    </li>
                  );
                }
                const Icon = iconFor(item);
                const category = inboxCategory(item);
                const waiting = waitingForReply(item);
                const selected = open?.id === item.id;
                return (
                  <li key={item.id}>
                    <button type="button" className={`mn-ib-row is-${category}${waiting ? " is-waiting" : ""}${item.read ? "" : " is-unread"}${selected ? " is-open" : ""}`}
                      onClick={() => choose(item)} aria-current={selected ? "true" : undefined}>
                      <i className="mn-ib-row__dot" aria-label={item.read ? undefined : t("Sin leer", "Unread")} />
                      <Icon size={19} className="mn-ib-row__icon" />
                      <span className="mn-ib-row__copy">
                        <span className="mn-ib-row__from">{sender(item)}</span>
                        <span className="mn-ib-row__title">{titleOf(career, item)}</span>
                        <span className="mn-ib-row__preview">{previewOf(career, item)}</span>
                      </span>
                      <span className="mn-ib-row__meta">
                        {item.live ? null : item.date ? shortDate(item.date) : `R${item.round + 1}`}
                        {!item.live && item.year !== career.year && <small>{item.year}</small>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            </section>)}
            </div>
          ) : (
            <EmptyState compact title={t("Sin mensajes", "No messages")} body={term ? t("Prueba con otro término o filtro.", "Try another search or filter.") : t("Los mensajes llegan a medida que avanza la temporada.", "Messages arrive as the season progresses.")} />
          )}
        </Panel>
        <Panel className="mn-ib__reader">
          {open?.person ? <>
            <button type="button" className="mn-ib-message__back mn-btn mn-btn--ghost mn-btn--sm" onClick={() => setReading(false)}><IconArrowLeft size={16} />{t("Mensajes", "Messages")}</button>
            <Thread key={open.id} thread={open} />
          </> : open ? <Message key={open.id} career={career} item={open} onBack={() => setReading(false)} /> : <EmptyState title={t("Elige un mensaje", "Pick a message")} />}
        </Panel>
      </div>
    </div>
  );
}
