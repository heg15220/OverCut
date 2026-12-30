import React, { useState } from "react";
import { baseCalendar, careerRoundLimit, prepareCareerCalendar, validCalendar } from "../../engine/customSeason";
import { Sheet } from "../atoms";
import { IconCalendar, IconCheck, IconWrench } from "../icons";
import { t } from "../texts";
import { Schedule } from "./Editors";
import "./custom.css";

// Until confirmation, the entire edit stays local to the dialog.
export default function CareerCalendar({ world, initial, winter = false, onApply, onClose }) {
  const [editing, setEditing] = useState(!winter);
  const [calendar, setCalendar] = useState(() => initial || baseCalendar(world));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = calendar.length <= careerRoundLimit && validCalendar(world, calendar);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    let races;
    try {
      races = await prepareCareerCalendar(world, calendar);
    } catch {
      setFailed(true);
      setBusy(false);
      return;
    }
    onApply(races, calendar);
  };
  return <Sheet open wide={editing} title={t("Calendario", "Calendar") + " · " + world.year} onClose={busy ? undefined : onClose}>
    <div className="mn-custom mc-career">
      {!editing ? <>
        <p>{world.generated
          ? t("Aún no hay calendario oficial para este año. Puedes repetir el anterior o editarlo.", "There is no official schedule for this year yet. Keep last season’s calendar or edit it.")
          : t("Elige el calendario de esta temporada. Volverás a elegir al cambiar de año.", "Choose this season’s schedule. You’ll choose again next year.")}</p>
        <div className="mc-options">
          <button type="button" className="mn-btn mn-btn--primary" onClick={()=>onApply(null)}><IconCalendar size={18}/>
            {world.generated ? t("Repetir calendario", "Repeat calendar") : t("Calendario real", "Real calendar")} · {world.races.length} GP
          </button>
          <button type="button" className="mn-btn" onClick={()=>setEditing(true)}><IconWrench size={18}/>{t("Personalizar calendario","Customize calendar")}</button>
        </div>
      </> : <>
        <p>{t("Las fechas se asignan según el orden de los GP. Se mantienen los puntos y el reglamento del año.",
          "Dates follow the order of your Grands Prix. The season’s points and rules still apply.")}</p>
        <fieldset disabled={busy}>
          <Schedule {...{world,calendar,setCalendar}} roundLimit={careerRoundLimit}/>
        </fieldset>
        <footer>
          {!valid && <span role="alert">{t("Añade al menos un GP y revisa las vueltas y los sprints.", "Add at least one GP and check laps and sprints.")}</span>}
          {failed && <span role="alert">{t("No se pudo cargar un circuito. Vuelve a intentarlo.", "A track could not be loaded. Try again.")}</span>}
          <button type="button" className="mn-btn" disabled={busy} onClick={winter ? ()=>setEditing(false) : onClose}>
            {winter ? t("Volver","Back") : t("Cancelar","Cancel")}
          </button>
          <button type="button" className="mn-btn mn-btn--primary" disabled={busy || !valid} onClick={confirm}>
            <IconCheck size={16}/> {busy ? t("Cargando circuitos…","Loading tracks…") : t("Confirmar","Confirm")} · {calendar.length} GP
          </button>
        </footer>
      </>}
    </div>
  </Sheet>;
}
