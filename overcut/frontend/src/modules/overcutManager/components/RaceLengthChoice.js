import React from "react";
import { RACE_LENGTHS } from "../engine/raceLength";
import { IconCheck, IconFlag, IconGauge, IconTimer, IconTyre } from "./icons";
import { RACE_LENGTH, t } from "./texts";
import "./styles/setupLab.css";

// RF-CAR-01, RNF-08/09. How long every race of the career is.
const OPTIONS = {
  five: [IconGauge, () => t("Al ataque de principio a fin, sin parada obligatoria.", "Flat out from start to finish, with no compulsory stop.")],
  quarter: [IconTimer, () => t("El neumático se gasta antes. Una parada suele bastar.", "Tyres wear sooner. One stop is usually enough.")],
  half: [IconTyre, () => t("Más desgaste por vuelta y margen para elegir la parada.", "More wear per lap, with room to time your stop.")],
  full: [IconFlag, () => t("Las vueltas de cada Gran Premio, con el desgaste real.", "Every Grand Prix at its own laps, with real wear.")],
};

export default function RaceLengthChoice({ value, onChange }) {
  return <section className="oc-tune-choice oc-tune-choice--four" aria-label={t("Duración de las carreras", "Race length")}>
    <h3>{t("Duración de las carreras", "Race length")}</h3>
    <div>{RACE_LENGTHS.map((id) => {
      const [Icon, detail] = OPTIONS[id];
      return <label key={id} className={value === id ? "selected" : ""}>
        <input type="radio" name="raceLength" value={id} checked={value === id} onChange={() => onChange(id)} />
        <Icon size={24} /><span><b>{RACE_LENGTH[id]()}</b>{detail()}</span>
        {value === id && <IconCheck size={18} />}
      </label>;
    })}</div>
  </section>;
}
