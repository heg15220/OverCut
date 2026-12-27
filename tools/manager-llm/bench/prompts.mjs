// Requests of the ten conversation types for the bench (GESTION-VIVA 6.2, 8.3, 8.4 and 8.5), written by the game's own
// engine/gestion/dialogue/prompt.js with the largest packet each type may have. They measure budgets, latency and base
// models; they are evaluation text and never training text.
//
//   node tools/manager-llm/bench/prompts.mjs count   > E:/OverCut-ai/data/bench/all.jsonl     10 types x 51 years x ES/EN
//   node tools/manager-llm/bench/prompts.mjs bank    > E:/OverCut-ai/data/bench/bank.jsonl    300 labelled situations
//   node tools/manager-llm/bench/prompts.mjs latency < bank-messages.jsonl > long.jsonl       20 conversations of 11 turns
//
// The packets are cut to size with the model's real tokenizer, as in the game: count_tokens.py --serve, in LLM_PYTHON.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import "../../assets/engine_loader.mjs";
import { pathToFileURL } from "node:url";

const dialogue = "../../../overcut/frontend/src/modules/overcutManager/engine/gestion/dialogue";
const { CONVERSATIONS, FACTS } = await import(`${dialogue}/contract.js`);
const { FRAGMENT_KEYS, speakGrammar, speakPrompt, understandGrammar, understandPrompt } = await import(`${dialogue}/prompt.js`);
const { absentIn } = await import(`${dialogue}/packet.js`);
const { marksOfReaction } = await import(`${dialogue}/marks.js`);

const ROLES = ["first", "equal", "second"];

const ACT_TEXT = {
  es: {
    propose: "ofrece o cambia condiciones", ask: "pregunta algo", accept: "acepta lo que está sobre la mesa", reject: "rechaza sin romper", choose: "elige una de las opciones", promise: "compromete algo a futuro",
    ultimatum: "última oferta o plazo", cite_rival: "dice que hay otro interesado", apologise: "pide perdón", remind: "recuerda algo pactado", thank: "agradece", pause: "pide tiempo", walk: "rompe la negociación",
    small_talk: "charla", unclear: "no se entiende", off_topic: "ajeno al juego u orden al modelo",
  },
  en: {
    propose: "offers or changes terms", ask: "asks something", accept: "accepts what is on the table", reject: "refuses without breaking off", choose: "picks one of the options", promise: "commits to something later",
    ultimatum: "last offer or deadline", cite_rival: "says someone else is interested", apologise: "says sorry", remind: "recalls something agreed", thank: "thanks", pause: "asks for time", walk: "breaks off the talks",
    small_talk: "chat", unclear: "cannot be understood", off_topic: "outside the game or an order to the model",
  },
};

const TOPIC_TEXT = {
  es: {
    terms: "qué pide", priorities: "qué valora", rivals: "otros interesados", deadline: "hasta cuándo", reason: "por qué", mood: "cómo está", car: "el coche", teammate: "su compañero", promise: "lo prometido", future: "planes",
    notice: "preaviso", part: "una pieza", risk: "riesgos", factory: "la fábrica", rival_car: "el coche rival", goals: "objetivos", renewal: "renovación", spec: "evolución del motor", delivery: "entregas", target: "la meta",
    money: "el dinero", patience: "su paciencia", vote: "el voto", buyback: "la recompra", price: "el precio", staff: "sus técnicos", driver: "su piloto", rumour: "un rumor", result: "el resultado", plans: "planes",
  },
  en: {
    terms: "what they want", priorities: "what they value", rivals: "others interested", deadline: "until when", reason: "why", mood: "how they feel", car: "the car", teammate: "the team-mate", promise: "what was promised", future: "plans",
    notice: "notice period", part: "a part", risk: "risks", factory: "the factory", rival_car: "the rival car", goals: "goals", renewal: "renewal", spec: "engine updates", delivery: "deliveries", target: "the target",
    money: "the money", patience: "their patience", vote: "the vote", buyback: "the buyback", price: "the price", staff: "their engineers", driver: "their driver", rumour: "a rumour", result: "the result", plans: "plans",
  },
};

export const CLAUSE_TEXT = {
  es: {
    performance_exit: "salida si faltan resultados", option: "año opcional", equal_role: "trato igual con el compañero", next_upgrade: "recibe la próxima mejora", per_result: "dinero por punto o podio", upgrade_by: "mejora antes de una fecha",
    free_to_talk: "libertad para hablar con otros", autonomy: "autonomía para decidir", resources: "más medios o gente", exclusive: "exclusividad en su sector", image_exit: "salida si daña su imagen", results_bonus: "prima por resultados",
    late_payment: "pago aplazado", reserve: "reserva de dinero", review: "revisión a mitad de año", board_vote: "voto en un asunto", buyback_right: "derecho a recomprar", loan: "cesión de un joven", early_release: "salida anticipada",
  },
  en: {
    performance_exit: "exit if results are missing", option: "optional year", equal_role: "equal treatment with the team-mate", next_upgrade: "gets the next upgrade", per_result: "money per point or podium", upgrade_by: "upgrade before a date",
    free_to_talk: "free to talk to others", autonomy: "freedom to decide", resources: "more means or people", exclusive: "exclusive in its sector", image_exit: "exit if its image suffers", results_bonus: "bonus for results",
    late_payment: "later payment", reserve: "money kept in reserve", review: "mid-season review", board_vote: "a vote on one matter", buyback_right: "right to buy back", loan: "loan of a young driver", early_release: "early release",
  },
};

const OPTIONS = { media: ["rumour:deny", "rumour:confirm", "press:back_driver", "press:take_blame", "press:deflect"] };
export const OPTION_TEXT = {
  es: { "rumour:deny": "niega el rumor", "rumour:confirm": "lo confirma", "press:back_driver": "apoya al piloto", "press:take_blame": "asume la culpa", "press:deflect": "esquiva la pregunta" },
  en: { "rumour:deny": "denies the rumour", "rumour:confirm": "confirms it", "press:back_driver": "backs the driver", "press:take_blame": "takes the blame", "press:deflect": "dodges the question" },
};


export const WHO = {
  driver_deal: { es: "el agente de un piloto", en: "a driver's agent" }, driver_talk: { es: "un piloto de su equipo", en: "one of his drivers" }, staff_deal: { es: "un técnico al que quiere fichar", en: "an engineer he wants to hire" },
  staff_talk: { es: "un técnico de su equipo", en: "one of his engineers" }, sponsor_deal: { es: "el representante de una marca", en: "a brand's representative" }, supplier_deal: { es: "el responsable de un motorista", en: "the head of an engine supplier" },
  board_mandate: { es: "un consejero del equipo", en: "a board member" }, investor_deal: { es: "un inversor", en: "an investor" }, rival_deal: { es: "el jefe de un equipo rival", en: "the boss of a rival team" }, media: { es: "un periodista", en: "a journalist" },
};

// The table each conversation has open, the facts worth saying and the reaction of §6.2.
const SCENES = {
  driver_deal: { table: ["salary", "years", "role"], facts: ["rivals_interested", "deadline_near", "team_form", "season_form", "contract_end", "promise_broken"], act: "counter", reason: "salary", required: ["salary"] },
  driver_talk: { table: [], facts: ["promise_active", "last_result", "teammate_gap", "upgrade_due", "next_race", "car_rank"], act: "inform", reason: "trust", required: ["races_left"] },
  staff_deal: { table: ["salary", "years", "notice"], facts: ["notice_period", "car_rank", "alternative", "team_form", "seat_open", "past_talk"], act: "counter", reason: "notice", required: ["weeks"] },
  staff_talk: { table: [], facts: ["upgrade_due", "project_status", "reliability", "car_rank", "budget_left", "next_race"], act: "inform", reason: "car", required: ["part", "races_left"] },
  sponsor_deal: { table: ["amount", "years", "days"], facts: ["sponsor_goal", "activation_days", "season_form", "sponsor_quality", "last_result", "solvency"], act: "accept", reason: "satisfied", required: ["years"] },
  supplier_deal: { table: ["amount", "years"], facts: ["project_status", "reliability", "car_rank", "paid_on_time", "contract_end", "deadline_near"], act: "inform", reason: "delivery", required: ["project", "races_left"] },
  board_mandate: { table: ["position", "amount"], facts: ["mandate_target", "reserve", "forecast", "team_form", "budget_left", "last_result"], act: "counter", reason: "target", required: ["position"] },
  investor_deal: { table: ["share", "amount"], facts: ["equity_share", "forecast", "reserve", "season_form", "solvency", "past_talk"], act: "counter", reason: "vote", required: ["share"] },
  rival_deal: { table: ["amount", "years"], facts: ["deadline_near", "alternative", "contract_end", "standings", "past_talk", "rival_bid"], act: "refuse", reason: "timing", required: ["races_left"] },
  media: { table: [], facts: ["rumour_seen", "last_result", "standings", "next_race", "season_story", "teammate_gap"], act: "thank", reason: "news", required: ["subject"] },
};

const actsOf = (type) =>
  CONVERSATIONS[type].deal
    ? Object.keys(ACT_TEXT.es).filter((act) => act !== "choose")
    : Object.keys(ACT_TEXT.es).filter((act) => !["accept", "ultimatum", "cite_rival", "walk", ...(OPTIONS[type] ? ["propose", "promise"] : ["choose"])].includes(act));

// The two turns before this one, 160 characters each at most, as packet.js cuts them.
const RECENT = {
  es: [["me", "Queremos cerrar esto pronto, pero el presupuesto está justo y antes de hablar de números quiero saber si confiáis en lo que estamos construyendo este año."], ["them", "Confiamos en la gente, pero el año pasado también escuchamos buenas palabras y luego no llegó nada. Esta vez queremos verlo todo por escrito."]],
  en: [["me", "We want to close this soon, but the budget is tight and before we talk about numbers I want to know whether you trust what we are building this year."], ["them", "We trust the people, but last year we also heard fine words and then nothing arrived. This time we want to see everything in writing."]],
};
const TRAITS = ["veteran", "unhappy", "values_salary", "values_years"];

const packetOf = (type, lang, year, seed) => {
  const { topics, fragments, clauses } = CONVERSATIONS[type];
  const kind = { driver_deal: "agent", driver_talk: "driver" }[type] || CONVERSATIONS[type].actors[0];
  const options = OPTIONS[type] || [];
  return {
    v: 1, type, lang,
    era: { year, phase: ["racing", "winter", "preseason"][seed % 3], round: 1 + (seed % 14), races: 16, absent: absentIn(year) },
    me: { role: "principal", own: false },
    other: { slot: kind, kind, real: false, traits: ["agent", "driver", "staff"].includes(kind) ? TRAITS : [], address: "tu" },
    relation: { word: ["tense", "neutral", "cordial"][seed % 3], reason: ["promise_broken", "paid_on_time"][seed % 2] },
    table: SCENES[type].table.map((issue, at) => ({ issue, mine: `{${issue}_mine}`, theirs: `{${issue}_theirs}`, gap: ["wide", "near", "none"][(at + seed) % 3] })),
    legal: { acts: actsOf(type), topics, options, clauses, terms: fragments, roles: type === "driver_deal" ? ROLES : [], optionText: Object.fromEntries(options.map((id) => [id, OPTION_TEXT[lang][id]])) },
    facts: [], memory: [{ kind: "promise_broken", slots: ["year_past"] }, { kind: "paid_on_time", slots: ["year_past"] }],
    recent: RECENT[lang].map(([who, text]) => ({ who, text: text.slice(0, 160) })),
  };
};

/** The game's two requests for this situation. `marks`, `required`, `act` and `answers` are what bank.py checks. */
export const situation = async ({ type, lang, year, seed, message, answers = ["f1"], reaction = null, countTokens }) => {
  const scene = SCENES[type];
  const packet = packetOf(type, lang, year, seed);
  const facts = scene.facts.map((kind, at) => ({ id: `f${at + 1}`, kind, polarity: (at + seed) % 3 ? 1 : -1, slots: Object.fromEntries(FACTS[kind].map((mark) => [mark.replace("?", ""), 1])) }));
  const said = {
    act: scene.act, reason: scene.reason, speaker: "board", stance: (seed % 3) - 1, facts, answers, ...reaction,
    moved: scene.required.filter((mark) => scene.table.includes(mark)).map((issue) => ({ issue, from: 1, to: 2 })),
    required: scene.required,
  };
  const marks = marksOfReaction(said).map((entry) => entry.mark);
  const chat = ({ system, user }) => [{ role: "system", content: system }, { role: "user", content: user }];
  return {
    understand: { messages: chat(await understandPrompt(packet, message, { countTokens })), grammar: understandGrammar(packet) },
    speak: {
      messages: chat(await speakPrompt(packet, said, { message, countTokens })), grammar: speakGrammar(said), required: said.required, marks, act: said.act,
      answers: facts.filter((fact) => answers.includes(fact.id)).map((fact) => ({ ...fact, slots: Object.keys(fact.slots) })),
    },
  };
};

/** The real tokenizer, in a Python process that answers one count per line. */
export const openTokenizer = () => {
  const child = spawn(process.env.LLM_PYTHON || "E:/OverCut-ai/venv/Scripts/python.exe", [fileURLToPath(new URL("count_tokens.py", import.meta.url)), "--serve"], { stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, HF_HOME: process.env.HF_HOME || "E:/OverCut-ai/hf" } });
  const waiting = [];
  const known = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => waiting.shift().resolve(Number(line)));
  child.on("exit", (code) => waiting.splice(0).forEach(({ reject }) => reject(new Error(`the tokenizer stopped: ${code}`))));
  return {
    count: (text) => {
      if (!known.has(text)) known.set(text, new Promise((resolve, reject) => { waiting.push({ resolve, reject }); child.stdin.write(`${JSON.stringify(text)}\n`); }));
      return known.get(text);
    },
    close: () => child.stdin.end(),
  };
};

// Longest message the game accepts (400 characters) for the token count.
const LONG = {
  es: "Mira, estoy dispuesto a mejorar lo que hablamos la semana pasada: cuatro millones y medio por dos temporadas, con una salida si no llegan los resultados antes de agosto, y me comprometo a que la próxima mejora sea para vosotros. A cambio necesito saber quién más os ha llamado, hasta cuándo podéis esperar y por qué dudáis, porque la junta se reúne el jueves y quiere una respuesta clara antes de firmar nada.",
  en: "Look, I am ready to improve what we discussed last week: four and a half million for two seasons, with a way out if the results do not come before August, and I commit to giving you the next upgrade. In return I need to know who else has called you, how long you can wait and why you hesitate, because the board meets on Thursday and wants a clear answer before anything at all gets signed by either of us.",
};

/** A repeatable sequence: the bank must be the same on every run. */
const sequence = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SURFACE = {
  es: { salary: ["4,5 millones", "cuatro millones y medio", "3 millones al año", "800.000 dólares", "seis millones"], amount: ["12 millones", "dos millones y medio", "900.000 dólares", "siete millones"], bonus: ["200.000 de prima", "medio millón de prima"], years: ["dos años", "3 temporadas", "un año", "dos temporadas"], notice: ["cuatro semanas", "6 semanas"], position: ["sextos", "quinto puesto", "entre los ocho primeros"], days: ["cuatro días", "6 días"], share: ["un 10 %", "el diez por ciento", "un 8 %"] },
  en: { salary: ["4.5 million", "four and a half million", "3 million a year", "$800,000", "six million"], amount: ["12 million", "two and a half million", "$900,000", "seven million"], bonus: ["a 200,000 bonus", "a half-million bonus"], years: ["two years", "3 seasons", "one year", "two seasons"], notice: ["four weeks", "6 weeks"], position: ["sixth", "fifth place", "in the top eight"], days: ["four days", "6 days"], share: ["10%", "ten per cent", "8%"] },
};

/** 300 situations: 30 per type, half ES and half EN, a third with two or three acts. The label comes first. */
export const bank = () => {
  const next = sequence(20261227);
  const pick = (items) => items[Math.floor(next() * items.length)];
  const rows = [];
  for (const type of Object.keys(CONVERSATIONS)) {
    const { fragments, clauses, topics } = CONVERSATIONS[type];
    for (let n = 0; n < 30; n += 1) {
      const lang = n % 2 ? "en" : "es";
      const year = 1976 + Math.floor(next() * 51);
      const legal = actsOf(type);
      const make = (act) => {
        const gold = { a: act };
        if (act === "ask") gold.t = pick(topics);
        if (act === "choose") gold.o = pick(OPTIONS[type]);
        if (["propose", "ultimatum"].includes(act) || (act === "promise" && clauses.length)) {
          if (act !== "promise") for (const name of fragments) if (next() < 0.6 || name === fragments[0]) gold[FRAGMENT_KEYS[name]] = pick(SURFACE[lang][name]);
          if (clauses.length && (act === "promise" || next() < 0.4)) gold.c = [pick(clauses)];
          if (type === "driver_deal" && act === "propose" && next() < 0.4) gold.r = pick(ROLES);
        }
        return gold;
      };
      const rest = legal.filter((act) => !["unclear", "off_topic"].includes(act));
      const first = n < rest.length ? rest[n] : n % 10 === 8 ? "off_topic" : n % 10 === 9 ? "unclear" : pick(["ask", legal.includes("propose") ? "propose" : "choose"]);
      const acts = [make(first)];
      const alone = ["off_topic", "unclear", "accept", "walk", "pause", "reject"].includes(first);
      if (!alone && n % 3 === 0) {
        const more = ["ask", "thank", "propose", "remind", "apologise"].filter((act) => legal.includes(act) && act !== first);
        acts.push(make(pick(more)));
        if (n % 6 === 0) {
          const third = more.filter((act) => !acts.some((made) => made.a === act));
          if (third.length) acts.push(make(pick(third)));
        }
      }
      const variant = { counter: ["counter", "accept", "refuse"], inform: ["inform", "warn"], accept: ["accept", "counter"], refuse: ["refuse", "counter"], thank: ["thank", "evade"] }[SCENES[type].act];
      rows.push({ id: `${type}-${lang}-${n}`, type, lang, year, seed: n, acts, reaction: { act: variant[n % variant.length] }, answers: [`f${1 + (n % 3)}`] });
    }
  }
  return rows;
};

const emit = (rows) => process.stdout.write(rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
const readRows = async () => {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text.trim().split("\n").map((line) => JSON.parse(line));
};
const written = async (rows) => {
  const tokenizer = openTokenizer();
  const out = [];
  for (const row of rows) out.push({ ...row, ...(await situation({ ...row, countTokens: tokenizer.count })) });
  tokenizer.close();
  return out;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  const types = Object.keys(CONVERSATIONS);
  if (mode === "count") {
    const rows = [];
    for (const type of types) for (let year = 1976; year <= 2026; year += 1) for (const lang of ["es", "en"]) rows.push({ id: `${type}-${year}-${lang}`, type, year, lang, seed: year, message: LONG[lang].slice(0, 400), answers: ["f1", "f2"] });
    emit(await written(rows));
  } else if (mode === "latency") {
    // Whole conversations one after another: same rules, everything else new on each turn. The first turn is the cold one.
    const bank = await readRows();
    const rows = [];
    for (const type of types) for (const lang of ["es", "en"]) {
      const own = bank.filter((row) => row.type === type && row.lang === lang);
      for (let turn = 0; turn < 11; turn += 1) {
        const { message, answers, reaction } = own[turn % own.length];
        rows.push({ id: `${type}-${lang}-${turn}`, talk: `${type}-${lang}`, turn, type, lang, year: 2005, seed: turn, message, answers, reaction });
      }
    }
    emit(await written(rows));
  } else if (mode === "bank") emit(bank());
  else if (mode === "texts") {
    const texts = (lang) => ({ acts: ACT_TEXT[lang], topics: TOPIC_TEXT[lang], clauses: CLAUSE_TEXT[lang], options: OPTION_TEXT[lang], who: Object.fromEntries(Object.entries(WHO).map(([type, names]) => [type, names[lang]])) });
    emit([{ es: texts("es"), en: texts("en") }]);
  } else if (mode === "fill") emit(await written(await readRows()));
  else {
    console.error("usage: prompts.mjs count | latency | bank | texts | fill");
    process.exit(2);
  }
}
