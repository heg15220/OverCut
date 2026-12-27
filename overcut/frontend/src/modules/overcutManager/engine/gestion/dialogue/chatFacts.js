/**
 * Things to talk about that are true in this career (GESTION-VIVA §7.7): results, the team mate, the rivals nearby, the next
 * circuit, the thread of the season, something historical and harmless of these weeks and what was last talked about.
 * Facts, not sentences. Nothing private and nothing sensitive (RF-HIS-00).
 */

import balance from "../../../data/balance/gestion.json";
import { isStrict, seasonEvents } from "../../history";
import { constructorStandings, driverStandings } from "../../standings";
import { userTeam } from "../../market";
import { dateOf, nowTick } from "../clock";
import { racingNow } from "../relations";
import { refId, refKind } from "./contract";

const C = balance.chat;

/** A fact with its id: the kind, and what makes it different from another one of its kind. */
export const fact = (kind, slots = {}, polarity = 0, extra = {}) => ({ id: extra.key ? `${kind}-${extra.key}` : kind, kind, polarity, slots: Object.fromEntries(Object.entries(slots).filter(([, value]) => value !== null && value !== undefined)), ...(extra.private ? { private: true } : {}) });

export const teamRowOf = (career, teamId = career.teamId) => (career.season?.results.length ? constructorStandings(career).find((row) => row.teamId === teamId) || null : null);
export const driverRowOf = (career, driverId) => (career.season?.results.length ? driverStandings(career).find((row) => row.driverId === driverId) || null : null);
export const mateOf = (career, driverId) => (userTeam(career)?.drivers || []).find((id) => id !== driverId) || null;

/** His last race: where he finished, or that he did not. */
export const lastResultFact = (career, driverId) => {
  const race = career.season?.results[career.season.results.length - 1];
  const row = race?.rows.find((entry) => entry.driverId === driverId);
  if (!row || row.status !== "finished") return null;
  const usual = driverRowOf(career, driverId)?.position ?? C.result.unknown;
  return fact("last_result", { position: row.position, race: race.name }, row.position <= Math.max(C.result.podium, usual - C.result.better) ? 1 : row.position > usual + C.result.worse ? -1 : 0);
};

/** Points between him and his team mate: positive when he is ahead. */
export const teammateGapFact = (career, driverId) => {
  const own = driverRowOf(career, driverId);
  const mate = driverRowOf(career, mateOf(career, driverId));
  if (!own || !mate || own.total === mate.total) return null;
  return fact("teammate_gap", { points: Math.round(Math.abs(own.total - mate.total)) }, own.total > mate.total ? 1 : -1);
};

const strongest = (results) => {
  const wins = {};
  results.forEach((race) => {
    const winner = race.rows.find((row) => row.position === 1);
    if (winner) wins[winner.teamId] = (wins[winner.teamId] || 0) + 1;
  });
  const most = Math.max(0, ...Object.values(wins));
  return { most, teams: Object.keys(wins).length };
};

/** The thread of the season in one word, said by the results alone. */
export const seasonWord = (career) => {
  const results = career.season?.results || [];
  if (results.length < C.season.races) return "opening";
  const table = driverStandings(career);
  const { most, teams } = strongest(results);
  if (most >= results.length * C.season.dominance) return "one_team";
  if (table[1] && table[0].total - table[1].total <= table[0].total * C.season.closeTitle) return "close_title";
  return teams >= C.season.winners ? "open_season" : "two_speeds";
};

/**
 * Something of these weeks everybody may mention lightly: only what gestion.json `chat.history` lists, one by one. In days
 * with a sensitive event nobody chats about history (RF-HIS-00), and a rule is only news where the rules are the real ones.
 */
const historyFact = (career) => {
  if (career.customSeason) return null;
  const today = Date.parse(dateOf(career));
  const recent = seasonEvents(career.year, { world: career.world }).filter((entry) => {
    const days = (today - Date.parse(entry.date)) / 86400000;
    return days >= 0 && days <= C.historyDays;
  });
  if (recent.some((entry) => entry.sensitive)) return null;
  const event = recent.filter((entry) => C.history.includes(entry.id) && entry.anchor === "fixed" && (entry.kind === "note" || isStrict(career))).pop();
  return event ? fact("history_note", { event: { es: event.title.es, en: event.title.en } }) : null;
};

/** What the last closed conversation with him was about, and before which race. */
export const pastTalkFact = (career, ref) => {
  const last = Object.values(career.gestion?.convs || {}).filter((conv) => conv.actor === ref && conv.closed !== null && conv.turns > 0).sort((a, b) => b.closed - a.closed)[0];
  if (!last) return null;
  const race = career.world.races[career.round - (nowTick(career) - last.closed)];
  return race && nowTick(career) > last.closed ? fact("past_talk", { topic: last.type, race: race.name }) : null;
};

export const chatFacts = (career, ref) => {
  const driverId = refKind(ref) === "driver" || refKind(ref) === "agent" ? refId(ref) : null;
  const next = career.world.races[career.round];
  const team = teamRowOf(career);
  const rival = driverId ? (() => {
    const own = driverRowOf(career, driverId);
    if (!own || own.position < 2) return null;
    const ahead = driverStandings(career)[own.position - 2];
    // Whoever is just ahead may have stopped racing: then nobody is named (RF-HIS-00).
    return ahead && ahead.teamId !== career.teamId && racingNow(career, `driver:${ahead.driverId}`) ? fact("standings", { driver: { ref: `driver:${ahead.driverId}`, name: ahead.name }, position: ahead.position }) : null;
  })() : null;
  return [
    pastTalkFact(career, ref),
    driverId ? lastResultFact(career, driverId) : null,
    driverId && career.world.drivers[driverId]?.contract?.teamId === career.teamId ? teammateGapFact(career, driverId) : null,
    rival,
    next ? fact("next_race", { race: next.name }) : null,
    team ? fact("team_form", { position: team.position }, team.position <= (career.board.expected ?? team.position) ? 1 : -1) : null,
    fact("season_story", { word: seasonWord(career) }),
    historyFact(career),
  ].filter(Boolean).slice(0, balance.turn.chatFacts);
};
