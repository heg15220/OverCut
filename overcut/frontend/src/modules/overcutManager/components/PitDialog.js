/**
 * The pit-stop dialog: HUD-3 of docs/manager/F1M24-GAMEPLAY.md (pit-widget-and-dialog;
 * RF-CMD-02, RF-SIM-12, RF-SIM-13, RNF-07, RNF-08). A Sheet that pauses the session while it is
 * open (hud.json pitDialog.pauseOnOpen, live-view.json pauseOn "pitDialog": the race view holds
 * its clock through useAutoSpeed, so the engine takes no step).
 *
 * What it shows is engine/sim/pitLane.js previewPit (PIT-1, §1.7), which reads the race and
 * changes nothing (RF-SIM-15, RNF-05):
 *   - the compound to fit (the era's compounds, commands.pit), the one on the car with its life
 *     and the one the plan has next; the two-compound rule with its count when the era has it
 *   - the fuel to load in a refuelling era
 *   - the net loss against staying out under green, and under SC / VSC only in eras that have
 *     them, with what it is made of (lane, typical stationary time, double-stack wait) - net
 *     losses, never a line-to-line lane time (F1M24-GAMEPLAY §1.6)
 *   - the estimated position at the exit, the distance to the pit entry, and a warning when the
 *     team-mate stops on the same lap
 * The call goes through `onConfirm(compound, options, preview)` (race.js / stepRace requestPit).
 *
 * GS-15 (HUD-C2, F1M24-CHINA, the menu): it also shows the line-to-line stopwatch previewPit expects (lineToLine,
 * under the SC or VSC out now when the era has it: pitEstimateOf), the same definition as the pit widget's
 * stopwatch (PIT-C1), and hands the preview to the caller so the widget can show the estimate next to what it reads.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Sheet, Tyre } from "./atoms";
import { isWetTyre } from "../engine/race";
import { previewPit } from "../engine/sim/pitLane";
import { COMPOUND, ordinal, t } from "./texts";
import StrategyBoard, { tyreWord } from "./StrategyBoard";

const seconds = (value) => (Number.isFinite(value) ? `${value.toFixed(1)} s` : "—");

/** previewPit, defensively: a race the preview cannot read gives no numbers rather than a crash. */
export const safePreview = (state, carId, options) => {
  try {
    return previewPit(state, carId, options);
  } catch (error) {
    return null;
  }
};

/**
 * GS-15 (HUD-C2, F1M24-CHINA §1.5 «Estimación de la parada»): the stopwatch the stop should read, from previewPit's
 * line-to-line time - under the SC or VSC out now (`neutralised` "sc" | "vsc") when the preview has it, else green.
 * The same definition as the pit widget's stopwatch (PIT-C1). Null without a number.
 */
export const pitEstimateOf = (preview, neutralised = null) => {
  if (!preview) return null;
  if (neutralised === "sc" && preview.scAllowed && Number.isFinite(preview.lineToLineSc)) return { sec: preview.lineToLineSc, kind: "sc" };
  if (neutralised === "vsc" && preview.vscAllowed && Number.isFinite(preview.lineToLineVsc)) return { sec: preview.lineToLineVsc, kind: "vsc" };
  return Number.isFinite(preview.lineToLine) ? { sec: preview.lineToLine, kind: "green" } : null;
};

/**
 * The two-compound rule (RF-SIM-03, race.js finish): how many dry compounds the car has used,
 * how many after this stop, and how many the era asks for (0 = no rule).
 */
export const compoundRuleOf = (rules, car, compound) => {
  const mandatory = rules?.tyres?.mandatoryDryCompounds ?? 0;
  const used = new Set((car.compoundsUsed || []).concat(car.compound ? [car.compound] : []).filter((value) => value && !isWetTyre(value)));
  const before = used.size;
  if (compound && !isWetTyre(compound)) used.add(compound);
  return { mandatory, before, after: used.size };
};

export default function PitDialog({ open, onClose, car, state, rules, commands, circuit, share = null, position = null, tyreLife = null, pitThisLap = false, defaultFuel = 1, minFuel = 1, maxFuel = 1, onConfirm, onStrategy, strategyLap, progress, onCancelCall, neutralised = null }) {
  const compounds = commands.pit.tyres ? commands.pit.compounds : [];
  const planned = car ? car.plan?.compounds?.[Math.min((car.plan?.compounds?.length ?? 1) - 1, (car.stint ?? 0) + 1)] : null;
  const initial = car?.pitRequest?.compound || (compounds.includes(planned) ? planned : compounds[0]) || car?.compound;
  const [compound, setCompound] = useState(initial);
  const [fuel, setFuel] = useState(defaultFuel);
  const [wing, setWing] = useState(true);
  const [strategy, setStrategy] = useState(false);
  const refuel = Boolean(commands.pit.fuel);
  useEffect(() => {
    if (open) {
      setCompound(initial);
      setStrategy(false);
      setFuel(Math.max(minFuel, car?.pitRequest?.fuel ?? defaultFuel));
      setWing(car?.pitRequest?.frontWing !== false);
    }
    // Only when it opens: the race goes on underneath only while it is closed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // RF-CMD-02: a damaged nose is changed unless the player says no (race.js requestPit `frontWing: false`).
  const wingDamaged = Boolean(commands.pit.frontWing && car?.damage > 0);
  const changeWing = wingDamaged && wing;

  const preview = useMemo(
    () => (open && car ? safePreview(state, car.id, { circuit, share: Number.isFinite(share) ? share : undefined, tyres: commands.pit.tyres, refuelLaps: refuel ? fuel : undefined, wing: changeWing }) : null),
    [open, car, state, circuit, share, commands.pit.tyres, refuel, fuel, changeWing],
  );
  if (!car) return null;

  const rule = compoundRuleOf(rules, car, commands.pit.tyres ? compound : null);
  const estimate = pitEstimateOf(preview, neutralised);
  const life = Number.isFinite(tyreLife) ? tyreLife : null;
  const exitDelta = preview?.exitPos && position ? preview.exitPos - position : null;
  // What it costs now: under the SC or VSC that is out, when the era has it.
  const neutralLoss = neutralised === "sc" ? preview?.scAllowed && preview.lossSc : neutralised === "vsc" ? preview?.vscAllowed && preview.lossVsc : null;
  const lossNow = neutralLoss || preview?.lossGreen;
  const km = Number.isFinite(preview?.distanceToPitEntry) ? preview.distanceToPitEntry / 1000 : null;
  const title = t(`Parada de ${car.name}`, `${car.name}: pit stop`);

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="lv-pitdlg">
        <p className="lv-pitdlg__note">
          {pitThisLap ? t("Entra en boxes esta vuelta", "Boxes this lap") : t("Entra en boxes en la próxima vuelta", "Boxes next lap")}
          {km !== null ? ` · ${t(`${km.toFixed(2)} km hasta la entrada`, `${km.toFixed(2)} km to the pit entry`)}` : ""}
          {" · "}
          {t("Sesión en pausa", "Session paused")}
        </p>

        {onStrategy && (
          <button type="button" className="oc-st__toggle" aria-expanded={strategy} onClick={() => setStrategy(!strategy)}>
            {strategy ? t("Volver a la parada", "Back to the stop") : t("¿Qué me conviene? Comparar estrategias", "What suits me? Compare strategies")}
          </button>
        )}
        {strategy && onStrategy && (
          <StrategyBoard state={state} car={car} lap={Math.min(strategyLap, state.laps)}
            earliest={strategyLap + (progress && pitThisLap ? 0 : 1)} progress={progress} tyreLife={tyreLife} onApply={onStrategy} />
        )}

        {!(strategy && onStrategy) && <>

        {compounds.length > 0 && (
          <section aria-label={t("Neumático", "Tyre")}>
            <p className="lv-pitdlg__note">
              {t("Montado", "Fitted")}: <Tyre compound={car.compound} size={16} /> {COMPOUND[car.compound]?.()} · {car.tyreAge} {car.tyreAge === 1 ? t("vuelta", "lap") : t("vueltas", "laps")}
              {life !== null ? ` · ${tyreWord(life).text} (${Math.round(life * 100)}%)` : ""}
              {planned ? ` · ${t("Tu plan", "Your plan")}: ${COMPOUND[planned]?.() ?? planned}` : ""}
            </p>
            <div className="lv-pitdlg__tyres" role="radiogroup" aria-label={t("Neumático a montar", "Tyre to fit")}>
              {compounds.map((value) => (
                <button type="button" role="radio" key={value} aria-checked={value === compound} className="lv-pitdlg__tyre" onClick={() => setCompound(value)}>
                  <Tyre compound={value} size={20} />
                  {COMPOUND[value]?.() ?? value}
                  {value === planned ? ` · ${t("plan", "plan")}` : ""}
                </button>
              ))}
            </div>
            {rule.mandatory >= 2 && (
              <p className={rule.after < rule.mandatory ? "lv-pitdlg__warn" : "lv-pitdlg__note"}>
                {t(
                  rule.after < rule.mandatory ? `En seco tienes que usar ${rule.mandatory} compuestos distintos y con esta parada llevarías ${rule.after}` : `Con esta parada cumples la regla de los ${rule.mandatory} compuestos`,
                  rule.after < rule.mandatory ? `In the dry you must use ${rule.mandatory} different compounds and this stop makes ${rule.after}` : `This stop meets the ${rule.mandatory}-compound rule`,
                )}
              </p>
            )}
          </section>
        )}

        {refuel && (
          <div className="lv-step" role="group" aria-label={t("Combustible al salir", "Fuel on leaving")}>
            <span>{t("Combustible al salir", "Fuel on leaving")}</span>
            <button type="button" className="mn-icon-btn" onClick={() => setFuel((value) => Math.max(minFuel, value - 1))} aria-label={t("Menos combustible", "Less fuel")}>
              −
            </button>
            <b>
              {fuel}
              <small> {t("v", "laps")}</small>
            </b>
            <button type="button" className="mn-icon-btn" onClick={() => setFuel((value) => Math.min(maxFuel, value + 1))} aria-label={t("Más combustible", "More fuel")}>
              +
            </button>
          </div>
        )}

        {wingDamaged && (
          <label className="lv-pitdlg__note">
            <input type="checkbox" checked={wing} onChange={(event) => setWing(event.target.checked)} />{" "}
            {t(`Cambiar el alerón delantero (pierdes ${car.damage.toFixed(1)} s por vuelta)`, `Change the front wing (it costs you ${car.damage.toFixed(1)} s a lap)`)}
          </label>
        )}

        <section className="lv-pitdlg__cost" aria-label={t("Lo que te cuesta parar", "What the stop costs you")}>
          <div>
            <span>{neutralLoss ? t("Con la carrera neutralizada pierdes", "With the race neutralised you lose") : t("Parando pierdes", "Stopping costs you")}</span>
            <strong>{Number.isFinite(lossNow) ? t(`${Math.round(lossNow)} s`, `${Math.round(lossNow)} s`) : "—"}</strong>
          </div>
          <div>
            <span>{t("Volverías a pista", "You would rejoin")}</span>
            <strong>{preview?.exitPos ? ordinal(preview.exitPos) : "—"}</strong>
            {exitDelta !== null && <small>{exitDelta > 0 ? t(`pierdes ${exitDelta} ${exitDelta === 1 ? "puesto" : "puestos"}`, `${exitDelta} ${exitDelta === 1 ? "place" : "places"} lost`) : t("sin perder puestos", "no places lost")}</small>}
          </div>
        </section>

        <details className="lv-pitdlg__more">
          <summary>{t("Ver los tiempos de la parada", "See the stop times")}</summary>
        <dl className="lv-pitdlg__facts">
          <div>
            <dt>{t("Pérdida en verde", "Loss under green")}</dt>
            <dd data-testid="pit-lossGreen">{seconds(preview?.lossGreen)}</dd>
          </div>
          {preview?.scAllowed && (
            <div>
              <dt>{t("Con coche de seguridad", "Under the safety car")}</dt>
              <dd data-testid="pit-lossSc">{seconds(preview?.lossSc)}</dd>
            </div>
          )}
          {preview?.vscAllowed && (
            <div>
              <dt>{t("Con VSC", "Under the VSC")}</dt>
              <dd data-testid="pit-lossVsc">{seconds(preview?.lossVsc)}</dd>
            </div>
          )}
          <div>
            <dt>{t("Parado (típico)", "Stationary (typical)")}</dt>
            <dd data-testid="pit-stopMedian">{seconds(preview?.stopMedian)}</dd>
          </div>
          {estimate && (
            <div>
              <dt>{estimate.kind === "sc" ? t("Cronómetro de línea a línea, con SC", "Line to line, under the SC") : estimate.kind === "vsc" ? t("Cronómetro de línea a línea, con VSC", "Line to line, under the VSC") : t("Cronómetro de línea a línea", "Line to line")}</dt>
              <dd data-testid="pit-lineToLine">{seconds(estimate.sec)}</dd>
            </div>
          )}
          <div>
            <dt>{t("Posición a la salida", "Position at the exit")}</dt>
            <dd data-testid="pit-exitPos">
              {preview?.exitPos ? `P${preview.exitPos}` : "—"}
              {exitDelta ? ` (${exitDelta > 0 ? "+" : ""}${exitDelta})` : ""}
            </dd>
          </div>
        </dl>
        <p className="lv-pitdlg__note">
          {t(
            "Pérdida neta frente a seguir en pista: el pit lane al límite menos el mismo tramo de pista, más la parada típica de tu equipo",
            "Net loss against staying out: the pit lane at the limit less the same stretch of track, plus your crew's typical stop",
          )}
          {preview?.queueSec > 0 ? t(`, más ${preview.queueSec.toFixed(1)} s esperando al compañero`, `, plus ${preview.queueSec.toFixed(1)} s waiting for the team-mate`) : ""}
        </p>
        </details>
        {preview?.teamMateSameLap && (
          <p className="lv-pitdlg__warn" role="alert">
            {t("Tu compañero para en la misma vuelta: parada doble", "Your team-mate stops on the same lap: double stack")}
          </p>
        )}

        <div className="lv-pitdlg__actions">
          {car.pitRequest && (
            <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={onCancelCall}>
              {t("Anular la parada pedida", "Cancel the call")}
            </button>
          )}
          <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={onClose}>
            {t("Cerrar", "Close")}
          </button>
          <button type="button" className="mn-btn mn-btn--sm" onClick={() => onConfirm(compounds.length ? compound : car.compound, { ...(refuel ? { fuel } : {}), replace: true, ...(wingDamaged && !wing ? { frontWing: false } : {}) }, preview)}>
            {t("Pedir la parada", "Call the stop")}
          </button>
        </div>
        </>}
      </div>
    </Sheet>
  );
}
