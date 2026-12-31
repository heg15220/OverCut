/** The words of the factory (RF-DEV-02, RF-DEV-04, RNF-08). */

import { t } from "../texts";

export const PHASE = {
  concept: () => t("Concepto", "Concept"),
  cfd: () => t("CFD", "CFD"),
  tunnel: () => t("Túnel", "Tunnel"),
  analysis: () => t("Cálculo", "Analysis"),
  rig: () => t("Banco", "Rig"),
  detail: () => t("Planos", "Detail"),
};
export const MIX = {
  cfd: { label: () => t("Más CFD", "Mostly CFD"), hint: () => t("Rápido y barato en túnel, resultado menos seguro", "Quick, light on the tunnel, less certain") },
  balanced: { label: () => t("Mitad y mitad", "Half and half"), hint: () => t("Sin ventajas ni riesgos añadidos", "No added edge or risk") },
  tunnel: { label: () => t("Más túnel", "Mostly tunnel"), hint: () => t("Lento, pero la pieza sale como se esperaba", "Slow, but the part comes out as expected") },
};
export const SQUAD = {
  small: { label: () => t("Pequeño", "Small"), hint: () => t("1 plaza", "1 place") },
  standard: { label: () => t("Normal", "Standard"), hint: () => t("2 plazas", "2 places") },
  large: { label: () => t("Grande", "Large"), hint: () => t("3 plazas", "3 places") },
};
export const ROOM = {
  workshop: () => t("Taller", "Workshop"),
  tunnel: () => t("Túnel de viento", "Wind tunnel"),
  cfd: () => t("CFD", "CFD"),
};
export const ERRORS = {
  slots: () => t("No quedan ingenieros libres en la oficina técnica.", "No free engineers in the design office."),
  money: () => t("No hay dinero en caja.", "Not enough money."),
  cap: () => t("Superarías el límite presupuestario.", "You would break the cost cap."),
  late: () => t("No da tiempo a terminarlo esta temporada.", "There is no time to finish it this season."),
  customer: () => t("Esta pieza la desarrolla tu proveedor de motor.", "Your engine supplier develops this part."),
  aero: () => t("No quedan horas de túnel o CFD en este periodo.", "No tunnel or CFD time left in this period."),
  ended: () => t("La partida ha terminado.", "The career is over."),
  invalid: () => t("Petición no válida.", "Invalid request."),
  units: () => t("No caben más unidades de este diseño.", "No more units of this design."),
  winter: () => t("En invierno se trabaja en el coche nuevo.", "In the winter the factory works on the new car."),
  "parc-ferme": () => t("Con el coche en parque cerrado no se cambian piezas.", "No part changes under parc fermé."),
  used: () => t("Ya se ha hecho una vez.", "Already done once."),
  early: () => t("Aún no hay pruebas que repetir.", "No tests to repeat yet."),
  short: () => t("Ya acaba en la próxima carrera.", "It already ends at the next race."),
};
export const gps = (n) => `${n} GP`;
