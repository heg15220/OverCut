/**
 * The terms an act admits, one control each (GESTION-VIVA §8.2, §9.2). It only shows what the engine says can be offered:
 * an entry of `legalActs`. `value` is { years?, salary?, …, clauses?: [{ id, params }] } and never leaves the limits.
 */

import React from "react";
import { CLAUSE_PARAMS, TERM_KINDS } from "../../engine/gestion/dialogue/contract";
import { roundsRun } from "../../engine/gestion/clock";
import { slotText } from "../../engine/gestion/dialogue/templates";
import { locale, money, t } from "../texts";
import { CLAUSE, PARAM, PARAM_VALUE, TERM, YEARS_PROMISE, roundName } from "./texts";
import { nameOf } from "./words";

const MONEY_STEPS = 20;
const niceStep = (min, max) => {
  const raw = (max - min) / MONEY_STEPS;
  const size = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  return Math.max(1, Math.round(raw / size) * size);
};

export const termText = (career, id, value) => (value === null || value === undefined ? "—" : slotText(id, value, locale, { career, nameOf: nameOf(career) }));

const Stepper = ({ label, value, min, max, step = 1, format, onChange }) => {
  const at = value ?? min;
  const move = (next) => onChange(Math.min(max, Math.max(min, next)));
  return (
    <span className="oc-step" role="group" aria-label={label}>
      <button type="button" onClick={() => move(at - step)} disabled={at <= min} aria-label={t(`Menos: ${label}`, `Less: ${label}`)}>−</button>
      <output aria-live="polite">{format(at)}</output>
      <button type="button" onClick={() => move(at + step)} disabled={at >= max} aria-label={t(`Más: ${label}`, `More: ${label}`)}>+</button>
    </span>
  );
};

/** One term: a word to choose or an amount to move. */
export function TermField({ career, id, field, value, onChange }) {
  const label = TERM[id]?.() || id;
  if (field.options) {
    return (
      <select value={value ?? ""} aria-label={label} onChange={(event) => onChange(event.target.value)}>
        {(value === undefined || value === null) && <option value="" disabled>{t("Elegir", "Choose")}</option>}
        {field.options.map((option) => <option key={option} value={option}>{termText(career, id, option)}</option>)}
      </select>
    );
  }
  const kind = field.kind || TERM_KINDS[id];
  const min = field.min ?? 0;
  const max = field.max ?? Math.max(min + 10, (value || 0) * 3);
  return <Stepper label={label} value={value} min={min} max={max} step={field.step || (kind === "money" ? niceStep(min, max) : 1)} format={(amount) => (kind === "money" ? money(amount) : termText(career, id, amount))} onChange={onChange} />;
}

/** The first valid value of a clause's parameters: what the card proposes until the player changes it. */
export const defaultParams = (career, id) => Object.fromEntries(Object.entries(CLAUSE_PARAMS[id] || {}).map(([key, rule]) => {
  const left = career.world.races.length - roundsRun(career);
  if (Array.isArray(rule)) return [key, rule[0]];
  if (rule === "round") return [key, roundsRun(career) + Math.max(1, Math.min(4, left))];
  if (rule === "position") return [key, career.board?.expected || 5];
  if (rule === "ratio") return [key, 0.1];
  if (rule === "year") return [key, career.year + 1];
  if (rule === "count") return [key, 3];
  if (rule === "money") return [key, 100000];
  return [key, null];
}).filter(([, value]) => value !== null));

const ParamField = ({ career, id, rule, value, field = {}, onChange }) => {
  const label = PARAM[id]?.() || id;
  if (Array.isArray(rule)) return <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{rule.map((option) => <option key={option} value={option}>{PARAM_VALUE[option]?.() || option}</option>)}</select>;
  if (rule === "round") {
    const rounds = career.world.races.map((race, index) => index + 1).filter((round) => field.all || round > roundsRun(career));
    return <select aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>{rounds.map((round) => <option key={round} value={round}>{roundName(career, round)}</option>)}</select>;
  }
  if (rule === "money") return <Stepper label={label} value={value} min={field.min ?? 50000} max={field.max ?? 5000000} step={field.step ?? 50000} format={money} onChange={onChange} />;
  if (rule === "ratio") return <Stepper label={label} value={value} min={0.05} max={0.5} step={0.05} format={(share) => `${Math.round(share * 100)} %`} onChange={(share) => onChange(Math.round(share * 100) / 100)} />;
  if (rule === "year") return <Stepper label={label} value={value} min={career.year + 1} max={career.year + 4} format={String} onChange={onChange} />;
  if (rule === "position") return <Stepper label={label} value={value} min={1} max={Object.keys(career.world.teams).length} format={(position) => termText(career, "position", position)} onChange={onChange} />;
  if (rule === "count") return <Stepper label={label} value={value} min={1} max={12} format={String} onChange={onChange} />;
  return null;
};

/** The clauses, each one a line that is taken or left, with what it asks of the player. `fields`: the limits the engine gives. */
export function ClauseList({ career, ids, value = [], onChange, legend, limit = 5, fields = {} }) {
  const has = (id) => value.find((clause) => clause.id === id);
  const toggle = (id) => onChange(has(id) ? value.filter((clause) => clause.id !== id) : [...value, { id, params: { ...defaultParams(career, id), ...Object.fromEntries(Object.entries(fields[id] || {}).map(([key, field]) => [key, field.value])) } }]);
  return (
    <fieldset className="oc-clauses">
      <legend className={legend ? undefined : "mn-sr"}>{legend || t("Qué prometes", "What you promise")}</legend>
      {ids.map((id) => {
        const on = has(id);
        const [title, body] = CLAUSE[id] || [() => id, () => ""];
        return (
          <div key={id} className={`oc-clause${on ? " is-on" : ""}`}>
            <label>
              <input type="checkbox" checked={Boolean(on)} disabled={!on && value.length >= limit} onChange={() => toggle(id)} />
              <span><strong>{title()}</strong><small>{body()}</small></span>
            </label>
            {on && Object.keys(CLAUSE_PARAMS[id] || {}).length > 0 && (
              <div className="oc-clause__params">
                {Object.entries(CLAUSE_PARAMS[id]).map(([key, rule]) => (
                  <span key={key}><small>{PARAM[key]?.() || key}</small>
                    <ParamField career={career} id={key} rule={rule} field={fields[id]?.[key]} value={on.params[key]} onChange={(next) => onChange(value.map((clause) => (clause.id === id ? { ...clause, params: { ...clause.params, [key]: next } } : clause)))} />
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/** What the player may promise: his word, not an offer. */
export function PromiseEditor({ career, terms, value, onChange }) {
  const [seat, why] = YEARS_PROMISE;
  return (
    <div className="oc-terms">
      {terms.years && (
        <div className={`oc-clause${value.years ? " is-on" : ""}`}>
          <label>
            <input type="checkbox" checked={Boolean(value.years)} onChange={() => onChange(value.years ? { ...value, years: undefined } : { ...value, years: terms.years.min || 1 })} />
            <span><strong>{seat()}</strong><small>{why()}</small></span>
          </label>
          {value.years && <div className="oc-clause__params"><span><small>{TERM.years()}</small><TermField career={career} id="years" field={terms.years} value={value.years} onChange={(years) => onChange({ ...value, years })} /></span></div>}
        </div>
      )}
      {terms.clauses?.length > 0 && <ClauseList career={career} ids={terms.clauses} value={value.clauses} onChange={(clauses) => onChange({ ...value, clauses })} />}
    </div>
  );
}

/** An act's terms with nothing empty in them, ready for the engine. */
export const tidyTerms = (value) => Object.fromEntries(Object.entries(value).filter(([key, entry]) => entry !== undefined && entry !== null && !(key === "clauses" && !entry.length)));
