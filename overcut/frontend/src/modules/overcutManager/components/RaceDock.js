/** RF-CMD-02/03/04, RNF-08/09. One open panel at a time on narrow or short screens. */
import React from "react";
import { IconCloud, IconHeadset, IconRadio, IconTimer } from "./icons";
import { t } from "./texts";

export default function RaceDock({ panel, setPanel, drivers, rows, code, lap, laps, flag, orders, radio }) {
  const toggle = id => () => setPanel(open => open === id ? null : id);
  const props = id => ({ type: "button", "aria-expanded": panel === id, onClick: toggle(id) });
  return (
    <>
      <div className="gp-score" data-flag={flag.kind}>
        <button {...props("tower")}><IconTimer size={15} />{t("Vuelta", "Lap")} {lap}/{laps}</button>
        <button {...props("weather")}><i />{flag.label}<IconCloud size={17} /></button>
      </div>
      {radio && !panel && (
        <button type="button" className="gp-transmission" onClick={toggle("radio")}>
          <IconRadio size={16} /><span>{radio}</span>
        </button>
      )}
      <nav className="gp-dock" aria-label={t("Paneles de carrera", "Race panels")}>
        {drivers.slice(0, 2).map((car, index) => (
          <button key={car.id} {...props("card" + index)} aria-label={car.name}>
            <strong style={{ borderColor: car.color }}>{rows[car.id]?.position ?? "–"}</strong>{code(car.name)}
          </button>
        ))}
        <button {...props("tower")}><IconTimer size={18} />{t("Tiempos", "Timing")}</button>
        {orders && <button {...props("mid")}><IconHeadset size={18} />{t("Equipo", "Team")}</button>}
        <button {...props("radio")}><IconRadio size={18} />Radio</button>
      </nav>
    </>
  );
}
