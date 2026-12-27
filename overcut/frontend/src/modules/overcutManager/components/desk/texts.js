/** The words of the desk (RNF-08): what waits, until when, and what a button there does. */

import { money, shortDate, t } from "../texts";

export const dueText = (due) => {
  if (!due || due.ticks === null) return null;
  if (due.ticks <= 0) return t("Vence hoy", "Due today");
  const races = due.ticks === 1 ? t("Vence en 1 carrera", "Due in 1 race") : t(`Vence en ${due.ticks} carreras`, `Due in ${due.ticks} races`);
  return due.date ? `${races} · ${shortDate(due.date)}` : races;
};
/** Late enough to be named before the calendar moves past it. */
export const expires = (entry) => entry.kind !== "story" && entry.due?.ticks !== null && entry.due?.ticks !== undefined && entry.due.ticks <= 1;

const OPEN = {
  talk: () => t("Hablar", "Talk"), deal: () => t("Volver a la mesa", "Back to the table"), story: () => t("Decidir", "Decide"), press: () => t("Atender a la prensa", "Meet the press"), promise_due: () => t("Hablarlo", "Talk about it"),
  contract_expiring: () => t("Ver contrato", "See the contract"), vacancy: () => t("Buscar a alguien", "Find someone"), arrival: () => t("Ver a quién llega", "See who arrives"), budget_alert: () => t("Ver el presupuesto", "See the budget"),
  mandate: () => t("Hablar con la junta", "Talk to the board"), sponsor_quality: () => t("Hablar con la marca", "Talk to the brand"), part_choice: () => t("Elegir", "Choose"), rumour: () => t("Responder", "Answer"),
};
export const openLabel = (entry) => OPEN[entry.kind]?.() || t("Abrir", "Open");

const STAKE = { salary: (value) => t(`${money(value)} al año`, `${money(value)} a year`), amount: money, trust: () => t("En juego, su confianza", "At stake: his trust") };
export const stakeText = (entry) => (entry.stake || []).map((one) => STAKE[one.key]?.(one.value)).filter(Boolean).join(" · ");
