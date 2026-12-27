// Situations to train the dialogue model with, taken from careers the engine really plays (GESTION-VIVA 8.4 and 11).
//
//   node tools/manager-llm/train/states.mjs plan --careers 120 --part 0/4 > plan-0.jsonl   what is said and decided
//   node tools/manager-llm/train/states.mjs fill < worded.jsonl > examples.jsonl           the game's two requests, checked
//
// `plan` decides everything a label needs: the acts of the player and the engine's reactions. It holds no sentence. The
// teacher words them (generate.py) and `fill` writes the requests with the game's own prompt.js and checks each text with
// the game's own parser and guard. Only `driver_talk` for now. Seasons 1984, 1993, 2006, 2019 and 2026 are for the test.
import { readFileSync } from "node:fs";
import { openTokenizer } from "../bench/prompts.mjs";

const engine = "../../../overcut/frontend/src/modules/overcutManager/engine";
const { createCareer, createContext, seasonWorld, simulateWeekend, closeWeekend } = await import(`${engine}/career.js`);
const { startDesign } = await import(`${engine}/development/index.js`);
const { fallbackBootstrap } = await import(`${engine}/../../overcutTrayectoria/data/fallbackBootstrap.js`);
const { reference } = await import(`${engine}/../data/reference.js`);
const { ensureSeasonPack, seasonPackYears } = await import(`${engine}/packs/seasonPacks.js`);
const { conversationOf, endConversation, legalActs, normalizeAct, openingOf, startConversation, submitActs } = await import(`${engine}/gestion/acts.js`);
const { promise } = await import(`${engine}/gestion/obligations.js`);
const { roundsRun } = await import(`${engine}/gestion/clock.js`);
const { buildPacket } = await import(`${engine}/gestion/dialogue/packet.js`);
const { spokenReaction, slotText } = await import(`${engine}/gestion/dialogue/templates.js`);
const { marksOfReaction } = await import(`${engine}/gestion/dialogue/marks.js`);
const { guard, plainOf } = await import(`${engine}/gestion/dialogue/guard.js`);
const { leftoversOf, readDeadline, readFragment } = await import(`${engine}/gestion/dialogue/parse.js`);
const { decisionOf, speakGrammar, speakPrompt, toIntent, understandGrammar, understandPrompt } = await import(`${engine}/gestion/dialogue/prompt.js`);
const { localizeRaceName } = await import(`${engine}/../../overcutTrayectoria/engine/circuits.js`);

export const TEST_YEARS = [1984, 1993, 2006, 2019, 2026];
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const clone = (value) => JSON.parse(JSON.stringify(value));

/** A repeatable sequence. */
const sequence = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (text) => [...text].reduce((sum, char) => Math.imul(sum ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);

// ---- plan ----

const YEARS_AS = {
  es: (n) => [`${n} ${n === 1 ? "año" : "años"}`, `${["un", "dos", "tres"][n - 1]} ${n === 1 ? "año" : "años"}`, `${n === 1 ? "una" : ["dos", "tres"][n - 2]} ${n === 1 ? "temporada" : "temporadas"}`],
  en: (n) => [`${n} ${n === 1 ? "year" : "years"}`, `${["one", "two", "three"][n - 1]} ${n === 1 ? "year" : "years"}`, `${["one", "two", "three"][n - 1]} ${n === 1 ? "season" : "seasons"}`],
};
const COUNT = { es: ["una", "dos", "tres", "cuatro", "cinco"], en: ["one", "two", "three", "four", "five"] };

/** Acts whose combination never appears in training: one in five of the combinations of two or three. */
const signature = (gold) => gold.map((act) => [act.a, act.t, ...(act.c || [])].filter(Boolean).join(":")).sort().join("+");
const heldOut = (gold) => gold.length > 1 && hash(signature(gold)) % 5 === 0;

const planCareer = async (context, index, emit) => {
  const next = sequence(hash(`driver-talk-${index}`));
  const pick = (items) => items[Math.floor(next() * items.length)];
  const years = seasonPackYears();
  const year = index % 6 === 5 ? TEST_YEARS[Math.floor(index / 6) % TEST_YEARS.length] : pick(years.filter((entry) => !TEST_YEARS.includes(entry)));
  const test = TEST_YEARS.includes(year);
  await ensureSeasonPack(context, year);
  const teams = Object.values(seasonWorld(context, year, `t${index}`).teams).filter((team) => !team.partial && team.drivers?.length > 1);
  const career = createCareer(context, { year, teamId: pick(teams).id, managerName: "T", seed: `trial-${index}` });
  const total = career.world.races.length;
  const stops = [...new Set([0, 0.2, 0.45, 0.7, 0.9].map((at) => Math.floor(at * total + next() * 2)))].filter((round) => round < total);
  const uses = {}; // How often each act has been said, so that rare ones come first
  for (let round = 0; round < total && stops.length; round += 1) {
    const team = career.world.teams[career.teamId];
    if (round === stops[0]) {
      stops.shift();
      team.drivers.forEach((id, seat) => {
        const world = clone(career);
        const driver = world.world.drivers[id];
        // Moods, roles and contracts the engine allows but a quiet career seldom shows.
        if (next() < 0.7) driver.morale = Math.round(25 + next() * 70);
        if (driver.contract && next() < 0.45) driver.contract.role = "second";
        if (driver.contract && next() < 0.4) driver.contract.until = world.year;
        talk(world, `driver:${id}`, { id: `${index}-${round}-${seat}`, year, test, next, pick, uses, emit });
      });
    }
    // The factory works and the boss gives his word now and then: some of it is kept and some is not.
    if (round % 3 === 0) startDesign(career, { part: pick(["frontWing", "rearWing", "floor", "suspension", "sidepods"]), pace: pick(["normal", "accelerated"]), target: "now" });
    if (next() < 0.35) promise(career, { kind: pick(["upgradeBy", "nextUpgrade", "freeToTalk", "roleEqual"]), to: `driver:${pick(team.drivers)}`, src: "talk" });
    if (!simulateWeekend(career)) break;
    closeWeekend(career);
    if (career.ended) break;
  }
};

const talk = (career, actor, { id, year, test, next, pick, uses, emit }) => {
  const engineer = Object.values(career.staff || {}).find((person) => person && /engineer|engineering/.test(`${person.role} ${person.post}`));
  const cast = next() < 0.4 && engineer ? [`staff:${engineer.id}`] : [];
  let started = startConversation(career, { type: "driver_talk", actor, cast });
  if (started.error && cast.length) started = startConversation(career, { type: "driver_talk", actor });
  if (started.error) return;
  const { convId } = started;
  const lang = next() < 0.6 ? "es" : "en";
  const tell = (reactions) => reactions.map((given) => {
    const facts = given.reason === "chat" ? given.facts.map((fact) => [next(), fact]).sort((a, b) => a[0] - b[0]).map(([, fact]) => fact) : given.facts;
    const said = spokenReaction(career, convId, { ...given, facts });
    const shown = Object.fromEntries(["es", "en"].map((at) => [at, Object.fromEntries(marksOfReaction(said).map(({ mark, value }) => [mark, slotText(mark, value, at, { career })]))]));
    return { reaction: said, shown: shown[lang], packet: { ...buildPacket(career, convId, { lang, speaker: said.speaker }), recent: [] } };
  });
  const turns = [{ turn: 0, acts: null, replies: tell([openingOf(career, convId)].filter(Boolean)) }];
  for (let turn = 1; turn <= 2; turn += 1) {
    const packet = { ...buildPacket(career, convId, { lang }), recent: [] };
    const legal = legalActs(career, convId).filter((entry) => entry.act !== "choose");
    const run = roundsRun(career);
    const make = (entry) => {
      const gold = { a: entry.act };
      const raw = { act: entry.act };
      if (entry.act === "ask") gold.t = raw.topic = entry.topic;
      else if (entry.topic) raw.topic = entry.topic;
      const said = {};
      if (entry.act === "promise") {
        const clauses = entry.terms.clauses || [];
        raw.terms = {};
        const withYears = entry.terms.years && (!clauses.length || next() < 0.35);
        if (withYears) {
          raw.terms.years = 1 + Math.floor(next() * 3);
          gold.y = pick(YEARS_AS[lang](raw.terms.years));
        }
        if (clauses.length && (!withYears || next() < 0.2)) {
          const clause = [...clauses].sort((a, b) => (uses[a] || 0) - (uses[b] || 0) || next() - 0.5)[0];
          gold.c = [clause];
          uses[clause] = (uses[clause] || 0) + 1;
          raw.terms.clauses = [{ id: clause, params: {} }];
          if (clause === "upgrade_by") {
            const left = career.world.races.length - run;
            const ahead = Math.max(1, Math.min(left, 1 + Math.floor(next() * 5)));
            const race = career.world.races[run + ahead];
            if (race && ahead > 0 && next() < 0.5) said.date = `${lang === "es" ? "antes del" : "before the"} ${localizeRaceName(race.name, lang)}`;
            else said.date = lang === "es" ? `en ${COUNT.es[ahead - 1]} ${ahead === 1 ? "carrera" : "carreras"}` : `in ${COUNT.en[ahead - 1]} ${ahead === 1 ? "race" : "races"}`;
            raw.terms.clauses[0].params.round = run + ahead;
          }
        }
      }
      return { gold, raw, said };
    };
    const rare = (list) => [...list].sort((a, b) => (uses[a.act + (a.topic || "")] || 0) - (uses[b.act + (b.topic || "")] || 0) || next() - 0.5);
    const single = ["off_topic", "unclear"];
    const how = next();
    const count = how < 0.7 ? 1 : how < 0.92 ? 2 : 3;
    const pool = rare(legal);
    const first = pool[next() < 0.65 ? 0 : Math.floor(next() * pool.length)];
    const chosen = [first];
    if (!single.includes(first.act)) for (const entry of rare(legal.filter((other) => other !== first && !single.includes(other.act)))) if (chosen.length < count && next() < 0.7) chosen.push(entry);
    // Asking for time or saying thanks closes or opens a message; the order of the rest is free.
    chosen.sort((a, b) => Number(a.act === "pause") - Number(b.act === "pause"));
    const made = chosen.map(make);
    const acts = made.map((entry) => normalizeAct(career, convId, entry.raw));
    if (acts.some((act) => act.error)) continue;
    const gold = made.map((entry) => entry.gold);
    const family = heldOut(gold) ? "new" : "seen";
    if (family === "new" && !test) continue;
    chosen.forEach((entry) => { uses[entry.act + (entry.topic || "")] = (uses[entry.act + (entry.topic || "")] || 0) + (entry.act === "promise" ? 0.25 : 1); }); // A promise holds five labels
    const names = { actor: actor.split(":")[1] };
    const race = { races: career.world.races.map((entry, at) => ({ round: entry.round ?? at + 1, names: ["es", "en"].map((to) => localizeRaceName(entry.name, to)) })), run };
    const { reactions, error } = submitActs(career, convId, acts);
    if (error || !reactions.length) continue;
    turns.push({ turn, gold, said: made.map((entry) => entry.said), wants: acts.map((act) => act.terms || null), packet, family, race: gold.some((act) => act.c?.includes("upgrade_by")) ? race : null, replies: tell(reactions), names });
    if (conversationOf(career, convId).closed !== null) break;
  }
  endConversation(career, convId);
  if (turns.length > 1) emit({ id, year, lang, split: test ? "test" : hash(id) % 20 === 0 ? "valid" : "train", seed: hash(id) % 100000, turns });
};

// ---- fill ----

/** After a mark that already says its unit, the unit again is a mistake: "{points} puntos". */
const UNIT = /\{(?:points|races_left|years|weeks|position)(?:_\d+)?\}\s+(?:puntos?|carreras?|años?|semanas?|puestos?|points?|races?|years?|weeks?|places?)\b/iu;

/** The piece that proves an act: its own line, cut at a word to the length the grammar gives. */
const quoteOf = (line) => (line.length <= 60 ? line : line.slice(0, 61).replace(/\s+\S*$/, "")).replace(/[\s,;:]+$/, "");

const checkMessage = (turn, lines) => {
  const message = lines.join(" ");
  if (message.length > 400) return { error: "long" };
  if (/["“”«»\\<>*_\[\]\n]/.test(message) || /\{(?!driver\})/.test(message)) return { error: "sign" };
  const answer = { acts: turn.gold.map(({ a, t, y, c }, at) => ({ a, ...(t ? { t } : {}), ...(y ? { y: literal(lines[at], y) } : {}), ...(c ? { c } : {}), q: quoteOf(lines[at]) })) };
  if (answer.acts.some((act) => ("y" in act && !act.y) || act.q.length < 2)) return { error: "piece" };
  const intent = toIntent(answer, turn.packet);
  if (!intent || intent.acts.length !== turn.gold.length) return { error: "intent" };
  const figures = [];
  const dates = [];
  let at = 0;
  const spans = [];
  for (let index = 0; index < lines.length; index += 1) {
    const from = message.indexOf(lines[index], at);
    at = from + lines[index].length;
    spans.push({ start: from, end: at });
    const { y, c } = answer.acts[index];
    if (y) {
      if (readFragment("years", y)?.value !== turn.wants[index].years) return { error: "years" };
      const where = message.indexOf(y, from);
      figures.push({ start: where, end: where + y.length });
    }
    if (c?.includes("upgrade_by") && readDeadline(message.slice(from), turn.race)?.round !== turn.wants[index].clauses[0].params.round) return { error: "date" };
  }
  const asked = spans.filter((_, index) => ["ask", "small_talk", "off_topic", "unclear"].includes(turn.gold[index].a));
  const left = leftoversOf(message, { figures: [...figures, ...asked], asked, clauses: turn.gold.flatMap((act) => act.c || []), allowed: turn.packet.legal.clauses, dates });
  if (left.length) return { error: `extra ${left[0].kind}` };
  return { message, answer };
};
const literal = (line, piece) => {
  const at = line.toLowerCase().indexOf(piece.toLowerCase());
  return at < 0 ? null : line.slice(at, at + piece.length);
};

const checkReply = ({ reaction, packet }, text, recent, names) => {
  if (/["“”«»*_\[\]\n]/.test(text.replace(/\{[a-z_\d]+\}/g, ""))) return "sign";
  if (UNIT.test(text)) return "unit";
  if ((text.match(/[.?!…](?=\s|$)/g) || []).length > 3) return "sentences";
  const verdict = guard(text, { reactions: [reaction], packet, recent, finished: true, names });
  return verdict.ok ? null : verdict.code;
};

const readRows = () => readFileSync(0, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
const chat = ({ system, user }) => [{ role: "system", content: system }, { role: "user", content: user }];
const cut = (who, text) => ({ who, text: text.slice(0, 160) });

/** Check what the teacher wrote for one turn: { message?, answer?, error?, replies: [code or null] }. */
const mode = process.argv[2];
const main = async () => {
  if (mode === "plan") {
    const [part, parts] = option("part", "0/1").split("/").map(Number);
    const context = createContext(fallbackBootstrap, reference);
    for (let index = part; index < Number(option("careers", 4)); index += parts) {
      try {
        await planCareer(context, index, (row) => process.stdout.write(`${JSON.stringify(row)}\n`));
      } catch (error) {
        console.error(index, error.stack.split("\n").slice(0, 4).join(" | "));
      }
    }
  } else if (mode === "check") {
    // One request a line: { kind: "message", turn, lines } or { kind: "reply", reply, text, recent }.
    process.stdout.write(readRows().map((row) => JSON.stringify(row.kind === "message" ? checkMessage(row.turn, row.lines) : { error: checkReply(row.reply, row.text, row.recent, []) })).join("\n") + "\n");
  } else if (mode === "fill") {
    // Conversations with `lines` in each turn and `text` in each reply.
    const tokenizer = openTokenizer();
    const seen = new Set();
    for (const talkRow of readRows()) {
      const recent = [];
      for (const turn of talkRow.turns) {
        const base = { id: `${talkRow.id}-${turn.turn}`, lang: talkRow.lang, year: talkRow.year, split: talkRow.split, family: turn.family || "seen" };
        let message = "";
        if (turn.gold) {
          const good = checkMessage(turn, turn.lines);
          if (good.error) break;
          message = good.message;
          const key = `u|${plainOf(message)}`;
          if (!seen.has(key)) {
            seen.add(key);
            const packet = { ...turn.packet, recent: recent.slice(-2) };
            process.stdout.write(`${JSON.stringify({ ...base, task: "understand", messages: chat(await understandPrompt(packet, message, { countTokens: tokenizer.count })), grammar: understandGrammar(packet), answer: JSON.stringify(good.answer), message, gold: turn.gold })}\n`);
          }
        }
        const told = [];
        for (const [at, reply] of turn.replies.entries()) {
          if (!reply.text) continue;
          const packet = { ...reply.packet, recent: recent.slice(-2) };
          const key = `s|${plainOf(reply.text)}`;
          if (!seen.has(key)) {
            seen.add(key);
            process.stdout.write(`${JSON.stringify({ ...base, id: `${base.id}-${at}`, task: "speak", messages: chat(await speakPrompt(packet, reply.reaction, { message, countTokens: tokenizer.count })), grammar: speakGrammar(reply.reaction), answer: reply.text, message, reaction: reply.reaction, packet: { lang: packet.lang, era: packet.era } })}\n`);
          }
          told.push(cut("them", reply.text));
        }
        if (message) recent.push(cut("me", message));
        recent.push(...told);
      }
    }
    tokenizer.close();
  } else if (mode) {
    console.error("usage: states.mjs plan | check | fill");
    process.exit(2);
  }
};
await main();
