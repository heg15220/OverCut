/** Before breaking something (GESTION-VIVA §9.2, 2): what will happen, in plain words, and two buttons. Esc is always "no". */

import React from "react";
import { Sheet } from "../atoms";
import { t } from "../texts";

export default function ConfirmSheet({ open, title, consequences = [], confirmLabel, danger = true, onConfirm, onClose, children }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="oc-confirm">
        {consequences.length > 0 && <ul>{consequences.filter(Boolean).map((line, index) => <li key={index}>{line}</li>)}</ul>}
        {children}
        <div className="oc-confirm__actions">
          <button type="button" className="mn-btn mn-btn--ghost" onClick={onClose}>{t("No, volver", "No, go back")}</button>
          <button type="button" className={`mn-btn ${danger ? "mn-btn--danger" : "mn-btn--primary"}`} onClick={() => { onClose(); onConfirm(); }}>{confirmLabel}</button>
        </div>
      </div>
    </Sheet>
  );
}
