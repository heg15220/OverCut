/** RF-WKD-02, RF-3D-04, RNF-02/05/08/09. Presentation only, never advances the simulator. */
import React, { useEffect, useState } from "react";
import AdSenseUnit, { useAdvertisingAllowed } from "../../common/components/AdSenseUnit";
import { adDevice, googleUnit, RACE_BREAKS } from "../../common/components/AdVignetteConfig";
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

// Local manual check (RF-WKD-02, RF-CMD-04). Never change the production windows.
const previewStart = process.env.NODE_ENV === "development" && process.env.REACT_APP_PREVIEW_RACE_BREAKS === "true";

function openingSlot({ lap, laps, green, sprint, blocked }, { active, shown }) {
  if (!green || blocked || sprint || lap < 1 || lap > 2 || lap >= laps) return null;
  return active || RACE_BREAKS.find(slot => !shown.includes(slot.id)) || null;
}

export function useRaceBreak(frame, preview = previewStart) {
  const allowed = useAdvertisingAllowed();
  const [visible, setVisible] = useState(() => !document.hidden);
  const [state, setState] = useState({ shown: [], active: null });
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const candidate = allowed && visible
    ? (preview ? openingSlot(frame, state) : raceSlot(frame)) : null;
  const device = adDevice(frame.width || window.innerWidth, frame.height || window.innerHeight,
    window.matchMedia?.("(pointer: coarse)")?.matches);
  const unit = candidate && !preview ? googleUnit(candidate, device) : null;
  // Only a player pause can open a Google placement. House promotions run in live play.
  const slot = unit ? (frame.paused && !frame.drawerOpen ? candidate : null) : (frame.paused ? null : candidate);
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
    if (!active || unit) return undefined;
    const timeout = setTimeout(() => setState(old => old.active === active ? { ...old, active: null } : old), active.durationMs);
    return () => clearTimeout(timeout);
  }, [active, unit]);
  const adHeight = device === "desktop" ? 90 : device === "tablet" ? 60 : 50;
  // Keep the game and its controls 150 CSS pixels away from the Google creative.
  const pausedHeight = adHeight + 150;
  return { active, unit, device, pausedHeight, close: () => setState(old => ({ ...old, active: null })) };
}

export function RaceBreak({ slot, close, circuit, race, lap, laps, unit, device }) {
  const label = t("Publicidad", "Advertisement");
  if (unit) return (
    <aside className="gp-break gp-break--paused" aria-label={label} data-slot={slot.id} data-device={device}>
      <div className="gp-break__summary">
        <Track circuit={circuit} />
        <div>
          <small>{t("Pausa", "Paused")} · {t("Vuelta", "Lap")} {lap} / {laps}</small>
          <strong>{raceName(race.name)}</strong>
        </div>
      </div>
      <small>{label}</small>
      <AdSenseUnit unit={unit}>
        <a className="oc-ad-house" data-provider="overcut" href={slot.targetUrl} target="_blank" rel="noopener noreferrer">
          <img src={logo} alt="" />
          <span><strong>{slot.title}</strong>{t(slot.es, slot.en)}</span>
        </a>
      </AdSenseUnit>
    </aside>
  );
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
