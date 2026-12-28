/**
 * "The game has understood" (GESTION-VIVA §8.1, §9.2; RF-INB-04). Up to three acts in one card, one click for all of them,
 * and what nobody understood in plain sight. Nothing in here has happened yet. What binds is on paper; the rest, on blue.
 */

import React, { useEffect, useRef } from "react";
import { CLAUSE_PARAMS } from "../../engine/gestion/dialogue/contract";
import { t } from "../texts";
import { ACT_TITLE, CLAUSE, PARAM, PARAM_VALUE, TERM, YEARS_PROMISE, roundName } from "./texts";
import { defaultParams, termText } from "./TermsEditor";
import { personName, unread, words } from "./words";

const BINDING = new Set(["propose", "accept", "promise", "ultimatum", "choose"]);

const paramText = (career, key, rule, value) => (rule === "round" ? roundName(career, value) : rule === "money" ? termText(career, "amount", value) : rule === "ratio" ? `${Math.round(value * 100)} %` : PARAM_VALUE[value]?.() || (key === "position" ? termText(career, "position", value) : String(value)));

/** What a clause fixes, in one line: which position, by which race, how much. */
export const clauseText = (career, clause) => {
  const rules = CLAUSE_PARAMS[clause.id] || {};
  return Object.entries(rules).filter(([key]) => clause.params?.[key] !== undefined).map(([key, rule]) => (Object.keys(rules).length > 1 ? `${PARAM[key]()}: ` : "") + paramText(career, key, rule, clause.params[key])).join(" · ");
};

/** The rows of one act: what, and with which figures. */
export const actRows = (career, act) => {
  const rows = [];
  if (act.topic) rows.push({ id: "topic", label: "", value: words(career, `me.${act.act}.${act.topic}`) || words(career, `me.${act.act}`) });
  if (act.target) rows.push({ id: "target", label: "", value: personName(career, act.target) });
  Object.entries(act.terms || {}).filter(([key]) => key !== "clauses").forEach(([key, value]) => rows.push(act.act === "promise" && key === "years"
    ? { id: key, label: YEARS_PROMISE[0](), value: termText(career, key, value), why: YEARS_PROMISE[1]() }
    : { id: key, label: TERM[key]?.() || key, value: termText(career, key, value) }));
  (act.terms?.clauses || []).forEach((clause) => {
    const [title, why] = CLAUSE[clause.id] || [() => clause.id];
    rows.push({ id: clause.id, label: title(), why: act.act === "promise" ? why?.() : null, value: clauseText(career, clause) });
  });
  return rows;
};

/** A promise read in a text without its date gets the engine's own; the card must say which. */
export const withDates = (career, act) => (act.terms?.clauses ? {
  ...act, terms: { ...act.terms, clauses: act.terms.clauses.map((clause) => ({ ...clause, params: { ...(clause.id === "upgrade_by" ? defaultParams(career, clause.id) : {}), ...clause.params } })) },
} : act);

export const ActSummary = ({ career, act, title }) => {
  const rows = actRows(career, act);
  return (
    <div className="oc-act">
      <strong>{title || ACT_TITLE[act.act]?.() || words(career, `me.${act.act}`)}</strong>
      {rows.length > 0 && (
        <ul>
          {rows.map((row) => (
            <li key={row.id}>
              {row.label && <span>{row.label}</span>}
              {row.value && <b className={row.label ? "" : "is-quote"}>{row.value}</b>}
              {row.why && <small>{row.why}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const FLAG = {
  assumed: (flag) => t(`${TERM[flag.term]?.() || ""}: he supuesto la unidad. Compruébalo.`, `${TERM[flag.term]?.() || ""}: the unit was assumed. Please check it.`),
  currency: (flag) => t(`Has escrito ${flag.currency}; el juego cuenta en dólares sin cambiar la cifra.`, `You wrote ${flag.currency}; the game counts in dollars and keeps the figure.`),
};

/** He wrote that he gives his word, and there is no promise. Said plainly, with the way to make it. */
export const NoPromise = ({ onPromise }) => (
  <div className="oc-nothing">
    <strong>{t("No queda nada prometido", "Nothing has been promised")}</strong>
    {onPromise ? <button type="button" className="mn-btn" onClick={onPromise}>{t("Hacer la promesa", "Make the promise")}</button> : <small>{t("Ahora no hay nada que puedas prometerle.", "There is nothing you can promise right now.")}</small>}
  </div>
);

export default function IntentCard({ career, card, onConfirm, onCorrect, onPromise }) {
  const box = useRef(null);
  useEffect(() => {
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    box.current?.scrollIntoView?.({ block: "nearest" });
  }, [card]);
  const readings = (card.alternatives || [card.acts]).map((acts) => acts.map((act) => withDates(career, act)));
  const paper = readings.flat().some((act) => BINDING.has(act.act));
  const left = unread(card.text, card.quotes, card.leftovers);
  const promised = readings.flat().some((act) => act.act === "promise");
  return (
    <section ref={box} className={`oc-card${paper ? " is-paper" : ""}`} aria-label={t("El juego ha entendido", "The game has understood")}>
      <h3>{card.alternatives ? t("¿Cuál de las dos?", "Which one do you mean?") : t("El juego ha entendido", "The game has understood")}</h3>
      {readings.map((acts, index) => (
        <div key={index} className="oc-card__reading">
          {acts.map((act, at) => <ActSummary key={at} career={career} act={act} />)}
          {card.alternatives && <button type="button" className="mn-btn" onClick={() => onConfirm(acts)}>{t("Quería decir esto", "This is what I meant")}</button>}
        </div>
      ))}
      {left.length > 0 && (
        <div className="oc-card__left">
          <strong>{t("Esto no lo he entendido", "This was not understood")}</strong>
          {left.map((part, index) => <q key={index}>{part}</q>)}
          <small>{t("No se dirá. Corrígelo si era importante.", "It will not be said. Correct it if it mattered.")}</small>
        </div>
      )}
      {card.vow && <NoPromise onPromise={onPromise} />}
      {(card.flags || []).map((flag, index) => <p key={index} className="oc-card__flag">{FLAG[flag.kind]?.(flag)}</p>)}
      {promised && <p className="oc-card__flag">{t("Si no lo cumples, se resienten su confianza y su moral.", "If you do not keep it, his trust and his morale will suffer.")}</p>}
      <div className="oc-card__actions">
        {!card.alternatives && <button type="button" className="mn-btn mn-btn--primary" onClick={() => onConfirm(readings[0])}>{t("Decirlo así", "Say it like this")}</button>}
        <button type="button" className="mn-btn mn-btn--ghost" onClick={onCorrect}>{t("Corregir", "Correct")}</button>
      </div>
    </section>
  );
}
