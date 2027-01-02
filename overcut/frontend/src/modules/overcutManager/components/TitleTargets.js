import React, { useMemo } from "react";
import { finishTargets } from "../engine/titleScenario";
import { t } from "./texts";

const objective = (goal, reason, position) => {
  if (reason === "retired") return t("Fuera de carrera", "Out of the race");
  if (reason === "out") return t("Sin opciones de título", "Out of contention");
  if (reason === "others") return goal === "title" ? t("El título depende de otros", "Title depends on others") :
    t("Depende de otros resultados", "Depends on other results");
  return goal === "title" ? t(`Título con P${position}`, `P${position} for title`) :
    t(`Líder con P${position}`, `P${position} for lead`);
};

export default function TitleTargets({ ctx, rows, fastest, category }) {
  const targets = useMemo(() => finishTargets(ctx, rows, fastest, category), [ctx, rows, fastest, category]);
  return <div className="tc-goals">
    {targets.map(({ row, goal, reason, position }) =>
      <div key={row.driverId}>
        <em>{row.status === "finished" ? "P" + row.position : "–"}</em>
        <b>{row.name}</b>
        <span data-meets={position && row.position <= position ? "yes" : undefined}>
          {objective(goal, reason, position)}
        </span>
      </div>)}
    {!targets.length && <div>{t("Sin coches en parrilla", "No cars on the grid")}</div>}
    <small>{t("Se mueve un coche cada vez. Los demás mantienen su orden relativo.", "One car moves at a time. The others keep their relative order.")}</small>
  </div>;
}
