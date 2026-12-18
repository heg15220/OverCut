/** RF-WKD-02, RF-3D-04, RNF-02/05/08/09. Presentation only, never advances the simulator. */
import React, { useEffect, useState } from "react";
import { useOptionalConsent } from "../../../cookies/ConsentContext";
import { AD_VIGNETTES_ENABLED, RACE_BREAKS } from "../../common/components/AdVignetteConfig";
import logo from "../../app/components/Resources/LogoOverCut.png";
import { Track } from "./CircuitLoading";
import { IconClose, IconExternal } from "./icons";
import { raceName, t } from "./texts";

export function raceSlot({ lap, laps, fraction, green, sprint, blocked }) {
  if (!green || blocked || sprint || !(lap > 1 && lap < laps)) return null;
  // Round once at the boundary, e.g. 62.4 / 78 is just below 0.8 in floating point.
  const distance = Math.round(((lap - 1 + fraction) / laps) * 1e9) / 1e9;
  return RACE_BREAKS.find(slot => distance >= slot.from && distance < slot.until) || null;
}

export function useRaceBreak(frame) {
  const consent = useOptionalConsent();
  const [visible, setVisible] = useState(() => !document.hidden);
  const [state, setState] = useState({ shown: [], active: null });
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const slot = AD_VIGNETTES_ENABLED && consent?.loaded && consent.ads && !consent.bannerOpen && visible
    ? raceSlot(frame) : null;
  // A missed opportunity expires. Pausing, replaying or rotating cannot restart the timer.
  useEffect(() => {
    setState(old => {
      if (slot && !old.shown.includes(slot.id)) return { shown: [...old.shown, slot.id], active: slot };
      if (!slot && old.active) return { ...old, active: null };
      return old;
    });
  }, [slot]);
  const active = state.active === slot ? slot : null;
  useEffect(() => {
    if (!active) return undefined;
    const timeout = setTimeout(() => setState(old => old.active === active ? { ...old, active: null } : old), active.durationMs);
    return () => clearTimeout(timeout);
  }, [active]);
  return { active, close: () => setState(old => ({ ...old, active: null })) };
}

export function RaceBreak({ slot, close, circuit, race, lap, laps }) {
  const label = t("Publicidad", "Advertisement");
  return (
    <aside className="gp-break" aria-label={label} data-slot={slot.id} data-provider={slot.provider}
      style={{ "--duration": slot.durationMs + "ms" }}>
      <div className="gp-break__venue">
        <Track circuit={circuit} />
        <div><small>{t("Vuelta", "Lap")} {lap} / {laps}</small><strong>{raceName(race.name)}</strong></div>
      </div>
      <a className="gp-break__creative" href={slot.targetUrl || undefined} target="_blank" rel="noopener noreferrer">
        {slot.imageUrl ? <img className="gp-break__image" src={slot.imageUrl} alt={slot.title} /> : (
          <>
            <img className="gp-break__logo" src={logo} alt="" />
            <div><strong>{slot.title}</strong><span>{t(slot.es, slot.en)}</span></div>
          </>
        )}
        {slot.targetUrl && <IconExternal size={16} />}
      </a>
      <div className="gp-break__end">
        <small>{label}</small>
        <button type="button" onClick={close} aria-label={t("Cerrar publicidad", "Close advertisement")}><IconClose size={19} /></button>
      </div>
    </aside>
  );
}
