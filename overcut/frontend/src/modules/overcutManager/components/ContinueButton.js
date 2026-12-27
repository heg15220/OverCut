/**
 * The one button that moves the season on, saying what it will do. While something waits it steps back: the matter is the main
 * action of the view, not the calendar (GESTION-VIVA §9.2). Leaving for a race with something about to lapse, it says so first.
 */

import React, { useState } from "react";
import { IconPlay, IconRadio } from "./icons";
import { nextAction } from "../engine/career";
import { mattersOf } from "../engine/gestion/matters";
import { pendingDecision } from "../engine/interval";
import { matterTitle } from "./desk/parts";
import { expires } from "./desk/texts";
import ConfirmSheet from "./talk/ConfirmSheet";
import { useManager } from "./context";
import { raceName, t } from "./texts";

export default function ContinueButton({ size = "md" }) {
  const { career, section, advance, setWeekendOpen } = useManager();
  const [leaving, setLeaving] = useState(null);
  const action = nextAction(career);
  if (action.kind === "race" && action.stage !== "preview") {
    return (
      <button type="button" className={`mn-continue is-live mn-continue--${size}`} onClick={() => setWeekendOpen(true)}>
        <IconRadio size={18} />
        <span>{t("Volver al fin de semana", "Back to the weekend")}</span>
      </button>
    );
  }
  const waiting = action.kind === "calendar" && Boolean(pendingDecision(career));
  // Today already has its gold button on the first matter.
  const quiet = waiting || (section?.id === "today" && mattersOf(career).length > 0);
  const label = {
    calendar: () => waiting ? t("Resolver decisión", "Resolve decision") : t("Avanzar calendario", "Advance calendar"),
    race: () => t(`Ir al ${raceName(action.race.name)}`, `Go to the ${raceName(action.race.name)}`),
    review: () => t("Resumen de la temporada", "Season review"),
    "new-season": () => t(`Empezar ${action.year}`, `Start ${action.year}`),
    ended: () => t("Fin de la partida", "Career over"),
  }[action.kind];
  const go = () => {
    const late = action.kind === "race" ? mattersOf(career).filter(expires) : [];
    if (late.length) setLeaving(late);
    else advance();
  };
  return (
    <>
      <button type="button" className={`mn-continue mn-continue--${size}${quiet ? " is-quiet" : ""}`} onClick={go}>
        <span className="mn-continue__key" aria-hidden="true">
          <IconPlay size={14} />
        </span>
        <span>{label ? label() : t("Continuar", "Continue")}</span>
      </button>
      <ConfirmSheet open={Boolean(leaving)} onClose={() => setLeaving(null)} onConfirm={() => advance()}
        title={t("Esto vence durante la carrera", "These lapse during the race")}
        consequences={(leaving || []).map((entry) => matterTitle(career, entry))}
        confirmLabel={label ? label() : ""} />
    </>
  );
}
