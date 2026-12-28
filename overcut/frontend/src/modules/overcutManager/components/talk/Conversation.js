/**
 * The one conversation of the game (GESTION-VIVA §9.2, §9.3; RF-INB-04, RNF-09), opened over whatever section the player is
 * in: a panel on the right, the whole screen on a phone, and a sheet beside it when there is a deal. Everything can be done
 * with the buttons; free text is an extra. Escape closes it and accepts nothing.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import balance from "../../data/balance/gestion.json";
import { contactsLeft } from "../../engine/gestion/acts";
import { MARKET } from "../../engine/marketAI";
import { partyOf } from "../../engine/gestion/registry";
import { IDLE_ACTS, refKind } from "../../engine/gestion/dialogue/contract";
import { viewDeal } from "../../engine/gestion/deals";
import { racingNow } from "../../engine/gestion/relations";
import { Layer, TeamBadge, useDialog, useLayerHost } from "../atoms";
import { showSignature } from "../signature";
import { useManager } from "../context";
import { IconClose } from "../icons";
import { DUR, reducedMotion } from "../motion";
import { t } from "../texts";
import Composer from "./Composer";
import ConfirmSheet from "./ConfirmSheet";
import DealSheet, { paperOf } from "./DealSheet";
import IntentCard, { ActSummary, NoPromise } from "./IntentCard";
import { ModelNotice, ModelSheet } from "./ModelPanel";
import PersonHeader, { PersonMark, jobOf } from "./PersonHeader";
import TermsTable from "./TermsTable";
import Transcript from "./Transcript";
import { PromiseEditor, tidyTerms } from "./TermsEditor";
import { ACT_TITLE, problemText } from "./texts";
import useConversation from "./useConversation";
import { isReal, personName, words } from "./words";
import { wakeModel } from "./model";
import "../styles/talk.css";
import "../styles/deal.css";

/** After this long without an answer, the player may take the written one. */
const HURRY_MS = 4000;
const HIDDEN = new Set(["unclear", "off_topic", "propose", "accept", "ultimatum"]);
/** Questions in sight; the rest are one step away. */
const SHOWN = 3;

/** Buttons that say what they do instead of quoting a line. */
const SAYS = { remind: () => t("Recordarle lo pactado", "Remind him of the deal"), apologise: () => t("Pedirle disculpas", "Apologise") };

/** One kind of answer: its name and its buttons. */
const Says = ({ label, children, className = "" }) => (
  <div className={`oc-says ${className}`} role="group" aria-label={label}>
    <span className="oc-says__name" aria-hidden="true">{label}</span>
    <div>{children}</div>
  </div>
);

/** Who the other side is told about: the rivals that could be named. */
const RivalPicker = ({ career, onPick }) => (
  <div className="oc-rivals" role="group" aria-label={t("¿Quién está interesado?", "Who is interested?")}>
    {Object.values(career.world.teams).filter((team) => team.id !== career.teamId && team.drivers.some((id) => racingNow(career, `driver:${id}`))).map((team) => (
      <button type="button" key={team.id} onClick={() => onPick(`team:${team.id}`)}><TeamBadge team={team} size={22} />{team.name}</button>
    ))}
  </div>
);

export default function Conversation({ convId, onClose }) {
  const { career } = useManager();
  const talk = useConversation(convId);
  const { conv, lines, legal, phase, stream, card, problem } = talk;
  const [anchor, host] = useLayerHost(true);
  const panel = useRef(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(null); // promise | rival
  const [draft, setDraft] = useState({});
  const [asking, setAsking] = useState(false); // confirm before leaving the table
  const [installing, setInstalling] = useState(false);
  const [late, setLate] = useState(false);
  const said = useRef([]);
  const [more, setMore] = useState(false);
  const [side, setSide] = useState("talk"); // on a phone, a deal shows one side at a time
  const view = conv?.dealId ? viewDeal(career, conv.dealId) : null;
  const seen = useRef(view);
  if (view) seen.current = view;
  const patience = useRef(view?.patience ?? null);
  const [terms, setTerms] = useState(() => (conv && partyOf(conv.type)?.draft?.(career, conv)) || { ...(view?.theirs || {}), ...(view?.mine || {}) });
  const busy = phase !== "idle";
  const wait = view?.type === "driver_deal" ? MARKET.negotiation.cooldown : balance.deal.cooldownTicks;
  const actor = conv?.actor;

  // Panel in, panel out: it leaves from wherever it is.
  const close = useCallback(() => {
    const node = panel.current;
    if (!node?.animate || reducedMotion()) {
      onClose();
      return;
    }
    const at = window.getComputedStyle(node).transform;
    const out = node.animate([{ transform: at === "none" ? "none" : at, opacity: 1 }, { transform: "translateX(48px)", opacity: 0 }], { duration: DUR[2], easing: "cubic-bezier(0.2,0.7,0.2,1)", fill: "forwards" });
    out.onfinish = onClose;
  }, [onClose]);
  useDialog(panel, { open: true, ready: Boolean(host), onClose: close, focus: (node) => node.querySelector("h2") });

  // The 3D scene behind keeps its last frame: it and the model would share one graphics card (GESTION-VIVA §10.1).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("oc-still");
    return () => root.classList.remove("oc-still");
  }, []);
  useEffect(() => {
    const control = new AbortController();
    wakeModel({ signal: control.signal });
    return () => control.abort();
  }, []);
  useEffect(() => {
    setLate(false);
    if (phase === "idle") return undefined;
    const timer = window.setTimeout(() => setLate(true), HURRY_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (!conv) return null;
  const name = personName(career, actor);
  const over = conv.closed !== null;
  const act = (one) => {
    const result = talk.say(one);
    setOpen(null);
    const agreed = result?.reactions?.some((entry) => entry.outcome === "agreed");
    if (agreed && seen.current) showSignature(paperOf(career, seen.current, one.act === "accept" ? seen.current.theirs : one.terms, name));
    if (result?.reactions?.length) setSide("talk");
  };
  const confirmed = (acts) => {
    const result = talk.confirm(acts);
    if (result?.reactions?.length) setText("");
    if (result?.reactions?.some((entry) => entry.outcome === "agreed") && seen.current) {
      const offer = [...acts].reverse().find((entry) => entry.terms);
      showSignature(paperOf(career, seen.current, offer?.terms || seen.current.theirs, name));
    }
  };
  const send = async (message) => {
    if (await talk.write(message)) setText("");
  };

  // What has not been asked yet comes first; the rest waits behind "more".
  // While somebody answers nothing moves under the pointer.
  if (!busy) said.current = lines.filter((line) => line.who === "me" && ["ask", "small_talk"].includes(line.act)).map((line) => line.reason || line.act);
  const asks = legal.filter((entry) => ["ask", "small_talk"].includes(entry.act)).map((entry) => [said.current.lastIndexOf(entry.topic || entry.act), entry]).sort((a, b) => a[0] - b[0]).map(([, entry]) => entry);
  const rest = legal.filter((entry) => !["ask", "small_talk"].includes(entry.act) && !HIDDEN.has(entry.act) && entry.act !== "promise" && !(entry.act === "walk" && !view));
  const says = rest.filter((entry) => !IDLE_ACTS.includes(entry.act));
  const idle = rest.filter((entry) => IDLE_ACTS.includes(entry.act));
  const promise = legal.find((entry) => entry.act === "promise");
  const press = (entry) => {
    if (entry.act === "walk") setAsking(true);
    else if (entry.target === "any") setOpen(open === "rival" ? null : "rival");
    else act({ act: entry.act, ...(entry.topic ? { topic: entry.topic } : {}), ...(entry.option ? { option: entry.option } : {}), ...(entry.target ? { target: entry.target } : {}) });
  };
  const chip = (entry) => (
    <button type="button" key={`${entry.act}|${entry.topic || ""}|${entry.option || ""}`} className={`oc-say is-${entry.act}`} disabled={busy} onClick={() => press(entry)}>
      {SAYS[entry.act]?.() || words(career, entry.label.key, entry.label.slots) || ACT_TITLE[entry.act]?.()}
      {entry.cost?.contacts > 0 && <small>{t("1 contacto", "1 contact")}</small>}
    </button>
  );
  const ready = Object.keys(tidyTerms(draft)).length > 0;
  const waiting = phase === "reading" ? t("Leyendo lo que has escrito", "Reading what you wrote") : phase === "answering" ? t(`${name} está respondiendo`, `${name} is answering`) : null;

  return (
    <>
      <span ref={anchor} hidden />
      <Layer host={host}>
        <div className="oc-talk-layer" style={{ position: "absolute", inset: 0 }} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
          <div ref={panel} className={`oc-talk${view ? " has-deal" : ""} is-${side}${busy ? " is-thinking" : ""}`} role="dialog" aria-modal="true" aria-labelledby="oc-talk-name" tabIndex={-1}>
            <div className="oc-talk__main">
              <PersonHeader career={career} person={actor} titleId="oc-talk-name">
                <button type="button" className="mn-icon-btn oc-talk__close" onClick={close} aria-label={t("Cerrar la conversación", "Close the conversation")}><IconClose size={20} /></button>
              </PersonHeader>
              {view && (
                <div className="oc-talk__sides" role="group" aria-label={t("Qué ver", "What to see")}>
                  <button type="button" aria-pressed={side === "talk"} onClick={() => setSide("talk")}>{t("Conversación", "Conversation")}</button>
                  <button type="button" aria-pressed={side === "deal"} onClick={() => setSide("deal")}>{t("Hoja del trato", "Deal sheet")}</button>
                </div>
              )}
              {conv.cast.length > 0 && <p className="oc-talk__cast">{t("También está", "Also here:")} {conv.cast.map((ref) => `${personName(career, ref)}, ${jobOf(career, ref).toLowerCase()}`).join(" · ")}</p>}
              {view && <TermsTable career={career} view={view} them={name.split(" ").pop()} start={patience.current} />}
              <Transcript career={career} lines={lines} stream={stream} streamed={talk.streamed} busy={busy} actor={actor} waiting={waiting} mark={<PersonMark career={career} person={actor} size={40} />} />
              <div className="oc-talk__foot">
                {busy && late && <button type="button" className="mn-btn oc-talk__hurry" onClick={talk.hurry}>{phase === "reading" ? t("Dejarlo y usar las respuestas", "Stop and use the answers") : t("Usar respuesta rápida", "Use the quick answer")}</button>}
                {problem && (
                  <div className="oc-talk__problem" role="alert">
                    {problem.reason !== "unpromised" && <p>{problem.reason === "stopped" ? t("La conversación ha terminado antes de decir esto:", "The conversation ended before this was said:") : problemText(problem.reason)}</p>}
                    {problem.vow && open !== "promise" && <NoPromise onPromise={promise ? () => setOpen("promise") : null} />}
                    {problem.acts?.map((entry, index) => <ActSummary key={index} career={career} act={entry} />)}
                    {(problem.leftovers || []).map((left, index) => <q key={index}>{left.text.replace(/\{[a-z_0-9]+\}/g, "…")}</q>)}
                    <button type="button" className="mn-icon-btn" onClick={talk.dismiss} aria-label={t("Entendido", "Got it")}><IconClose size={16} /></button>
                  </div>
                )}
                {card ? (
                  <IntentCard career={career} card={card} onConfirm={confirmed} onPromise={promise ? () => { setText(talk.correct()); setOpen("promise"); } : null} onCorrect={() => { setText(talk.correct()); window.requestAnimationFrame(() => panel.current?.querySelector("textarea")?.focus()); }} />
                ) : over ? (
                  <div className="oc-talk__over">
                    <p>{t("La conversación ha terminado.", "The conversation is over.")}</p>
                    <button type="button" className="mn-btn mn-btn--primary" onClick={close}>{t("Volver", "Go back")}</button>
                  </div>
                ) : open === "promise" && promise ? (
                  <section className="oc-card is-paper" aria-label={ACT_TITLE.promise()}>
                    <h3>{ACT_TITLE.promise()}</h3>
                    <PromiseEditor career={career} terms={promise.terms} value={draft} onChange={setDraft} />
                    <p className="oc-card__flag">{t("Si no lo cumples, se resienten su confianza y su moral.", "If you do not keep it, his trust and his morale will suffer.")}</p>
                    <div className="oc-card__actions">
                      <button type="button" className="mn-btn mn-btn--primary" disabled={!ready || busy} onClick={() => { talk.dismiss(); act({ act: "promise", terms: tidyTerms(draft) }); setDraft({}); }}>{t("Dar mi palabra", "Give my word")}</button>
                      <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setOpen(null)}>{t("Mejor no", "Better not")}</button>
                    </div>
                  </section>
                ) : (
                  <>
                    {open === "rival" && <RivalPicker career={career} onPick={(target) => act({ act: "cite_rival", target })} />}
                    {asks.length > 0 && (
                      <Says label={t("Preguntar", "Ask")}>
                        {(more ? asks : asks.slice(0, SHOWN)).map(chip)}
                        {asks.length > SHOWN && <button type="button" className="oc-say is-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? t("Menos", "Fewer") : t(`Otras ${asks.length - SHOWN}`, `${asks.length - SHOWN} more`)}</button>}
                      </Says>
                    )}
                    {(promise || says.length > 0) && (
                      <Says label={t("Decidir", "Decide")} className="is-firm">
                        {promise && <button type="button" className="oc-say is-promise" disabled={busy} onClick={() => setOpen("promise")}>{t("Prometerle algo", "Promise something")}</button>}
                        {says.map(chip)}
                      </Says>
                    )}
                    <Says label={t("Cerrar", "Wrap up")} className="is-quiet">
                      {idle.map(chip)}
                      <button type="button" className="oc-say" disabled={busy} onClick={() => { talk.end(); close(); }}>{t("Dejarlo aquí", "Leave it there")}</button>
                    </Says>
                    <Composer value={text} onChange={setText} onSend={send} busy={busy} name={name} onActivate={() => setInstalling(true)} />
                  </>
                )}
                <p className="oc-talk__note">
                  <strong>{t("Diálogo ficticio", "Fictional dialogue")}</strong>
                  {isReal(career, actor) && <span>{t("Lo escribe el juego. No es una cita.", "Written by the game. It is not a quote.")}</span>}
                  {legal.some((entry) => entry.cost?.contacts) && <span>{contactsLeft(career) === 1 ? t("1 contacto esta semana", "1 contact this week") : t(`${contactsLeft(career)} contactos esta semana`, `${contactsLeft(career)} contacts this week`)}</span>}
                </p>
                <ModelNotice />
              </div>
            </div>
            {view && !over && <DealSheet career={career} view={view} legal={legal} name={name} draft={terms} onDraft={setTerms} onAct={act} busy={busy} />}
          </div>
        </div>
        <ConfirmSheet open={asking} onClose={() => setAsking(false)} title={t("¿Dejar la mesa?", "Leave the table?")} confirmLabel={t("Dejar la mesa", "Leave the table")}
          consequences={[t("Se pierde todo lo hablado en este trato.", "Everything agreed so far in this deal is lost."), t(`No volverá a sentarse contigo hasta dentro de ${wait} carreras.`, `They will not sit down with you again for ${wait} races.`), refKind(actor) !== "sponsor" && t("La relación se resiente un poco.", "The relationship suffers a little.")]}
          onConfirm={() => act({ act: "walk" })} />
      </Layer>
      <ModelSheet open={installing} onClose={() => setInstalling(false)} />
    </>
  );
}
