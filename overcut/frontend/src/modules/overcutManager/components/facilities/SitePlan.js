/** The site from above as a drawing (RNF-09): the same plots as the 3D view, for browsers without WebGL and for whoever prefers it. */

import React from "react";
import { PARKS, PLOTS, ROADS, modulesOf } from "../../three/campus/layout";
import { t } from "../texts";

export default function SitePlan({ state, labels, selected, onSelect }) {
  return (
    <svg className="mn-fac-plan" viewBox="-130 -76 262 166" role="group" aria-label={t("Plano de la sede", "Site plan")}>
      {ROADS.map(([x1, z1, x2, z2, w], n) => <line key={n} className="mn-fac-plan__road" x1={x1} y1={z1} x2={x2} y2={z2} strokeWidth={w} />)}
      {PARKS.map(([x, z, w, d], n) => <rect key={n} className="mn-fac-plan__park" x={x - w / 2} y={z - d / 2} width={w} height={d} />)}
      {labels.map(({ id, name }) => {
        const plot = PLOTS[id];
        const { level, works } = state[id];
        const { built, next } = modulesOf(id, level, Boolean(works));
        const choose = () => onSelect(id);
        return (
          <g key={id} role="button" tabIndex={0} aria-pressed={selected === id} aria-label={name} className={`mn-fac-plan__plot${selected === id ? " is-on" : ""}`} transform={`translate(${plot.x} ${plot.z})`}
            onClick={choose} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(); } }}>
            <rect className="mn-fac-plan__land" x={-plot.w / 2} y={-plot.d / 2} width={plot.w} height={plot.d} />
            {built.map((m, n) => (m.r && m.shape !== "duct" ? <circle key={n} cx={m.x} cy={m.z} r={m.r} /> : <rect key={n} x={m.x - m.w / 2} y={m.z - m.d / 2} width={m.w} height={m.d} rx={m.shape === "duct" ? 6 : 0.6} />))}
            {next.map((m, n) => <rect key={`n${n}`} className="is-next" x={m.x - m.w / 2} y={m.z - m.d / 2} width={m.w} height={m.d} />)}
          </g>
        );
      })}
    </svg>
  );
}
