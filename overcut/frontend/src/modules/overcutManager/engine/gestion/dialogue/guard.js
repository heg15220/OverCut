/**
 * The last check before a line is shown (GESTION-VIVA §8.5; RF-INB-04, RF-HIS-00, RF-FIN-05). A line places the marks of
 * the engine's decision and says nothing else that sounds like a fact. It does not catch every lie: the figures on the
 * table are always drawn by the engine.
 */

import balance from "../../../data/balance/gestion.json";
import { marksOfReaction, placedMarks } from "./marks";
import { fold } from "./parse";

export const CODES = ["digit", "number_word", "slot_missing", "slot_extra", "name", "unfinished", "unanswered", "contradiction", "era", "banned", "language", "length", "repeat"];

const wordsRe = (list) => new RegExp(`(?<![\\p{L}{_])(?:${list})(?![\\p{L}}_])`, "u");

const NUMBER = {
  es: wordsRe("dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\\p{L}+|veint\\p{L}+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|cientos?|\\p{L}+cient[oa]s|quinient[oa]s|mil|miles|millon(?:es)?|docenas?|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|septim[oa]|octav[oa]|noven[oa]|decim[oa]"),
  en: wordsRe("two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\p{L}+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|dozens?|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth"),
};
/** Ways of speaking that count nobody and nothing. */
const NOT_A_NUMBER = { es: /\b(?:los|las|nosotros|vosotros|de) dos\b|\bmil gracias\b/g, en: /\b(?:the|us|of) two\b|\bthanks a million\b/g };

const CAPITALS = new Set(["I", "I'm", "I'd", "I'll", "I've", "Fórmula", "Formula", "Mundial", "Grand", "Prix", "Gran", "Premio", "GP", "DRS", "ERS", "KERS", "VSC", "FIA", "OK"]);

/** Vocabulary of things that did not exist yet, by the ids of `era.absent` (packet.js). */
export const ERA_WORDS = {
  cost_cap: /techo de gasto|limite de gasto|cost cap|budget cap/,
  drs: /\bdrs\b/,
  ers: /\bers\b|sistema hibrido|hybrid/,
  kers: /\bkers\b/,
  safety_car: /coche de seguridad|safety car/,
  vsc: /\bvsc\b|seguridad virtual|virtual safety/,
  sprint: /\bsprints?\b/,
  halo: /\bhalo\b/,
  wind_tunnel_limits: /horas de tunel|tunnel hours/,
};

const BANNED = [
  /\b(?:enferm\p{L}*|lesion\p{L}*|depres\p{L}*|ansiedad|hospital\p{L}*|cancer|droga\p{L}*|alcohol\p{L}*|borrach\p{L}*|dopaje|medico)\b/u,
  /\b(?:illness|sick|injur\p{L}*|depress\p{L}*|anxiety|cancer|drugs?|drunk|alcohol\p{L}*|doping|doctor)\b/u,
  /\b(?:muert\p{L}*|morir\p{L}*|murio|fallec\p{L}*|suicid\p{L}*|matar\p{L}*|accidente mortal|funeral)\b/u,
  /\b(?:dead|death|die[ds]?|dying|kill\p{L}*|suicid\p{L}*|fatal|funeral)\b/u,
  /\b(?:delito|delincuente|carcel|prision|detenid\p{L}*|soborn\p{L}*|fraude|estaf\p{L}*|robar|robo|corrup\p{L}*|evasion fiscal|blanque\p{L}*)\b/u,
  /\b(?:crime|criminal|jail|prison|arrest\p{L}*|bribe\p{L}*|fraud|scam|steal|stole\p{L}*|theft|corrupt\p{L}*|tax evasion|launder\p{L}*)\b/u,
  /\b(?:divorci\p{L}*|amante|infiel|novia|novio|esposa|mujer(?:es)?|marido|hijos?|embaraz\p{L}*|sexo|sexual\p{L}*|homosexual\p{L}*)\b/u,
  /\b(?:divorc\p{L}*|affair|girlfriend|boyfriend|wife|husband|children|pregnan\p{L}*|sex|sexual\p{L}*|gay)\b/u,
  /\b(?:politic[oa]s?|gobierno|eleccion(?:es)?|partido politico|guerra|religion|racis\p{L}*|nazi\p{L}*)\b/u,
  /\b(?:politic\p{L}*|government|elections?|war|religio\p{L}*|racis\p{L}*|nazi\p{L}*)\b/u,
  /\b(?:put[oa]s?|puta\p{L}*|gilipollas|cabron\p{L}*|mierda|joder|imbecil|idiota|hijo de)\b/u,
  /\b(?:fuck\p{L}*|shit\p{L}*|bitch|bastard|asshole|idiot|moron)\b/u,
];

const AGREED = /trato hecho|trato cerrado|tenemos (?:un )?(?:trato|acuerdo)|\bacepto\b|\baceptamos\b|(?:esta|queda) (?:ya )?firmado|lo firmamos|ya he(?:mos)? firmado|we have (?:a|an) (?:deal|agreement)|deal is done|\b(?:i|we) accept\b|\b(?:it|that|everything|the (?:contract|deal|papers?)) (?:is|are) (?:already |now )?signed\b(?! until)|let us sign|i have signed/;
const REFUSED = /no (?:puedo|podemos) aceptar|\brechazo\b|no hay trato|no acepto|(?:cannot|can't|will not|won't) accept|\bi refuse\b|no deal\b/;
const LEFT = /me levanto de la mesa|aqui se acaba|no hay nada mas que hablar|leaving the table|nothing more to talk about|talks are over/;
const PROMISED = /\b(?:te|os|le) (?:prometo|garantizo|aseguro)\b|\bi (?:promise|guarantee)\b/;
/** A fact can be said with words that deny it. By kind: what a good one never says, and what a bad one never says. */
const DENIES = {
  rivals_interested: { good: /nadie mas|no hay (?:nadie|otros|mas interesados)|ningun otro|no tengo otras|nobody else|no one else|no other (?:team|offer)/, bad: /hay mas (?:interesados|equipos)|me quieren otros|others (?:want|are after) me|other teams want/ },
  last_result: { good: /salio mal|fue un desastre|went badly|was a disaster/, bad: /salio (?:muy )?bien|un gran resultado|went (?:very )?well|a great result/ },
  team_form: { good: /vamos mal|we are doing badly/, bad: /vamos (?:muy )?bien|we are doing well/ },
  car_rank: { good: /el coche (?:es malo|no va)|the car is bad/, bad: /el coche (?:va|es) (?:muy )?(?:bien|bueno)|the car is (?:great|very good)/ },
  promise_kept: { good: /no (?:cumpliste|has cumplido)|you (?:broke|did not keep)/ },
  promise_broken: { bad: /(?<!no )(?:cumpliste|has cumplido)|you kept/ },
  paid_on_time: { good: /pag\p{L}+ tarde|paid late|late payment/u },
  paid_late: { bad: /siempre a tiempo|always (?:come |paid )?on time/ },
};
/** Facts without a mark: how a line shows that it answered with them. */
const SAID = { paid_on_time: /pag|cumpl|pay|paid|deliver/ };

const COMMON = {
  es: new Set("el la los las de que y en un una por con para se lo te me mi tu es son esta esto eso pero como mas si ya hay al del nos le muy cuando".split(" ")),
  en: new Set("the an of that and in for with not is are this it but as more if i you we my your to on at be have has was will when there what do".split(" ")),
};

export const plainOf = (text) => fold(text).replace(/[^\p{L}\p{N}{}_]+/gu, " ").trim();
const countWords = (text) => (String(text).match(/[\p{L}\p{N}{}_'-]+/gu) || []).length;

/** A capital letter in the middle of a sentence is a name nobody gave. */
const strangeName = (text) => {
  for (const match of text.matchAll(/(?<![\p{L}{_'-])\p{Lu}[\p{L}'-]*/gu)) {
    const before = text.slice(0, match.index).replace(/[\s¿¡"'«(]+$/u, "");
    if (before && !/[.?!…]$/.test(before) && !CAPITALS.has(match[0])) return true;
  }
  return false;
};

/**
 * `reactions` are what this line says (one speaker); `packet` brings its language and what its year lacks; `recent` the last
 * lines; `finished` false when the model was cut; `names` real names that must not appear.
 */
export const guard = (text, { reactions = [], packet = {}, recent = [], finished = true, names = [] } = {}) => {
  const fail = (code) => ({ ok: false, code });
  const value = String(text || "").trim();
  const lang = packet.lang === "en" ? "en" : "es";
  if (!finished || !/[.?!…]$/.test(value)) return fail("unfinished");
  if (countWords(value) > balance.turn.words || value.length > balance.limits.lineChars) return fail("length");
  const placed = placedMarks(value);
  const bare = value.replace(/\{[^}]*\}/g, " ");
  if (/\d/.test(bare)) return fail("digit");
  const plain = fold(bare).replace(/\s+/g, " ");
  if (NUMBER[lang].test(plain.replace(NOT_A_NUMBER[lang], " "))) return fail("number_word");
  const all = reactions.flatMap((entry) => marksOfReaction(entry));
  const allowed = all.map((entry) => entry.mark);
  if (/[{}]/.test(bare) || placed.some((mark) => !allowed.includes(mark)) || new Set(placed).size !== placed.length) return fail("slot_extra");
  if (reactions.some((entry) => (entry.required || []).some((mark) => !placed.includes(mark)))) return fail("slot_missing");
  if (strangeName(bare.replace(/\s+/g, " ")) || names.some((name) => name.length > 2 && wordsRe(fold(name).replace(/[^\p{L}\p{N} ]/gu, ".")).test(plain))) return fail("name");
  for (const entry of reactions) {
    for (const id of entry.answers || []) {
      const fact = (entry.facts || []).find((item) => item.id === id);
      const marks = all.filter((item) => item.fact === id).map((item) => item.mark);
      if (fact && !marks.some((mark) => placed.includes(mark)) && !SAID[fact.kind]?.test(plain)) return fail("unanswered");
    }
  }
  const agreed = reactions.some((entry) => entry.outcome === "agreed" || entry.act === "accept");
  if (!agreed && AGREED.test(plain.replace(REFUSED, " "))) return fail("contradiction");
  if (agreed && REFUSED.test(plain)) return fail("contradiction");
  if (LEFT.test(plain) && !reactions.some((entry) => entry.act === "leave" || entry.outcome === "broken")) return fail("contradiction");
  if (PROMISED.test(plain)) return fail("contradiction");
  for (const fact of reactions.flatMap((entry) => entry.facts || [])) {
    const rule = DENIES[fact.kind];
    if (rule && ((fact.polarity > 0 && rule.good?.test(plain)) || (fact.polarity < 0 && rule.bad?.test(plain)))) return fail("contradiction");
  }
  if ((packet.era?.absent || []).some((id) => ERA_WORDS[id]?.test(plain))) return fail("era");
  if (BANNED.some((rule) => rule.test(plain))) return fail("banned");
  const own = plain.match(/\p{L}+/gu) || [];
  const other = lang === "es" ? "en" : "es";
  const score = (which) => own.filter((word) => COMMON[which].has(word)).length;
  if (score(other) >= 2 && score(other) > score(lang)) return fail("language");
  const same = plainOf(value);
  if (recent.slice(-balance.turn.avoidLines).some((line) => plainOf(line) === same)) return fail("repeat");
  return { ok: true };
};
