/**
 * The sheet of a deal (GESTION-VIVA §9.2; RF-STF-04, RF-FIN-01): ivory because it binds. The terms being prepared, what
 * they cost this year and in all, the worst case, and what is left in the bank. A lane may give its own figures with
 * `party.sheet(career, deal, terms) → [{ id, label: { es, en }, value, tone? }]`.
 */

import React from "react";
import { partyOf } from "../../engine/gestion/registry";
import { roundsRun } from "../../engine/gestion/clock";
import { ContractButton } from "../Contract";
import { money, t } from "../texts";
import { ClauseList, TermField, tidyTerms, termText } from "./TermsEditor";
import { clauseText } from "./IntentCard";
import { CLAUSE, JOB, TERM } from "./texts";
import { personName } from "./words";

/** What two teams are dealing with, when it is somebody who is not in the room. */
export const businessText = (career, subject) => {
  if (!subject?.kind) return null;
  const name = personName(career, `${subject.kind}:${subject.id}`);
  return subject.kind === "driver" ? t(`Precio del traspaso de ${name}`, `Transfer price of ${name}`) : t(`Salida inmediata de ${name}`, `Immediate release of ${name}`);
};
/** What they want from you, or what they put in. */
const theirWord = (type, key) => (type === "board_mandate" && key === "amount" ? t("Ofrecen", "They offer") : t("Pide", "Asks"));

/** Who pays whom: +1, the money comes in. */
const FLOW = { driver_deal: -1, staff_deal: -1, supplier_deal: -1, sponsor_deal: 1, investor_deal: 1, rival_deal: -1, board_mandate: 1 };
const PAPER_KIND = { driver_deal: "driver", staff_deal: "staff", sponsor_deal: "sponsor" };
const YEARLY = ["driver_deal", "staff_deal", "supplier_deal", "sponsor_deal"];

export const costsOf = (career, view, terms) => {
  const own = partyOf(view.type)?.sheet?.(career, career.gestion.deals[view.id], terms);
  if (own) return own;
  const figure = terms.salary ?? terms.amount ?? 0;
  if (!figure) return [];
  const races = career.world.races.length;
  const flow = FLOW[view.type] || -1;
  const left = terms.start === "next" ? 0 : Math.max(0, races - roundsRun(career)) / races;
  const yearly = YEARLY.includes(view.type);
  const now = Math.round(yearly ? figure * left : figure);
  const total = yearly ? Math.round(now + figure * Math.max(0, (terms.years || 1) - 1)) : figure;
  const extra = (terms.bonus || 0) + (terms.clauses || []).reduce((sum, clause) => sum + (clause.params.amount || 0) * (["per_result", "results_bonus"].includes(clause.id) ? races : 1), 0);
  return [
    { id: "now", label: { es: flow < 0 ? "Coste este año" : "Ingreso este año", en: flow < 0 ? "Cost this year" : "Income this year" }, value: now },
    total !== now && { id: "total", label: { es: "En todo el contrato", en: "Over the whole contract" }, value: total },
    { id: "worst", label: { es: flow < 0 ? "Peor caso, con todas las primas" : "Peor caso, si se van a mitad", en: flow < 0 ? "Worst case, every bonus paid" : "Worst case, if they leave halfway" }, value: flow < 0 ? total + extra : Math.round(now / 2) },
    { id: "cash", label: { es: "Caja tras este año", en: "Cash after this year" }, value: career.finances.balance + flow * now, tone: career.finances.balance + flow * now < 0 ? "neg" : null },
  ].filter(Boolean);
};

const clauseRows = (career, terms) => (terms.clauses || []).map((clause) => [CLAUSE[clause.id]?.[0]() || clause.id, clauseText(career, clause) || t("Incluida", "Included")]);
const termRows = (career, terms) => [...Object.entries(terms).filter(([key]) => key !== "clauses").map(([key, value]) => [TERM[key]?.() || key, termText(career, key, value)]), ...clauseRows(career, terms)];

/** The paper to sign: the other side's last terms, or the player's when they are the ones agreed. */
export const paperOf = (career, view, terms, name) => ({
  kind: PAPER_KIND[view.type] || "entry", team: career.world.teams[career.teamId], manager: career.managerName, year: career.year,
  title: { driver_deal: t("Contrato de piloto", "Driver contract"), staff_deal: t("Contrato de técnico", "Engineer contract"), sponsor_deal: t("Contrato de patrocinio", "Sponsorship agreement"), supplier_deal: t("Contrato de motor", "Engine contract"), board_mandate: t("Mandato de la temporada", "Season mandate"), investor_deal: t("Acuerdo de participación", "Stake agreement"), rival_deal: t("Acuerdo entre equipos", "Agreement between teams") }[view.type],
  party: t(`${career.world.teams[career.teamId].name} y ${name} acuerdan lo siguiente.`, `${career.world.teams[career.teamId].name} and ${name} agree the following.`),
  terms: [...(view.subject?.kind ? [[t("Asunto", "Subject"), businessText(career, view.subject)]] : []), ...termRows(career, terms)],
});

export default function DealSheet({ career, view, legal, name, draft, onDraft, onAct, busy }) {
  const offer = legal.find((entry) => entry.act === "propose");
  const accept = legal.find((entry) => entry.act === "accept");
  const last = legal.find((entry) => entry.act === "ultimatum");
  const fields = offer?.terms || {};
  // Nobody is replaced by somebody who comes next year or sits on the bench.
  const shown = Object.entries(fields).filter(([key]) => key !== "clauses" && (key !== "replace" || (draft.start === "now" && draft.seat !== "reserve")));
  // Agreed by word of mouth: there is nothing left to move, only to sign.
  const agreed = !offer && accept && view.theirs;
  const terms = agreed ? view.theirs : tidyTerms(Object.fromEntries(Object.entries(draft).filter(([key]) => key !== "replace" || shown.some(([id]) => id === key))));
  const same = view.theirs && Object.keys(fields).filter((key) => key !== "clauses").every((key) => terms[key] === undefined || JSON.stringify(terms[key]) === JSON.stringify(view.theirs[key])) && JSON.stringify(terms.clauses || []) === JSON.stringify(view.theirs.clauses || []);
  const costs = costsOf(career, view, terms);
  return (
    <section className="oc-sheet" aria-label={t("Hoja del trato", "Deal sheet")}>
      <header>
        <div><small>{JOB[view.actor.split(":")[0]]?.()}</small><h3>{name}</h3>{view.subject?.kind && <p>{businessText(career, view.subject)}</p>}</div>
        {view.theirs && !same && <button type="button" className="oc-sheet__link" onClick={() => onDraft({ ...view.theirs })}>{t("Partir de lo suyo", "Start from theirs")}</button>}
      </header>
      <dl className="oc-sheet__terms">
        {agreed && termRows(career, view.theirs).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {shown.map(([key, field]) => {
          const theirs = view.theirs?.[key];
          return (
            <div key={key}>
              <dt>{TERM[key]?.() || key}{theirs !== undefined && theirs !== null && <small>{theirWord(view.type, key)} {termText(career, key, theirs)}</small>}</dt>
              <dd><TermField career={career} id={key} field={field} value={draft[key]} onChange={(value) => onDraft({ ...draft, [key]: value })} /></dd>
            </div>
          );
        })}
      </dl>
      {fields.clauses?.length > 0 && <ClauseList career={career} ids={fields.clauses} value={draft.clauses} onChange={(clauses) => onDraft({ ...draft, clauses })} legend={t("Cláusulas", "Clauses")} fields={partyOf(view.type)?.clauseFields?.(career, terms)} />}
      {costs.length > 0 && (
        <dl className="oc-sheet__costs">
          {costs.map((entry) => <div key={entry.id} className={entry.tone ? `is-${entry.tone}` : ""}><dt>{t(entry.label.es, entry.label.en)}</dt><dd>{money(entry.value)}</dd></div>)}
        </dl>
      )}
      <footer>
        {offer && !same && <button type="button" className="mn-btn mn-btn--primary" disabled={busy || !Object.keys(terms).length} onClick={() => onAct({ act: "propose", terms })}>{t("Presentar oferta", "Make the offer")}</button>}
        {accept && view.theirs && (
          <ContractButton {...paperOf(career, view, view.theirs, name)} className={`mn-btn${same ? " mn-btn--primary" : ""}`} disabled={busy} onSign={() => onAct({ act: "accept" })}>
            {agreed ? t("Firmar el contrato", "Sign the contract") : view.type === "board_mandate" ? t("Firmar su propuesta", "Sign their proposal") : t("Firmar lo que pide", "Sign what they ask")}
          </ContractButton>
        )}
        {last && !same && <button type="button" className="mn-btn mn-btn--ghost" disabled={busy || !Object.keys(terms).length} onClick={() => onAct({ act: "ultimatum", terms })}>{t("Es mi última oferta", "This is my final offer")}</button>}
      </footer>
    </section>
  );
}
