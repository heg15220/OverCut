/** Free text (GESTION-VIVA §9.2, §9.3): Enter sends, Shift and Enter breaks the line, nothing typed is ever lost. */

import React, { useEffect, useRef } from "react";
import balance from "../../data/balance/gestion.json";
import { t } from "../texts";
import { modelOffered, understands, useModel } from "./model";

const LIMIT = balance.turn.messageChars;

export default function Composer({ value, onChange, onSend, busy, name, onActivate }) {
  const model = useModel();
  const field = useRef(null);
  const ready = understands(model);
  useEffect(() => {
    const node = field.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(132, node.scrollHeight + 2)}px`;
  }, [value, ready]);
  if (!modelOffered() && model.phase === "none") return null;
  if (["loading", "measuring"].includes(model.phase)) return <p className="oc-composer__state" role="status">{t("Preparando la conversación libre. Mientras, puedes usar las respuestas.", "Getting free conversation ready. Meanwhile, use the answers.")}</p>;
  if (!ready) {
    return (
      <button type="button" className="oc-composer__activate" onClick={onActivate}>
        <strong>{t("Activar conversación libre", "Turn on free conversation")}</strong>
        <small>{t("Opcional. Escribe con tus palabras; todo se queda en este ordenador.", "Optional. Write in your own words; everything stays on this computer.")}</small>
      </button>
    );
  }
  const left = LIMIT - value.length;
  const send = () => value.trim() && !busy && onSend(value);
  return (
    <div className="oc-composer">
      <textarea ref={field} rows={1} value={value} maxLength={LIMIT} aria-label={t(`Escribe a ${name}`, `Write to ${name}`)} placeholder={t("Escribe con tus palabras", "Write in your own words")}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }} />
      <button type="button" className="mn-btn" disabled={busy || !value.trim()} onClick={send}>{t("Enviar", "Send")}</button>
      {left < 60 && <small className="oc-composer__left" role="status">{t(`Quedan ${left} caracteres`, `${left} characters left`)}</small>}
    </div>
  );
}
