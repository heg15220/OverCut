import { AREA, PART, ROLE, locale, money, t } from "./texts";

import model from "../data/paddock-dialogue.model.json";
import { ambitionOf, intentOf } from "../engine/paddockDialogue";

export const stageName = stage => ({
  rumour: t("Rumor", "Rumour"), approach: t("Contacto", "Approach"), talks: t("Conversaciones", "Talks"),
})[stage];

export const programmes = () => ({
  pace: t("Ritmo y paso por curva", "Pace and cornering"), consistency: t("Regularidad y precisión", "Consistency and accuracy"),
  wet: t("Lluvia y adaptación", "Wet weather and adaptability"), racecraft: t("Duelos y adelantamientos", "Racecraft and passing"),
});

export const ambitionText = goal => ({
  status: t("Papel en el equipo", "Team status"), sport: t("Competitividad", "Performance"), stability: t("Continuidad", "Continuity"),
})[goal];

export const evidenceText = stage => ({
  rumour: t("Paddock · sin confirmar", "Paddock · unconfirmed"),
  approach: t("Representante · contacto confirmado", "Agent · contact confirmed"),
  talks: t("Dirección deportiva · negociación abierta", "Sporting director · active talks"),
})[stage];

function raceFeedback(result, goal) {
  if (!result) return "";
  if (result.status === "mechanical") return t("Nos dejó tirados el coche. Antes de buscar más ritmo necesito fiabilidad.", "The car let us down. I need reliability before more pace.");
  if (result.status !== "finished") return t("Quiero revisar con el equipo lo que pasó en pista.", "I'd like to go over what happened on track with the team.");
  const pos = "P" + result.position + ". ";
  if (result.position === 1) return pos + t("¡Qué victoria! Guardemos estos reglajes para la próxima.", "What a win! Let's keep this setup for next time.");
  if (result.position <= 3) return pos + t("Subir al podio sabe bien. ¿Dónde podemos ganar esas últimas décimas?", "Good to make the podium. Where can we find those last few tenths?");
  if (!result.points) return pos + t("Nos vamos sin puntos. Repasemos la estrategia.", "No points today. Let's review the strategy.");
  return pos + ({
    stability: t("Sumamos. Quiero mantener esta línea.", "Points on the board. Let's keep this going."),
    status: t("He aportado puntos. Quiero hablar de mi papel en el equipo.", "I brought home points. Let's discuss my role."),
    sport: t("Puntuamos, pero quiero más ritmo para luchar delante.", "We scored, but I want more pace to fight up front."),
  })[goal];
}

export function conversation(c, e) {
  const who = e.driverName || c.world.drivers[e.driverId]?.name || e.driverId;
  const team = e.teamName || c.world.teams[e.teamId]?.name || e.teamId;
  const intent = intentOf(e, c.teamId);
  const unknown = [null, t("Paddock", "Paddock"), t("Información sin verificar.", "Unverified information.")];
  const template = model.replies[intent]?.[e.line ?? 0]?.[locale === "es" ? 0 : 1];
  if (!template || (e.intent && intent !== e.intent)) return unknown;
  const goal = ambitionOf(c, e.driverId);
  const role = e.seat === "reserve" ? t("reserva","reserve") : ROLE[e.role]?.()?.toLowerCase();
  const duration = e.years === 1 ? t("un año", "one year") : e.years + t(" años", " years");
  const terms = e.salary && role && e.years ? money(e.salary) + t(" al año durante ", " per year for ") + duration + ", " + role : null;
  const slots = {
    team, driver: who, year: e.earliest, next: e.year + 1, salary: e.salary && money(e.salary), terms, duration,
    seat: e.seat === "reserve" ? t(" como reserva", " as reserve") : "", until: e.until, rating: e.rating, ceiling: e.ceiling,
    focus: programmes()[e.focus]?.toLowerCase(), area: AREA[e.focus]?.()?.toLowerCase(), part: PART[e.part]?.(),
    cost: e.cost != null ? money(e.cost) : null, rounds: e.rounds, runs: e.left?.windTunnelRuns, items: e.left?.cfdItems,
  };
  const line = template.replace(/\{(\w+)\}/g, (_, key) => slots[key] ?? "<?>");
  if (/<\?>|undefined|NaN/.test(line)) return unknown;
  const reply = (question, author, ...details) => [question, author, [line, ...details].filter(Boolean).join(" ")];
  const agent = t("Representante", "Agent");
  const technician = t("Dirección técnica", "Technical director");
  switch (e.topic) {
    case "verify": case "follow":
      return reply(e.topic === "verify" ? t(`¿Qué hay entre ${team} y ${who}?`, `What's going on between ${team} and ${who}?`) : null,
        evidenceText(e.stage), e.until && t(`El contrato vence en ${e.until}.`, `The contract expires in ${e.until}.`),
        e.rivals?.length && t("También interesa a ", "Also on the radar at ") + e.rivals.join(", ") + ".");
    case "report":
      return reply(null, e.scout, e.earliest > e.year && t(`Puede debutar en ${e.earliest}.`, `Eligible in ${e.earliest}.`));
    case "ready": case "enrolled":
      return reply(null, t("Academia", "Academy"),
        Number.isFinite(e.gain) && t(`Cambio de nivel desde su llegada de ${e.gain} puntos.`, `Rating change since joining is ${e.gain} points.`),
        e.topic === "ready" && t(`Podemos estudiar un asiento para ${e.earliest}.`, `We can consider a seat for ${e.earliest}.`));
    case "completed": return reply(null, technician);
    case "agent":
      return reply(t(`¿Qué pediría ${who} para correr con nosotros?`, `What would it take to get ${who} in our car?`), agent,
        intent === "accepted" && terms + ".",
        intent === "terms" && ({
          stability: t("Lo que más valora es la continuidad.", "Continuity is the priority."),
          status: t("Su papel en el equipo será clave.", "The role in the team is key."),
          sport: t("Quiere un coche competitivo.", "The priority is a competitive car."),
        })[goal],
        intent === "terms" && e.previousPromise?.intent === "broken" && t("Aún recuerda aquella promesa incumplida.", "That broken promise hasn't been forgotten."),
        e.fee && ["terms", "accepted", "counter"].includes(intent) && t(`La cláusula de salida asciende a ${money(e.fee)}.`, `The buyout is ${money(e.fee)}.`));
    case "role":
      return reply(t(`¿Aceptaría ${who} un cambio a ${role}?`, `Would ${who} switch to ${role}?`), agent,
        e.salary && t(`Quedan ${e.remaining} rondas.`, `${e.remaining} rounds left.`));
    case "offer": return reply(t(`Oferta a ${who}`, `Offer for ${who}`), agent, intent === "accepted" && terms + ".",
      e.bonus > 0 && ["accepted","counter"].includes(intent) && t(`La prima de ${money(e.bonus)} se abona al firmar.`, `The ${money(e.bonus)} bonus is due on signature.`));
    case "debrief": return reply(t("¿Cómo lo ves?", "How do you see things?"), who, raceFeedback(e.result, goal),
      e.mate?.name && e.result?.status === "finished" && t(`${e.mate.name} terminó en P${e.mate.position}.`, `${e.mate.name} finished P${e.mate.position}.`),
      e.pending && e.role === "second" && t("Tenemos pendiente el compromiso sobre mi puesto.", "We still have that commitment about my role."));
    case "promise": return reply(t("Te prometo como mínimo igualdad antes de cerrar la temporada.", "I promise at least equal status by season end."), who);
    case "kept": case "broken": return reply(null, who);
    case "factory": {
      const last = e.last;
      const update = last?.blocked ? t("No les quedaban recursos para ese ensayo.", "They had no allocation left for that test.")
        : last?.missed ? t("El paquete extra no dio la ganancia prevista.", "The extra package fell short.")
          : last ? t(`Última variación en ${AREA[last.area]().toLowerCase()}${last.part ? " (" + PART[last.part]() + ")" : ""} de ${last.gain} puntos.`,
            `Last change in ${AREA[last.area]().toLowerCase()}${last.part ? " (" + PART[last.part]() + ")" : ""} was ${last.gain} points.`) : "";
      const work = e.project ? t(`${PART[e.project.part]()} en diseño. Quedan ${e.project.left} GP.`, `${PART[e.project.part]()} in design. ${e.project.left} GP to go.`) : "";
      const done = e.done ? PART[e.done.part]() + (e.done.failed ? t(" falló en validación.", " failed validation.") : t(" ha superado el diseño.", " cleared design.")) : "";
      return reply(t(`¿Cómo va el coche de ${team}?`, `How is ${team}'s car coming along?`), technician, done, work, update,
        e.gap ? t(`La diferencia con el mejor coche es de ${e.gap} puntos en esa área.`, `The best car is ${e.gap} points ahead in that area.`) : t("Es la referencia de la parrilla en esa área.", "It's the benchmark in that area."),
        e.change.some(Boolean) && t(`Variación por coche de ${e.change.join(" / ")} puntos.`, `Change per car is ${e.change.join(" / ")} points.`));
    }
    case "resources":
      return reply(t(`¿Con qué margen cuenta ${team} para las pruebas?`, `What testing capacity does ${team} have?`), t("Aerodinámica", "Aerodynamics"),
        e.left && t(`Cupo del ${e.percent}%.`, `Allowance of ${e.percent}%.`),
        (e.used?.windTunnelRuns || e.used?.cfdItems) && t(`Ya hemos consumido ${e.used.windTunnelRuns} ensayos y ${e.used.cfdItems} geometrías.`, `We've used ${e.used.windTunnelRuns} runs and ${e.used.cfdItems} geometries.`),
        e.tunnel != null && t(`Rendimiento del túnel al ${e.tunnel}%.`, `Tunnel efficiency is ${e.tunnel}%.`),
        e.cfd != null && t(`El CPD rinde al ${e.cfd}% en CFD.`, `CFD compute efficiency is ${e.cfd}%.`));
    default: return reply(null, team);
  }
}
