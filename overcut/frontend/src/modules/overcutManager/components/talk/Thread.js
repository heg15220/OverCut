/**
 * A person's thread in Messages (GESTION-VIVA §9.2; RF-INB-04): everything you two have said, what you owe him, and one
 * button to go on. It reads; the only place to talk is the conversation itself.
 */

import React from "react";
import { PRESEASON_TICKS, nowTick } from "../../engine/gestion/clock";
import { activeObligations, ticksLeft } from "../../engine/gestion/obligations";
import { castable } from "../../engine/gestion/relations";
import { useManager } from "../context";
import { raceName, t } from "../texts";
import { typeFor } from "./open";
import PersonHeader from "./PersonHeader";
import { lineText, personName, promiseText } from "./words";
import "../styles/talk.css";

/** One thread per person, the last to speak first. */
export const threadsOf = (career) => {
  const byPerson = new Map();
  Object.entries(career.gestion?.talk || {}).forEach(([id, lines]) => {
    const conv = career.gestion.convs?.[id];
    const person = conv?.actor || lines.find((line) => line.who !== "me")?.who;
    if (!person || !lines.length) return;
    const opened = conv?.opened ?? Number(id.split(":").pop()) ?? 0;
    const thread = byPerson.get(person) || { id: `thread:${person}`, person, parts: [] };
    thread.parts.push({ id, type: conv?.type, opened, lines });
    byPerson.set(person, thread);
  });
  return [...byPerson.values()].map((thread) => {
    const parts = thread.parts.sort((a, b) => a.opened - b.opened);
    const last = parts[parts.length - 1];
    return { ...thread, parts, at: last.opened, last: last.lines[last.lines.length - 1] };
  }).sort((a, b) => b.at - a.at);
};

export const whenText = (career, tick) => {
  const ago = nowTick(career) - tick;
  if (ago <= 0) return t("Ahora", "Now");
  // The clock also moves in the winter and in the preseason, so a step is not always a race.
  const race = career.world.races[career.round - ago];
  if (race) return t(`Antes del ${raceName(race.name)}`, `Before the ${raceName(race.name)}`);
  return career.round - ago >= -PRESEASON_TICKS ? t("En pretemporada", "In preseason") : t("Otra temporada", "Another season");
};

export default function Thread({ thread }) {
  const { career, openTalk } = useManager();
  const { person } = thread;
  const name = personName(career, person);
  const owed = activeObligations(career, person);
  const type = castable(career, person) ? typeFor(career, person) : null;
  return (
    <article className="oc-thread" aria-label={name}>
      <PersonHeader career={career} person={person} />
      {owed.length > 0 && (
        <ul className="oc-thread__owed" aria-label={t("Tu palabra", "Your word")}>
          {owed.map((entry) => {
            const left = ticksLeft(career, entry);
            const what = promiseText(career, entry);
            return <li key={entry.id}><strong>{what.charAt(0).toUpperCase() + what.slice(1)}</strong><span>{left === 1 ? t("Queda 1 carrera", "1 race left") : t(`Quedan ${left} carreras`, `${left} races left`)}</span></li>;
          })}
        </ul>
      )}
      <div className="oc-thread__lines">
        {thread.parts.map((part) => (
          <section key={part.id} aria-label={whenText(career, part.opened)}>
            <h3>{whenText(career, part.opened)}</h3>
            {part.lines.map((line, index) => {
              const { text, lang } = lineText(career, line);
              const mine = line.who === "me";
              return (
                <div key={line.n} className={`oc-line${mine ? " is-mine" : ""}${!mine && line.who !== person ? " is-other" : ""}`}>
                  {part.lines[index - 1]?.who !== line.who && <b className="oc-line__who">{mine ? t("Tú", "You") : personName(career, line.who)}</b>}
                  <p lang={lang}>{text}</p>
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <footer className="oc-thread__foot">
        <span><strong>{t("Diálogo ficticio", "Fictional dialogue")}</strong> {t("Lo escribe el juego. No es una cita.", "Written by the game. Not a quote.")}</span>
        {type && <button type="button" className="mn-btn mn-btn--primary" onClick={() => openTalk({ type, actor: person })}>{t("Seguir hablando", "Keep talking")}</button>}
      </footer>
    </article>
  );
}
