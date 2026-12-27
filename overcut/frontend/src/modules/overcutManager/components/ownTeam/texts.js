/** Texts of Mi equipo, Spanish and English (RNF-08). Ids come from data/own-team.json. */
import { locale, t } from "../locale";

export { locale, t };

export const SECTION = {
  look: { name: () => t("Estilo", "Style"), title: () => t("Elige un punto de partida", "Pick a starting point"), copy: () => t("Todo se puede cambiar después.", "You can change everything later.") },
  identity: { name: () => t("Identidad", "Identity"), title: () => t("Quiénes sois", "Who you are"), copy: () => t("Solo el nombre es obligatorio.", "Only the name is required.") },
  logo: { name: () => t("Logotipo", "Logo"), title: () => t("El escudo del equipo", "The team’s badge"), copy: () => t("Irá en el coche, en el muro y en las tablas.", "It goes on the car, the pit wall and the tables.") },
  car: { name: () => t("Coche", "Car"), title: () => t("La forma del coche", "The shape of the car"), copy: () => t("Cinco piezas con tres diseños. Cambian el aspecto, no el tiempo por vuelta.", "Five parts with three designs each. They change the look, not the lap time.") },
  livery: { name: () => t("Pintura", "Livery"), title: () => t("Colores y pintura", "Colours and livery"), copy: () => t("Elige tres colores. Se aplican al coche, al logotipo y a los monos.", "Choose three colours. They paint the car, the logo and the suits.") },
  kit: { name: () => t("Equipación", "Kit"), title: () => t("Mono y casco", "Suit and helmet"), copy: () => t("Los llevan tus pilotos y los mecánicos en cada parada.", "Worn by your drivers, and by the crew at every stop.") },
  project: { name: () => t("Proyecto", "Project"), title: () => t("Cómo vas a competir", "How you will compete"), copy: () => t("Estas decisiones sí cambian la partida.", "These choices do change your career.") },
  summary: { name: () => t("Resumen", "Summary"), title: () => t("Tu equipo, listo", "Your team, ready"), copy: () => t("Así empieza tu primera temporada.", "This is how your first season starts.") },
};

export const ZONE = {
  nose: () => t("Morro", "Nose"), tub: () => t("Habitáculo", "Cockpit"), sidepods: () => t("Pontones", "Sidepods"), cover: () => t("Tapa motor", "Engine cover"), floor: () => t("Suelo", "Floor"),
  frontWing: () => t("Alerón delantero", "Front wing"), rearWing: () => t("Alerón trasero", "Rear wing"), mirrors: () => t("Retrovisores", "Mirrors"), halo: () => "Halo",
};
export const ROLE = { primary: () => t("Principal", "Main"), secondary: () => t("Secundario", "Second"), accent: () => t("Acento", "Accent"), carbon: () => t("Carbono", "Carbon") };
export const PATTERN = {
  solid: () => t("Liso", "Solid"), split: () => t("Partido", "Split"), stripe: () => t("Franja", "Stripe"), twin: () => t("Doble franja", "Twin stripe"), chevron: () => t("Flechas", "Chevron"), sweep: () => t("Barrido", "Sweep"),
  blocks: () => t("Bloques", "Blocks"), fade: () => t("Degradado", "Fade"), halftone: () => t("Puntos", "Halftone"), facet: () => t("Facetas", "Facets"), ribbon: () => t("Cinta", "Ribbon"), retro: () => t("Clásico", "Classic"),
};
export const FINISH = { gloss: () => t("Brillo", "Gloss"), satin: () => t("Satinado", "Satin"), matte: () => t("Mate", "Matte"), metallic: () => t("Metalizado", "Metallic") };
export const NUMBER = { block: () => t("Recto", "Block"), italic: () => t("Inclinado", "Slanted"), outline: () => t("Contorno", "Outline"), stencil: () => t("Plantilla", "Stencil"), plate: () => t("En placa", "On a plate") };
export const SLOT = {
  sidepod: () => t("Pontones", "Sidepods"), cover: () => t("Tapa motor", "Engine cover"), nose: () => t("Morro", "Nose"), rearWing: () => t("Alerón trasero", "Rear wing"), frontWing: () => t("Alerón delantero", "Front wing"), tub: () => t("Habitáculo", "Cockpit"),
};
export const SUIT = { plain: () => t("Liso", "Plain"), shoulders: () => t("Hombros", "Shoulders"), sash: () => t("Banda", "Sash"), sides: () => t("Costados", "Sides"), halves: () => t("Mitades", "Halves"), hoops: () => t("Aros", "Hoops") };
export const HELMET = { plain: () => t("Liso", "Plain"), stripe: () => t("Franja", "Stripe"), halves: () => t("Mitades", "Halves"), crown: () => t("Corona", "Crown"), visor: () => t("Visera", "Visor band"), rays: () => t("Rayos", "Rays") };

export const WARNING = {
  same: () => t("El color principal y el secundario casi no se distinguen.", "The main and second colours are hard to tell apart."),
  number: () => t("El dorsal se lee mal sobre el morro.", "The race number is hard to read on the nose."),
  logo: () => t("El símbolo se pierde sobre el fondo del escudo.", "The symbol gets lost on the badge."),
  suit: () => t("El detalle del mono casi no se ve.", "The trim on the suit barely shows."),
};

// ------------------------------------------------------------- the project (data/balance/own-team.json)

const pct = (value) => `${Math.round(Math.abs(value) * 100)}${locale === "es" ? " %" : "%"}`;
const DEPARTMENT = {
  technical: () => t("la dirección técnica", "the technical department"), engineering: () => t("la ingeniería de carrera", "race engineering"),
  operations: () => t("el equipo de boxes", "the pit crew"), commercial: () => t("el área comercial", "the commercial department"),
};
/** What a founder's advantage or cost does, in words, with the figures of the balance file. */
export const founderEffectText = (effect) => Object.entries(effect).flatMap(([key, value]) => {
  if (key === "staff") return Object.entries(value).map(([role, points]) => `${points > 0 ? "+" : "−"}${Math.abs(points)} ${t("de nivel en", "skill in")} ${DEPARTMENT[role]()}`);
  if (key === "driverSalary") return t(`Tus dos primeros pilotos cobran un ${pct(1 - value)} menos`, `Your first two drivers earn ${pct(1 - value)} less`);
  if (key === "cash") return value > 0 ? t(`Empiezas con más dinero: un ${pct(value)} de los ingresos del año`, `You start with more cash: ${pct(value)} of a year's income`) : t(`Empiezas con menos dinero: un ${pct(value)} de los ingresos del año`, `You start with less cash: ${pct(value)} of a year's income`);
  if (key === "confidence") return t(`Los inversores confían ${Math.abs(value)} puntos menos en ti`, `Investors trust you ${Math.abs(value)} points less`);
  if (key === "reputation") return t(`${Math.abs(value)} puntos menos de reputación`, `${Math.abs(value)} points less reputation`);
  if (key === "fans") return t(`Un ${pct(value - 1)} más de afición al empezar`, `${pct(value - 1)} more fans at the start`);
  return [];
}).join(" · ");

export const FOUNDER = {
  driver: () => t("Expiloto", "Former driver"), engineer: () => t("Ingeniero", "Engineer"), business: () => t("Empresario", "Business owner"),
  heir: () => t("Heredero", "Heir"), mechanic: () => t("Mecánico", "Mechanic"), promoter: () => t("Promotor", "Promoter"),
};
export const PHILOSOPHY = {
  balanced: { name: () => t("Equilibrado", "Balanced"), copy: () => t("Sin puntos fuertes ni débiles.", "No strong or weak points.") },
  lowDrag: { name: () => t("Velocidad punta", "Top speed"), copy: () => t("Rápido en recta, flojo en curva.", "Fast on the straights, weaker in corners.") },
  downforce: { name: () => t("Carga aerodinámica", "Downforce"), copy: () => t("Rápido en curva, flojo en recta.", "Fast in corners, weaker on the straights.") },
  mechanical: { name: () => t("Agarre mecánico", "Mechanical grip"), copy: () => t("Brilla en curvas lentas y sobre pianos.", "Shines in slow corners and over kerbs.") },
  reliability: { name: () => t("Fiabilidad", "Reliability"), copy: () => t("Acaba más carreras a cambio de algo de ritmo.", "Finishes more races for a little less pace.") },
  tyreCare: { name: () => t("Cuidado del neumático", "Tyre care"), copy: () => t("Tandas más largas a cambio de algo de ritmo.", "Longer stints for a little less pace.") },
};
export const BUDGET = {
  car: { name: () => t("Primer coche", "First car"), copy: () => t("Ritmo desde la primera carrera", "Pace from the first race") },
  factory: { name: () => t("Fábrica", "Factory"), copy: () => t("Piezas antes y con menos averías", "Parts sooner, fewer failures") },
  design: { name: () => t("Diseño", "Design"), copy: () => t("Mejoras durante la temporada", "Upgrades during the season") },
  staff: { name: () => t("Técnicos", "Technical staff"), copy: () => t("Mejores jefes de departamento", "Better heads of department") },
  crew: { name: () => t("Mecánicos", "Pit crew"), copy: () => t("Paradas más rápidas", "Faster stops") },
  cash: { name: () => t("Reserva", "Reserve"), copy: () => t("Dinero en caja para imprevistos", "Cash for the unexpected") },
};

const seasonsText = (n) => (n === 1 ? t("en tu primera temporada", "in your first season") : t(`en ${n} temporadas`, `within ${n} seasons`));
const times = (n) => (n === 1 ? t("una vez", "once") : t(`${n} veces`, `${n} times`));
export const AMBITION = {
  finish: { name: () => t("Acabar carreras", "Finish races"), goal: (a) => t(`Lleva un coche a meta ${times(a.target)}`, `Bring a car home ${times(a.target)}`) },
  points: { name: () => t("Sumar puntos", "Score points"), goal: (a) => t(`Suma ${a.target} puntos`, `Score ${a.target} points`) },
  podium: { name: () => t("Subir al podio", "Reach the podium"), goal: (a) => t(a.target === 1 ? "Consigue un podio" : `Consigue ${a.target} podios`, a.target === 1 ? "Take a podium" : `Take ${a.target} podiums`) },
  win: { name: () => t("Ganar una carrera", "Win a race"), goal: (a) => t(a.target === 1 ? "Gana un Gran Premio" : `Gana ${a.target} Grandes Premios`, a.target === 1 ? "Win a Grand Prix" : `Win ${a.target} Grands Prix`) },
  title: { name: () => t("Ser campeones", "Win a title"), goal: () => t("Gana un Mundial, de pilotos o de constructores", "Win a championship, drivers’ or constructors’") },
  home: { name: () => t("Héroes en casa", "Heroes at home"), goal: (a) => t(`Puntúa en tu Gran Premio de casa ${times(a.target)}`, `Score at your home Grand Prix ${times(a.target)}`) },
  profit: { name: () => t("Cuentas sanas", "Healthy books"), goal: (a) => t(`Cierra ${a.target} temporadas con beneficio`, `Close ${a.target} seasons in profit`) },
  youngster: { name: () => t("Apostar por jóvenes", "Back young talent"), goal: (a) => t(`Suma ${a.target} puntos con pilotos de ${a.maxAge} años o menos`, `Score ${a.target} points with drivers aged ${a.maxAge} or under`) },
  topfive: { name: () => t("Entre los cinco mejores", "Among the top five"), goal: (a) => t(`Acaba el Mundial entre los ${a.position} primeros`, `Finish the championship in the top ${a.position}`) },
};
export const ambitionDeadline = (a) => seasonsText(a.seasons);

export const ISSUE = {
  "name-short": { section: "identity", text: () => t("Escribe el nombre del equipo: al menos tres letras.", "Give the team a name of at least three letters.") },
  "name-taken": { section: "identity", text: () => t("Ya hay un equipo con ese nombre en la parrilla.", "A team on this grid already has that name.") },
  "short-taken": { section: "identity", text: () => t("Otro equipo usa las mismas siglas en la torre de tiempos.", "Another team shows the same letters on the timing tower.") },
  "engine-era": { section: "project", text: () => t("Ese motor no se vendía este año.", "That engine was not on sale this year.") },
  "founded-future": { section: "identity", text: () => t("El año de fundación es posterior a la temporada.", "The founding year is later than the season.") },
  "budget-over": { section: "project", text: () => t("Has repartido más puntos de los que tienes.", "You have spent more points than you have.") },
  "budget-left": { section: "project", text: () => t("Te quedan puntos de presupuesto por repartir.", "You still have budget points to spend.") },
  "drivers-missing": { section: "drivers", text: () => t("Te faltan pilotos.", "You still need drivers.") },
  "drivers-age": { section: "drivers", text: () => t("Uno de los pilotos es demasiado joven.", "One of the drivers is too young.") },
};

export const REBRAND = {
  name: () => t("Nombre del equipo", "Team name"), nationality: () => t("Nacionalidad", "Nationality"), colors: () => t("Colores", "Colours"), logo: () => t("Logotipo", "Logo"),
  parts: () => t("Forma del coche", "Shape of the car"), livery: () => t("Pintura y patrocinadores", "Livery and sponsors"), kit: () => t("Mono y casco", "Suit and helmet"), details: () => t("Ciudad, lema y fundación", "City, motto and founding year"),
};

export const PART = { nose: () => t("Morro", "Nose"), frontWing: () => t("Alerón delantero", "Front wing"), sidepods: () => t("Pontones", "Sidepods"), cover: () => t("Tapa motor", "Engine cover"), rearWing: () => t("Alerón trasero", "Rear wing") };

export const MILESTONE = {
  start: () => t("Primera carrera", "First race"), finish: () => t("Primera meta", "First finish"), points: () => t("Primeros puntos", "First points"), podium: () => t("Primer podio", "First podium"),
  pole: () => t("Primera pole", "First pole"), win: () => t("Primera victoria", "First win"), title: () => t("Primer título", "First title"),
};
export const TROPHY = { constructors: () => t("Mundial de Constructores", "Constructors’ Championship"), drivers: () => t("Mundial de Pilotos", "Drivers’ Championship") };
export const STAFF_ROLE = { technical: () => t("Dirección técnica", "Technical"), engineering: () => t("Ingeniería", "Engineering"), operations: () => t("Boxes", "Pit crew"), commercial: () => t("Comercial", "Commercial") };
export const REBRAND_ERROR = {
  season: () => t("Con la temporada en marcha solo puedes cambiar la pintura, los patrocinadores y los datos del equipo. El resto, en invierno.", "During the season you can only change the livery, the sponsors and the team details. The rest waits for winter."),
  limit: () => t("Ya has cambiado la pintura todas las veces permitidas esta temporada.", "You have already used every livery change allowed this season."),
  money: () => t("No hay dinero en caja para este cambio.", "There is not enough cash for this change."),
  invalid: () => t("Revisa el nombre y las siglas: el nombre necesita tres letras y las siglas, dos.", "Check the name and letters: the name needs three letters and the code two."),
  "name-taken": () => t("Ya hay un equipo con ese nombre.", "Another team already has that name."),
  "short-taken": () => t("Otro equipo usa esas siglas.", "Another team uses those letters."),
  ended: () => t("La partida ha terminado.", "The career is over."),
  "not-own": () => t("Este equipo no es tuyo.", "This team is not yours."),
  none: () => t("Todavía no has cambiado nada.", "You have not changed anything yet."),
};
/** Followers come in thousands. */
export const fansText = (thousands) => (thousands >= 1000 ? `${(thousands / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} M` : `${Math.round(thousands).toLocaleString(locale)} ${t("mil", "k")}`);
/** Names of the designs of each part: what the eye sees, by part. */
const PARTS = {
  nose: { a: () => t("Redondeado", "Rounded"), b: () => t("Ancho", "Broad"), c: () => t("Afilado", "Slim") },
  frontWing: { a: () => t("Equilibrado", "Even"), b: () => t("Alto por fuera", "High tips"), c: () => t("Bajo por fuera", "Low tips") },
  sidepods: { a: () => t("En rampa", "Ramped"), b: () => t("Recogidos abajo", "Undercut"), c: () => t("Largos", "Long") },
  cover: { a: () => t("Estrecha", "Narrow"), b: () => t("Con aleta", "With a fin"), c: () => t("Ancha", "Broad") },
  rearWing: { a: () => t("Recto", "Straight"), b: () => t("Cóncavo", "Scooped"), c: () => t("Fino", "Slender") },
};
export const partName = (part, variant) => PARTS[part][variant]();
