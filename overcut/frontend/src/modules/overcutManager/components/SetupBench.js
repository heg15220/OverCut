import React, { useState } from "react";
import { setSetup, setupProfile, setupStateOf } from "../engine/career";
import { FEELINGS, SLIDERS, feelingsOf, scaleOf, setupDistance } from "../engine/setup";
import { confidenceLevelOf } from "./SessionResults";
import { IconFrontWing, IconRearWing, IconGauge, IconTyre, IconWrench, IconHelmet, IconTimer, IconLock } from "./icons";
import { useManager } from "./context";
import { t, lapTime } from "./texts";
import "./styles/setupLab.css";

export const FEELING_TEXT = {
  oversteer: () => t("Sobreviraje", "Oversteer"),
  braking: () => t("Estabilidad al frenar", "Braking stability"),
  cornering: () => t("Paso por curva", "Cornering"),
  traction: () => t("Tracción", "Traction"),
  straights: () => t("Rectas", "Straights"),
};

const controls = {
  frontWing: () => [IconFrontWing, t("Alerón delantero", "Front wing"), t("Más ángulo da más giro y apoyo delantero. Pierdes punta y la zaga puede deslizar.", "More angle sharpens turn-in at the cost of top speed and rear stability.")],
  height: () => [IconFrontWing, t("Altura delantera", "Front ride height"), t("Bajar el morro aumenta la carga delantera y el giro a costa de la velocidad en recta.", "Lowering the nose adds front load and rotation at the cost of straight-line speed.")],
  rearWing: () => [IconRearWing, t("Alerón trasero", "Rear wing"), t("Más carga estabiliza la frenada y mejora la tracción. Menos carga da más velocidad en recta.", "More load stabilises braking and improves traction. Less load gives more top speed.")],
  antiRoll: () => [IconGauge, t("Reparto de barras", "Anti-roll distribution"), t("Más rigidez atrás ayuda a rotar el coche, pero resta tracción a la salida y estabilidad en frenada.", "A stiffer rear helps rotation but reduces exit traction and braking stability.")],
  camber: () => [IconTyre, t("Caída", "Camber"), t("Más caída negativa aumenta el apoyo en curva. Comprueba también el equilibrio al frenar y acelerar.", "More negative camber adds cornering grip. Check braking and traction as well.")],
  toe: () => [IconWrench, t("Divergencia", "Toe-out"), t("Más apertura cambia la respuesta en la entrada a curva y el reparto de agarre al frenar.", "More toe-out changes turn-in and the grip balance under braking.")],
};

const pct = n => Math.round(n * 100) + "%";
const grade = n => [t("Muy bajo", "Very low"), t("Bajo", "Low"), t("Regular", "Fair"), t("Bueno", "Good"), t("Muy bueno", "Very good"), t("Óptimo", "Optimal")][confidenceLevelOf(n).index];

export default function SetupBench({ driver, phase }) {
  const { career, act } = useManager();
  const [focus, setFocus] = useState("frontWing");
  const { setup, runs } = setupStateOf(career, driver.id);
  const { last, best, report } = runs;
  const now = feelingsOf(setup);
  const previous = last && feelingsOf(last.setup);
  const peak = best && feelingsOf(best.setup);
  const locked = Boolean(phase && phase !== "garage");
  const profile = setupProfile(career);
  const control = key => controls[career.year < 1990 && key === "frontWing" ? "height" : key]();
  const change = values => act(c => setSetup(c, driver.id, values));
  const differs = !last || !!setupDistance(setup, last.setup);
  const tested = !differs ? last : best && !setupDistance(setup, best.setup) ? best : null;

  return <section className="oc-lab" aria-label={t("Reglajes de ", "Setup for ") + driver.name}>
    <div className="oc-lab-panel">
      <h3><IconWrench />{t("Puesta a punto", "Car setup")}</h3>
      {SLIDERS.map(key => {
        const [Icon, label] = control(key);
        const shown = scaleOf(key, career.year, setup[key]);
        return <label className={"oc-lab-control" + (focus === key ? " active" : "")} key={key}>
          <Icon size={18}/><span>{label}</span><b>{shown}</b>
          <input type="range" min="0" max="100" step="1" value={setup[key]} disabled={locked}
            aria-label={label + " " + driver.name} aria-valuetext={shown}
            style={{ "--filled": setup[key] + "%" }}
            onFocus={() => setFocus(key)} onChange={e => { setFocus(key); change({ ...setup, [key]: Number(e.target.value) }); }} />
        </label>;
      })}
      <button type="button" className="oc-lab-restore" disabled={locked || !best || !setupDistance(setup, best.setup)} onClick={() => change(best.setup)}>
        {locked && <IconLock size={16}/>}{locked ? t("Coche en pista", "Car on track") : t("Recuperar el mejor reglaje", "Restore best setup")}
        <b>{best ? pct(best.score) : "—"}</b>
      </button>
    </div>
    <div className="oc-lab-panel">
      <h3><IconGauge />{t("Equilibrio del coche", "Car balance")}</h3>
      <div className="oc-lab-axis"><span>{t("Sensación", "Feedback")}</span><span>MIN <i/> MAX</span><span>{t("Última tanda", "Last run")}</span></div>
      {FEELINGS.map(key => {
        const range = report?.[key];
        const score = last?.ratings?.[key];
        return <div key={key} className="oc-lab-row">
          <span>{FEELING_TEXT[key]()}</span>
          <div className="oc-lab-rail" role="img" aria-label={FEELING_TEXT[key]() + " " + pct(now[key]) + (range ? " · " + pct(range.lo) + " – " + pct(range.hi) : "")}>
            {range && <em style={{ left: pct(range.lo), width: pct(range.hi - range.lo) }}/>}
            {previous && <i style={{ left: pct(previous[key]) }}/>}
            {peak && <b style={{ left: pct(peak[key]) }}/>}
            <strong style={{ left: pct(now[key]) }}/>
          </div>
          <b data-grade={confidenceLevelOf(score)?.index}>{score != null ? grade(score) : "—"}</b>
        </div>;
      })}
      <div className="oc-lab-key">
        <span>▰ {t("Zona estimada", "Estimated range")}</span><span>┃ {t("Actual", "Current")}</span>
        <span>▼ {t("Anterior", "Previous")}</span><span>▲ {t("Mejor", "Best")}</span>
      </div>
      <div className="oc-lab-hint"><b>{control(focus)[1]}</b><p>{control(focus)[2]}</p></div>
    </div>
    <div className="oc-lab-panel oc-lab-driver">
      <h3><IconHelmet/>{driver.name}</h3>
      <small>{t("Confianza con este reglaje", "Setup confidence")}</small>
      <strong aria-live="polite">{tested ? pct(tested.score) : t("Sin probar", "Untested")}</strong>
      <p>{!last ? t("Completa una vuelta cronometrada y vuelve al garaje para recibir el primer informe.", "Complete a timed lap and return to the garage for the first report.") :
        t(`Tanda ${last.number} · ${grade(last.score)} · ${pct(last.score)}`, `Run ${last.number} · ${grade(last.score)} · ${pct(last.score)}`)}</p>
      <div><IconTimer size={15}/>{t("Mejor de la tanda", "Run best")}<b>{last?.bestLap ? lapTime(last.bestLap) : "—"}</b></div>
      <div>{t("Vueltas cronometradas", "Timed laps")}<b>{runs.laps || 0}</b></div>
      <div>{t("Conocimiento del reglaje", "Setup knowledge")}<b>{pct(runs.knowledge)}</b></div>
      <progress value={runs.knowledge} max="1" aria-label={t("Conocimiento del reglaje", "Setup knowledge")}/>
      <small>{t("Perfil del trazado", "Track profile")}</small>
      <div>{t("Carga aerodinámica", "Downforce")}<b>{pct(profile.aero)}</b></div>
      <div>{t("Potencia", "Power")}<b>{pct(profile.power)}</b></div>
    </div>
  </section>;
}
