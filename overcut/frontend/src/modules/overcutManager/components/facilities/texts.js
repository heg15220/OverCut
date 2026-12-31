/** The words of the headquarters (RF-HQ-01..03, RNF-08). */

import hqData from "../../data/balance/hq.json";
import { money, t } from "../texts";

export const GROUPS = [
  { id: "car", label: () => t("Desarrollo del coche", "Car development"), list: ["factory", "designCentre", "windTunnel", "cfd", "compositeShop", "reliabilityLab"] },
  { id: "team", label: () => t("Equipo y circuito", "Team and track"), list: ["simulator", "pitCrewCentre", "weatherCentre", "staffCampus"] },
  { id: "business", label: () => t("Negocio", "Business"), list: ["hospitality"] },
];

/** What a building is for, in one sentence. */
export const PURPOSE = {
  factory: () => t("Fabrica las piezas y decide cuántos diseños caben a la vez.", "Makes the parts and sets how many designs run at once."),
  designCentre: () => t("Acorta los diseños y hace que la oficina aprenda más de cada uno.", "Shortens designs and makes the office learn more from each."),
  windTunnel: () => t("Aumenta lo que gana cada pieza aerodinámica que pasa por el túnel.", "Raises the gain of every aero part that goes through the tunnel."),
  cfd: () => t("Aumenta lo que gana cada pieza aerodinámica calculada por ordenador.", "Raises the gain of every aero part worked out by computer."),
  compositeShop: () => t("Hace que las piezas recién montadas fallen menos.", "Makes freshly fitted parts fail less."),
  reliabilityLab: () => t("Añade fiabilidad al coche después de cada carrera.", "Adds reliability to the car after every race."),
  simulator: () => t("Cada tanda de libres enseña más sobre el reglaje ideal.", "Every practice run teaches more about the ideal setup."),
  pitCrewCentre: () => t("Entrena a los mecánicos: paradas más rápidas y con menos errores.", "Trains the crew: quicker stops with fewer mistakes."),
  weatherCentre: () => t("Hace más fiable el pronóstico de lluvia del fin de semana.", "Makes the weekend's rain forecast more reliable."),
  staffCampus: () => t("Los técnicos escuchan antes a un equipo que cuida de los suyos.", "Engineers listen sooner to a team that looks after its people."),
  hospitality: () => t("Ingresa dinero y gana afición en cada Gran Premio.", "Earns money and wins fans at every Grand Prix."),
};

export const STAGE = {
  ground: () => t("Cimientos", "Foundations"),
  frame: () => t("Estructura", "Frame"),
  facade: () => t("Fachada", "Facade"),
  fitout: () => t("Interiores", "Fit-out"),
};
export const PLAN = {
  basic: { label: () => t("Básico", "Basic"), hint: () => t("Más barato, se desgasta más", "Cheaper, wears faster") },
  standard: { label: () => t("Normal", "Normal"), hint: () => t("Factura y desgaste de serie", "Standard bill and wear") },
  full: { label: () => t("Completo", "Full"), hint: () => t("Más caro, apenas se desgasta", "Dearer, hardly wears") },
};

export const HQ_ERRORS = {
  money: () => t("No hay dinero suficiente", "Not enough money"),
  slots: () => t("Ya hay dos obras en marcha", "Two works are already under way"),
  busy: () => t("Ya está en obras", "Already being upgraded"),
  max: () => t("Nivel máximo", "Top level"),
  none: () => t("No necesita reparación", "No repair needed"),
  ended: () => t("La partida ha terminado", "The career is over"),
};

const LOWER_IS_BETTER = new Set(["manufacturingCost", "partMaturity"]);
export const formatEffect = (key, value, career = null) => {
  const meta = hqData.effectKeys[key];
  if (key === "hospitalityIncome") return money(value * (career || 1));
  if (key === "forecastAccuracy") return `${Math.round(value * 100)}%`;
  if (key === "setupKnowledge") return `+${Math.round(value * 10) / 10}%`;
  if (meta.neutral === 1) {
    const share = Math.round((value - 1) * 100);
    return share === 0 ? t("de serie", "standard") : `${share > 0 ? "+" : "−"}${Math.abs(share)}%`;
  }
  return meta.integer ? String(Math.round(value)) : `${value > 0 && key !== "manufacturingSlots" ? "+" : ""}${Math.round(value * 100) / 100}`;
};
export const improves = (key, from, to) => (LOWER_IS_BETTER.has(key) ? to < from : to > from);
export const races = (n) => `${n} GP`;
