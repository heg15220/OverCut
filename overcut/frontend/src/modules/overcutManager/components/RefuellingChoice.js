import React from "react";
import { REFUELLING } from "../engine/refuelling";
import { IconCheck, IconDroplet, IconFuel } from "./icons";
import { REFUELLING_NAME, t } from "./texts";
import "./styles/setupLab.css";

// RF-CAR-01, RF-SIM-04, RNF-08/09. Whether the seasons with refuelling keep it.
const OPTIONS = {
  real: [IconFuel, () => t("Se reposta en 1982-1983 y en 1994-2009, con las reglas de cada año.", "Cars refuel in 1982-1983 and 1994-2009, under each year's rules.")],
  fullTank: [IconDroplet, () => t("Todos salen con la gasolina de toda la carrera. Solo se para por neumáticos o daños.", "Everyone starts with fuel for the whole race. Stops are only for tyres or damage.")],
};

export default function RefuellingChoice({ value, onChange }) {
  return <section className="oc-tune-choice" aria-label={t("Repostaje", "Refuelling")}>
    <h3>{t("Repostaje", "Refuelling")}</h3>
    <div>{REFUELLING.map((id) => {
      const [Icon, detail] = OPTIONS[id];
      return <label key={id} className={value === id ? "selected" : ""}>
        <input type="radio" name="refuelling" value={id} checked={value === id} onChange={() => onChange(id)} />
        <Icon size={24} /><span><b>{REFUELLING_NAME[id]()}</b>{detail()}</span>
        {value === id && <IconCheck size={18} />}
      </label>;
    })}</div>
  </section>;
}
