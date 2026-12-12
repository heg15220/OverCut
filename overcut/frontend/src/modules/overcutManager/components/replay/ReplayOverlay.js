/**
 * What sits over the picture during a replay (F1M24-GAMEPLAY §2.5 replays, CAM-3; RF-3D-04,
 * RNF-07, RNF-08, RNF-09): OverCut's own sting - the OverCut logo, wiping in and out over the
 * picture for replay.stingSec at each end (no asset, sound or text of any other game) - and,
 * while the replay runs, the rest of the HUD hidden but for a label (what happened, in words:
 * never colour alone), the driver and a skip button (Escape too). With prefers-reduced-motion the
 * sting is a still card, without the wipe.
 *
 * Controlled: `plan` (replayBuffer.planReplay) and `elapsed` (the replay clock, seconds, which
 * HUD-4 owns in LiveRace) decide what shows; `names` maps car ids to names; `onSkip` ends it.
 * It draws only: nothing here touches the race (RNF-05).
 */

import React, { useEffect, useRef, useState } from "react";
import logo from "../../../app/components/Resources/LogoOverCut.png";
import { prefersReducedMotion } from "../Transition";
import { t } from "../texts";
import { replayFrameAt } from "./replayBuffer";
import { IconCamera, IconFastForward, IconPause, IconPlay } from "../icons";
import HelmetProfile from "./HelmetProfile";
import "./replay.css";

/** The words for what a replay shows (ES / EN, RNF-08). */
export const replayLabel = (trigger) => {
  switch (trigger) {
    case "fastest":
      return t("Vuelta rápida", "Fastest lap");
    case "contact":
      return t("Contacto", "Contact");
    case "pass":
      return t("Adelantamiento", "Overtake");
    case "mistake":
      return t("Error de pilotaje", "Driver error");
    case "dnf":
      return t("Abandono", "Retirement");
    case "pitOther":
      return t("Parada en boxes", "Pit stop");
    case "finish":
      return t("Bandera a cuadros", "Chequered flag");
    // INC-6 (INCIDENTS.md §5): the incident sequence's replay and the "watch replay" of a crash, damage, failure or retirement.
    case "incident":
      return t("Incidente", "Incident");
    default:
      return t("Repetición", "Replay");
  }
};

/**
 * Milliseconds of each sting of a plan (CAM-C3, VIEW-13: broadcast.json replay.stingSec, the one
 * source - audio.json ui.sting reads the same length). Published as data-sting-ms with data-phase so
 * an acceptance check can time the sting (1,5-2,1 s) without reading the CSS.
 */
export const stingMs = (plan) => Math.round(Math.max(0, plan?.stingSec || 0) * 1000);

export default function ReplayOverlay({ plan, elapsed = 0, names = {}, drivers = {}, year, round, grandPrixId, paused, rate = 1, onPause, onRate, onSeek, onSkip }) {
  const [reduced] = useState(prefersReducedMotion);
  const skip = useRef(onSkip);
  skip.current = onSkip;

  useEffect(() => {
    if (!plan) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      skip.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [plan]);

  if (!plan) return null;
  const frame = replayFrameAt(plan, elapsed);
  if (frame.phase === "done") return null;
  const sting = frame.phase === "stingIn" || frame.phase === "stingOut";
  const ids = [...new Set([plan.subjectId, plan.otherId].filter((id) => id != null && names[id]))];
  const played = frame.tau - plan.from;
  const shot = plan.angles.indexOf(frame.angle) + 1;
  return (
    <div className={`mn-replay is-${frame.phase}${reduced ? " is-still" : ""}`} data-testid="replay-overlay" data-phase={frame.phase} data-sting-ms={stingMs(plan)}
      style={{ "--mn-replay-sting": `${stingMs(plan)}ms`, "--played": `${100 * played / plan.contentSec}%`, "--moment": `${100 * (plan.at - plan.from) / plan.contentSec}%` }}>
      {sting && (
        <div key={frame.phase} className="mn-replay__sting" aria-hidden="true" data-testid="replay-sting">
          {["left", "right"].map((side) => <div key={side} className={`mn-replay__shutter is-${side}`}><img src={logo} alt="" /></div>)}
        </div>
      )}
      <div className="mn-replay__bar" role="status" aria-live="polite">
        <div className="mn-replay__heading">
          <span className="mn-replay__tag"><IconPlay size={16} />{t("Repetición", "Replay")}</span>
          <strong>{replayLabel(plan.trigger)}</strong>
          {plan.lap > 0 && <span>{t("Vuelta", "Lap")} {plan.lap}</span>}
        </div>
        <div className="mn-replay__drivers">
          {ids.map((id, i) => (
            <React.Fragment key={id}>
              {i > 0 && <span className="mn-replay__divider"> · </span>}
              <div className="mn-replay__driver" style={{ "--team": drivers[id]?.color || "var(--mn-brand-gold)" }}>
                <HelmetProfile id={id} driver={drivers[id]} year={year} round={round} grandPrixId={grandPrixId} />
                <span>{names[id]}</span>
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="mn-replay__controls">
        {!sting && (
          <>
            {onPause && <button type="button" onClick={onPause} aria-label={paused ? t("Reanudar", "Resume") : t("Pausa", "Pause")}>{paused ? <IconPlay /> : <IconPause />}</button>}
            {onRate && <button type="button" onClick={onRate} aria-label={t("Cámara lenta", "Slow motion")} aria-pressed={rate < 1}>{rate}×</button>}
            <span className="mn-replay__angle"><IconCamera size={16} />{frame.angle.kind === "onboard" ? "Onboard" : "TV"} {shot}/{plan.angles.length}</span>
            {onSeek && <div className="mn-replay__timeline">
              <input aria-label={t("Tiempo de repetición", "Replay time")} type="range" min="0" max={plan.contentSec} step="0.01" value={played} onChange={(event) => onSeek(Number(event.target.value))} />
              <i aria-hidden="true" />
            </div>}
            <span className="mn-replay__clock">{played.toFixed(1)} / {plan.contentSec.toFixed(1)} s</span>
          </>
        )}
        <button type="button" className="mn-replay__skip" onClick={() => skip.current?.()}>
          {t("Saltar", "Skip")} <IconFastForward size={15} />
        </button>
      </div>
    </div>
  );
}
