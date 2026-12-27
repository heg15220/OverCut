/** RF-CAR-03, RF-INB-01/02, RNF-05/06/09. Visual playback of a completed interval. */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { daysBetween, shiftDay } from "../engine/interval";
import { Layer, layerStyle, useLayerHost } from "./atoms";
import { IconCalendar, IconFastForward, IconFlagWave } from "./icons";
import { locale, raceName, t } from "./texts";
import "./styles/passage.css";

const format = options => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
const weekday = format({ weekday: "short" });
const month = format({ month: "long", year: "numeric" });

export default function CalendarPassage({ from, to, race, onFinish }) {
  const [anchor, host] = useLayerHost(true);
  const skip = useRef(null);
  const [index, setIndex] = useState(0);
  const days = daysBetween(from, to);
  const duration = Math.min(3200, 240 + 270 * days);
  const date = shiftDay(from, index);
  // In the winter there is no race ahead: the days run to the end of the year.
  const goal = race?.date || `${to.slice(0, 4)}-12-31`;
  const remaining = daysBetween(date, goal);

  useLayoutEffect(() => {
    if (!host) return;
    const previous = document.activeElement;
    skip.current.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected && !previous.disabled) previous.focus({ preventScroll: true });
    };
  }, [host]);

  useEffect(() => {
    if (!host) return;
    // Use elapsed time, so a hidden tab or a slow frame never queues up days.
    const start = performance.now();
    let frame;
    const tick = () => {
      const elapsed = performance.now() - start;
      setIndex(Math.max(0, Math.min(days, Math.round(elapsed * days / duration))));
      if (elapsed < duration + 300) frame = requestAnimationFrame(tick);
      else onFinish();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [days, duration, host, onFinish]);

  const keys = e => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.stopPropagation();
      e.preventDefault();
      if (e.key === "Escape") onFinish();
    }
  };

  return <div ref={anchor}>
    <Layer host={host}>
      <div className="oc-passage" role="dialog" aria-modal="true" onKeyDown={keys}
        aria-label={t("Avanzando el calendario", "Advancing the calendar")}
        style={{ ...layerStyle, "--travel": `${duration}ms`, "--end": `${-100 * days}%` }}>
        <div className="oc-passage__card">
          <div className="oc-passage__label"><IconCalendar size={17}/>{t("Calendario", "Calendar")}</div>
          <time dateTime={date}>{month.format(new Date(date))}</time>
          <div className="oc-passage__window" aria-hidden="true">
            <div className="oc-passage__strip">
              {Array.from({ length: days + 9 }, (_, i) => {
                const day = shiftDay(from, i - 4);
                return <div key={day} className={index === i - 4 ? "is-current" : ""}>
                  {weekday.format(new Date(day))}<b>{day.slice(-2)}</b>
                </div>;
              })}
            </div>
          </div>
          <div className="oc-passage__rail" aria-hidden="true"><div/></div>
          <div className="oc-passage__footer">
            <IconFlagWave size={27}/>
            <div><small>{t(`En ${remaining} días`, `In ${remaining} days`)}</small>
              <strong>{race ? raceName(race.name) : t("Fin de año", "End of the year")}</strong></div>
            <button type="button" ref={skip} className="mn-btn mn-btn--sm" onClick={onFinish}>
              {t("Omitir", "Skip")}<IconFastForward size={15}/>
            </button>
          </div>
        </div>
      </div>
    </Layer>
  </div>;
}
