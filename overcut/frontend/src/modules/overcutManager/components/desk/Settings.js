/** Settings (GESTION-VIVA §9.2; RF-INB-04, RNF-06/09): names, scenes, saved conversations and the optional model. */

import React, { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, Panel } from "../atoms";
import { useManager } from "../context";
import { IconDownload, IconSave, IconTalk } from "../icons";
import ConfirmSheet from "../talk/ConfirmSheet";
import { ModelPanel } from "../talk/ModelPanel";
import { t } from "../texts";
import SaveSheet from "../SaveSheet";
import { scenesOn, setScenes } from "./prefs";
import "../styles/today.css";

export const Switch = ({ on, onChange, title, children }) => (
  <button type="button" role="switch" aria-checked={on} className="oc-switch" onClick={() => onChange(!on)}>
    <span><strong>{title}</strong><small>{children}</small></span>
    <i aria-hidden="true" />
  </button>
);

export default function Settings() {
  const { career, act, backTo } = useManager();
  const [scenes, putScenes] = useState(scenesOn);
  const [forget, setForget] = useState(false);
  const [saving, setSaving] = useState(false);
  const lines = Object.values(career.gestion?.talk || {}).reduce((sum, list) => sum + list.length, 0);
  return (
    <div className="oc-settings">
      <PageHeader title={t("Ajustes", "Settings")} meta={t("De esta partida y de este ordenador", "For this career and this computer")} />
      <div className="oc-settings__grid">
        <Panel title={t("Personas y escenas", "People and scenes")}>
          {career.gestion && (
            <Switch on={career.gestion.prefs.realNames !== false} title={t("Nombres reales en las conversaciones", "Real names in conversations")}
              onChange={(on) => act((c) => { c.gestion.prefs.realNames = on; })}>
              {t("Lo que dicen es ficción del juego. Sin nombres reales, cada persona recibe uno inventado y fijo.", "What they say is fiction made by the game. Without real names, each person gets one invented name that never changes.")}
            </Switch>
          )}
          <Switch on={scenes} title={t("Escenas", "Scenes")} onChange={(on) => { setScenes(on); putScenes(on); }}>
            {t("Una firma importante, una llegada o un edificio nuevo se enseñan en una escena breve. Siempre puedes saltarla.", "An important signature, an arrival or a new building get a short scene. You can always skip it.")}
          </Switch>
        </Panel>
        <Panel title={t("Conversaciones guardadas", "Saved conversations")} icon={IconTalk}>
          <p>{lines ? t(`Tu partida guarda ${lines} frases. Borrarlas no cambia ninguna promesa, relación ni trato.`, `Your career keeps ${lines} lines. Deleting them changes no promise, relationship or deal.`) : t("Aún no hay conversaciones guardadas.", "There are no saved conversations yet.")}</p>
          <button type="button" className="mn-btn" disabled={!lines} onClick={() => setForget(true)}>{t("Borrar lo escrito", "Delete the text")}</button>
        </Panel>
        <Panel title={t("Partida", "Career")} icon={IconSave}>
          <p>{t("Se guarda sola en este navegador. Expórtala para tener una copia o seguir en otro ordenador.", "It saves itself in this browser. Export it to keep a copy or go on with another computer.")}</p>
          <div className="oc-settings__row">
            <button type="button" className="mn-btn" onClick={() => setSaving(true)}><IconDownload size={16} />{t("Guardar y exportar", "Save and export")}</button>
            <Link className="mn-btn mn-btn--ghost" to={backTo || "/careerMode"}>{t("Salir al Modo Carrera", "Exit to Career Mode")}</Link>
          </div>
        </Panel>
        <Panel className="oc-settings__model" title={t("Conversación libre", "Free conversation")}><ModelPanel /></Panel>
      </div>
      <ConfirmSheet open={forget} onClose={() => setForget(false)} title={t("¿Borrar lo escrito?", "Delete the text?")} confirmLabel={t("Borrar", "Delete")}
        consequences={[t("Se borran las frases de todas las conversaciones de esta partida.", "The lines of every conversation in this career are deleted."), t("Las promesas, las relaciones y los tratos siguen igual.", "Promises, relationships and deals stay as they are.")]}
        onConfirm={() => act((c) => { c.gestion.talk = {}; })} />
      <SaveSheet open={saving} onClose={() => setSaving(false)} />
    </div>
  );
}
