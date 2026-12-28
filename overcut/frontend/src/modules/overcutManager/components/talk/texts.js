/** The words of a conversation that are not anybody's: labels, states and warnings (RNF-08). */

import { raceName, shortDate, t } from "../texts";

export const RELATION = {
  broken: () => t("rota", "broken"),
  tense: () => t("tensa", "tense"),
  neutral: () => t("neutral", "neutral"),
  cordial: () => t("cordial", "cordial"),
  trusted: () => t("de confianza", "trusting"),
};
export const RELATION_ORDER = Object.keys(RELATION);

/** Why somebody thinks what he thinks, by the event he remembers. */
export const MEMORY = {
  kept: (year) => t(`Cumpliste tu palabra en ${year}`, `You kept your word in ${year}`),
  broken: (year) => t(`Faltaste a tu palabra en ${year}`, `You broke your word in ${year}`),
  renegotiated: (year) => t(`Cambiaste una promesa en ${year}`, `You changed a promise in ${year}`),
  paid_late: (year) => t(`Pagaste tarde en ${year}`, `You paid late in ${year}`),
  renewed: (year) => t(`Renovasteis en ${year}`, `You renewed in ${year}`),
  insult: (year) => t(`Una falta de respeto en ${year}`, `A lack of respect in ${year}`),
  insult_offer: (year) => t(`Una oferta ofensiva en ${year}`, `An insulting offer in ${year}`),
  bluff: (year) => t(`Te pilló un farol en ${year}`, `He caught you bluffing in ${year}`),
  defended: (year) => t(`Diste la cara por él en ${year}`, `You stood up for him in ${year}`),
  walked: (year) => t(`Dejaste una negociación en ${year}`, `You left a negotiation in ${year}`),
  walked_again: (year) => t(`Volviste a dejar la mesa en ${year}`, `You left the table again in ${year}`),
  apology: (year) => t(`Te disculpaste en ${year}`, `You apologised in ${year}`),
  reminded: (year) => t(`Recuerda lo pactado en ${year}`, `He remembers what was agreed in ${year}`),
  promised: (year) => t(`Tiene tu palabra desde ${year}`, `He has had your word since ${year}`),
  agreed: (year) => t(`Cerrasteis un trato en ${year}`, `You made a deal in ${year}`),
};

export const JOB = {
  driver: () => t("Piloto", "Driver"),
  agent: () => t("Representante", "Agent"),
  staff: () => t("Técnico", "Engineer"),
  sponsor: () => t("Patrocinador", "Sponsor"),
  supplier: () => t("Motorista", "Engine supplier"),
  board: () => t("Directiva", "Board"),
  investors: () => t("Inversores", "Investors"),
  investor: () => t("Inversor", "Investor"),
  team: () => t("Jefe de equipo rival", "Rival team principal"),
  media: () => t("Prensa", "Press"),
};
export const POST = {
  technical: () => t("Director técnico", "Technical director"),
  aero: () => t("Jefe de aerodinámica", "Head of aerodynamics"),
  engineering: () => t("Ingeniero de carrera", "Race engineer"),
  second: () => t("Ingeniero de carrera", "Race engineer"),
  operations: () => t("Director deportivo", "Sporting director"),
  commercial: () => t("Director comercial", "Commercial director"),
};

/** What an act is, as the head of its card. */
export const ACT_TITLE = {
  propose: () => t("Haces una oferta", "You make an offer"),
  ask: () => t("Preguntas", "You ask"),
  accept: () => t("Aceptas lo que hay sobre la mesa", "You accept what is on the table"),
  reject: () => t("Rechazas su propuesta", "You turn down the proposal"),
  choose: () => t("Decides", "You decide"),
  promise: () => t("Das tu palabra", "You give your word"),
  ultimatum: () => t("Haces tu última oferta", "You make your final offer"),
  cite_rival: () => t("Dices que hay alguien más interesado", "You say someone else is interested"),
  apologise: () => t("Pides disculpas", "You apologise"),
  remind: () => t("Le recuerdas lo pactado", "You remind him of what was agreed"),
  thank: () => t("Das las gracias", "You say thank you"),
  pause: () => t("Pides tiempo", "You ask for time"),
  walk: () => t("Te levantas de la mesa", "You leave the table"),
  small_talk: () => t("Charláis un poco", "You make small talk"),
  unclear: () => t("Esto no lo he entendido", "This was not understood"),
  off_topic: () => t("Cambias de tema", "You change the subject"),
};

export const TERM = {
  salary: () => t("Sueldo al año", "Salary a year"),
  bonus: () => t("Prima", "Bonus"),
  years: () => t("Duración", "Length"),
  role: () => t("Papel", "Role"),
  seat: () => t("Puesto", "Seat"),
  start: () => t("Comienzo", "Start"),
  replace: () => t("En lugar de", "In place of"),
  amount: () => t("Importe", "Amount"),
  position: () => t("Meta", "Target"),
  days: () => t("Días de promoción", "Promotion days"),
  notice: () => t("Preaviso (semanas)", "Notice (weeks)"),
  space: () => t("Espacio", "Space"),
  share: () => t("Participación", "Stake"),
};

/** A clause as a promise reads to whoever makes it, and what it asks of him. */
export const CLAUSE = {
  equal_role: [() => t("Trato de igual a igual", "Equal treatment"), () => t("Deja de ser segundo piloto. Se juzga carrera a carrera hasta final de año.", "He stops being the second driver. It is judged race by race until the end of the year.")],
  next_upgrade: [() => t("La próxima mejora es para él", "The next upgrade is his"), () => t("La primera pieza nueva se monta en su coche.", "The first new part goes on his car.")],
  upgrade_by: [() => t("Una mejora con fecha", "An upgrade by a date"), () => t("Una pieza nueva en su coche, a más tardar en la carrera que elijas.", "A new part on his car, at the latest at the race you choose.")],
  free_to_talk: [() => t("Puede escuchar ofertas", "He may hear offers"), () => t("No le pones trabas para hablar con otros equipos.", "You do not stand in his way when other teams call.")],
  performance_exit: [() => t("Salida por resultados", "Performance exit"), () => t("Puede irse si el equipo no llega al puesto pactado.", "He may leave if the team misses the agreed position.")],
  option: [() => t("Año opcional", "Optional year"), () => t("Uno de los dos puede alargar el contrato un año.", "One side may extend the contract by a year.")],
  per_result: [() => t("Prima por resultado", "Bonus per result"), () => t("Se paga cada vez que lo consigue.", "Paid every time he achieves it.")],
  autonomy: [() => t("Autonomía", "Autonomy"), () => t("Decide sobre su área sin intervención.", "Decides on his own area without interference.")],
  resources: [() => t("Medios garantizados", "Guaranteed resources"), () => t("El dinero para su trabajo se queda en la caja.", "The money for the work stays in the bank.")],
  exclusive: [() => t("Exclusividad", "Exclusivity"), () => t("Ningún competidor suyo en el coche.", "No competitor of theirs on the car.")],
  image_exit: [() => t("Salida por imagen", "Image exit"), () => t("Pueden irse si la imagen del equipo se hunde.", "They may leave if the team's image collapses.")],
  results_bonus: [() => t("Prima por resultados", "Results bonus"), () => t("Se paga cuando se alcanza el resultado.", "Paid when the result is reached.")],
  late_payment: [() => t("Pago aplazado", "Deferred payment"), () => t("Se paga unas carreras más tarde.", "Paid a few races later.")],
  reserve: [() => t("Reserva de caja", "Cash reserve"), () => t("Una parte del presupuesto no se toca.", "Part of the budget is not touched.")],
  review: [() => t("Revisión a mitad de año", "Mid-year review"), () => t("Os volvéis a sentar en la carrera pactada.", "You sit down again at the agreed race.")],
  board_vote: [() => t("Voto en la junta", "Vote on the board"), () => t("Tiene voz en una decisión del equipo.", "Has a say in one decision of the team.")],
  buyback_right: [() => t("Derecho de recompra", "Buyback right"), () => t("Puedes recuperar la participación más adelante.", "You may take the stake back later.")],
  loan: [() => t("Cesión", "Loan"), () => t("Incluye la cesión de una persona.", "Includes the loan of a person.")],
  early_release: [() => t("Salida anticipada", "Early release"), () => t("Se marcha antes de acabar su plazo.", "Leaves before the end of the term.")],
};
export const YEARS_PROMISE = [() => t("Un asiento el año que viene", "A seat next year"), () => t("Se comprueba al acabar la temporada: tiene que tener contrato contigo.", "Checked when the season ends: he must have a contract with you.")];

export const PARAM = {
  position: () => t("Puesto del equipo", "Team position"),
  round: () => t("Carrera", "Race"),
  side: () => t("Quién decide", "Who decides"),
  result: () => t("Por cada", "For each"),
  amount: () => t("Importe", "Amount"),
  races: () => t("Carreras", "Races"),
  share: () => t("Parte", "Share"),
  subject: () => t("Sobre", "About"),
  year: () => t("Año", "Year"),
  person: () => t("Persona", "Person"),
};
export const PARAM_VALUE = {
  team: () => t("el equipo", "the team"), driver: () => t("el piloto", "the driver"),
  point: () => t("punto", "point"), points: () => t("carrera en los puntos", "race in the points"), podium: () => t("podio", "podium"), win: () => t("victoria", "win"),
  colour: () => t("los colores", "the colours"), car: () => t("el coche", "the car"), second_driver: () => t("el segundo piloto", "the second driver"),
};

/** Why nothing was done, or what is missing. */
export const PROBLEM = {
  unavailable: () => t("Ahora mismo no he podido leerlo. Elige una respuesta de las de abajo.", "It could not be read right now. Choose one of the answers below."),
  too_long: () => t("Es demasiado largo. Dilo en dos veces.", "That is too long. Say it in two goes."),
  empty: () => t("Escribe algo primero.", "Write something first."),
  closed: () => t("Esta conversación ya ha terminado.", "This conversation is already over."),
  contacts: () => t("No te quedan contactos hasta la próxima carrera.", "You have no contacts left until the next race."),
  money: () => t("No hay dinero en caja para eso.", "There is no money for that."),
  busy: () => t("Está respondiendo todavía.", "Still answering."),
  once: () => t("Eso ya lo has dicho en esta conversación.", "You have already said that in this conversation."),
  illegal: () => t("Eso no se puede hacer en este momento.", "That cannot be done right now."),
  window: () => t("No es el momento de cerrar eso.", "This is not the time to close that."),
  era: () => t("Eso no existía en esta época.", "That did not exist in this era."),
  cooldown: () => t("Acabáis de hablar de esto. Dale unas carreras.", "You have just talked about this. Give it a few races."),
  conflict: () => t("Choca con algo que ya has prometido.", "It clashes with something you have already promised."),
  variable: () => t("La prima por resultado es demasiado alta para ese sueldo.", "The bonus per result is too high for that salary."),
  limit: () => t("Ya hay demasiado prometido.", "Too much has already been promised."),
  invalid: () => t("Falta algún dato o no es posible.", "Something is missing or not possible."),
};
export const problemText = (reason) => (PROBLEM[reason] || (() => t("No he entendido lo que quieres hacer. Prueba con otras palabras o elige una respuesta.", "I did not understand what you want to do. Try other words or choose an answer.")))();

export const roundName = (career, round) => {
  const race = career.world.races[round - 1];
  return race ? `${raceName(race.name)} · ${shortDate(race.date)}` : `${t("Ronda", "Round")} ${round}`;
};
