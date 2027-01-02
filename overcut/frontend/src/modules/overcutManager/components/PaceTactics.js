import React from "react";
import { IconHeadset } from "./icons";
import { TACTIC_HINT, TACTIC_LABEL, tacticsPatch, tacticValue } from "./tacticsHud";
import { DEFENCE, MODE, RISK, t } from "./texts";

const hints = {
  pace: () => t("Las órdenes en auto siguen el ritmo y la situación en pista.", "Auto orders adapt to pace and track conditions."),
  neutral: () => t("Precaución en pista o en boxes. Conviene mantener la trazada.", "Caution or pit lane. Hold the racing line."),
  danger: () => t("Neumático al límite. Conviene reducir el riesgo.", "Tyre at the limit. Reduce risk."),
  worn: () => t("Desgaste alto. Conviene cuidar el neumático.", "High wear. Protect the tyre."),
  hot: () => t("Neumático caliente. Conviene reducir el riesgo.", "Tyre running hot. Reduce risk."),
  wet: () => t("Pista húmeda. Conviene evitar los pianos.", "Wet conditions. Stay off the kerbs."),
  team: () => t("Compañero cerca. Se respeta la orden de equipo.", "Team-mate close. Following the team order."),
  defend: () => t("Rival detrás. Se ajusta la defensa al agarre disponible.", "Rival behind. Defence adapts to available grip."),
  fight: () => t("Rival delante. Se valora el ataque según el ritmo.", "Rival ahead. Assessing attack based on pace."),
};

const choices = (keys, labels) => keys.filter((key) => labels[key]).map((key) => ({ value: key, label: labels[key]() }));

export const PaceTactics = ({ car, tactics, linked, command, onSaid }) => {
  const rows = [
    { key: "defence", label: t("Defensa", "Defence"), name: "setDefence", options: choices(tactics.defence, DEFENCE) },
    { key: "overtakeRisk", label: t("Riesgo al adelantar", "Overtaking risk"), name: "setOvertakeRisk", options: choices(tactics.overtakeRisk, RISK) },
    ...tactics.toggles.map((key) => ({
      key, label: TACTIC_LABEL[key](), hint: TACTIC_HINT[key](), name: "setTactics",
      options: [{ value: false, label: t("No", "Off") }, { value: true, label: t("Sí", "On") }],
    })),
  ].filter((row) => row.options.length);
  if (!rows.length) return null;
  const pins = car.tacticPins || {};
  const pinned = rows.filter(({ key }) => pins[key] !== undefined).length;
  const transmit = (name, value, text) => {
    command(name, car.id, value);
    onSaid?.({ carId: car.id, kind: "tactic", value: text });
  };
  const reset = (key, label) => transmit("followPace", key, label + " · Auto");
  const hint = hints[car.paceContext?.reason] || hints.pace;
  return (
    <div className="dc-tactics">
      <div className="dc-tactics__head">
        <IconHeadset size={16} />
        <strong>{t("Táctica", "Tactics")} · {MODE[car.mode]?.()}</strong>
        {linked && (pinned ? (
          <button type="button" className="dc-tactics__reset" onClick={() => reset("all", t("Táctica", "Tactics"))}>
            {t("Vincular todas", "Link all")} ({pinned})
          </button>
        ) : <span>{t("Vinculada al ritmo", "Linked to pace")}</span>)}
      </div>
      {linked && <p>{pinned === rows.length ? t("Todas las órdenes están fijadas a mano.", "All orders are manual.") : hint()}</p>}
      {rows.map(({ key, label, name, options, hint: tip }) => {
        const auto = linked && pins[key] === undefined;
        const active = name === "setTactics" ? tacticValue(car, key) : car[key];
        const link = t("Vincular al ritmo", "Link to pace");
        return (
          <div className="dc-tactics__row" key={key} data-tactic={key} data-linked={auto} title={tip}>
            <span>{label}</span>
            <div className="dc-tactics__values" role="radiogroup" aria-label={label}>
              {options.map((opt) => (
                <button key={String(opt.value)} type="button" role="radio" aria-checked={active === opt.value}
                  onClick={() => transmit(name, name === "setTactics" ? tacticsPatch(car, tactics.toggles, key, opt.value) : opt.value, label + " · " + opt.label)}>
                  {opt.label}
                </button>
              ))}
            </div>
            {linked && (
              <button type="button" className="dc-tactics__link" aria-label={link + " · " + label}
                title={link} aria-pressed={auto} onClick={() => reset(key, label)}>Auto</button>
            )}
          </div>
        );
      })}
    </div>
  );
};
