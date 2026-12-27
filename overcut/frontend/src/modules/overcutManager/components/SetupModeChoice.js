import React from "react";
import { IconWrench, IconLock, IconCheck } from "./icons";
import { SETUP_MODE, t } from "./texts";
import "./styles/setupLab.css";

export default function SetupModeChoice({ value, onChange }) {
  const options = [
    ["open", IconWrench, SETUP_MODE.open(), t("Ajusta cada coche en libres. Las tandas revelan qué necesita el piloto en cada circuito.", "Tune each car in practice. Runs reveal what the driver needs at each circuit.")],
    ["fixed", IconLock, SETUP_MODE.fixed(), t("Todos compiten con el mismo reglaje. Solo tendrás que planificar las tandas y la estrategia.", "Everyone races with the same setup. Plan your runs and strategy without tuning the car.")],
  ];
  return <section className="oc-tune-choice" aria-label={t("Reglajes de la partida", "Career setups")}>
    <h3>{t("Reglajes de la partida", "Career setups")}</h3>
    <div>{options.map(([id, Icon, title, detail]) =>
      <label key={id} className={value === id ? "selected" : ""}>
        <input type="radio" name="setupMode" value={id} checked={value === id} onChange={() => onChange(id)} />
        <Icon size={24} /><span><b>{title}</b>{detail}</span>
        {value === id && <IconCheck size={18} />}
      </label>)}</div>
  </section>;
}
