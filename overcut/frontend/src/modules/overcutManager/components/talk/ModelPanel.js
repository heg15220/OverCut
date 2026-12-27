/**
 * The optional model: what it is, what it weighs, what is happening and how to get rid of it (GESTION-VIVA §8.8, §9.2;
 * RF-INB-04, RNF-03). Nothing is downloaded without a button that says how much, and playing without it is always the
 * other button, of the same weight.
 */

import React, { useEffect, useState } from "react";
import { Sheet } from "../atoms";
import { t } from "../texts";
import { inDevelopment, modelOffered, openModel, useModel } from "./model";
import "../styles/talk.css";

const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2).replace(".", t(",", "."))} GB` : `${Math.round(bytes / 1e6)} MB`);

const WHY = {
  off: () => t("Todavía no se ha publicado. El juego está completo sin él.", "It has not been published yet. The game is complete without it."),
  mobile: () => t("Solo funciona en ordenadores.", "It only works on computers."),
  gpu: () => t("Este navegador no puede usar la tarjeta gráfica para esto.", "This browser cannot use the graphics card for this."),
  space: () => t("No hay espacio suficiente en el disco.", "There is not enough free disk space."),
  storage: () => t("No hay espacio suficiente en el disco.", "There is not enough free disk space."),
  network: () => t("Se ha cortado la conexión. Lo descargado se conserva.", "The connection dropped. What was downloaded is kept."),
  hash: () => t("La descarga llegó dañada y se ha borrado. Prueba otra vez.", "The download arrived damaged and was deleted. Try again."),
  busy: () => t("Ya se está descargando en otra pestaña.", "It is already downloading in another tab."),
  slow: () => t("Este ordenador tarda demasiado. Se queda instalado, pero responden las frases del juego.", "This computer takes too long. It stays installed, but the game's own lines answer."),
  engine: () => t("Dejó de responder. Vuelve a prepararlo cuando quieras.", "It stopped responding. Load it again whenever you like."),
  missing: () => t("El navegador borró los archivos. Hay que descargarlo otra vez.", "The browser deleted the files. It has to be downloaded again."),
  "prompt-version": () => t("Esta versión ya no sirve para el juego actual. Actualízala.", "This version no longer fits the current game. Update it."),
};
const why = (code) => (WHY[code] || (() => t("No ha sido posible en este equipo. El juego sigue igual sin él.", "It was not possible on this computer. The game goes on without it.")))();

const STATE = { off: () => t("Sin publicar", "Not published"), preview: () => t("En pruebas", "In testing"), released: () => t("Validado", "Validated") };

export function ModelPanel({ onClose }) {
  const model = useModel();
  const [verdict, setVerdict] = useState(null);
  const [failed, setFailed] = useState(false);
  const offered = modelOffered();
  useEffect(() => {
    if (!offered) return undefined;
    let live = true;
    openModel().then((adapter) => adapter.check()).then((answer) => live && setVerdict(answer)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [offered]);
  const run = (name) => openModel().then((adapter) => adapter[name]()).catch(() => setFailed(true));
  const install = () => openModel().then(async (adapter) => {
    const answer = await adapter.install();
    if (answer?.ok) await adapter.load();
  }).catch(() => setFailed(true));
  const { phase } = model;
  const working = phase === "downloading" || phase === "verifying";
  const total = verdict?.total || model.total;
  const share = total ? Math.min(100, Math.round((model.loaded / total) * 100)) : 0;
  return (
    <div className="oc-model">
      <p>{t("Con un modelo de lenguaje en tu ordenador puedes escribir lo que quieras y te responden con sus propias palabras. El juego sigue decidiendo qué pasa: el modelo solo entiende y redacta.", "With a language model on your computer you can write whatever you like and people answer in their own words. The game still decides what happens: the model only understands and writes.")}</p>
      <dl>
        <div><dt>{t("Estado", "State")}</dt><dd>{offered ? STATE[model.label === "off" ? "preview" : model.label]() : STATE.off()}{inDevelopment() && t(" · interruptor de desarrollo", " · development switch")}</dd></div>
        <div><dt>{t("En este ordenador", "On this computer")}</dt><dd>{{ none: t("No instalado", "Not installed"), partial: t("Descarga a medias", "Partly downloaded"), downloading: t("Descargando", "Downloading"), verifying: t("Comprobando", "Checking"), installed: t("Instalado", "Installed"), loading: t("Preparándose", "Getting ready"), measuring: t("Midiendo la velocidad", "Measuring the speed"), ready: model.tier === "full" ? t("En marcha", "Running") : t("En marcha, solo para entender", "Running, only to understand") }[phase]}</dd></div>
        {offered && total > 0 && <div><dt>{t("Tamaño", "Size")}</dt><dd>{size(total)}</dd></div>}
        {model.version && <div><dt>{t("Versión", "Version")}</dt><dd className="is-code">{model.version}</dd></div>}
        {model.timings && <div><dt>{t("Velocidad medida", "Measured speed")}</dt><dd>{((model.timings.understandMs + model.timings.speakMs) / 1000).toFixed(1).replace(".", t(",", "."))} {t("s por respuesta", "s per answer")}</dd></div>}
      </dl>
      {working && (
        <div className="oc-model__bar">
          <progress max="100" value={share} aria-label={phase === "verifying" ? t("Comprobación", "Check") : t("Descarga", "Download")} />
          <span>{size(model.loaded)} {t("de", "of")} {size(total)}</span>
        </div>
      )}
      {!offered && <p className="oc-model__why">{WHY.off()}</p>}
      {failed && <p className="oc-model__why" role="alert">{why("failed")}</p>}
      {model.error && !working && <p className="oc-model__why" role="alert">{why(model.error)}</p>}
      {verdict && !verdict.ok && phase === "none" && !model.error && <p className="oc-model__why">{why(verdict.reason)}</p>}
      <ul className="oc-model__facts">
        <li>{t("Todo ocurre en este equipo. Lo que escribes no se envía a ningún sitio.", "Everything happens on this computer. What you write is not sent anywhere.")}</li>
        <li>{t("Usa la tarjeta gráfica. Se apaga al empezar un fin de semana de carreras.", "It uses the graphics card. It switches off when a race weekend starts.")}</li>
      </ul>
      <div className="oc-model__actions">
        {offered && ["none", "partial"].includes(phase) && verdict?.ok && <button type="button" className="mn-btn" onClick={install}>{phase === "partial" ? t("Seguir la descarga", "Resume the download") : t(`Descargar ${size(total)}`, `Download ${size(total)}`)}</button>}
        {phase === "downloading" && <button type="button" className="mn-btn" onClick={() => run("pause")}>{t("Pausar", "Pause")}</button>}
        {phase === "installed" && <button type="button" className="mn-btn" onClick={() => run("load")}>{t("Preparar ahora", "Get it ready now")}</button>}
        {phase === "installed" && model.update && <button type="button" className="mn-btn" onClick={install}>{t("Actualizar", "Update")}</button>}
        {phase === "ready" && <button type="button" className="mn-btn" onClick={() => run("unload")}>{t("Apagar", "Switch off")}</button>}
        {["partial", "installed", "ready"].includes(phase) && <button type="button" className="mn-btn" onClick={() => run("remove")}>{t("Borrar del ordenador", "Delete from this computer")}</button>}
        {onClose && <button type="button" className="mn-btn" onClick={onClose}>{["none", "partial"].includes(phase) ? t("Seguir sin él", "Go on without it") : t("Cerrar", "Close")}</button>}
      </div>
    </div>
  );
}

export const ModelSheet = ({ open, onClose }) => <Sheet open={open} onClose={onClose} title={t("Conversación libre", "Free conversation")}><ModelPanel onClose={onClose} /></Sheet>;

/** The model is slow: said once, with a choice; nothing changes by itself. */
export function ModelNotice() {
  const model = useModel();
  if (model.notice?.kind !== "slow") return null;
  const pick = (tier) => openModel().then((adapter) => (tier ? adapter.setTier(tier) : adapter.dismissNotice()));
  return (
    <div className="oc-talk__problem" role="status">
      <p>{t("La conversación libre va lenta en este equipo.", "Free conversation is slow on this computer.")}</p>
      <button type="button" className="mn-btn mn-btn--sm" onClick={() => pick(model.notice.suggest || "none")}>{model.notice.suggest === "understand" ? t("Que solo entienda", "Only understand") : t("Usar las frases del juego", "Use the game's lines")}</button>
      <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={() => pick(null)}>{t("Dejarlo así", "Leave it")}</button>
    </div>
  );
}
