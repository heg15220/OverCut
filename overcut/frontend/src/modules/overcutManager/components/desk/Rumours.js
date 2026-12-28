/** Rumours and the press (GESTION-VIVA §7.5, §9.1 `market/rumours`; RF-INB-05, RF-INB-06): what is said, who says it and what to answer. */

import React, { useState } from "react";
import { contactsLeft } from "../../engine/gestion/acts";
import { nowTick } from "../../engine/gestion/clock";
import { answerRumour, answersTo, claimHeadline, credence, endedRumours, isKnown, isOwn, liveRumours, reliabilityOf, wordFor } from "../../engine/gestion/rumours";
import { OUTLETS, appointmentOf, skipPress } from "../../engine/gestion/press";
import { PageHeader } from "../atoms";
import { useManager } from "../context";
import { ContactLog, NegotiationDesk } from "../Paddock";
import { PersonMark } from "../talk/PersonHeader";
import { personName } from "../talk/words";
import useNegotiation from "../talk/useNegotiation";
import { locale, ordinal, t } from "../texts";
import "../styles/paddock.css";
import "../styles/world.css";

const SOURCE = {
  agent: () => t("Un representante", "An agent"), specialist: () => t("La prensa especializada", "The trade press"), tabloid: () => t("La prensa sensacionalista", "The tabloids"),
  crew: () => t("Gente de tu equipo", "People in your team"), rival: () => t("Un equipo rival", "A rival team"), forum: () => t("Foros de aficionados", "Fan forums"),
};
const WORD = { unconfirmed: () => t("Sin confirmar", "Unconfirmed"), probable: () => t("Probable", "Probable"), very_probable: () => t("Muy probable", "Very probable") };
const ANSWER = {
  "rumour:deny": () => t("Desmentir", "Deny it"), "rumour:confirm": () => t("Confirmar", "Confirm it"), "rumour:silent": () => t("No comentar", "No comment"),
  "rumour:check": () => t("Contrastar · 1 contacto", "Check it · 1 contact"), "rumour:trace": () => t("Buscar la filtración · 2 contactos", "Find the leak · 2 contacts"), "rumour:leverage": () => t("Usarlo en tu negociación", "Use it in your talks"),
};
const DONE = { deny: () => t("Lo has desmentido.", "You denied it."), silent: () => t("Has preferido no comentar.", "You chose not to comment."), leverage: () => t("Lo has usado en tu mesa.", "You used it at your table.") };
const CHECK = { yes: () => t("Tu contacto lo confirma.", "Your contact confirms it."), no: () => t("Tu contacto no lo ve claro.", "Your contact doubts it.") };
const TRACE = { found: () => t("Has encontrado la filtración: esa fuente se queda sin noticias tuyas unas carreras.", "You found the leak: that source gets no news of yours for a few races."), wrong: () => t("Has señalado a quien no era y el equipo de diseño lo acusa.", "You pointed at the wrong people, and the design office feels it."), none: () => t("No has encontrado de dónde sale.", "You did not find where it comes from.") };
const END = { true: () => t("Era cierto", "It was true"), false: () => t("Era falso", "It was false"), closed: () => t("Lo confirmaste", "You confirmed it") };
const echo = (reach) => (reach >= 0.5 ? t("En boca de todos", "On everybody's lips") : reach >= 0.2 ? t("Se comenta", "People mention it") : t("Poco eco", "Barely heard"));
const headline = (career, claim) => claimHeadline(career, claim, locale);

const Story = ({ rumour, answer }) => {
  const { career } = useManager();
  const known = isKnown(rumour);
  const word = wordFor(credence(career, rumour));
  const sources = [...new Set(rumour.roots.map((root) => root.source))];
  const left = contactsLeft(career);
  const notes = [DONE[rumour.answer], CHECK[rumour.check], TRACE[rumour.trace]].filter(Boolean);
  return (
    <li className="oc-story">
      <div className="oc-story__head">
        <h3>{headline(career, rumour.claim)}</h3>
        <span className={`oc-story__word is-${known ? "known" : word}`}>{known ? (rumour.truth === "true" ? t("Tú sabes que es cierto", "You know it is true") : t("Tú sabes que no es cierto", "You know it is not true")) : WORD[word]()}</span>
      </div>
      <p>{sources.length ? sources.map((id) => SOURCE[id]()).join(" · ") : t("Se oye, pero nadie lo firma.", "You hear it, but nobody puts a name to it.")}</p>
      <div className="oc-story__reach"><meter min="0" max="1" value={rumour.reach} aria-label={t("Eco en el paddock", "Echo in the paddock")} /><small>{echo(rumour.reach)}{rumour.copies > 0 && ` · ${rumour.copies === 1 ? t("lo repite 1 medio", "repeated by 1 outlet") : t(`lo repiten ${rumour.copies} medios`, `repeated by ${rumour.copies} outlets`)}`}</small></div>
      {notes.length > 0 && <p className="oc-story__note" role="status">{notes.map((note) => note()).join(" ")}</p>}
      <div className="oc-story__acts">
        {answersTo(career, rumour).map(({ option, contacts = 0 }) => <button key={option} type="button" className="mn-btn mn-btn--sm" disabled={contacts > left} onClick={() => answer(rumour.id, option)}>{ANSWER[option]()}</button>)}
      </div>
    </li>
  );
};

const Stories = ({ title, list, answer, empty }) => (
  <section className="oc-stories">
    <h2>{title}</h2>
    {list.length ? <ul>{list.map((rumour) => <Story key={rumour.id} rumour={rumour} answer={answer} />)}</ul> : <p>{empty}</p>}
  </section>
);

const WHY = {
  season: () => t("Empieza la temporada.", "The season begins."), home: () => t("Llega la carrera de casa.", "The home race is next."), win: () => t("Habéis ganado.", "You won."), double_out: () => t("Os quedasteis sin coches en la última carrera.", "Neither car finished the last race."),
  signing: () => t("Has cerrado un fichaje.", "You have made a signing."), board: () => t("La directiva te ha dado un aviso.", "The board has given you a warning."), rumour: () => t("Un rumor sobre tu equipo ya lo repite todo el mundo.", "Everybody is repeating a rumour about your team."),
};

const Press = () => {
  const { career, act, go } = useManager();
  const due = appointmentOf(career);
  const { stance } = career.gestion.press;
  const left = (tick) => Math.max(0, tick - nowTick(career));
  const said = [
    stance.back_driver && t(`Has defendido a ${personName(career, `driver:${stance.back_driver.driver}`)}.`, `You backed ${personName(career, `driver:${stance.back_driver.driver}`)}.`),
    stance.demand && t("Has pedido más a tus pilotos.", "You asked your drivers for more."),
    stance.target && (left(stance.target.until) ? t(`Prometiste acabar ${ordinal(stance.target.position)}. Se juzga en ${left(stance.target.until)} carreras.`, `You promised to finish ${ordinal(stance.target.position)}. It is judged in ${left(stance.target.until)} races.`) : t(`Prometiste acabar ${ordinal(stance.target.position)}.`, `You promised to finish ${ordinal(stance.target.position)}.`)),
  ].filter(Boolean);
  return (
    <section className="oc-press">
      <h2>{t("Prensa", "Press")}</h2>
      {due && (
        <div className="oc-press__due">
          <PersonMark career={career} person={due.actor} size={64} />
          <div>
            <strong>{t(`${personName(career, due.actor)} te espera`, `${personName(career, due.actor)} is waiting for you`)}</strong>
            <p>{WHY[due.why]?.()} {due.q.length === 1 ? t("Trae 1 pregunta.", "There is 1 question.") : t(`Trae ${due.q.length} preguntas.`, `There are ${due.q.length} questions.`)}</p>
            <div className="oc-story__acts">
              <button type="button" className="mn-btn mn-btn--primary mn-btn--sm" onClick={() => go("talk", { type: "media", actor: due.actor })}>{due.step ? t("Seguir", "Continue") : t("Atender", "Meet them")}</button>
              {due.step === 0 && <button type="button" className="mn-btn mn-btn--ghost mn-btn--sm" onClick={() => act(skipPress)}>{t("Enviar a otra persona", "Send someone else")}</button>}
            </div>
          </div>
        </div>
      )}
      {said.length > 0 && <><h3>{t("Lo que has dicho en público", "What you have said in public")}</h3><ul className="oc-press__said">{said.map((line) => <li key={line}>{line}</li>)}</ul></>}
      <h3>{t("Periodistas a los que puedes llamar", "Journalists you can call")}</h3>
      <ul className="oc-press__list">
        {OUTLETS.map(({ id, name, source }) => {
          const { share, cases, hits } = reliabilityOf(career, source);
          return (
            <li key={id}>
              <PersonMark career={career} person={`media:${id}`} size={44} />
              <span><strong>{personName(career, `media:${id}`)}</strong><small>{name}</small><small>{cases ? t(`Su prensa acertó ${hits} de ${cases} · fiabilidad ${Math.round(share * 100)} %`, `Papers like this got ${hits} of ${cases} right · ${Math.round(share * 100)}% reliable`) : SOURCE[source]()}</small></span>
              <button type="button" className="mn-btn mn-btn--sm" onClick={() => go("talk", { type: "media", actor: `media:${id}` })}>{t("Llamar", "Call")}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default function Rumours() {
  const { career, act } = useManager();
  const [negotiate, form] = useNegotiation();
  const [chosen, choose] = useState("");
  const [note, setNote] = useState("");
  const live = liveRumours(career);
  const own = live.filter((rumour) => isOwn(career, rumour));
  const others = live.filter((rumour) => !isOwn(career, rumour));
  const over = endedRumours(career);
  const answer = (id, option) => {
    const result = act((c) => answerRumour(c, id, option));
    setNote(result?.error ? t("Eso ya no se puede hacer.", "That can no longer be done.")
      : result?.result === "works" ? t("Ha funcionado: ahora pide un poco menos.", "It worked: the asking price is a little lower.")
        : result?.result === "bluff" ? t("Sabía que no era verdad. Confía menos en ti.", "They knew it was not true, and trust you less.") : "");
  };
  const run = (fn) => setNote(act(fn)?.error ? t("Esta opción ya no está disponible.", "This option is no longer available.") : "");
  return (
    <div className="oc-world">
      <PageHeader title={t("Rumores", "Rumours")} />
      <p className="oc-world__quota">{t("Contactos para esta carrera", "Contacts for this race")}: <b>{contactsLeft(career)}</b></p>
      {note && <p className="oc-story__note" role="status">{note}</p>}
      <div className="oc-world__grid">
        <div>
          <Stories title={t("Sobre tu equipo", "About your team")} list={own} answer={answer} empty={t("Nadie habla de tu equipo ahora mismo.", "Nobody is talking about your team right now.")} />
          <Stories title={t("Sobre los demás", "About the others")} list={others} answer={answer} empty={career.market.ai ? t("Los equipos ya han anunciado sus decisiones.", "The teams have announced their decisions.") : t("El paddock está tranquilo.", "The paddock is quiet.")} />
          {over.length > 0 && <section className="oc-stories"><h2>{t("En qué quedaron", "How they ended")}</h2><ul className="oc-stories__over">{over.map((rumour) => <li key={rumour.id}><span>{headline(career, rumour.claim)}</span><b>{END[rumour.state]()}</b></li>)}</ul></section>}
        </div>
        <div>
          <Press />
          <div className="mn-pd"><NegotiationDesk run={run} negotiate={negotiate} chosen={chosen} choose={choose} /><ContactLog /></div>
        </div>
      </div>
      {form}
    </div>
  );
}
