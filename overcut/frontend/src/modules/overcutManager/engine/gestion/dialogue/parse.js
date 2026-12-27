/**
 * Figures and names in what a player writes, in Spanish and English (GESTION-VIVA §8.3; RF-INB-04). The model only copies a
 * piece of the message; what that piece is worth is worked out here, and whatever nobody picked up is shown to the player.
 */

/** Lower case and without accents, one character for one, so a position in one text is the same in the other. */
export const fold = (text) => Array.from(String(text), (char) => {
  const plain = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return plain.length === char.length ? plain : char;
}).join("");

const words = (list, start = 1, step = 1) => Object.fromEntries(list.split(" ").map((word, index) => [word, start + index * step]));
const NUMBERS = {
  ...words("dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve", 2),
  ...words("treinta cuarenta cincuenta sesenta setenta ochenta noventa cien doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos", 30, 10),
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
  uno: 1, un: 1, una: 1, one: 1,
  ...words("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty", 2),
  ...words("thirty forty fifty sixty seventy eighty ninety", 30, 10),
};
const ORDINALS = {
  ...words("primero segundo tercero cuarto quinto sexto septimo octavo noveno decimo undecimo duodecimo"), ...words("primeros segundos terceros cuartos quintos sextos septimos octavos novenos decimos"),
  ...words("first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth"),
};
const SCALES = { mil: 1e3, miles: 1e3, k: 1e3, thousand: 1e3, grand: 1e3, millon: 1e6, millones: 1e6, kilo: 1e6, kilos: 1e6, m: 1e6, million: 1e6, millions: 1e6, mill: 1e6 };
const HALF = new Set(["medio", "media", "half"]);
const QUARTER = new Set(["cuarto", "cuartos", "quarter", "quarters"]);
const DECIMAL = new Set(["coma", "punto", "point"]);
const JOIN = new Set(["y", "and", "-"]);
const UNITS = {
  ano: "years", anos: "years", temporada: "years", temporadas: "years", year: "years", years: "years", season: "years", seasons: "years",
  semana: "notice", semanas: "notice", week: "notice", weeks: "notice", dia: "days", dias: "days", jornada: "days", jornadas: "days", day: "days", days: "days",
  carrera: "races", carreras: "races", race: "races", races: "races",
};
const CURRENCY = { $: "USD", usd: "USD", dolar: "USD", dolares: "USD", dollar: "USD", dollars: "USD", "€": "EUR", eur: "EUR", euro: "EUR", euros: "EUR", "£": "GBP", gbp: "GBP", libra: "GBP", libras: "GBP", pound: "GBP", pounds: "GBP" };

const tokensOf = (text) => [...fold(text).matchAll(/\d+(?:[.,'’]\d+)*|[\p{L}]+|[$€£%ºª-]/gu)].map((match) => ({ word: match[0], start: match.index, end: match.index + match[0].length }));

/** "4,5", "4.5", "4'5", "4.500.000", "1,200,000" and "800.000", whoever writes them. */
const literal = (word, scaled) => {
  const groups = word.split(/[.,'’]/);
  if (groups.length === 1) return Number(word);
  const thousands = groups.slice(1).every((group) => group.length === 3) && groups[0].length <= 3;
  if (thousands && (groups.length > 2 || !scaled)) return Number(groups.join(""));
  const decimals = groups.pop();
  return Number(`${groups.join("")}.${decimals}`);
};

const fits = (current, value) => current === null || (value < 100 && current >= 100 && current % 100 === 0) || (value < 10 && current >= 20 && current % 10 === 0);

/** "Tres cuartos de millón", "three quarters of a million": { value, next }, with `next` on the scale; or null. */
const quartersAt = (tokens, at) => {
  const count = tokens[at].word === "a" ? 1 : NUMBERS[tokens[at].word];
  if (!count || count > 3 || !QUARTER.has(tokens[at + 1]?.word)) return null;
  let next = at + 2;
  while (["de", "of", "a", "un"].includes(tokens[next]?.word)) next += 1;
  return SCALES[tokens[next]?.word] ? { value: count / 4, next } : null;
};

/** The figures after "coma" or "point", from token `at`: { value, next } or null. "Dos coma veinticinco", "two point two five". */
const decimalsAt = (tokens, at) => {
  let digits = "";
  let next = at;
  for (; tokens[next]; next += 1) {
    const { word } = tokens[next];
    const value = /^\d+$/.test(word) ? word : NUMBERS[word] < 100 ? String(NUMBERS[word]) : null;
    if (value === null || (digits && value.length > 1)) break;
    digits += value;
  }
  return digits ? { value: Number(`0.${digits}`), next } : null;
};

/** One quantity from token `at`, or null: { value, next, scale }. */
const quantityAt = (tokens, at) => {
  let sum = 0;
  let current = null;
  let scale = 0;
  let index = at;
  let seen = false;
  const word = (offset = 0) => tokens[index + offset]?.word;
  while (index < tokens.length) {
    const now = word();
    const quarters = current === null && sum === 0 ? quartersAt(tokens, index) : null;
    const decimals = current !== null && DECIMAL.has(now) ? decimalsAt(tokens, index + 1) : null;
    if (quarters) {
      current = quarters.value;
      index = quarters.next - 1;
      seen = true;
    } else if (decimals) {
      current += decimals.value;
      index = decimals.next - 1;
    } else if (/^\d/.test(now)) {
      if (current !== null) break;
      current = literal(now, SCALES[word(1)] === 1e6);
      seen = true;
    } else if (HALF.has(now)) {
      const article = word(1) === "a" || word(1) === "-" ? 2 : 1;
      if (current !== null || !SCALES[word(article)]) break;
      current = 0.5;
      index += article - 1;
      seen = true;
    } else if (NUMBERS[now]) {
      if (!fits(current, NUMBERS[now])) break;
      current = (current || 0) + NUMBERS[now];
      seen = true;
    } else if (now === "hundred" || (now === "a" && (word(1) === "hundred" || SCALES[word(1)]) && current === null)) {
      current = now === "a" ? 1 : (current ?? 1) * 100;
      seen = true;
    } else if (SCALES[now]) {
      if (current === null && !(now === "mil" && !seen) && sum === 0) break;
      sum = SCALES[now] > scale && sum > 0 ? (sum + (current || 0)) * SCALES[now] : sum + (current ?? 1) * SCALES[now];
      current = null;
      scale = SCALES[now];
      seen = true;
    } else if (JOIN.has(now) && seen) {
      const article = word(1) === "a" ? 2 : 1;
      if (HALF.has(word(article)) || QUARTER.has(word(article))) {
        const part = HALF.has(word(article)) ? 0.5 : 0.25;
        if (current !== null) current += part;
        else sum += part * (scale || 1);
        index += article;
      } else if (current === null || current < 20 || !NUMBERS[word(1)] || !fits(current, NUMBERS[word(1)])) {
        // "two hundred and fifty" goes on; "cuatro millones y dos años" does not.
        if (!(now === "and" && current !== null && current % 100 === 0 && NUMBERS[word(1)])) break;
      }
    } else break;
    index += 1;
  }
  return seen ? { value: sum + (current || 0), next: index, scale } : null;
};

const RATE = new Set(["al", "por", "a", "per", "each", "cada", "the"]);
const TOP = new Set(["primeros", "primeras", "top"]);
const PLACE = new Set(["puesto", "posicion", "lugar", "plaza", "place", "position"]);

/** Every quantity of a text: [{ kind, value, start, end, currency?, total? }]. `kind` is `number` when nothing says what it is. */
export const quantities = (text) => {
  const tokens = tokensOf(text);
  const out = [];
  for (let at = 0; at < tokens.length;) {
    const ordinal = ORDINALS[tokens[at].word];
    if (ordinal && (PLACE.has(tokens[at + 1]?.word) || PLACE.has(tokens[at - 1]?.word) || ordinal > 2)) {
      out.push({ kind: "position", value: ordinal, start: tokens[at].start, end: tokens[at].end });
      at += 1;
      continue;
    }
    const found = quantityAt(tokens, at);
    if (!found) {
      at += 1;
      continue;
    }
    const before = tokens[at - 1]?.word;
    let next = found.next;
    let currency = CURRENCY[before] || null;
    if (tokens[next]?.word === "de" && (CURRENCY[tokens[next + 1]?.word])) next += 1;
    if (CURRENCY[tokens[next]?.word]) {
      currency = CURRENCY[tokens[next].word];
      next += 1;
    }
    const after = tokens[next]?.word;
    const second = tokens[next + 1]?.word;
    let kind = found.scale || currency ? "money" : "number";
    if (kind === "number") {
      if (UNITS[after]) {
        // "3 a year" is a rate, "un año" a length; "uno al año" is neither.
        kind = UNITS[after];
        next += 1;
      } else if (after === "%" || (after === "por" && second === "ciento") || (after === "per" && second === "cent") || after === "percent") {
        kind = "share";
        next += after === "%" || after === "percent" ? 1 : 2;
      } else if (after === "º" || after === "ª" || ["st", "nd", "rd", "th"].includes(after) || TOP.has(after) || TOP.has(before) || PLACE.has(before)) {
        kind = "position";
        next += after && (["º", "ª", "st", "nd", "rd", "th"].includes(after) || TOP.has(after)) ? 1 : 0;
      }
    }
    // "Una prima de 300.000": nobody means anything else by a figure that long.
    if (kind === "number" && found.value >= 10000) kind = "money";
    const start = currency && CURRENCY[before] === currency ? tokens[at - 1].start : tokens[at].start;
    const end = tokens[next - 1].end;
    const single = found.next === at + 1 && ["un", "una", "uno", "one", "a"].includes(tokens[at].word);
    if (!(single && kind === "number") && !(kind === "years" && RATE.has(before) && tokens[at].word === "a")) {
      const tail = fold(text).slice(end);
      const total = kind === "money" && (/^\s*(?:de\s+)?(?:en total|in total|total|altogether|overall|por todo)/.test(tail) || /(?:total de|total of|en total,?)\s*$/.test(fold(text).slice(0, start)));
      out.push({ kind, value: found.value, start, end, ...(currency ? { currency } : {}), ...(total ? { total: true } : {}) });
    }
    at = Math.max(next, at + 1);
  }
  return out;
};

const KIND_OF = { salary: "money", bonus: "money", amount: "money", years: "years", notice: "notice", days: "days", position: "position", share: "share" };

/**
 * What a copied piece is worth for its term: { value, assumed?, currency?, total? }, or null when it holds no figure of that
 * kind or holds two different ones ("dos o tres años"). A bare "4,5" of a salary means millions, and `assumed` says so.
 */
export const readFragment = (term, text) => {
  const kind = KIND_OF[term];
  if (!kind) return null;
  const all = quantities(text);
  let found = all.filter((item) => item.kind === kind);
  // "Dos o tres años" and "2-3 years" are not a figure.
  if (found.some((item) => all.some((other) => other.kind === "number" && other.end <= item.start && /^\s*(?:o|u|or|to|a|-|–)\s*$/i.test(text.slice(other.end, item.start))))) return null;
  let assumed = false;
  if (!found.length) {
    found = all.filter((item) => item.kind === "number");
    assumed = kind === "money" && found.length > 0 && found[0].value < 1000;
  }
  if (!found.length || new Set(found.map((item) => item.value)).size > 1) return null;
  const [{ value, currency, total }] = found;
  return { value: Math.round(assumed ? value * 1e6 : value), ...(assumed ? { assumed: true } : {}), ...(currency ? { currency } : {}), ...(total ? { total: true } : {}) };
};

/** "en dos carreras", "within three races", with the count read by `quantities`. */
const IN_RACES = /(?:^|[^\p{L}])(?:en|dentro de|antes de|in|within|before)\s+(?:menos de\s+|less than\s+|the next\s+|las proximas\s+)?$/u;
const BEFORE_NAME = /(?:^|[^\p{L}])(?:antes de|antes del|para|en|a|before|by|for|in|at|until|hasta)\s+(?:el |la |los |las |the )?(?:(?:gp|gran premio|grand prix) (?:de |del |of )?(?:la |los |las |the )?)?$/u;
/** A date, whatever it is: "antes del verano", "by June". Only that it is one matters: nobody can turn it into a race. */
const SOME_DATE = /(?:antes del? (?:la |las |los )?|before (?:the )?|by (?:the )?)[\p{L}\d]+(?: (?:de|of) [\p{L}\d]+)?|(?:para|en|in|for) (?:el |la |the )?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|january|february|march|april|may|june|july|august|september|october|november|december|verano|summer|final de temporada|end of the season)(?!\p{L})/gu;

/**
 * The race with which a promised date ends: { round, start, end }, or null when the message gives none. `races` is
 * [{ round, names }] and `run` the races already run. An upgrade "before Monaco" or "for Monaco" has to be on the car there,
 * so its last chance is the race before. `round` is null when there is a date and it is no race still to come.
 */
export const readDeadline = (text, { races, run }) => {
  const plain = fold(text);
  const found = quantities(text).filter((item) => item.kind === "races").map((item) => ({ item, lead: IN_RACES.exec(plain.slice(0, item.start)) })).filter(({ lead }) => lead)
    .map(({ item }) => ({ round: run + item.value, start: item.start, end: item.end }));
  races.forEach(({ round, names }) => names.map(fold).filter((name) => name.length > 2).forEach((name) => {
    for (let at = plain.indexOf(name); at >= 0; at = plain.indexOf(name, at + name.length)) {
      if (!/\p{L}/u.test(plain[at + name.length] || " ") && BEFORE_NAME.test(plain.slice(0, at))) found.push({ round: round - 1, start: at, end: at + name.length });
    }
  }));
  const last = Math.max(0, ...races.map((race) => race.round));
  // The first one said, and of two names at the same place the longer ("United States West"); of two races there, the next.
  const [best] = found.map((item) => ({ ...item, open: item.round > run && item.round <= last })).sort((a, b) => a.start - b.start || b.end - a.end || Number(b.open) - Number(a.open) || a.round - b.round);
  if (best) return { round: best.open ? best.round : null, start: best.start, end: best.end };
  const date = [...plain.matchAll(SOME_DATE)][0];
  return date ? { round: null, start: date.index, end: date.index + date[0].length } : null;
};

/** Words that give a clause away, in both languages. */
const CLAUSE_HINTS = {
  performance_exit: /salida si|irse si|marcharse si|clausula de (?:salida|rendimiento)|leave if|exit (?:clause|if)|way out|performance clause/,
  option: /ano opcional|opcion (?:a|de|por) |option year|optional year|option for/,
  equal_role: /trato igual|igualdad de trato|iguales? (?:para|en)|equal (?:treatment|status|terms)|mismo trato/,
  next_upgrade: /(?:proxima|siguiente|primera) (?:mejora|evolucion|pieza)|next (?:upgrade|part|package)/,
  per_result: /por (?:cada )?(?:punto|podio)|per (?:point|podium)/,
  upgrade_by: /mejoras? (?:antes|para)|upgrades? (?:before|by)/,
  free_to_talk: /hablar con otros|escuchar ofertas|talk to (?:other|others)|listen to offers/,
  autonomy: /autonomia|mano libre|free hand|autonomy/,
  resources: /mas (?:medios|recursos|gente)|more (?:resources|people|staff)/,
  exclusive: /exclusiv/,
  image_exit: /(?:clausula|salida).{0,20}imagen|image (?:clause|exit)/,
  results_bonus: /prima por (?:resultados|victoria|podio|puntos)|(?:results|win|podium|points) bonus/,
  late_payment: /pag(?:o|ar) (?:aplazado|mas tarde|en plazos)|(?:deferred|late) payment|pay later/,
  reserve: /reserva (?:de caja|minima)|cash reserve/,
  review: /revision a mitad|mid-?(?:year|season) review/,
  board_vote: /voto en|a vote on/,
  buyback_right: /recompra|buy ?back/,
  loan: /cesion|cedid|on loan/,
  early_release: /salida anticipada|antes de tiempo|early release/,
};

/** Sentences with a question, with their place. */
export const questionsOf = (text) => [...String(text).matchAll(/¿[^?]*\?|[^.!?¿]+\?/g)].map((match) => {
  const lead = match[0].length - match[0].trimStart().length;
  return { text: match[0].trim(), start: match.index + lead, end: match.index + match[0].length };
});

const overlaps = (item, spans) => spans.some((span) => item.start < span.end && span.start < item.end);

/**
 * What the message says and nobody picked up. `figures` are the spans whose numbers were read, `asked` the ones whose
 * question was, `clauses` the ids found, `allowed` the ones of this conversation,
 * `dates` the spans of a date that could not be turned into a race.
 */
export const leftoversOf = (text, { figures = [], asked = [], clauses = [], allowed = null, dates = [] } = {}) => {
  const out = quantities(text).filter((item) => item.kind !== "number" && item.kind !== "races" && !overlaps(item, figures)).map((item) => ({ kind: item.kind === "money" ? "amount" : "term", text: text.slice(item.start, item.end) }));
  dates.forEach(({ start, end }) => out.push({ kind: "term", text: text.slice(start, end) }));
  const plain = fold(text);
  Object.entries(CLAUSE_HINTS).forEach(([id, hint]) => {
    const match = hint.exec(plain);
    if (match && !clauses.includes(id) && (!allowed || allowed.includes(id))) out.push({ kind: "clause", clause: id, text: text.slice(match.index, match.index + match[0].length) });
  });
  questionsOf(text).filter((item) => !overlaps(item, asked)).forEach((item) => out.push({ kind: "question", text: item.text }));
  return out;
};

// ------------------------------------------------------------ names

const letters = /[\p{L}\p{N}]/u;
/** First names that are also words: at the start of a sentence, where any word has its capital, they are left alone. */
const COMMON = new Set("will mark grant guy bill chance rich art rob jack pat rosa angel jesus".split(" "));
const opensSentence = (text, at) => /(?:^|[.!?¿¡:\n])\s*$/.test(text.slice(0, at));
/**
 * Replace the names the player wrote with marks: the model sees no real name. `people` is [{ mark, ref, names }], the most
 * specific first; `firsts` are names given alone, looked for when every other name is gone. Returns { text, refs: { mark: ref } };
 * a single word counts only with its capital letter.
 */
export const maskNames = (text, people) => {
  let out = String(text);
  const refs = {};
  const found = [];
  const passes = [...people, ...people.filter((person) => person.firsts?.length).map((person) => ({ ...person, names: person.firsts, alone: true }))];
  passes.forEach((person) => {
    [...person.names].sort((a, b) => b.length - a.length).forEach((name) => {
      const wanted = fold(name);
      if (wanted.length < 3) return;
      for (let from = 0; ;) {
        const at = fold(out).indexOf(wanted, from);
        if (at < 0) return;
        const end = at + wanted.length;
        const whole = !letters.test(out[at - 1] || " ") && !letters.test(out[end] || " ");
        const written = name.includes(" ") || out[at] !== out[at].toLowerCase();
        if (!whole || !written || (person.alone && COMMON.has(wanted) && opensSentence(out, at))) {
          from = end;
          continue;
        }
        let known = found.find((entry) => entry.ref === person.ref);
        if (!known) {
          const copies = found.filter((entry) => entry.base === person.mark).length;
          known = { ref: person.ref, base: person.mark, mark: copies ? `${person.mark}_${copies + 1}` : person.mark };
          found.push(known);
          refs[known.mark] = person.ref;
        }
        out = `${out.slice(0, at)}{${known.mark}}${out.slice(end)}`;
        from = at + known.mark.length + 2;
      }
    });
  });
  return { text: out, refs };
};
