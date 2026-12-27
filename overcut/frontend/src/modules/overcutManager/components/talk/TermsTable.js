/**
 * "On the table" (GESTION-VIVA §9.2): what each side says, filled in by the engine alone. The talk is the voice; this is
 * the truth. When the other side moves, its mark slides and leaves a print where it was.
 */

import React, { useEffect, useRef } from "react";
import { t } from "../texts";
import { TERM } from "./texts";
import { termText } from "./TermsEditor";
import { reducedMotion } from "../motion";

const GAP = { none: () => t("De acuerdo", "Agreed"), narrow: () => t("Cerca", "Close"), wide: () => t("Lejos", "Far apart"), open: () => t("Sin hablar", "Not discussed") };
const at = (issue, value) => `${Math.max(0, Math.min(1, (value - issue.min) / Math.max(1, issue.max - issue.min))) * 100}%`;

/** Both figures on one line, and the print of the last one the other side gave. */
function Scale({ issue }) {
  const mark = useRef(null);
  const before = useRef(issue.theirs);
  const print = useRef(null);
  if (before.current !== issue.theirs) {
    print.current = before.current;
    before.current = issue.theirs;
  }
  useEffect(() => {
    if (print.current === null || print.current === undefined || !mark.current?.animate || reducedMotion()) return;
    const box = mark.current.parentElement.getBoundingClientRect().width;
    const from = ((print.current - issue.theirs) / Math.max(1, issue.max - issue.min)) * box;
    mark.current.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(0.2,0.7,0.2,1)" });
  }, [issue.theirs, issue.min, issue.max]);
  return (
    <span className="oc-scale" aria-hidden="true">
      {issue.range && <i className="oc-scale__range" style={{ left: at(issue, issue.range[0]), right: `calc(100% - ${at(issue, issue.range[1])})` }} />}
      {print.current !== null && print.current !== undefined && <i className="oc-scale__print" style={{ left: at(issue, print.current) }} />}
      {issue.mine !== null && <i className="oc-scale__mine" style={{ left: at(issue, issue.mine) }} />}
      {issue.theirs !== null && <i ref={mark} className="oc-scale__theirs" style={{ left: at(issue, issue.theirs) }} />}
    </span>
  );
}

export const Patience = ({ value, start }) => (value === null || value === undefined ? null : (
  <span className="oc-patience">
    <span aria-hidden="true">{Array.from({ length: Math.max(start || 0, value) }, (_, index) => <i key={index} className={index < value ? "is-on" : ""} />)}</span>
    {t("Paciencia", "Patience")} {value}
  </span>
));

export default function TermsTable({ career, view, them, start }) {
  if (!view.issues.length) return null;
  return (
    <section className="oc-table" aria-label={t("Sobre la mesa", "On the table")}>
      <header>
        <h3>{t("Sobre la mesa", "On the table")}</h3>
        <span>{view.ticksLeft !== null && t(`${view.ticksLeft} carreras de plazo`, `${view.ticksLeft} races left`)}</span>
        <Patience value={view.patience} start={start} />
      </header>
      <table>
        <thead><tr><th scope="col"><span className="mn-sr">{t("Asunto", "Issue")}</span></th><th scope="col">{t("Tú", "You")}</th><th scope="col">{them}</th></tr></thead>
        <tbody>
          {view.issues.map((issue) => (
            <tr key={issue.id} className={`is-${issue.gap}`}>
              <th scope="row">{TERM[issue.id]?.() || issue.id}{issue.matters && <small>{t("Le importa mucho", "Matters a lot")}</small>}</th>
              <td>{termText(career, issue.id, issue.mine)}</td>
              <td>{termText(career, issue.id, issue.theirs)}<small>{GAP[issue.gap]?.()}</small></td>
              {typeof issue.min === "number" && typeof issue.max === "number" && (issue.mine !== null || issue.theirs !== null) && <td className="oc-table__scale"><Scale issue={issue} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
