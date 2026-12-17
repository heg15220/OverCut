/** RF-CAR-03, RF-INB-01/02, RF-HIS-00. Only already-delivered items are visible. */
import React, { useLayoutEffect, useRef } from "react";
import { currentInterval, daysBetween, needsAdvance, pendingDecision, shiftDay } from "../engine/interval";
import { markRead } from "../engine/inbox";
import { useManager } from "./context";
import { IconCalendar, IconChevronRight, IconFastForward, IconFlagWave, IconInbox, IconCheck } from "./icons";
import { inboxTitle, locale, raceName, shortDate, t } from "./texts";
import "./styles/diary.css";

const weekday = new Intl.DateTimeFormat(locale, { weekday:"short", timeZone:"UTC" });
export default function SeasonDiary() {
  const { career, advance, act, go } = useManager();
  const race = career.world.races[career.round];
  const cursor = currentInterval(career);
  const strip = useRef(null);
  const today = cursor?.today;
  useLayoutEffect(() => {
    const list = strip.current;
    const day = list?.querySelector('[aria-current="date"]');
    if (day) list.scrollLeft = Math.max(0, day.offsetLeft - day.offsetWidth);
  }, [today, race]);
  if (!race?.date || !Number.isFinite(Date.parse(race.date)) || career.ended || career.weekend) return null;
  const start = cursor?.from || shiftDay(race.date, -3);
  const now = today || start;
  const remaining = daysBetween(now, race.date);
  const length = daysBetween(start, race.date);
  if (!(length >= 1 && length <= 366)) return null;
  const waiting = pendingDecision(career);
  const canAdvance = needsAdvance(career);
  const messages = career.inbox.filter(item => item.date >= start && item.date <= now && item.round === career.round);
  const open = item => {
    act(c => markRead(c, item.id));
    go("inbox", { inboxId: item.id });
  };
  return <section className="oc-diary" aria-label={t("Agenda de temporada", "Season diary")}>
    <div className="oc-diary__top">
      <div aria-live="polite">
        <IconCalendar size={20}/><strong>{shortDate(now)} {career.year}</strong>
        <span>{t(`${remaining} días para el ${raceName(race.name)}`, `${remaining} days to the ${raceName(race.name)}`)}</span>
      </div>
      {canAdvance && <div>
        {!waiting && <button className="mn-btn mn-btn--sm" type="button" onClick={() => advance(shiftDay(now, 1))}>
          {t("Un día", "One day")}<IconChevronRight size={14}/></button>}
        <button type="button" className="mn-btn mn-btn--primary mn-btn--sm" onClick={() => advance()}>
          <IconFastForward size={15}/>{waiting ? t("Resolver decisión", "Resolve decision") : t("Hasta la próxima novedad", "Until next update")}
        </button>
      </div>}
    </div>
    <ol className="oc-diary__days" ref={strip}>
      {Array.from({ length:length + 1 }, (_, index) => {
        const date = shiftDay(start, index);
        const isRace = date === race.date || (cursor && !index);
        const mail = messages.find(item => item.date === date);
        const move = !waiting && date > now && date <= cursor?.until;
        const day = weekday.format(new Date(date));
        const title = mail ? inboxTitle(career, mail) : isRace ? raceName(index ? race.name : career.world.races[career.round - 1].name)
          : date === now ? t("Hoy", "Today") : move ? t("Avanzar hasta", "Advance to") : date >= shiftDay(race.date, -3) ? t("Fin de semana", "Race weekend") : day;
        const Icon = isRace ? IconFlagWave : mail ? IconInbox : date < now ? IconCheck : null;
        return <li key={date} aria-current={date === now ? "date" : undefined} className={isRace ? "is-race" : mail ? "has-mail" : date < now ? "is-past" : ""}>
          <button type="button" disabled={!move && !mail} onClick={() => mail ? open(mail) : advance(date)}
            title={title} aria-label={`${title} · ${shortDate(date)}`}>
            <span>{Icon && <Icon size={14}/>} {date === now ? t("Hoy", "Today") : isRace ? "GP" : day}</span>
            <b>{shortDate(date)}</b>
          </button>
        </li>;
      })}
    </ol>
    {messages.length > 0 && <div className="oc-diary__mail">
      {messages.map(item => <button key={item.id} type="button" onClick={() => open(item)}>
        <IconInbox size={15}/> {shortDate(item.date)} · {inboxTitle(career, item)} <IconChevronRight size={14}/>
      </button>)}
    </div>}
  </section>;
}
