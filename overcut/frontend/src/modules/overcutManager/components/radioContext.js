// RF-CMD-03, RF-SIM-15. All facts come from the picture clock, never from a future lap.
import { OFFENCE, PENALTY, t } from "./texts";
import cfg from "../data/balance/driver-radio.json";

const compounds = {
  soft: ["blandos", "softs"], medium: ["medios", "mediums"], hard: ["duros", "hards"],
  wet: ["neumáticos de lluvia", "wets"], inter: ["intermedios", "inters"], dry: ["neumáticos de seco", "dry tyres"],
};
const surname = (row) => row?.car.name?.trim().replace(/\s+(?:jr\.?|sr\.?|ii|iii)$/i, "").split(/\s+/).pop();
const penalties = {
  time5: { es: "cinco segundos", en: "five seconds" },
  time10: { es: "diez segundos", en: "ten seconds" },
};
const neighbours = (rows, row, relatives) => {
  const i = rows.indexOf(row);
  const other = (index) => {
    const target = rows[index];
    if (!target || target.out || target.pose.inPit || target.pose.finished || row.pose.inPit ||
        target.lapsDown !== row.lapsDown || !surname(target)) return null;
    const timing = relatives?.[Math.max(i, index)];
    const gap = timing?.interval;
    return { name: surname(target), gap: Number.isFinite(gap) && Number(gap.toFixed(1)) > 0 ? gap.toFixed(1) : null };
  };
  return { ahead: other(i - 1), behind: other(i + 1) };
};

export const radioFacts = ({ item, rows, row, race, cues, recent, relatives, changed }) => {
  const { event = {}, rivalId, action, value } = item;
  const rival = surname(rows.find((r) => r.car.id === rivalId));
  const tyre = compounds[action === "requestPit" ? value : event.compound];
  const corner = !event.straight && event.corner > 0 ? event.corner : null;
  const slots = {
    pos: item.position, rival, corner, compound: tyre && { es: tyre[0], en: tyre[1] },
    penalty: penalties[event.penalty] || PENALTY[event.penalty]?.(), offence: OFFENCE[event.offence]?.(),
  };
  const order = action && action + "." + value;
  const left = race.laps - (row.completed ?? item.lap - 1);
  const facts = {
    ...slots, ...Object.fromEntries(cues.map((cue) => [cue, true])),
    ...neighbours(rows, row, relatives), lead: row.position === 1 && row.completed != null,
    last: left === 1, left: left > 0 && row.completed != null, safety: !event.virtual, double: event.double,
    stationary: event.stationary > 0, stacked: event.stacked, changed,
    afterHit: recent("impact"), afterSave: recent("save", "attack"),
    afterPush: recent("attack", "save"), pressured: recent("lost"),
    order, action,
  };
  if (action) { facts[action] = true; facts[order] = true; }
  if (event.kind) facts[event.kind] = true;
  return { facts, slots };
};

export const nearYellow = (row, event) => {
  if (!Number.isFinite(event.s) || !Number.isFinite(row.pose.progress)) return true;
  const delta = ((event.s - row.pose.progress) % 1 + 1) % 1;
  return !row.pose.inPit && (delta <= cfg.yellowAhead || delta >= 1 - cfg.yellowBehind);
};

// Answer on a subsequent frame. Re-read the pair and timing when the engineer speaks.
export const engineerAnswer = (question, rows, row, relatives, race, lap) => {
  const { answer, stationary } = question;
  if (answer === "laps") {
    const remaining = race.laps - (row.completed ?? lap - 1);
    if (remaining === 1) return t("Última vuelta. Hasta la bandera.", "Last lap. To the flag.");
    if (remaining > 1) return t(remaining + " vueltas contando esta.", remaining + " laps including this one.");
    return null;
  }
  if (answer === "stopTime" && stationary > 0) {
    return t(stationary.toFixed(1) + " segundos parado.", stationary.toFixed(1) + " seconds stationary.");
  }
  const rival = neighbours(rows, row, relatives)[answer];
  if (!rival) return null;
  const side = answer === "ahead" ? t("delante", "ahead") : t("detrás", "behind");
  return rival.name + " " + side + (rival.gap ? t(", a " + rival.gap.replace(".", ",") + " segundos.", ", " + rival.gap + " seconds.") : ".");
};
