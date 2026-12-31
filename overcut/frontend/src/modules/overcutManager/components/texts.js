/**
 * Every sentence the manager shows.
 *
 * The engine returns kinds and numbers; this file is the only place that turns
 * them into words, in Spanish or English, decided once from the browser the way
 * the rest of OverCut does it.
 */

import { localizeRaceName } from "../../overcutTrayectoria/engine/circuits";
import { formatMoney } from "../engine/economy";
import { findHistoryEvent } from "../engine/history";
import { raceReportOf } from "../engine/teamReports";
import { locale, t } from "./locale";
import { ownTeamNews } from "./ownTeam/news";
import { claimHeadline } from "../engine/gestion/rumours";

export { locale, t };

export const money = (value) => formatMoney(value, locale);
// RF-CAR-02. Packs without a matching bootstrap date use the country as the
// event name. Resolve that spelling for display only, preserving the race key.
const raceAdjectives = {
  Argentina:"Argentine", Australia:"Australian", Austria:"Austrian", Belgium:"Belgian",
  Brazil:"Brazilian", "Great Britain":"British", Canada:"Canadian", China:"Chinese",
  Netherlands:"Dutch", Europe:"European", France:"French", Germany:"German", Hungary:"Hungarian",
  India:"Indian", Italy:"Italian", Japan:"Japanese", Korea:"Korean", Malaysia:"Malaysian",
  Mexico:"Mexican", Portugal:"Portuguese", Russia:"Russian", "Saudi Arabia":"Saudi Arabian",
  "South Africa":"South African", Spain:"Spanish", Styria:"Styrian", Sweden:"Swedish",
  Switzerland:"Swiss", Turkey:"Turkish", Tuscany:"Tuscan",
};
const raceNameIn = (name, language) => {
  if (name === "Barcelona-Catalunya Grand Prix") return language === "es" ? "GP de Barcelona-Catalunya" : "Barcelona-Catalunya GP";
  if (name === "United States West Grand Prix") return localizeRaceName("United States Grand Prix West", language);
  const country = /^(.+) Grand Prix$/.exec(name)?.[1];
  const adjective = raceAdjectives[country];
  return localizeRaceName(typeof adjective === "string" ? `${adjective} Grand Prix` : name, language);
};
export const raceName = (name) => raceNameIn(name, locale);
/** Both languages, for what is written once and read in either. */
export const raceNames = (name) => ({ es: raceNameIn(name, "es"), en: raceNameIn(name, "en") });

const MONTHS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

export const shortDate = (iso) => {
  if (!iso) return "";
  const [, month, day] = iso.split("-").map(Number);
  return locale === "es" ? `${day} ${MONTHS.es[month - 1]}` : `${MONTHS.en[month - 1]} ${day}`;
};

export const ordinal = (n) => (n ? (locale === "es" ? `${n}.º` : `P${n}`) : "—");

export const lapTime = (seconds) => {
  if (!Number.isFinite(seconds)) return "—";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, "0")}`;
};

export const gapText = (row) => {
  if (!row) return "";
  if (row.status && row.status !== "finished" && row.status !== "running") return STATUS[row.status] ? STATUS[row.status]() : t("Abandono", "DNF");
  if (row.lapsDown > 0) return `+${row.lapsDown} ${row.lapsDown === 1 ? t("vuelta", "lap") : t("vueltas", "laps")}`;
  if (row.gap === null || row.gap === undefined || row.gap <= 0.001) return "";
  return `+${row.gap.toFixed(1)}s`;
};

export const STATUS = {
  disqualified: () => t("Descalificado", "Disqualified"),
  mechanical: () => t("Avería", "Mechanical"),
  accident: () => t("Accidente", "Accident"),
  collision: () => t("Colisión", "Collision"),
  retired: () => t("Abandono", "DNF"),
  fuel: () => t("Sin gasolina", "Out of fuel"),
};

/** INC-3 (INCIDENTS §4.4, RNF-08): the component a failure broke (race-reliability.json failures.byGroup[].component). */
export const FAILURE = {
  cooling: () => t("refrigeración", "cooling"),
  engineInternal: () => t("motor", "engine"),
  engineBlowUp: () => t("motor roto", "engine blow-up"),
  engineFire: () => t("fuego en el motor", "engine fire"),
  turbo: () => t("turbo", "turbo"),
  mguh: () => t("MGU-H", "MGU-H"),
  gearbox: () => t("caja de cambios", "gearbox"),
  stuckGear: () => t("marcha atascada", "stuck in gear"),
  hydraulics: () => t("hidráulica", "hydraulics"),
  electronics: () => t("electrónica", "electronics"),
  ers: () => t("sistema de energía", "energy store"),
  fuelPressure: () => t("presión de combustible", "fuel pressure"),
  brakes: () => t("frenos", "brakes"),
  suspension: () => t("suspensión", "suspension"),
  wheel: () => t("rueda", "wheel"),
  aero: () => t("aerodinámica", "aero"),
  other: () => t("avería", "failure"),
};

export const MIX = {
  lean: () => t("Lift & coast", "Lift & coast"),
  standard: () => t("Estándar", "Standard"),
  rich: () => t("Rica", "Rich"),
};

export const ERS = {
  harvest: () => t("Recargar", "Harvest"),
  balanced: () => t("Neutro", "Neutral"),
  deploy: () => t("Desplegar", "Deploy"),
  overtake: () => t("Adelantar", "Overtake"),
};

/** RF-CMD-01 defence style (step race). */
export const DEFENCE = {
  holdCarBehind: () => t("Contener", "Hold behind"),
  block: () => t("Cerrar", "Block"),
  holdRacingLine: () => t("Trazada", "Racing line"),
};

/** RF-CMD-01 overtaking risk (step race). */
export const RISK = {
  low: () => t("Bajo", "Low"),
  normal: () => t("Normal", "Normal"),
  high: () => t("Alto", "High"),
};

/** Race-control penalties (RF-SIM-10). */
export const PENALTY = {
  time5: () => t("+5 s", "+5 s"),
  time10: () => t("+10 s", "+10 s"),
  driveThrough: () => t("drive-through", "drive-through"),
  stopGo: () => t("stop & go", "stop-go"),
  postRaceTime: () => t("tiempo añadido al final", "time added after the race"),
};

export const OFFENCE = {
  yellowPass: () => t("adelantamiento con amarilla", "overtaking under yellow"),
  collision: () => t("provocar una colisión", "causing a collision"),
  pitSpeeding: () => t("exceso de velocidad en el pit lane", "speeding in the pit lane"),
  unsafeRelease: () => t("salida insegura del box", "unsafe release"),
  pitLaneClosed: () => t("entrar en boxes con el pit lane cerrado", "entering a closed pit lane"),
  jumpStart: () => t("salida en falso", "a jump start"),
  trackLimits: () => t("exceder los límites de pista", "exceeding track limits"),
  pitExitLine: () => t("cruzar la línea de salida del pit lane", "crossing the pit-exit line"),
  pitEntryLine: () => t("cruzar la línea de entrada del pit lane", "crossing the pit-entry line"),
};

/** SIM-7: body parts and their RF-DEV-08 states, as the damage events and the live view name them. */
export const DAMAGE_PART = {
  frontWing: () => t("alerón delantero", "front wing"),
  floor: () => t("suelo", "floor"),
};

export const DAMAGE_STATE = {
  perfect: () => t("Perfecto", "Perfect"),
  light: () => t("Daño leve", "Light damage"),
  heavy: () => t("Daño grave", "Heavy damage"),
  destroyed: () => t("Destruido", "Destroyed"),
};

/**
 * HUD-R (docs/manager/INCIDENTS.md §3, §7; RNF-08, RNF-09): the words of the live HUD's incident marks, banners and
 * damage map - every icon and every lit part has its words (title, screen reader, the damage lines).
 */
export const INCIDENT = {
  // the tower's marks, one per car (incidentModel.rowMarkOf)
  mark: {
    retired: () => t("Retirado", "Retired"),
    crash: () => t("Accidente", "Crash"),
    failure: () => t("Avería", "Failure"),
    spin: () => t("Trompo", "Spin"),
    off: () => t("Fuera de pista", "Off track"),
    limp: () => t("Renquea", "Limping"),
    contact: () => t("Contacto", "Contact"),
    damage: () => t("Daños", "Damage"),
    penalty: () => t("Sanción", "Penalty"),
    investigation: () => t("Investigación", "Under investigation"),
    pit: () => t("En boxes", "In the pits"),
    fastest: () => t("Vuelta rápida", "Fastest lap"),
  },
  // the banners (hudBanners.bannerText)
  banner: {
    damage: () => t("Daños", "Damage"),
    failure: () => t("Avería", "Failure"),
    dnf: () => t("Abandono", "Retirement"),
    crash: () => t("Accidente", "Crash"),
  },
  // the car's parts on the damage map and in the banners
  part: {
    frontWing: () => t("Alerón delantero", "Front wing"),
    rearWing: () => t("Alerón trasero", "Rear wing"),
    floor: () => t("Fondo", "Floor"),
    engine: () => t("Motor", "Engine"),
    susp_fl: () => t("Suspensión delantera izquierda", "Front left suspension"),
    susp_fr: () => t("Suspensión delantera derecha", "Front right suspension"),
    susp_rl: () => t("Suspensión trasera izquierda", "Rear left suspension"),
    susp_rr: () => t("Suspensión trasera derecha", "Rear right suspension"),
    tyre_fl: () => t("Neumático delantero izquierdo", "Front left tyre"),
    tyre_fr: () => t("Neumático delantero derecho", "Front right tyre"),
    tyre_rl: () => t("Neumático trasero izquierdo", "Rear left tyre"),
    tyre_rr: () => t("Neumático trasero derecho", "Rear right tyre"),
    wheel_fl: () => t("rueda delantera izquierda", "front left wheel"),
    wheel_fr: () => t("rueda delantera derecha", "front right wheel"),
    wheel_rl: () => t("rueda trasera izquierda", "rear left wheel"),
    wheel_rr: () => t("rueda trasera derecha", "rear right wheel"),
  },
  // the four RF-DEV-08 states as the map says them (0 ok … 3 lost)
  level: [() => t("bien", "fine"), () => t("leve", "light"), () => t("grave", "heavy"), () => t("perdido", "lost")],
  punctured: () => t("pinchado", "punctured"),
  // §3 smoke kinds (0 none … 6 brakes)
  smoke: [null, () => t("humo de neumático", "tyre smoke"), () => t("vapor", "steam"), () => t("humo de aceite", "oil smoke"), () => t("fuego", "fire"), () => t("polvo", "dust"), () => t("humo de frenos", "brake smoke")],
  // §3 motion states (0 normal … 6 parked)
  motion: [null, () => t("Derrapa", "Sliding"), () => t("Fuera de pista", "Off track"), () => t("Parado", "Stopped"), () => t("Accidentado", "Crashed"), () => t("Renquea", "Limping"), () => t("Aparcado", "Parked")],
  limpShare: (pct) => t(`${pct} % de potencia`, `${pct}% power`),
  // failing components (race-reliability.json groups, units.js components)
  component: {
    engine: () => t("motor", "engine"),
    ice: () => t("motor térmico", "combustion engine"),
    tc: () => t("turbo", "turbo"),
    mguh: () => t("MGU-H", "MGU-H"),
    mguk: () => t("MGU-K", "MGU-K"),
    es: () => t("batería", "battery"),
    ce: () => t("electrónica", "electronics"),
    electrics: () => t("electrónica", "electronics"),
    gearbox: () => t("caja de cambios", "gearbox"),
    hydraulics: () => t("hidráulica", "hydraulics"),
    brakes: () => t("frenos", "brakes"),
    suspension: () => t("suspensión", "suspension"),
    fuel: () => t("combustible", "fuel system"),
    cooling: () => t("refrigeración", "cooling"),
  },
  dnfReason: {
    accident: () => t("accidente", "accident"),
    collision: () => t("colisión", "collision"),
    mechanical: () => t("avería", "mechanical"),
    fuel: () => t("sin gasolina", "out of fuel"),
    retired: () => t("retirado", "retired"),
  },
  impact: {
    wall: () => t("contra el muro", "into the wall"),
    car: () => t("contra otro coche", "with another car"),
    gravel: () => t("en la grava", "in the gravel"),
  },
  failurePhase: {
    symptom: () => t("pierde potencia", "losing power"),
    stop: () => t("se para", "stops"),
  },
  mapTitle: () => t("Estado del coche", "Car condition"),
  ok: () => t("Sin daños", "No damage"),
};

/** SIM-7 tacticas: the driver's tactics (race-sim.json tactics), for the tactics tab (HUD-7). */
export const TACTIC = {
  avoidKerbs: () => t("Evitar pianos", "Avoid kerbs"),
  cleanAir: () => t("Buscar aire limpio", "Find clean air"),
  battleAssist: () => t("Ayuda de batería en pelea", "Battle energy assist"),
};

/** A corner by number and, where it has one, its name: "curva 1 (Tarzan)". */
export const cornerLabel = (number, track) => {
  if (!number) return "";
  const named = track?.corners?.find((corner) => corner.number === number)?.name;
  // Generic sketch names ("Curva 4") say nothing the number does not.
  const name = named && !/^(curva|turn)\s*\d/i.test(named) ? named : null;
  return name ? t(`curva ${number} (${name})`, `turn ${number} (${name})`) : t(`curva ${number}`, `turn ${number}`);
};

export const AREA = {
  aero: () => t("Aerodinámica", "Aerodynamics"),
  power: () => t("Motor", "Power unit"),
  chassis: () => t("Chasis", "Chassis"),
  reliability: () => t("Fiabilidad", "Reliability"),
};

export const AREA_HINT = {
  aero: () => t("Carga aerodinámica: manda en Mónaco, Hungría o Barcelona.", "Downforce: rules Monaco, Hungary and Barcelona."),
  power: () => t("Velocidad punta: manda en Monza, Spa o Bakú.", "Top speed: rules Monza, Spa and Baku."),
  chassis: () => t("Agarre mecánico, pianos y trato del neumático.", "Mechanical grip, kerbs and tyre treatment."),
  reliability: () => t("Cuántas veces ves la bandera a cuadros.", "How often you see the chequered flag."),
};

// RF-DEV-01..08, RF-SIM-14: parts, stats, paces, damage and power-unit elements.
export const PART = {
  frontWing: () => t("Alerón delantero", "Front wing"),
  rearWing: () => t("Alerón trasero", "Rear wing"),
  chassis: () => t("Chasis", "Chassis"),
  sidepods: () => t("Pontones", "Sidepods"),
  floor: () => t("Suelo", "Floor"),
  suspension: () => t("Suspensión", "Suspension"),
  engine: () => t("Motor", "Engine"),
  gearbox: () => t("Caja de cambios", "Gearbox"),
  ers: () => t("ERS", "ERS"),
  kers: () => t("KERS", "KERS"),
};

export const STAT = {
  lowSpeedDownforce: () => t("Carga en curva lenta", "Low-speed downforce"),
  mediumSpeedDownforce: () => t("Carga en curva media", "Medium-speed downforce"),
  highSpeedDownforce: () => t("Carga en curva rápida", "High-speed downforce"),
  dirtyAir: () => t("Aire sucio", "Dirty air"),
  enginePower: () => t("Potencia", "Power"),
  dragEfficiency: () => t("Resistencia al avance", "Drag efficiency"),
  energyDeploy: () => t("Despliegue de energía", "Energy deployment"),
  shiftQuality: () => t("Cambio de marcha", "Gear shift"),
  mechanicalGrip: () => t("Agarre mecánico", "Mechanical grip"),
  braking: () => t("Frenada", "Braking"),
  kerbRide: () => t("Pianos", "Kerb riding"),
  tyreCare: () => t("Trato del neumático", "Tyre care"),
  balance: () => t("Equilibrio", "Balance"),
  engineDurability: () => t("Durabilidad del motor", "Engine durability"),
  gearboxDurability: () => t("Durabilidad de la caja", "Gearbox durability"),
  energyDurability: () => t("Durabilidad eléctrica", "Electrical durability"),
  cooling: () => t("Refrigeración", "Cooling"),
  structure: () => t("Estructura", "Structure"),
};

export const PACE = {
  normal: () => t("Normal", "Normal"),
  accelerated: () => t("Acelerado", "Accelerated"),
  intense: () => t("Intenso", "Intense"),
  emergency: () => t("Emergencia", "Emergency"),
};

export const CONDITION = {
  perfect: () => t("Perfecta", "Perfect"),
  light: () => t("Daño leve", "Light damage"),
  heavy: () => t("Daño grave", "Heavy damage"),
  destroyed: () => t("Destruida", "Destroyed"),
};

export const UNIT_COMPONENT = {
  engine: () => t("Motor", "Engine"),
  gearbox: () => t("Caja", "Gearbox"),
  ice: () => t("Motor térmico (ICE)", "Combustion engine (ICE)"),
  tc: () => t("Turbo (TC)", "Turbocharger (TC)"),
  mguh: () => t("MGU-H", "MGU-H"),
  mguk: () => t("MGU-K", "MGU-K"),
  es: () => t("Batería (ES)", "Energy store (ES)"),
  ce: () => t("Electrónica (CE)", "Control electronics (CE)"),
};

const areaGainText = (areas = {}) =>
  Object.entries(areas)
    .map(([area, gain]) => `${AREA[area]()} ${gain > 0 ? "+" : ""}${Number(gain).toFixed(1)}`)
    .join(" · ");

export const SIZE = {
  small: () => t("Mejora menor", "Small update"),
  medium: () => t("Paquete", "Package"),
  major: () => t("Gran evolución", "Major upgrade"),
};

export const ROLE = {
  first: () => t("Piloto n.º 1", "Number one"),
  equal: () => t("Igualdad", "Equal status"),
  second: () => t("Piloto n.º 2", "Number two"),
};

/** DRV-ML (RF-STF-02, RF-STF-03; RNF-08): the trained driver model's media, level and Breakdown components. */
export const DRIVER_MODEL = {
  title: () => t("Rendimiento real", "Real performance"),
  source: (year) => t(`Modelo entrenado con f1db · temporada ${year}`, `Model trained on f1db · ${year} season`),
  media: () => t("Media", "Overall"),
  mediaHint: () =>
    t("Duelos con sus compañeros, resultados de la temporada descontando el coche y palmarés reciente.", "Duels with his team-mates, the season's results beyond the car and his recent record."),
  pace: () => t("Nivel de pilotaje", "Driving level"),
  extraction: () => t("Extracción del coche", "Car extraction"),
  extractionHint: () =>
    t("Lo que saca por encima (+) o por debajo (−) del coche frente al piloto medio de la temporada.", "What he gets over (+) or under (−) the car against the season's average driver."),
  perLap: () => t("por vuelta", "per lap"),
  car: () => t("Fuerza del coche", "Car strength"),
  racecraft: () => t("Carrera", "Racecraft"),
  vsTeammate: () => t("Frente al compañero", "Against team-mate"),
  duelsQuali: () => t("Duelos en clasificación", "Qualifying duels"),
  duelsRace: () => t("Duelos en carrera", "Race duels"),
  consistency: () => t("Constancia", "Consistency"),
  finishRate: () => t("Llegadas", "Finishes"),
  breakdown: () => t("Índice Breakdown", "Breakdown index"),
  uncertain: () => t("muestra corta", "small sample"),
};

export const DRIVER_TIER = {
  elite: () => t("Élite", "Elite"),
  top: () => t("De punta", "Top"),
  solid: () => t("Sólido", "Solid"),
  average: () => t("Medio", "Average"),
  weak: () => t("Discreto", "Modest"),
};

export const STAFF = {
  technical: () => t("Director técnico", "Technical director"),
  aero: () => t("Jefe de aerodinámica", "Head of aerodynamics"),
  engineering: () => t("Jefe de ingeniería y estrategia", "Head of engineering & strategy"),
  operations: () => t("Jefe de mecánicos", "Chief mechanic"),
  commercial: () => t("Director comercial", "Commercial director"),
};

export const STAFF_HINT = {
  technical: () => t("Cuánto rinde cada proyecto de I+D y cuántos fallan.", "How much every R&D project yields and how many fail."),
  aero: () => t("La mitad de lo que rinde cada pieza aerodinámica.", "Half of what every aero part yields."),
  engineering: () => t("Puesta a punto en los libres y lectura de carrera de los rivales.", "Setup in practice and race reading."),
  operations: () => t("Paradas en boxes, errores en el pit-lane y fiabilidad.", "Pit stops, pit-lane errors and reliability."),
  commercial: () => t("Ingresos de patrocinio.", "Sponsorship income."),
};

export const COMPOUND = {
  dry: () => t("Seco", "Dry"),
  soft: () => t("Blando", "Soft"),
  medium: () => t("Medio", "Medium"),
  hard: () => t("Duro", "Hard"),
  inter: () => t("Intermedio", "Intermediate"),
  wet: () => t("Lluvia", "Wet"),
};

/** A window of minutes, spoken: "en 1 minuto", "entre 6 y 12 minutos". */
const minutesSpan = ({ from, to }) => (from === to
  ? t(`en ${from} minuto${from === 1 ? "" : "s"}`, `in ${from} minute${from === 1 ? "" : "s"}`)
  : t(`entre ${from} y ${to} minutos`, `in ${from} to ${to} minutes`));

/** The rain of a weather state (race-weather.json states.list, 0..6) in words. */
export const rainName = (state) => ({
  3: t("llovizna", "drizzle"), 4: t("lluvia débil", "light rain"),
  5: t("lluvia moderada", "moderate rain"), 6: t("lluvia fuerte", "heavy rain"),
}[state] ?? t("lluvia", "rain"));

export const COMPOUND_LETTER = { dry: "S", soft: "B", medium: "M", hard: "D", inter: "I", wet: "LL" };
if (locale === "en") Object.assign(COMPOUND_LETTER, { soft: "S", hard: "H", wet: "W", dry: "D" });

/** RF-CMD-01: five pace levels (race-eras.json modes). */
export const MODE = {
  conserve: () => t("Conservar mucho", "Conserve hard"),
  save: () => t("Conservar", "Conserve"),
  normal: () => t("Normal", "Standard"),
  push: () => t("Atacar", "Push"),
  attack: () => t("Al ataque", "Attack"),
};

export const WEATHER = {
  dry: () => t("Seco", "Dry"),
  mixed: () => t("Cambiante", "Changeable"),
  wet: () => t("Lluvia", "Wet"),
};

export const PROGRAM = {
  setup: () => t("Puesta a punto", "Setup work"),
  longrun: () => t("Tandas largas", "Long runs"),
  quali: () => t("Simulación de clasificación", "Qualifying runs"),
};

export const PROGRAM_HINT = {
  setup: () => t("El coche sale más equilibrado: más rápido todo el fin de semana.", "A better-balanced car: quicker all weekend."),
  longrun: () => t("Aprendes a cuidar los neumáticos: degradan menos el domingo.", "Learn to look after the tyres: less wear on Sunday."),
  quali: () => t("Una vuelta más rápida el sábado.", "A quicker lap on Saturday."),
};

export const QUALI_STYLE = {
  safe: () => t("Sin riesgos", "Safe"),
  normal: () => t("Normal", "Normal"),
  push: () => t("Al límite", "On the limit"),
};

export const BACKER = {
  garagiste: { name: () => t("Garajista", "Garagiste"), copy: () => t("Poco dinero, coche lento y libertad total. La forma más dura.", "Little money, a slow car and total freedom. The hard way.") },
  corporate: { name: () => t("Grupo inversor", "Investment group"), copy: () => t("Presupuesto de media parrilla y un primer coche discreto.", "A midfield budget and a modest first car.") },
  manufacturer: { name: () => t("Fabricante", "Manufacturer"), copy: () => t("Una gran marca detrás: dinero, fábrica y expectativas.", "A big brand behind you: money, a factory and expectations.") },
};

export const TIER = [() => t("Flojo", "Weak"), () => t("Medio", "Average"), () => t("Bueno", "Good"), () => t("Referencia", "Benchmark")];

// ------------------------------------------------------------------ inbox

const teamName = (career, id) => career.world.teams[id]?.name || id;
const driverName = (career, id) => career.world.drivers[id]?.name || id;

export const inboxTitle = (career, item) => {
  switch (item.kind) {
    case "talks-closed":
      return t("Negociación cerrada", "Talks closed") + " · " + driverName(career, item.driverId);
    case "rival-bid":
      return t(`${teamName(career, item.teamId)} también quiere a ${driverName(career, item.driverId)}`, `${teamName(career, item.teamId)} also want ${driverName(career, item.driverId)}`);
    case "clause-option":
      return item.used ? t(`${driverName(career, item.driverId)} alarga su contrato un año`, `${driverName(career, item.driverId)} extends his contract by a year`) : t(`${driverName(career, item.driverId)} no usa su año opcional`, `${driverName(career, item.driverId)} does not take his optional year`);
    case "clause-exit":
      return item.used ? t(`${driverName(career, item.driverId)} usa su cláusula de salida`, `${driverName(career, item.driverId)} uses his exit clause`) : t(`${driverName(career, item.driverId)} se queda aunque podía irse`, `${driverName(career, item.driverId)} stays although he could leave`);
    case "race-report": {
      const report = raceReportOf(career, item);
      return `${raceName(report.race)} · ${report.team} · ${report.points} pts`;
    }
    case "welcome":
      return item.owner ? t(`Bienvenido a ${item.team || teamName(career, item.teamId)}`, `Welcome to ${item.team || teamName(career, item.teamId)}`) : t(`Nuevo jefe de equipo de ${item.team || teamName(career, item.teamId)}`, `New team principal of ${item.team || teamName(career, item.teamId)}`);
    case "objectives":
      return career.owner ? t("Lo que esperan los inversores", "What the investors expect") : t("Los objetivos de la directiva", "The board's objectives");
    case "regulations":
      return t(`Cambio de reglamento en ${item.year}`, `New regulations for ${item.year}`);
    case "rd-done":
      return t(`${AREA[item.area]()}: ${item.target === "next" ? "trabajo para el año que viene listo" : "nueva pieza en el coche"}`, `${AREA[item.area]()}: ${item.target === "next" ? "next year's work delivered" : "new part on the car"}`);
    case "rd-failed":
      return t(`${AREA[item.area]()}: el proyecto no funcionó`, `${AREA[item.area]()}: the project did not work`);
    case "design-done":
      return item.target === "next"
        ? t(`${PART[item.part]()}: diseño del coche del año que viene listo`, `${PART[item.part]()}: next year's design is ready`)
        : t(`${PART[item.part]()}: nuevo diseño listo para fabricar`, `${PART[item.part]()}: new design ready to build`);
    case "design-warning":
      return t(`${PART[item.part]()}: los datos no cuadran`, `${PART[item.part]()}: the data does not add up`);
    case "design-failed":
      return t(`${PART[item.part]()}: el diseño no salió como se esperaba`, `${PART[item.part]()}: the design did not work out`);
    case "parts-built":
      return t(`Piezas fabricadas: ${(item.parts || []).map((part) => PART[part]()).join(", ")}`, `Parts built: ${(item.parts || []).map((part) => PART[part]()).join(", ")}`);
    case "part-damage":
      return t("Daños en el coche", "Damage to the cars");
    case "unit-penalty":
      return t("Penalización en parrilla por unidades", "Grid penalty for power-unit elements");
    case "market-open":
      return t(`Se abre el mercado de pilotos para ${item.year}`, `The driver market opens for ${item.year}`);
    case "expiring":
      return t("Contratos que terminan este año", "Contracts ending this year");
    case "board-warning":
      return t("Aviso de la directiva", "A warning from the board");
    case "investors-warning":
      return t("Los inversores están preocupados", "The investors are worried");
    case "sacked":
      return t("Destituido", "Sacked");
    case "investors-out":
      return t("Los inversores retiran su dinero", "The investors pull out");
    case "bankrupt":
      return t("Quiebra", "Bankrupt");
    case "job-offers":
      return t("Ofertas de trabajo", "Job offers");
    case "new-season":
      return t(`Temporada ${item.year}`, `${item.year} season`);
    case "event":
      return eventText(career, item.event).title;
    default:
      return FINANCE_INBOX[item.kind] ? FINANCE_INBOX[item.kind].title(career, item) : item.kind;
  }
};

export const inboxBody = (career, item) => {
  switch (item.kind) {
    case "talks-closed": {
      const name = driverName(career,item.driverId);
      return item.rival ? t(`${name} ha firmado con ${item.rival}. Tu propuesta queda sin efecto.`, `${name} has signed with ${item.rival}. Your offer has lapsed.`)
        : t(`Ha vencido el plazo de la negociación con ${name}. Consulta su disponibilidad antes de presentar otra oferta.`, `The deadline for talks with ${name} has passed. Check availability before bidding again.`);
    }
    case "rival-bid":
      return t(`Le ofrecen ${money(item.salary)} al año. Espera tu respuesta hasta la próxima carrera. Después decidirá sin ti.`, `They are offering ${money(item.salary)} a year. He will wait for your answer until the next race. After that he decides without you.`);
    case "clause-option":
      return item.used ? t(`Sigue en ${item.year} con las mismas condiciones.`, `He stays for ${item.year} on the same terms.`) : t(`Su contrato termina este año. Si lo quieres para ${item.year}, tienes que negociar.`, `His contract ends this year. If you want him for ${item.year}, you have to negotiate.`);
    case "clause-exit":
      return item.used ? t(`El equipo no ha llegado al puesto ${item.position} que pactasteis. Su contrato termina ahora al final de ${item.year}. Todavía puedes negociar con él.`, `The team missed the agreed position (${item.position}). His contract now ends after ${item.year}. You can still negotiate with him.`)
        : t(`El equipo no ha llegado al puesto ${item.position} que pactasteis, pero prefiere seguir contigo.`, `The team missed the agreed position (${item.position}), but he would rather stay with you.`);
    case "race-report": {
      const { winner, team, rows, points, sprint } = raceReportOf(career, item);
      const result = rows.map(row => `${row.name} · ${row.status === "finished" ? "P" + row.position : gapText(row)}`).join(", ");
      const win = winner ? t(`${winner} ganó la carrera. `, `${winner} won the race. `) : "";
      const tally = sprint
        ? t(`${team} sumó ${points} puntos entre el sprint y la carrera.`, `${team} scored ${points} points across the sprint and race.`)
        : t(`${team} sumó ${points} puntos en el GP.`, `${team} scored ${points} points in the GP.`);
      return win + tally + (result ? " " + result + "." : "");
    }
    case "welcome":
      if (item.drivers?.length && Number.isFinite(item.balance)) {
        const lineup = new Intl.ListFormat(locale).format(item.drivers);
        const cash = money(item.balance);
        return t(`Arrancas la temporada ${item.year} al frente de ${item.team} con ${cash} en caja. Tus pilotos al tomar el mando son ${lineup}.`,
          `You start ${item.year} in charge of ${item.team} with ${cash} in cash. Your opening line-up includes ${lineup}.`);
      }
      return item.owner
        ? t("El equipo existe porque tú lo has creado. Los inversores han puesto el dinero; tú pones todo lo demás: coche, pilotos, personal y resultados.", "The team exists because you created it. The investors put up the money; you bring everything else: car, drivers, staff and results.")
        : t("La directiva te ha dado las llaves. Desde el muro de boxes decides la estrategia; desde la fábrica, el coche; en el mercado, quién lo conduce.", "The board has handed you the keys. From the pit wall you call the strategy; at the factory, the car; on the market, who drives it.");
    case "objectives": {
      if (item.year !== career.year) return t(`Objetivos de la temporada ${item.year}. Consulta el balance del año en el historial.`, `Objectives for ${item.year}. See the season review in your history.`);
      const target = career.board.objectives.find(o => o.type === "constructors");
      const rival = career.board.objectives.find(o => o.type === "rival");
      const goals = [target, rival].filter(Boolean).map(o => objectiveText(career, o) + ".").join(" ");
      const support = Math.round(career.board.confidence);
      return [goals, t(`Confianza actual de la directiva del ${support}%.`, `Current board confidence is ${support}%.`)].filter(Boolean).join(" ");
    }
    case "regulations":
      return t("El año que viene el reglamento cambia mucho: lo que lleves de ventaja apenas se conserva, y el trabajo en el coche nuevo rinde más que nunca.", "Next year the rules change hard: little of any advantage carries over, and work on the new car pays more than ever.");
    case "rd-done":
      return t(`Ganancia: ${item.gain > 0 ? "+" : ""}${item.gain.toFixed(1)} puntos.`, `Gain: ${item.gain > 0 ? "+" : ""}${item.gain.toFixed(1)} points.`);
    case "design-warning":
      return t("Las pruebas no confirman lo que esperaba la oficina técnica. Puede ser un error de medida o un mal diseño. En Fábrica e I+D puedes repetir las pruebas, seguir o cancelarlo.", "The tests do not confirm what the design office expected. It may be a measuring error or a bad design. In Factory & R&D you can run the tests again, carry on or drop it.");
    case "design-done":
    case "design-failed":
      return `${areaGainText(item.areas) || t("Sin cambios", "No change")}. ${PART[item.part] && item.target !== "next" ? t("Fabrica unidades en Fábrica e I+D y móntalas en el coche.", "Build units in Factory & R&D and fit them on the car.") : t("Entrará en el coche del año que viene.", "It goes into next year's car.")}`;
    case "parts-built":
      return t(`${item.count} unidad(es) lista(s) en el almacén o montadas.`, `${item.count} unit(s) ready in stores or fitted.`);
    case "part-damage":
      return (item.damage || [])
        .map((row) => `${driverName(career, row.driverId)}: ${PART[row.part]()} - ${CONDITION[row.condition]()}${row.replaced === "spare" ? t(" (montado el repuesto)", " (spare fitted)") : row.replaced === "emergency" ? t(` (pieza de urgencia, ${money(row.cost)})`, ` (emergency part, ${money(row.cost)})`) : ""}`)
        .join(". ");
    case "unit-penalty":
      return (item.penalties || [])
        .map((row) => t(`${driverName(career, row.driverId)} perderá ${row.places} puestos en la próxima parrilla`, `${driverName(career, row.driverId)} drops ${row.places} places on the next grid`) + ` (${(row.items || []).map((entry) => UNIT_COMPONENT[entry.comp]?.() || entry.comp).join(", ")})`)
        .join(". ");
    case "rd-failed":
      return t(`El resultado: ${item.gain > 0 ? "+" : ""}${item.gain.toFixed(1)} puntos. A veces el túnel de viento miente.`, `The outcome: ${item.gain > 0 ? "+" : ""}${item.gain.toFixed(1)} points. Sometimes the wind tunnel lies.`);
    case "market-open":
      return t("Ya puedes negociar con pilotos para la próxima temporada: libres, promesas y los que acaban contrato.", "You can now negotiate with drivers for next season: free agents, prospects and those out of contract.");
    case "expiring":
      return t(`Termina su contrato: ${(item.drivers || []).map((id) => driverName(career, id)).join(", ")}. Renueva en Pilotos o busca sustituto en el Mercado.`, `Out of contract: ${(item.drivers || []).map((id) => driverName(career, id)).join(", ")}. Renew in Drivers or find a replacement on the Market.`);
    case "board-warning":
      return t(`La confianza ha caído al ${item.confidence}%. Si sigue bajando, te destituirán.`, `Confidence has fallen to ${item.confidence}%. If it keeps falling you will be sacked.`);
    case "investors-warning":
      return t(`La confianza de los inversores está en el ${item.confidence}%. Si se hunde, retirarán su dinero.`, `Investor confidence is at ${item.confidence}%. If it collapses they will pull their money.`);
    case "sacked":
      return t("La directiva ha decidido prescindir de ti. Mira si alguien te ofrece trabajo.", "The board has let you go. See whether anyone offers you a job.");
    case "investors-out":
      return t("Sin confianza no hay dinero. El proyecto termina aquí.", "No confidence, no money. The project ends here.");
    case "bankrupt":
      return t("Las deudas superan lo que nadie está dispuesto a cubrir. El equipo cierra.", "The debts are beyond what anyone will cover. The team closes.");
    case "job-offers":
      return t(`Equipos interesados: ${(item.offers || []).map((id) => teamName(career, id)).join(", ")}. Puedes decidir al terminar la temporada.`, `Interested teams: ${(item.offers || []).map((id) => teamName(career, id)).join(", ")}. You can decide at the end of the season.`);
    case "new-season":
      return t("Coches nuevos, pilotos nuevos, mismos objetivos: hacerlo mejor que el año pasado.", "New cars, new drivers, same objective: do better than last year.");
    case "event":
      return eventText(career, item.event).body;
    default:
      return FINANCE_INBOX[item.kind] ? FINANCE_INBOX[item.kind].body(career, item) : "";
  }
};

// ----------------------------------------------------------------- events

export const eventText = (career, event) => {
  const p = event.params || {};
  const d = (id) => driverName(career, id);
  switch (event.template) {
    case "sponsor-offer":
      return {
        title: t("Un patrocinador quiere estar en el coche", "A sponsor wants to be on the car"),
        body: t(`Ofrece ${money(p.amount)} por Gran Premio hasta final de temporada.`, `They offer ${money(p.amount)} per Grand Prix until the end of the season.`),
        options: { accept: t("Aceptar", "Accept"), negotiate: t("Pedir un 30% más", "Ask for 30% more"), decline: t("Rechazar", "Decline") },
      };
    case "driver-role":
      return {
        title: t(`${d(p.driverId)} pide el mismo trato`, `${d(p.driverId)} wants equal treatment`),
        body: t(`Ha sumado más puntos que ${d(p.otherId)} en las últimas carreras y no quiere seguir siendo el número dos.`, `He has outscored ${d(p.otherId)} lately and does not want to stay number two.`),
        options: { equal: t("Igualdad desde ya", "Equal status now"), promise: t("Prometer revisarlo", "Promise to review it"), keep: t("Todo sigue igual", "Nothing changes") },
      };
    case "poach-staff":
      return {
        title: t("Quieren llevarse a tu director técnico", "They want your technical director"),
        body: t(`${teamName(career, p.teamId)} le ha hecho una oferta. Igualarla cuesta ${money(p.raise)} más al año.`, `${teamName(career, p.teamId)} has made him an offer. Matching it costs ${money(p.raise)} more a year.`),
        options: { counter: t("Igualar la oferta", "Match the offer"), release: t("Dejarle marchar", "Let him go") },
      };
    case "rule-clarification":
      return {
        title: t("La TIA cuestiona una pieza", "The TIA questions a part"),
        body: t(`Una aclaración técnica afecta a tu ${AREA[p.area]().toLowerCase()}. Recurrir cuesta ${money(p.cost)} y puede salir mal.`, `A technical clarification hits your ${AREA[p.area]().toLowerCase()}. An appeal costs ${money(p.cost)} and may fail.`),
        options: { comply: t("Acatar y modificar", "Comply and modify"), appeal: t("Recurrir", "Appeal") },
      };
    case "press-criticism":
      return {
        title: t(`${d(p.driverId)} critica el coche en público`, `${d(p.driverId)} criticises the car in public`),
        body: t("La prensa ya tiene titular. ¿Le respaldas o le multas?", "The press has its headline. Do you back him or fine him?"),
        options: { back: t("Respaldarle", "Back him"), fine: t("Multarle", "Fine him") },
      };
    case "supplier-price":
      return {
        title: t("Un proveedor sube el precio", "A supplier raises the price"),
        body: t(`Piden ${money(p.cost)} más por las piezas de esta temporada. Sin ellas, la fiabilidad se resiente.`, `They want ${money(p.cost)} more for this season's parts. Without them reliability suffers.`),
        options: { pay: t("Pagar", "Pay"), refuse: t("Negarse", "Refuse") },
      };
    case "facility-upgrade":
      return {
        title: t("Ampliar la fábrica", "Expand the factory"),
        body: t(`Un nuevo túnel de viento y simulador por ${money(p.cost)}: más proyectos a la vez y mejores resultados.`, `A new wind tunnel and simulator for ${money(p.cost)}: more projects at once and better results.`),
        options: { invest: t("Invertir", "Invest"), later: t("Más adelante", "Later") },
      };
    case "junior-test":
      return {
        title: t(`Test para ${d(p.driverId)}`, `A test for ${d(p.driverId)}`),
        body: t(`Una joven promesa pide un día en tu coche. Cuesta ${money(p.cost)} y sabrás hasta dónde puede llegar.`, `A prospect asks for a day in your car. It costs ${money(p.cost)} and shows how far he can go.`),
        options: { test: t("Darle el test", "Give him the test"), skip: t("No", "No") },
      };
    case "fan-day":
      return {
        title: t("Jornada con los aficionados", "Fan day"),
        body: t(`Un evento en la fábrica dejaría ${money(p.income)} y afición, a costa de cansar a los pilotos.`, `A factory event would bring ${money(p.income)} and fans, at the cost of tired drivers.`),
        options: { host: t("Organizarla", "Host it"), skip: t("No este año", "Not this year") },
      };
    case "reliability-scare":
      return {
        title: t("La avería tiene explicación", "The failure has an explanation"),
        body: t(`Los ingenieros proponen reconstruir el conjunto afectado por ${money(p.cost)}.`, `The engineers propose rebuilding the affected assembly for ${money(p.cost)}.`),
        options: { rebuild: t("Reconstruir", "Rebuild"), ignore: t("Seguir así", "Carry on") },
      };
    case "poach-driver":
      return {
        title: t(`${teamName(career, p.teamId)} quiere a ${d(p.driverId)}`, `${teamName(career, p.teamId)} want ${d(p.driverId)}`),
        body: t(`Pagarían ${money(p.fee)} para llevárselo al final de temporada.`, `They would pay ${money(p.fee)} to take him at the end of the season.`),
        options: { sell: t("Vender", "Sell"), refuse: t("No está en venta", "Not for sale") },
      };
    case "investor":
      return {
        title: t("Un inversor ofrece capital", "An investor offers capital"),
        body: t(`Aportaría ${money(p.amount)}, pero exige subir el objetivo del campeonato una posición.`, `He would put in ${money(p.amount)}, but demands a championship target one place higher.`),
        options: { accept: t("Aceptar", "Accept"), decline: t("Rechazar", "Decline") },
      };
    case "driver-unhappy":
      return {
        title: t(`${d(p.driverId)} no está contento`, `${d(p.driverId)} is unhappy`),
        body: t("Su moral está por los suelos y empieza a notarse en pista.", "His morale is on the floor and it is starting to show on track."),
        options: { talk: t("Hablar con él", "Talk to him"), release: t("Dejarle salir a final de año", "Let him leave at season end") },
      };
    default:
      return { title: event.template, body: "", options: {} };
  }
};

export const eventOutcome = (event) => {
  const outcome = event.resolved?.outcome;
  const map = {
    signed: t("Acuerdo firmado.", "Deal signed."),
    walked: t("Se ha ido a otro equipo.", "They went elsewhere."),
    declined: t("Rechazado.", "Declined."),
    equal: t("Ahora ambos tienen el mismo trato.", "Both now have equal status."),
    promise: t("Lo revisarás a final de temporada. No lo olvidará.", "You will review it at season end. He will not forget."),
    keep: t("No le ha gustado.", "He did not like it."),
    stays: t("Se queda.", "He stays."),
    left: t("Se ha ido. Su adjunto toma el mando de forma interina.", "He has left. His deputy takes over as interim."),
    complied: t("Pieza modificada. Algo de rendimiento perdido.", "Part modified. Some performance lost."),
    won: t("Recurso ganado: la pieza sigue en el coche.", "Appeal won: the part stays."),
    lost: t("Recurso perdido: más rendimiento perdido.", "Appeal lost: even more performance gone."),
    backed: t("El piloto lo agradece. La directiva, no tanto.", "The driver appreciates it. The board, less so."),
    fined: t("Mensaje recibido.", "Message received."),
    paid: t("Pagado.", "Paid."),
    refused: t("Rechazado.", "Refused."),
    built: t("Obras en marcha: la fábrica crece.", "Work under way: the factory grows."),
    later: t("Quizá más adelante.", "Maybe later."),
    tested: t("Test completado: ya conoces su techo.", "Test done: you now know his ceiling."),
    skipped: t("Otra vez será.", "Another time."),
    hosted: t("Un éxito de público.", "A crowd-pleaser."),
    rebuilt: t("Conjunto reconstruido.", "Assembly rebuilt."),
    ignored: t("Crucemos los dedos.", "Fingers crossed."),
    sold: t("Traspaso cerrado para final de temporada.", "Transfer agreed for season end."),
    accepted: t("Capital recibido.", "Capital received."),
    calmed: t("Se ha calmado.", "He has calmed down."),
    unmoved: t("No ha servido de mucho.", "It did not help much."),
    leaving: t("Se irá cuando acabe el año.", "He leaves when the year ends."),
  };
  return map[outcome] || "";
};

// ------------------------------------------------------------------- news

export const newsText = (career, item) => {
  switch (item.kind) {
    case "new-team":
      return t(`${teamName(career, item.teamId)} se presenta en la parrilla con ${item.manager} al frente`, `${teamName(career, item.teamId)} joins the grid with ${item.manager} in charge`);
    case "new-principal":
      return t(`${item.manager}, nuevo jefe de equipo de ${teamName(career, item.teamId)}`, `${item.manager} named team principal of ${teamName(career, item.teamId)}`);
    case "race":
      return t(`${driverName(career, item.driverId)} gana el ${raceName(item.race)}`, `${driverName(career, item.driverId)} wins the ${raceName(item.race)}`);
    case "champion":
      return t(`${driverName(career, item.driverId)} campeón; ${teamName(career, item.teamId)} gana el de constructores`, `${driverName(career, item.driverId)} champion; ${teamName(career, item.teamId)} take the constructors' title`);
    case "sacked":
      return t(`${teamName(career, item.teamId)} destituye a ${item.manager}`, `${teamName(career, item.teamId)} sack ${item.manager}`);
    case "history":
      return t(`Arranca ${item.year}: la parrilla real de aquel año, salvo lo que tú has cambiado`, `${item.year} begins: that year's real grid, except what you changed`);
    default:
      return NEWS_EXTRA[item.kind] ? NEWS_EXTRA[item.kind](career, item) : "";
  }
};

// ----------------------------------------------------------- objectives

export const objectiveText = (career, objective) => {
  switch (objective.type) {
    case "constructors":
      return t(`Terminar ${ordinal(objective.target)} o mejor en constructores`, `Finish P${objective.target} or better in the constructors'`);
    case "wins":
      return objective.target === 1 ? t("Ganar al menos una carrera", "Win at least one race") : t(`Ganar ${objective.target} carreras`, `Win ${objective.target} races`);
    case "podium":
      return t("Subir al podio", "Score a podium");
    case "points":
      return t("Puntuar", "Score points");
    case "rival":
      return objective.ahead
        ? t(`Terminar por delante de ${teamName(career, objective.teamId)}`, `Finish ahead of ${teamName(career, objective.teamId)}`)
        : t(`Seguir por delante de ${teamName(career, objective.teamId)}`, `Stay ahead of ${teamName(career, objective.teamId)}`);
    case "budget":
      return t("Acabar el año sin números rojos", "End the year in the black");
    default:
      return objective.type;
  }
};

export const OBJECTIVE_STATE = {
  pending: () => t("Por empezar", "Not started"),
  "on-track": () => t("En camino", "On track"),
  close: () => t("Cerca", "Close"),
  "off-track": () => t("En peligro", "At risk"),
  done: () => t("Cumplido", "Done"),
  failed: () => t("Fallado", "Failed"),
};

// ------------------------------------------------------------- live race

export const radioText = (career, message, names) => {
  const who = names[message.carId] || "";
  switch (message.kind) {
    case "tia-dsq":
      return t(`${who}, bandera negra. La TIA nos descalifica por no cumplir la sanción. Retira el coche.`,
        `${who}, black flag. TIA has disqualified us for missing the penalty. Retire the car.`);
    case "tia-served":
      return t(`${who}, sanción cumplida. Volvemos al plan de carrera.`, `${who}, penalty served. Back to our race plan.`);
    case "tia-pit": {
      const name = PENALTY[message.penalty]();
      if (message.convertSeconds) return t(`${who}, el ${name} se convierte en ${message.convertSeconds} segundos en meta. No entres por la sanción.`,
        `${who}, the ${name} converts to ${message.convertSeconds} seconds at the flag. Stay out for this penalty.`);
      if (message.paused) return t(`${who}, plazo del ${name} en pausa. Espera a la bandera verde.`,
        `${who}, the ${name} deadline is suspended. Wait for green.`);
      const instruction = message.penalty === "driveThrough" ? t("Pasa por boxes sin parar.", "Drive through the pit lane without stopping.")
        : t("Detente diez segundos en el box. Sin trabajo en el coche.", "Stop at our box for ten seconds. No work on the car.");
      const order = message.hold ? t("Has aplazado la entrada.", "Entry on hold.") : instruction;
      const time = message.remaining === 1 ? t("Última oportunidad. Si cruzas meta en pista, bandera negra.", "Last chance. Cross the line on track and it’s a black flag.")
        : t(`Quedan ${message.remaining} vueltas para cumplir.`, `${message.remaining} laps left to serve.`);
      return `${who}, ${name}. ${order} ${time}`;
    }
    case "box-wet":
      return t(`Ingeniero a ${who}: «Está lloviendo. Valoramos montar ${COMPOUND[message.compound]().toLowerCase()}».`, `Engineer to ${who}: "It's raining. We're considering the ${COMPOUND[message.compound]().toLowerCase()} tyre."`);
    case "rain-coming":
      return t(`Ingeniero a ${who}: «Se acerca ${rainName(message.peak)}, ${minutesSpan(message)}. Probabilidad del ${message.chance} %».`, `Engineer to ${who}: "We expect ${rainName(message.peak)} ${minutesSpan(message)}. ${message.chance}% chance."`);
    case "rain-ending":
      return t(`Ingeniero a ${who}: «Debería parar de llover ${minutesSpan(message)}. Probabilidad del ${message.chance} %».`, `Engineer to ${who}: "Rain should stop ${minutesSpan(message)}. ${message.chance}% chance."`);
    case "box-dry":
      return t(`Ingeniero a ${who}: «Estamos mirando el cambio a seco. ¿Cómo ves la pista?».`, `Engineer to ${who}: "Looking at dry tyres. How's the track?"`);
    case "cliff":
      return t(`Ingeniero a ${who}: «Vemos mucha degradación. ¿Cómo van esas gomas?».`, `Engineer to ${who}: "We're seeing high degradation. How are those tyres?"`);
    case "sc-window":
      return t(`Ingeniero: «Coche de seguridad. Si paramos ahora, la parada sale casi gratis».`, `Engineer: "Safety car. If we stop now it's almost a free stop."`);
    case "sc-box":
      return message.virtual
        ? t(`Ingeniero a ${who}: «VSC. Box ahora, ${COMPOUND[message.compound]()}: ganamos ${message.gain.toFixed(1)} s en lo que queda».`, `Engineer to ${who}: "VSC. Box now, ${COMPOUND[message.compound]()}: we gain ${message.gain.toFixed(1)}s over the rest of the race."`)
        : t(`Ingeniero a ${who}: «Coche de seguridad. Box ahora, ${COMPOUND[message.compound]()}: ganamos ${message.gain.toFixed(1)} s en lo que queda».`, `Engineer to ${who}: "Safety car. Box now, ${COMPOUND[message.compound]()}: we gain ${message.gain.toFixed(1)}s over the rest of the race."`);
    case "sc-stay":
      return t(`Ingeniero a ${who}: «${message.virtual ? "VSC" : "Coche de seguridad"}. Nos quedamos fuera: parar ahora costaría ${message.gain.toFixed(1)} s».`, `Engineer to ${who}: "${message.virtual ? "VSC" : "Safety car"}. We stay out: stopping now would cost ${message.gain.toFixed(1)}s."`);
    case "box-plan":
      return t(`Ingeniero a ${who}: «Box la próxima vuelta, ${COMPOUND[message.compound]()}».`, `Engineer to ${who}: "Box next lap, ${COMPOUND[message.compound]()}."`);
    case "hot":
      return t(`Ingeniero a ${who}: «Temperaturas de neumáticos altas. Cuida las gomas en la salida de curva».`, `Engineer to ${who}: "Tyre temperatures are high. Look after them on corner exit."`);
    case "fuel-dry":
      return message.laps > 0
        ? t(`Ingeniero a ${who}: «Combustible para ${message.laps} ${message.laps === 1 ? "vuelta" : "vueltas"} y no hay parada prevista. Hay que entrar».`, `Engineer to ${who}: "Fuel for ${message.laps} more ${message.laps === 1 ? "lap" : "laps"} and no stop planned. We have to box."`)
        : t(`Ingeniero a ${who}: «¡Depósito vacío! Entra ya o nos quedamos tirados».`, `Engineer to ${who}: "Tank's empty! Box now or we'll stop on track."`);
    case "fuel":
      return t(`Ingeniero a ${who}: «Vamos justos de gasolina: modo pobre o no llegamos».`, `Engineer to ${who}: "We're marginal on fuel: lean mix or we won't make it."`);
    case "battery":
      return t(`Ingeniero a ${who}: «Batería vacía, deja de desplegar y recarga».`, `Engineer to ${who}: "Battery's empty, stop deploying and harvest."`);
    case "failure":
      return message.smoke === 4
        ? t(`${who}: «¡Fuego, fuego! Me paro». Ingeniero: «Para el coche, sal del coche».`, `${who}: "Fire, fire! I'm stopping." Engineer: "Stop the car, get out of the car."`)
        : message.smoke
          ? t(`Ingeniero a ${who}: «Vemos humo: ${FAILURE[message.component]?.() ?? message.component}. Aparca en un sitio seguro».`, `Engineer to ${who}: "We see smoke: ${FAILURE[message.component]?.() ?? message.component}. Park it somewhere safe."`)
          : t(`Ingeniero a ${who}: «Problema de ${FAILURE[message.component]?.() ?? message.component}. Lo siento, para el coche».`, `Engineer to ${who}: "We have a ${FAILURE[message.component]?.() ?? message.component} problem. Sorry, stop the car."`);
    case "issue":
      return t(`${who}: «Algo no va bien, pierdo potencia». Ingeniero: «Lo vemos, ${message.loss.toFixed(1)}s por vuelta».`, `${who}: "Something's wrong, I'm losing power." Engineer: "We see it, ${message.loss.toFixed(1)}s a lap."`);
    case "drs":
      return t(`Ingeniero a ${who}: «Estás en DRS. Ataca».`, `Engineer to ${who}: "You're in DRS range. Go for it."`);
    case "overtake":
      return t(`Ingeniero a ${who}: «A menos de un segundo: modo adelantamiento disponible».`, `Engineer to ${who}: "Within a second: overtake mode is available."`);
    case "penalty":
      return t(`Ingeniero a ${who}: «Tenemos sanción, entra a cumplirla».`, `Engineer to ${who}: "We've got a penalty, box to serve it."`);
    case "wing-damage":
      return message.change
        ? t(`Ingeniero a ${who}: «Alerón delantero dañado, perdemos ${message.loss.toFixed(1)}s por vuelta. Lo cambiamos en la parada».`, `Engineer to ${who}: "Front wing damage, we're losing ${message.loss.toFixed(1)}s a lap. We'll change it at the stop."`)
        : t(`Ingeniero a ${who}: «Algo de daño en el alerón delantero, ${message.loss.toFixed(1)}s por vuelta. Podemos seguir».`, `Engineer to ${who}: "Some front wing damage, ${message.loss.toFixed(1)}s a lap. We can carry on."`);
    case "floor-damage":
      return t(`Ingeniero a ${who}: «Tenemos daño en el suelo, ${message.loss.toFixed(1)}s por vuelta. No se puede cambiar en boxes».`, `Engineer to ${who}: "We have floor damage, ${message.loss.toFixed(1)}s a lap. It can't be changed at a stop."`);
    case "puncture":
      if (message.worn) return t(`${who}: «¡Ha reventado la rueda! No quedaba goma». Ingeniero: «Box, box».`, `${who}: "The tyre's gone! There was nothing left on it." Engineer: "Box, box."`);
      return t(`${who}: «¡Pinchazo! He pasado por encima de restos». Ingeniero: «Box, box».`, `${who}: "Puncture! I ran over some debris." Engineer: "Box, box."`);
    case "track-limits":
      return t(`Ingeniero a ${who}: «Bandera blanca y negra por límites de pista. Una más y es sanción».`, `Engineer to ${who}: "Black and white flag for track limits. One more and it's a penalty."`);
    // SIM-C4 (race.js radioFor «spray»; RF-CMD-03): it reached the radio plate with no words (HUD-R2 open item, INC-6).
    case "spray": {
      const loss = Number.isFinite(message.loss) ? message.loss.toFixed(1) : null;
      const lost = loss ? t(`, perdemos ${loss} s por vuelta`, `, it's costing us ${loss}s a lap`) : "";
      return message.cleanAir
        ? t(`Ingeniero a ${who}: «Mucho spray detrás de ese coche${lost}. Busca aire limpio».`, `Engineer to ${who}: "Lots of spray behind that car${lost}. Find some clean air."`)
        : t(`Ingeniero a ${who}: «Mucho spray${lost}».`, `Engineer to ${who}: "Lots of spray${lost}."`);
    }
    default:
      return incidentRadioText(message, names);
  }
};

/**
 * INC-6 (INCIDENTS.md §1 «Presentación»; RF-CMD-03, RNF-08): the team radio after one of your incidents - the driver,
 * then the pit wall - for the view's own messages (components/incidentModel.js incidentRadioOf: kinds "incident-*" with
 * `variant` drawn from the car and the moment, no chance). Own wording, ES and EN; "" for a kind that is not one of these.
 */
export const incidentRadioText = (message, names = {}) => {
  const who = names[message.carId] || "";
  const other = names[message.otherId] || "";
  const v = Number.isFinite(message.variant) ? message.variant : 0;
  const part = message.part && INCIDENT.part[message.part] ? INCIDENT.part[message.part]().toLowerCase() : null;
  switch (message.kind) {
    case "incident-spin":
      return v % 2
        ? t(`${who}: «Se me ha ido la trasera». Ingeniero: «Recibido. Sin prisa al volver a pista».`, `${who}: "Lost the rear." Engineer: "Copy. Take your time rejoining."`)
        : t(`${who}: «Trompo, he hecho un trompo. Sigo». Ingeniero: «Recibido, vigila el tráfico al entrar».`, `${who}: "Spun it, I spun it. Going again." Engineer: "Copy, watch the traffic as you rejoin."`);
    case "incident-wide":
      return v % 2
        ? t(`${who}: «Me he pasado de frenada». Ingeniero: «Vale, vuelve con cuidado».`, `${who}: "Went long under braking." Engineer: "OK, rejoin carefully."`)
        : t(`${who}: «Fuera de pista, vuelvo». Ingeniero: «Recibido, cuidado con la goma sucia en la próxima curva».`, `${who}: "Off the track, coming back." Engineer: "Copy, careful with dirty tyres into the next corner."`);
    case "incident-impact":
      if (message.impact === "car") return t(`${who}: «${other ? `¡${other} me ha dado!` : "¡Me han dado!"}». Ingeniero: «Recibido, estamos mirando los daños».`, `${who}: "${other ? `${other} hit me!` : "Someone hit me!"}" Engineer: "Copy, we're checking the damage."`);
      return v % 2
        ? t(`${who}: «He tocado el muro». Ingeniero: «Recibido. Dinos cómo va el coche».`, `${who}: "I touched the wall." Engineer: "Copy. Tell us how the car feels."`)
        : t(`${who}: «¡Golpe, golpe!». Ingeniero: «Lo vemos. Revisamos los datos».`, `${who}: "Hit, I hit it!" Engineer: "We see it. Checking the data."`);
    case "incident-part":
      return message.part === "frontWing"
        ? t(`${who}: «He perdido el alerón delantero». Ingeniero: «Box, box. Morro nuevo preparado».`, `${who}: "Front wing's gone." Engineer: "Box, box. New nose ready."`)
        : t(`${who}: «He perdido una pieza${part ? `: ${part}` : ""}». Ingeniero: «Recibido, lo estamos mirando».`, `${who}: "Something came off${part ? `: the ${part}` : ""}." Engineer: "Copy, we're looking at it."`);
    case "incident-failure":
      return message.smoke === 4
        ? t(`${who}: «¡Fuego atrás!». Ingeniero: «Aparca en cuanto puedas, sal del coche».`, `${who}: "Fire at the back!" Engineer: "Park it as soon as you can, get out."`)
        : message.smoke
          ? t(`${who}: «Hay humo, pierdo potencia». Ingeniero: «Lo vemos. Busca un sitio seguro».`, `${who}: "There's smoke, I'm losing power." Engineer: "We see it. Find a safe place."`)
          : t(`${who}: «Algo va mal, pierdo potencia». Ingeniero: «Lo vemos en los datos. Sigue mientras puedas».`, `${who}: "Something's wrong, losing power." Engineer: "We see it on the data. Keep going while you can."`);
    case "incident-out":
      return v % 2
        ? t(`${who}: «Estoy fuera. Lo siento». Ingeniero: «¿Estás bien?». ${who}: «Sí, estoy bien».`, `${who}: "I'm out. Sorry." Engineer: "Are you OK?" ${who}: "Yeah, I'm OK."`)
        : t(`Ingeniero a ${who}: «¿Estás bien?». ${who}: «Estoy bien. El coche no».`, `Engineer to ${who}: "Are you OK?" ${who}: "I'm fine. The car isn't."`);
    default:
      return "";
  }
};

/**
 * A duel of the step race (engine/sim duel.js log) as a commentary event, or null
 * when it is not worth a line: kept defences and failed switchbacks (passes and
 * contacts already have their own events).
 */
export const duelEvent = (duel) =>
  duel.outcome === "defended" || duel.outcome === "switchback-failed" ? { type: "defended", lap: duel.lap, carId: duel.attacker, otherId: duel.defender, corner: duel.corner ?? null } : null;

// RF-SIM-10, RNF-08/09. One vocabulary for the HUD, feed and signed-off decisions.
export function tiaWords(event, names = {}) {
  const { type, caseId, finding, penalty, offence, cause, corner, strike, incidentLap } = event;
  const who = names[event.carId] || event.carId;
  const other = names[event.otherId] || event.otherId;
  if (["penalty-warning", "black-flag", "penalty-served"].includes(type)) {
    const dsq = type === "black-flag";
    const served = type === "penalty-served";
    const title = dsq ? t("Bandera negra · DSQ", "Black flag · DSQ")
      : served ? t("Sanción cumplida", "Penalty served")
      : event.remaining === 1 ? t("Última oportunidad", "Last chance") : t("Sanción pendiente", "Penalty due");
    const name = PENALTY[penalty]?.() || penalty;
    const reason = dsq ? t(`Descalificado por no cumplir el ${name}`, `Disqualified for failing to serve the ${name}`)
      : served ? name : event.remaining === 1 ? t(`${name} · Entra antes de cruzar meta o recibirás bandera negra`, `${name} · Pit before crossing the line or face a black flag`)
      : t(`${name} · Quedan ${event.remaining} vueltas`, `${name} · ${event.remaining} laps left`);
    const meta = [event.sanctionId && `#${event.sanctionId}`, `${t("V", "L")}${event.lap}`].filter(Boolean).join(" · ");
    return { title, subject: who, meta, reason, line: `${who} · ${reason}` };
  }
  if (type === "penalty-carried") {
    const reason = t(`Pierde ${event.places} puestos en la próxima parrilla`, `${event.places}-place drop at the next Grand Prix`);
    return { title: t("Sanción pendiente", "Penalty carried over"), subject: who, meta: t("Parrilla", "Grid"), reason, line: `${who} · ${reason}` };
  }
  const title = type === "investigation" ? t("Investigación", "Investigation")
    : type === "black-white" ? t("Último aviso", "Final warning")
    : type === "no-action" ? t("Sin sanción", "No further action")
    : t("Sanción", "Penalty") + " · " + (penalty === "postRaceTime" ? `+${event.seconds} s` : PENALTY[penalty]?.() || penalty);
  const liable = type === "penalty" && other ? t(`Sancionado · ${who}`, `Penalised · ${who}`) : null;
  const subject = [liable || who, other].filter(Boolean).join(type === "penalty" ? " · " : " / ");
  const detail = {
    doubleYellow: t("Doble amarilla en el puesto de comisarios", "Double yellow at the marshal post"),
    yellow: t("Amarilla en el puesto de comisarios", "Single yellow at the marshal post"),
    rear: t("Alcance por detrás", "Rear-end contact"),
    lunge: t("Se lanzó desde atrás sin derecho a espacio", "Lunged from behind with no right to room"),
    squeeze: t("Cerró el espacio al rival", "Closed the other car’s line"),
    dive: t("Frenada tardía sin control suficiente", "Uncontrolled late braking"),
    braking: t("Cambio de trayectoria en frenada", "Moved under braking"),
    shared: t("Sin responsabilidad predominante", "No predominant fault"),
    insufficient: t("Pruebas insuficientes", "Insufficient evidence"),
    minor: t("Roce sin consecuencia apreciable", "Minor contact without material effect"),
    notApplicable: t("Sin sanción aplicable en esta temporada", "No applicable sanction this season"),
    retired: t("Piloto retirado, sin sanción en carrera", "Retired driver, no in-race penalty"),
    speed: `${cause?.kmh} km/h · ${t("límite", "limit")} ${cause?.limit} km/h`,
    release: t("Salida con tráfico en el carril rápido", "Released into fast-lane traffic"),
    withinLimit: t("Velocidad dentro del límite", "Speed within limit"),
    clear: t("Carril despejado", "Lane clear"),
  }[finding];
  const label = offence === "collision" ? t("Contacto", "Contact") : OFFENCE[offence]?.() || offence;
  const lap = incidentLap ?? event.lap;
  const meta = [caseId && `#${caseId}`, lap && `${t("V", "L")}${lap}`, corner && `${t("C", "T")}${corner}`].filter(Boolean).join(" · ");
  const conversion = event.convertSeconds && t(`+${event.convertSeconds} s en meta`, `+${event.convertSeconds} s at the flag`);
  const reason = [label, strike && `×${strike}`, detail, event.mitigated && t("Con atenuantes", "Mitigated"), conversion].filter(Boolean).join(" · ");
  const evidence = [
    Number.isFinite(cause?.distance) && t(`Tráfico a ${cause.distance.toFixed(1)} m`, `Traffic ${cause.distance.toFixed(1)} m away`),
    ["rear", "lunge"].includes(finding) && cause?.approach
      ? t(`Se acercó desde ${cause.approach.from.toFixed(1)} coches a +${(cause.approach.peak * 3.6).toFixed(0)} km/h`,
        `Closed from ${cause.approach.from.toFixed(1)} car lengths at +${(cause.approach.peak * 3.6).toFixed(0)} km/h`)
      : Number.isFinite(cause?.closure) && `${t("Diferencia de velocidad", "Speed difference")} ${Math.abs(cause.closure * 3.6).toFixed(1)} km/h`,
    Number.isFinite(cause?.overlap) && `${t("Solapamiento", "Overlap")} ${Math.round(100 * Math.min(1, cause.overlap))}%`,
    cause?.line === "inside" && t("Ataque interior", "Inside attack"),
    cause?.line === "outside" && t("Ataque exterior", "Outside attack"),
    cause?.opening && t("Salida", "Race start"),
    cause?.crowd && t("En grupo", "In a pack"),
    cause?.wet && t("Pista mojada", "Wet track"),
  ].filter(Boolean).join(" · ");
  return { title, subject, liable, meta, reason, evidence, line: [subject, reason].filter(Boolean).join(" · ") };
}

export const commentary = (event, names, track) => {
  if (event.tia) {
    const words = tiaWords(event, names);
    return `TIA ${words.meta} · ${words.title} · ${words.line}`;
  }
  const a = names[event.carId] || "";
  const b = names[event.otherId] || "";
  const where = event.corner ? cornerLabel(event.corner, track) : "";
  const at = where ? t(` en la ${where}`, ` at ${where}`) : "";
  switch (event.type) {
    case "pass":
      if (event.switchback) return t(`¡${a} devuelve el golpe a ${b}${at}!`, `${a} switches back on ${b}${at}!`);
      return t(`${a} adelanta a ${b}${at}${event.drs ? " con DRS" : ""}`, `${a} passes ${b}${at}${event.drs ? " with DRS" : ""}`);
    case "grid-penalty":
      return t(`${a} pierde ${event.places} puestos en la parrilla`, `${a} drops ${event.places} places on the grid`);
    case "defended":
      return t(`${b} resiste el ataque de ${a}${at}`, `${b} holds off ${a}${at}`);
    case "mistake":
      return event.kind === "spin"
        ? t(`¡Trompo de ${a}${at}! Pierde ${event.loss.toFixed(1)}s`, `${a} spins${at}! ${event.loss.toFixed(1)}s lost`)
        : event.kind === "wide"
          ? t(`${a} se sale de pista${at}`, `${a} runs wide${at}`)
          : t(`${a} bloquea ruedas${at}`, `${a} locks up${at}`);
    case "issue":
      return t(`${a} tiene problemas: pierde ${event.loss.toFixed(1)}s por vuelta`, `${a} has a problem: ${event.loss.toFixed(1)}s a lap down`);
    case "track-limits":
      return event.deleted
        ? t(`${a} excede los límites de pista${at}: vuelta borrada (${event.strike}.ª)`, `${a} exceeds track limits${at}: lap deleted (no. ${event.strike})`)
        : t(`${a} excede los límites de pista${at}`, `${a} exceeds track limits${at}`);
    case "black-white":
      return t(`Bandera blanca y negra para ${a} por límites de pista`, `Black and white flag for ${a} for track limits`);
    case "damage":
      return t(`${a} daña el ${DAMAGE_PART[event.part]?.() ?? event.part}: ${event.loss.toFixed(1)}s por vuelta`, `${a} damages the ${DAMAGE_PART[event.part]?.() ?? event.part}: ${event.loss.toFixed(1)}s a lap`);
    case "puncture":
      if (event.worn) return t(`¡Revienta un neumático de ${a}${at}: estaba gastado!`, `A worn tyre blows on ${a}'s car${at}!`);
      return t(`¡Pinchazo de ${a}${at}${event.debris ? " por los restos" : ""}!`, `${a} has a puncture${at}${event.debris ? " from the debris" : ""}!`);
    case "lead":
      return t(`${a} toma el liderato`, `${a} takes the lead`);
    case "pit":
      return t(
        `Parada de ${a}: ${COMPOUND[event.compound]()} · ${event.stationary.toFixed(1)}s${event.slow ? " (lenta)" : ""}${event.stacked ? " · parada doble" : ""}`,
        `${a} pits: ${COMPOUND[event.compound]()} · ${event.stationary.toFixed(1)}s${event.slow ? " (slow)" : ""}${event.stacked ? " · double stack" : ""}`,
      );
    case "dnf":
      if (event.failure && FAILURE[event.failure]) return t(`${a} abandona: ${FAILURE[event.failure]()}${event.smoke ? " (humo)" : ""}`, `${a} is out: ${FAILURE[event.failure]()}${event.smoke ? " (smoke)" : ""}`);
      return t(`${a} abandona${at}: ${STATUS[event.reason] ? STATUS[event.reason]().toLowerCase() : ""}`, `${a} is out${at}: ${STATUS[event.reason] ? STATUS[event.reason]().toLowerCase() : ""}`);
    case "sc":
      return event.upgraded ? t("El VSC pasa a coche de seguridad", "The VSC becomes a safety car") : t("¡Coche de seguridad en pista!", "Safety car deployed!");
    case "vsc":
      return t("Coche de seguridad virtual", "Virtual safety car");
    case "sc-in":
      return t("El coche de seguridad se retira: ¡se reanuda la carrera!", "Safety car in: racing resumes!");
    case "yellow":
      return t(`Bandera amarilla${at}`, `Yellow flag${at}`);
    case "red":
      return event.reason === "rain"
        ? t("¡Bandera roja! Demasiada agua en pista", "Red flag! Too much water on track")
        : t("¡Bandera roja! Hay que reparar las barreras", "Red flag! The barriers need repairing");
    case "restart":
      return event.procedure === "rolling"
        ? t("La carrera se reanuda tras el coche de seguridad", "The race resumes behind the safety car")
        : event.aggregate
          ? t("Nueva salida: los tiempos se suman a los de la primera parte", "Restart: times are added to the first part")
          : t("Nueva salida parada", "Standing restart");
    case "investigation":
      return t(`Los comisarios investigan a ${a} por ${OFFENCE[event.offence]?.() ?? event.offence}`, `The stewards are investigating ${a} for ${OFFENCE[event.offence]?.() ?? event.offence}`);
    case "no-action":
      return t(`Sin sanción para ${a}`, `No further action for ${a}`);
    case "penalty":
      return t(`Sanción para ${a}: ${PENALTY[event.penalty]?.() ?? event.penalty} por ${OFFENCE[event.offence]?.() ?? event.offence}`, `Penalty for ${a}: ${PENALTY[event.penalty]?.() ?? event.penalty} for ${OFFENCE[event.offence]?.() ?? event.offence}`);
    case "penalty-served":
      return t(`${a} cumple su sanción`, `${a} serves the penalty`);
    case "penalty-applied":
      return t(`${a}: ${event.seconds.toFixed(0)} s añadidos por sanción`, `${a}: ${event.seconds.toFixed(0)} s added in penalties`);
    case "rain":
      return t("Empieza a llover", "Rain is falling");
    case "drying":
      return t("La pista se seca", "The track is drying");
    case "fastest":
      return t(`Vuelta rápida de ${a}`, `Fastest lap for ${a}`);
    case "contact": {
      const touch = t(`Toque entre ${a} y ${b}${at}`, `Contact between ${a} and ${b}${at}`);
      switch (event.outcome) {
        case "loss": return touch + t(`. ${a} pierde tiempo`, `. ${a} loses time`);
        case "wing": return touch + t(`. ${a} daña el alerón delantero`, `. ${a} damages the front wing`);
        case "suspension": return touch + t(`. ${a} rompe la suspensión`, `. ${a} breaks the suspension`);
        case "puncture": return touch + t(`. ${a} sufre un pinchazo`, `. ${a} has a puncture`);
        case "retire": return touch + t(`. ${a} abandona`, `. ${a} retires`);
        default: return touch;
      }
    }
    case "swap":
      return t(`Órdenes de equipo: ${b} deja pasar a ${a}`, `Team orders: ${b} lets ${a} through`);
    case "flag":
      return t(`¡Bandera a cuadros! Gana ${a}`, `Chequered flag! ${a} wins`);
    case "call":
      if (event.call === "weather") return t(`${a} alarga la tanda a la espera de lluvia`, `${a} extends the stint ahead of expected rain`);
      if (event.call === "traffic") return t(`${a} cambia la ventana para evitar tráfico`, `${a} changes the pit window to avoid traffic`);
      if (event.call === "clearAir") return t(`${a} busca aire limpio en boxes`, `${a} pits for clean air`);
      if (event.call === "pace") return t(`${a} ajusta la estrategia por el ritmo de los neumáticos`, `${a} changes strategy on tyre pace`);
      return event.call === "undercut"
        ? t(`Estrategia: ${a} entra antes para intentar el undercut`, `Strategy: ${a} stops early to try the undercut`)
        : event.call === "cover"
          ? t(`Estrategia: ${a} para para cubrir al coche de detrás`, `Strategy: ${a} stops to cover the car behind`)
          : event.call === "overcut"
            ? t(`Estrategia: ${a} alarga el stint para buscar el overcut`, `Strategy: ${a} stays out to try the overcut`)
            : t(`Estrategia: ${a} para a por la vuelta rápida`, `Strategy: ${a} pits for a fastest-lap attempt`);
    default:
      return "";
  }
};

// ---------------------------------------------- facilities, finances, board (RF-HQ, RF-FIN)

/** Labels that live in data (es/en pairs in data/balance/*.json). */
export const pick = (entry, fallback = "") => (entry ? t(entry.es ?? fallback, entry.en ?? fallback) : fallback);

export const TX_KIND = {
  "sponsor-base": () => t("Patrocinio base", "Base sponsorship"),
  "sponsor-deal": () => t("Contrato de patrocinio", "Sponsor deal"),
  "sponsor-bonus": () => t("Bonus de patrocinador", "Sponsor bonus"),
  "prize-instalment": () => t("Plazo de premios", "Prize instalment"),
  hospitality: () => t("Hospitality", "Hospitality"),
  "engine-supply": () => t("Venta de motores", "Engine supply"),
  "race-operations": () => t("Operaciones del GP", "Race operations"),
  "driver-salaries": () => t("Salarios de pilotos", "Driver salaries"),
  "staff-salaries": () => t("Salarios del personal", "Staff salaries"),
  "engine-lease": () => t("Motor cliente", "Customer engine"),
  "hq-maintenance": () => t("Mantenimiento de instalaciones", "Facility maintenance"),
  "hq-upgrade": () => t("Mejora de instalación", "Facility upgrade"),
  "hq-repair": () => t("Reparación de instalación", "Facility repair"),
  "crash-damage": () => t("Daños por accidente", "Crash damage"),
  "cost-cap-fine": () => t("Multa del techo de gasto", "Cost cap fine"),
  "race-income": () => t("Ingresos del GP", "Race income"),
  "race-costs": () => t("Gastos del GP", "Race costs"),
  development: () => t("Desarrollo", "Development"),
  release: () => t("Indemnización", "Compensation"),
  buyout: () => t("Cláusula", "Release fee"),
  "result-bonus": () => t("Prima por resultado", "Bonus per result"),
  "signing-bonus": () => t("Prima de firma", "Signing bonus"),
  severance: () => t("Despido", "Severance"),
  "staff-fee": () => t("Traspaso de personal", "Staff fee"),
  appeal: () => t("Recurso", "Appeal"),
  supplier: () => t("Proveedor", "Supplier"),
  facility: () => t("Fábrica", "Factory"),
  test: () => t("Test", "Test"),
  fans: () => t("Aficionados", "Fans"),
  rebuild: () => t("Reconstrucción", "Rebuild"),
  "transfer-fee": () => t("Traspaso", "Transfer fee"),
  investment: () => t("Inversión", "Investment"),
  // RF-CAR-06, RF-FIN-01: an own team's shop, rewards and changes of image.
  merchandising: () => t("Tienda del equipo", "Team shop"),
  "ambition-reward": () => t("Premio por ambición", "Ambition reward"),
  rebrand: () => t("Cambio de imagen", "Rebrand"),
};

export const SPONSOR_BONUS = {
  win: () => t("Victoria", "Win"),
  podium: () => t("Podio", "Podium"),
  points: () => t("Puntos", "Points"),
  bothFinish: () => t("Los dos coches en meta", "Both cars finish"),
  beatRival: () => t("Batir al rival", "Beat the rival"),
  topTenGrid: () => t("Salir entre los diez primeros", "Top-ten grid slot"),
};

export const CAP_STATE = {
  free: () => t("Sin techo de gasto", "No cost cap"),
  ok: () => t("Dentro del techo", "Within the cap"),
  tight: () => t("Al límite", "Tight"),
  over: () => t("Proyección por encima del techo", "Projected over the cap"),
  breach: () => t("Techo superado", "Cap breached"),
};

export const CONFIDENCE_REASON = {
  above: () => t("Por encima de lo esperado", "Above expectations"),
  below: () => t("Por debajo de lo esperado", "Below expectations"),
  par: () => t("Lo esperado", "As expected"),
  "mid-season": () => t("Revisión de mitad de temporada", "Mid-season review"),
  season: () => t("Balance de la temporada", "Season review"),
  "cost-cap": () => t("Techo de gasto", "Cost cap"),
  mandate: () => t("Mandato pactado", "Agreed mandate"),
  ambition: () => t("Ambición del dueño", "Owner's ambition"),
};

/** Inbox items added with the finance and board modules. */
export const FINANCE_INBOX = {
  "staff-arrived": {
    title: (career, item) => t(`${item.name} ya está en la fábrica`, `${item.name} is now at the factory`),
    body: (career, item) => t(`Termina su preaviso y ocupa su puesto: ${STAFF[item.post]().toLowerCase()}.`, `The notice is over and the post is filled: ${STAFF[item.post]().toLowerCase()}.`),
  },
  "staff-gone": {
    title: (career, item) => t(`${item.name} deja su puesto`, `${item.name} leaves the post`),
    body: (career, item) => t(`Alguien de la casa cubre el puesto de ${STAFF[item.post]().toLowerCase()} hasta que fiches.`, `Somebody from inside covers as ${STAFF[item.post]().toLowerCase()} until you sign a replacement.`),
  },
  "staff-left": {
    title: (career, item) => t(`${item.name} deja el equipo`, `${item.name} leaves the team`),
    body: (career, item) => t(`Acababa contrato y no ha querido seguir. Alguien de la casa cubre el puesto de ${STAFF[item.post]().toLowerCase()} hasta que fiches.`, `The contract was over and the answer was no. Somebody from inside covers as ${STAFF[item.post]().toLowerCase()} until you sign a replacement.`),
  },
  "mandate-review": {
    title: () => t("Revisión del mandato", "Mandate review"),
    body: (career, item) => t(`Pactasteis acabar ${ordinal(item.target)} en constructores y vais ${ordinal(item.place)}. Confianza: ${item.delta > 0 ? "+" : "−"}${Math.abs(item.delta)}.`, `You agreed to finish ${ordinal(item.target)} in the constructors' standings and you are ${ordinal(item.place)}. Confidence: ${item.delta > 0 ? "+" : "−"}${Math.abs(item.delta)}.`),
  },
  "mandate-result": {
    title: (career, item) => (item.delta > 0 ? t("Mandato cumplido", "Mandate fulfilled") : t("Mandato incumplido", "Mandate missed")),
    body: (career, item) => t(`La meta era ${ordinal(item.target)} en constructores y el equipo acaba ${ordinal(item.place)}. Confianza: ${item.delta > 0 ? "+" : "−"}${Math.abs(item.delta)}.`, `The target was ${ordinal(item.target)} in the constructors' standings and the team finishes ${ordinal(item.place)}. Confidence: ${item.delta > 0 ? "+" : "−"}${Math.abs(item.delta)}.`),
  },
  "board-midseason": {
    title: () => t("Revisión de mitad de temporada", "Mid-season review"),
    body: (career, item) =>
      t(`La directiva ha revisado los objetivos: ${item.delta >= 0 ? "+" : ""}${item.delta} de confianza (ahora ${item.confidence}%).`, `The board has reviewed the objectives: ${item.delta >= 0 ? "+" : ""}${item.delta} confidence (now ${item.confidence}%).`),
  },
  "sponsor-offers": {
    title: () => t("Nuevas ofertas de patrocinio", "New sponsor offers"),
    body: (career, item) => t(`${item.count} marcas quieren estar en el coche. Las tienes en la Oficina, pestaña Patrocinio.`, `${item.count} brands want to be on the car. See the Office, Sponsors tab.`),
  },
  "cost-cap-breach": {
    title: (career, item) => t(`Techo de gasto ${item.year} superado`, `${item.year} cost cap breached`),
    body: (career, item) =>
      t(
        `Exceso del ${item.overPct}% (${item.band === "material" ? "grave" : "leve"}). Multa: ${money(item.fine)}. ${item.factor < 1 ? `El año que viene el túnel y el CFD rinden un ${Math.round((1 - item.factor) * 100)}% menos.` : ""}`,
        `Overspend of ${item.overPct}% (${item.band}). Fine: ${money(item.fine)}. ${item.factor < 1 ? `Next year tunnel and CFD yield ${Math.round((1 - item.factor) * 100)}% less.` : ""}`,
      ),
  },
};

// ------------------------------------------------------- history (RF-INB-02)

// RF-HIS-00. Describe the real event without attributing it to a fictional
// supplier. The original source, dates and sporting constraints stay intact.
const tyreArchive = {
  "1997-bridgestone-arrives": () => ({
    title: t("Dos proveedores de neumáticos competirán en la parrilla", "Two tyre suppliers will compete on the grid"),
  }),
  "1998-narrow-grooved": () => ({
    body: t("McLaren-Mercedes logra un doblete en Melbourne con neumáticos ranurados.", "McLaren-Mercedes score a one-two in Melbourne on grooved tyres."),
  }),
  "2005-usa-michelin": () => ({
    title: t("Solo seis coches toman la salida en Indianápolis", "Only six cars start at Indianapolis"),
    body: t("Tras los fallos en la curva peraltada, un proveedor no puede garantizar la seguridad de sus neumáticos. Sus siete equipos se retiran al acabar la vuelta de formación. Solo corren Ferrari, Jordan y Minardi.",
      "After failures in the banked turn, one supplier cannot guarantee the safety of its tyres. Its seven teams withdraw after the formation lap. Only Ferrari, Jordan and Minardi race."),
  }),
  "2007-hamilton-debut": () => ({
    title: t("Hamilton debuta con McLaren y la parrilla pasa a un único proveedor de neumáticos", "Hamilton debuts for McLaren as the grid moves to a single tyre supplier"),
  }),
  "2011-pirelli-drs-kers": () => ({
    title: t("Nuevo proveedor de neumáticos, DRS y vuelta del KERS", "New tyre supplier, DRS and the return of KERS"),
    body: t("Toda la parrilla cambia de proveedor. Heidfeld ocupa el asiento de Kubica, herido en un rally en febrero.", "The whole grid changes tyre supplier. Heidfeld takes the seat of Kubica, injured in a rally in February."),
  }),
  "2013-pirelli-test-tribunal": () => ({
    title: t("El Tribunal Internacional amonesta a Mercedes por un test privado de neumáticos", "The International Tribunal reprimands Mercedes over a private tyre test"),
  }),
  "2013-silverstone-tyres": () => ({
    body: t("El proveedor de neumáticos introduce cambios de urgencia para la siguiente carrera. Rosberg gana.", "The tyre supplier makes emergency changes for the next race. Rosberg wins."),
  }),
};

/** Rule announcements a career on full tanks tells without the refuelling. */
const fullTankArchive = {
  "1994-aids-banned": () => ({
    title: t("Sin ayudas electrónicas", "No electronic aids"),
    body: t("Quedan prohibidas la suspensión activa, el control de tracción y el ABS. En tu partida se corre con depósito completo. Senna llega a Williams.",
      "Active suspension, traction control and ABS are banned. Your career runs on full tanks. Senna joins Williams."),
  }),
  "2003-new-points-qualifying": () => ({
    body: t("El reparto pasa a 10-8-6-5-4-3-2-1, la clasificación es a una vuelta y hay parque cerrado.", "Points go to 10-8-6-5-4-3-2-1, qualifying is a single lap and parc fermé applies."),
  }),
  "2010-no-refuelling": () => ({
    title: t("Nuevo reparto de puntos y tres equipos nuevos", "A new points system and three new teams"),
  }),
};

/** The curated event behind a "history-event" item, in the player's language. */
const historyText = (item, career = null) => {
  const event = findHistoryEvent(item.eventYear ?? item.year, item.eventId);
  const pick = (text) => (text ? text[locale] || text.es || text.en : "");
  return { title: pick(event?.title), body: pick(event?.body), source: event?.source || null, ...tyreArchive[event?.id]?.(), ...(career?.refuelling === "fullTank" ? fullTankArchive[event?.id]?.() : null) };
};

/** RF-HIS-00. A real result never describes the outcome of the user's race. */
export const historyLabel = (item) =>
  item.sensitive ? t("En memoria", "In memoriam") : t("Archivo histórico", "Historical archive");

FINANCE_INBOX["history-event"] = {
  title: (career, item) => `${historyLabel(item)} · ${historyText(item, career).title || item.eventId}`,
  body: (career, item) => {
    const { body } = historyText(item, career);
    const event = findHistoryEvent(item.eventYear ?? item.year, item.eventId);
    // Some rule announcements also recap the real Sunday. Keep that recap
    // out of the pre-race brief, including when reopening an older save.
    if (!item.sensitive && !event?.preRace && event?.round && item.year === career.year && event.round > career.season.results.length) {
      return t("Referencia del campeonato real. La crónica histórica estará disponible al terminar este Gran Premio.",
        "Real championship reference. The historical account will be available after this Grand Prix.");
    }
    return body;
  },
  source: (career, item) => historyText(item).source,
};

/** News kinds added after the switch above. */
const NEWS_EXTRA = {
  // RF-CAR-06: the player's own team.
  ...Object.fromEntries(Object.keys(ownTeamNews).map((kind) => [kind, (career, item) => ownTeamNews[kind](teamName(career, item.teamId), item, item.race ? raceName(item.race) : "")])),
  "history-event": (career, item) => `${historyLabel(item)}: ${historyText(item, career).title || item.eventId}`,
  // RF-INB-05, RF-INB-06: what was said in the paddock, and what was said to the press.
  "rumour-loud": (career, item) => t(`Todo el paddock lo comenta: ${claimHeadline(career, item.claim, "es")}`, `The whole paddock is talking about it: ${claimHeadline(career, item.claim, "en")}`),
  "rumour-true": (career, item) => t(`El rumor era cierto: ${claimHeadline(career, item.claim, "es")}`, `The rumour was true: ${claimHeadline(career, item.claim, "en")}`),
  "rumour-false": (career, item) => t(`El rumor era falso: ${claimHeadline(career, item.claim, "es")}`, `The rumour was false: ${claimHeadline(career, item.claim, "en")}`),
  "rumour-denied": (career, item) => t(`Lo desmentiste y era cierto: ${claimHeadline(career, item.claim, "es")}`, `You denied it and it was true: ${claimHeadline(career, item.claim, "en")}`),
  "press-contradicted": () => t("La prensa recuerda que defendiste a un piloto que ya no está en el equipo", "The press recalls that you backed a driver who is no longer in the team"),
  "press-target-met": (career, item) => t(`Has cumplido la meta que diste a la prensa: ${ordinal(item.position)}`, `You met the target you gave the press: ${ordinal(item.position)}`),
  "press-target-missed": (career, item) => t(`No has llegado a la meta que diste a la prensa: ${ordinal(item.position)}`, `You missed the target you gave the press: ${ordinal(item.position)}`),
};

// ------------------------------------------------ game mode (RF-CAR-05, append-only)

/** The two historical modes of a career, as the wizard and the desk name them. */
/** Can the cars be tuned (RF-WKD-04)? Of "los reglajes": libres or fijos. */
export const SETUP_MODE = { open: () => t("Libres", "Open"), fixed: () => t("Fijos", "Fixed") };
/** Refuelling in a new career (engine/refuelling.js). */
export const REFUELLING_NAME = {
  real: () => t("Según el reglamento real", "As the real rules"),
  fullTank: () => t("Depósito completo", "Full tank"),
};
/** The race lengths of a new career (engine/raceLength.js). */
export const RACE_LENGTH = {
  five: () => t("5 vueltas", "5 laps"),
  quarter: () => t("25 % de la distancia", "25% distance"),
  half: () => t("50 % de la distancia", "50% distance"),
  full: () => t("Distancia completa", "Full distance"),
};
export const GAME_MODE = {
  strict: {
    name: () => t("Histórico estricto", "Strict history"),
    copy: () =>
      t(
        "Los rivales que no alteres corren como en la realidad: sus resultados, fichajes y retiradas tienden a los de aquel año.",
        "The rivals you leave alone race as they really did: their results, signings and retirements lean toward that year's.",
      ),
  },
  free: {
    name: () => t("Libre", "Free"),
    copy: () =>
      t(
        "La historia solo marca la salida: desde la primera carrera los rivales evolucionan según la simulación y tus decisiones.",
        "History is only the starting grid: from the first race the rivals evolve with the simulation and your decisions.",
      ),
  },
  fixed: () =>
    t(
      "En ambos modos se mantienen el reglamento y los puntos de la temporada. Puedes elegir el calendario cada año.",
      "Both modes keep the season’s rules and points. You can choose the calendar each year.",
    ),
};

// ------------------------------------------------ data screens (Office, Market, Calendar)

/** Short names for the HQ effect keys; the long description stays in hq.json for the tooltip. */
export const HQ_EFFECT_SHORT = {
  manufacturingSlots: () => t("Proyectos en paralelo", "Parallel projects"),
  manufacturingCost: () => t("Coste de fabricación", "Manufacturing cost"),
  designSpeed: () => t("Velocidad de diseño", "Design speed"),
  expertiseGain: () => t("Ganancia de expertise", "Expertise gain"),
  tunnelEfficiency: () => t("Rendimiento del túnel", "Tunnel yield"),
  cfdEfficiency: () => t("Rendimiento del CFD", "CFD yield"),
  setupKnowledge: () => t("Reglaje por tanda", "Setup per run"),
  forecastAccuracy: () => t("Precisión del pronóstico", "Forecast accuracy"),
  hospitalityIncome: () => t("Hospitality por GP", "Hospitality per GP"),
  fanGrowth: () => t("Afición por GP", "Fans per GP"),
  pitStopBonus: () => t("Equipo de boxes", "Pit crew"),
  reliabilityGain: () => t("Fiabilidad por temporada", "Reliability per season"),
  partMaturity: () => t("Fallos de piezas nuevas", "New-part failures"),
  staffAppeal: () => t("Atractivo para técnicos", "Appeal to engineers"),
};

/** Driver attribute names for the market card (ATTRIBUTE_KEYS of overcutTrayectoria). */
export const DRIVER_ATTRIBUTE = {
  pace: () => t("Ritmo", "Pace"),
  qualifying: () => t("Clasificación", "Qualifying"),
  racecraft: () => t("Pelea en carrera", "Racecraft"),
  consistency: () => t("Regularidad", "Consistency"),
  wet: () => t("Lluvia", "Wet"),
  technical: () => t("Técnica", "Technical"),
};

export { TYRE_SUPPLIER } from "../tyreIdentity";

/**
 * HUD-PIT HP-2 (docs/manager/HUD-PIT.md §3; RNF-08, enmienda §9.9 aceptada): every word of the driver card, as
 * [es, en] pairs so a test can check both exist. `{name}` slots are filled by cardWord's `vars`. Our own words: none
 * is taken from F1 Manager 24 (§1 regla dura).
 */
export const CARD_WORDS = {
  // state titles (driverCardModel.stateTitleOf, hud.json driverPanel.stateTitle.order)
  "title.running": ["En pista", "On track"],
  "title.attacking": ["Atacando", "Attacking"],
  "title.defending": ["Defendiendo", "Defending"],
  "title.train": ["En tren", "In a train"],
  "title.inLap": ["Vuelta de entrada", "In lap"],
  "title.pit": ["En el pit", "In the pit"],
  "title.pitExit": ["Saliendo del pit", "Leaving the pit"],
  "title.sc": ["Coche de seguridad", "Safety car"],
  "title.vsc": ["Coche de seguridad virtual", "Virtual safety car"],
  // columns
  "col.tyrePace": ["Neumático y ritmo", "Tyre and pace"],
  "col.fuel": ["Combustible", "Fuel"],
  "col.energy": ["Energía", "Energy"],
  "col.boost": ["Boost", "Boost"],
  "col.open": ["Órdenes de {what}", "{what} orders"],
  life: ["vida", "life"],
  pace: ["Ritmo", "Pace"],
  mix: ["Mezcla", "Mixture"],
  mode: ["Modo", "Mode"],
  "boost.level": ["Nivel de boost", "Boost level"],
  "fuel.over": ["de más", "over"],
  "fuel.short": ["de menos", "short"],
  "fuel.even": ["justo", "on target"],
  "fuel.lapKg": ["{kg} kg/v", "{kg} kg/lap"],
  "fuel.load": ["Salir con", "Leave with"],
  "fuel.onboard": ["{kg} kg a bordo", "{kg} kg on board"],
  "fuel.laps": ["{laps} v", "{laps} laps"],
  "energy.lap": ["vuelta: −{deploy} / +{harvest} MJ", "lap: −{deploy} / +{harvest} MJ"],
  "energy.allowance": ["asignación de la vuelta", "lap allowance"],
  "energy.charge": ["carga", "charge"],
  "dir.deploying": ["desplegando", "deploying"],
  "dir.recovering": ["recuperando", "recovering"],
  "dir.neutral": ["estable", "steady"],
  "overtake.armed": ["Adelantamiento disponible", "Overtake ready"],
  "overtake.active": ["Adelantamiento activo", "Overtake on"],
  "overtake.off": ["Adelantamiento no disponible", "Overtake not available"],
  // header chips
  "window.plan": ["plan", "plan"],
  "window.closed": ["Ventana cerrada", "Window closed"],
  "window.open": ["Ventana abierta", "Window open"],
  "window.optimal": ["Ventana óptima", "Window optimal"],
  "window.range": ["V{from}–{to}", "L{from}–{to}"],
  "aero.drs": ["DRS", "DRS"],
  "aero.active": ["Aero", "Aero"],
  "aero.front": ["del.", "front"],
  "aero.rear": ["tras.", "rear"],
  "aero.off": ["no disponible", "not available"],
  "aero.available": ["disponible", "available"],
  "aero.open": ["abierto", "open"],
  camera: ["Seguir a {name}", "Follow {name}"],
  // the fight row
  "gap.ahead": ["Delante", "Ahead"],
  "gap.behind": ["Detrás", "Behind"],
  "gap.none": ["libre", "clear"],
  "trend.closing": ["acercándose", "closing"],
  "trend.opening": ["alejándose", "pulling away"],
  "trend.steady": ["estable", "steady"],
  "trend.closingBehind": ["se acerca", "closing in"],
  "trend.openingBehind": ["se aleja", "dropping back"],
  // effects (driverCardModel effects; two bars with words, never arrows)
  "effect.time.more": ["más lento", "slower"],
  "effect.time.less": ["más rápido", "faster"],
  "effect.wear.more": ["más desgaste", "more wear"],
  "effect.wear.less": ["menos desgaste", "less wear"],
  "effect.fuel.more": ["más consumo", "more fuel"],
  "effect.fuel.less": ["menos consumo", "less fuel"],
  "effect.mj.more": ["recarga", "charges"],
  "effect.mj.less": ["gasta batería", "drains"],
  "effect.same": ["igual", "same"],
  "effect.label": ["{what}: {word}, {n} de {of}", "{what}: {word}, {n} of {of}"],
  "effect.kind.time": ["Tiempo", "Time"],
  "effect.kind.wear": ["Desgaste", "Wear"],
  "effect.kind.fuel": ["Consumo", "Fuel use"],
  "effect.kind.mj": ["Batería", "Battery"],
  // orders and popovers
  more: ["Más órdenes", "More orders"],
  "more.title": ["Más órdenes de {name}", "More orders for {name}"],
  close: ["Cerrar", "Close"],
  now: ["vigente", "current"],
  // RF-CMD-01: the automatic engineer of the player's cars (race.js setAuto).
  "auto.option": ["Auto (ingeniero)", "Auto (engineer)"],
  "auto.tag": ["auto", "auto"],
  "auto.title": ["Lo decide el ingeniero cada vuelta hasta que des una orden", "The engineer decides it every lap until you give an order"],
  "pit.title": ["Parada", "Pit stop"],
  "pit.open": ["Plan de paradas de {name}", "{name} stop plan"],
  "pit.planned": ["Parada prevista V{lap}", "Planned stop L{lap}"],
  "pit.noPlan": ["Sin más paradas previstas", "No more planned stops"],
  "pit.called": ["Parada pedida", "Stop called"],
  "pit.delay": ["Retrasar 1 v", "Delay 1 lap"],
  "pit.drop": ["Quitar", "Drop"],
  "pit.boxThis": ["Box esta vuelta", "Box this lap"],
  "pit.boxNext": ["Box la próxima", "Box next lap"],
  "pit.cancel": ["Cancelar", "Cancel"],
  "pit.cancelLabel": ["Cancelar la parada pedida", "Cancel the stop called"],
  "pit.fuelOnly": ["Combustible", "Fuel"],
  "pit.boxFor": ["Parar y montar {tyre}", "Box for {tyre}"],
  "pit.compounds": ["Compuestos en seco", "Dry compounds"],
  // the stop's clock inside the card
  "clock.lane": ["En el pit", "In the pit lane"],
  "clock.stationary": ["Parado", "Stationary"],
  "clock.leaving": ["Saliendo", "Leaving"],
  "clock.done": ["Total", "Total"],
  "clock.laneTime": ["Tiempo en el pit lane", "Time in the pit lane"],
  "clock.stopTime": ["Tiempo parado", "Stationary time"],
  "clock.estimate": ["estimado {sec}", "estimate {sec}"],
  "clock.stage": ["Etapa: {stage}", "Stage: {stage}"],
  // the hover charts
  "chart.tyre": ["Vida del neumático por tandas, con las paradas", "Tyre life by stint, with the stops"],
  "chart.fuel": ["Combustible hasta la bandera", "Fuel to the flag"],
  "chart.energy": ["Carga de la batería en la vuelta", "Battery charge this lap"],
  // radio (RF-CMD-03)
  "radio.engineer": ["Ingeniero", "Engineer"],
  "radio.order.pace": ["Ritmo: {value}", "Pace: {value}"],
  "radio.order.mix": ["Mezcla: {value}", "Mixture: {value}"],
  "radio.order.energy": ["Batería: {value}", "Battery: {value}"],
  "radio.order.boost": ["Boost: {value}", "Boost: {value}"],
  "radio.order.pit": ["Box, box: {value}", "Box, box: {value}"],
  "radio.order.cancel": ["Cancelamos la parada", "Stop cancelled"],
  "radio.order.tactic": ["{value}", "{value}"],
  "radio.reply": ["Recibido", "Copy"],
  "radio.call.window": ["Se abre la ventana del plan", "The plan's window is open"],
  "radio.call.battery": ["Batería vacía, recargamos", "Battery empty, harvesting"],
  "radio.call.tyreHot": ["Neumáticos calientes, cuídalos", "Tyres hot, look after them"],
  "radio.call.tyreCold": ["Neumáticos fríos, mételes temperatura", "Tyres cold, get heat in them"],
};

/** HUD-PIT HP-2: a driver-card word in the reader's language, with its `{slots}` filled. */
export const cardWord = (key, vars = {}) => {
  const pair = CARD_WORDS[key];
  const text = pair ? t(pair[0], pair[1]) : key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match));
};

/** RF-CMD-01 (engine/turboBoost.js): the race boost levels of the turbo cars, 1977-1988. */
export const BOOST = {
  low: () => t("Bajo", "Low"),
  race: () => t("Carrera", "Race"),
  high: () => t("Alto", "High"),
  qualifying: () => t("Clasificación", "Qualifying"),
};
