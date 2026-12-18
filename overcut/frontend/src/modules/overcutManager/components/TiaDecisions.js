/** RF-SIM-10, RNF-08/09. Readable after fast-forward or a late ruling. */
import React from "react";
import { t, tiaWords } from "./texts";
import "./styles/tia.css";

export default function TiaDecisions({ summary }) {
  const race = summary?.decisions || [];
  const sprint = summary?.sprint?.decisions || [];
  if (!race.length && !sprint.length) return null;
  const names = Object.fromEntries(summary.rows.map(row => [row.driverId ?? row.id, row.name]));
  return <details className="oc-tia-file">
    <summary><b>TIA</b> {t("Acta de dirección de carrera", "Race control decisions")} · {race.length + sprint.length}</summary>
    <ol>{[...sprint, ...race].map((event, index) => {
      const words = tiaWords(event, names);
      return <li key={index} data-verdict={event.type}>
        <small>{index < sprint.length ? "Sprint · " : ""}{words.meta}</small>
        <strong>{words.subject} · {words.title}</strong>
        <span>{words.reason}</span>
        {words.evidence && <span>{words.evidence}</span>}
      </li>;
    })}</ol>
  </details>;
}
