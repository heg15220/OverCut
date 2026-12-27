/**
 * Changing the image of an own team (RF-CAR-06, RF-FIN-01, RNF-06). A patch is
 *
 *   { name?, short?, country?, brand?: { colors?, logo?, livery?, parts?, sponsors?, suit?, helmet?, fullName?, … } }
 *
 * and each brand section may be partial. The cost is the sum of the groups that really change; `team.brand` is always
 * replaced, never written to, because every texture cache compares it by identity.
 */

import { moneyScale, roundMoney } from "../economy";
import { postTransaction } from "../finance/ledger";
import { addNews } from "../inbox";
import { balance, brandForYear, nameTaken, shortTaken } from "./build";
import { brandOf } from "./brand";
import { loseFans } from "./fans";

const R = balance.rebrand;
export const REBRAND_GROUPS = Object.keys(R.groups);
const WINTER = new Set(["review", "offseason"]);

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
const merge = (base, patch) => {
  const next = { ...base };
  Object.entries(patch || {}).forEach(([key, value]) => {
    next[key] = isObject(value) && isObject(base?.[key]) ? merge(base[key], value) : value;
  });
  return next;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Nothing has been raced or painted yet: the first look can still be corrected for nothing. */
const beforeFirstRace = (career) => career.globalRound === 0 && !career.season.results.length;

/**
 * The car of the year is on the drawing board: from the end of a season until the first race of the next one everything
 * can change, and what R.seasonDesign lists costs nothing, whatever the balance says.
 */
export const designOpen = (career) => !career.ended && (WINTER.has(career.phase) || !career.season.results.length);

const plan = (career, patch = {}) => {
  const team = career.world.teams[career.teamId];
  const old = brandOf(team);
  if (!old || career.ownTeam?.teamId !== team.id) return null;
  const name = patch.name === undefined ? team.name : String(patch.name).trim().slice(0, 28);
  const short = patch.short === undefined ? team.short : String(patch.short).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  const country = patch.country === undefined ? team.country : String(patch.country).toLowerCase();
  const brand = brandForYear(merge(old, patch.brand), career.year);
  // A team that has raced has its birthday: another year would invent anniversaries (history.js).
  if (!beforeFirstRace(career)) brand.founded = old.founded;
  const changed = {
    name: name !== team.name || short !== team.short || brand.fullName !== old.fullName,
    nationality: country !== team.country,
    colors: !same(brand.colors, old.colors),
    logo: !same(brand.logo, old.logo),
    parts: !same(brand.parts, old.parts),
    livery: !same(brand.livery, old.livery) || !same(brand.sponsors, old.sponsors),
    kit: !same(brand.suit, old.suit) || !same(brand.helmet, old.helmet),
    details: brand.motto !== old.motto || brand.city !== old.city || brand.founded !== old.founded,
  };
  const groups = REBRAND_GROUPS.filter((group) => changed[group]);
  return { team, next: { name, short, country, brand }, groups };
};

/** Why it cannot be done now, or null. */
const blocked = (career, { team, next, groups }, cost) => {
  if (career.ended) return "ended";
  if (!groups.length) return "none";
  if (groups.includes("name")) {
    if (next.name.length < balance.limits.nameMin || next.short.length < 2) return "invalid";
    if (nameTaken(career.world, next.name, team.id)) return "name-taken";
    if (shortTaken(career.world, next.short, team.id) && next.short !== team.short) return "short-taken";
  }
  if (groups.includes("nationality") && !/^[a-z]{2}$/.test(next.country)) return "invalid";
  if (!designOpen(career)) {
    if (groups.some((group) => group !== "details" && !R.midSeasonGroups.includes(group))) return "season";
    if (groups.includes("livery") && midSeasonLeft(career) <= 0) return "limit";
  }
  return cost > 0 && cost > career.finances.balance ? "money" : null; // what is free is free in debt too
};

const midSeasonLeft = (career) => R.midSeasonLimit - (career.ownTeam.rebrands || []).filter((entry) => entry.year === career.year && entry.midSeason).length;

const quote = (career, planned) => {
  const debut = beforeFirstRace(career);
  const design = designOpen(career);
  const free = (group) => debut || (design && R.seasonDesign.includes(group));
  const items = Object.fromEntries(planned.groups.map((group) => [group, free(group) ? 0 : roundMoney(R.groups[group].cost * moneyScale(career.year))]));
  const cost = Object.values(items).reduce((sum, value) => sum + value, 0);
  const kept = planned.groups.reduce((share, group) => share * (free(group) ? 1 : 1 - R.groups[group].fans), 1);
  return { cost, items, groups: planned.groups, fans: Math.round((kept - 1) * 1000) / 1000, midSeasonLeft: midSeasonLeft(career), error: blocked(career, planned, cost) };
};

/**
 * { cost, items: { group: dollars }, groups, fans: share of followers lost (≤ 0), midSeasonLeft, error }. `error` is null
 * when rebrandTeam would do it: "none", "season", "limit", "money", "invalid", "name-taken", "short-taken", "ended".
 */
export const previewRebrandCost = (career, patch) => {
  const planned = plan(career, patch);
  return planned ? quote(career, planned) : { cost: 0, items: {}, groups: [], fans: 0, midSeasonLeft: 0, error: "not-own" };
};

/** The sessions of the weekend in progress carry the names and colours they were run with: the new ones, in every row. */
const repaint = (value, team) => {
  if (!value || typeof value !== "object") return;
  if (value.teamId === team.id) {
    if ("teamName" in value) value.teamName = team.name;
    ["short", "color", "color2"].forEach((key) => {
      if (typeof value[key] === "string") value[key] = team[key];
    });
  }
  Object.values(value).forEach((entry) => repaint(entry, team));
};

/** Does it: { ok, cost, groups } or { error }. */
export const rebrandTeam = (career, patch) => {
  const planned = plan(career, patch);
  if (!planned) return { error: "not-own" };
  const { cost, groups, fans, error } = quote(career, planned);
  if (error) return { error };
  const { team, next } = planned;
  const from = team.name;
  Object.assign(team, { name: next.name, short: next.short, country: next.country, brand: next.brand, color: next.brand.colors.primary, color2: next.brand.colors.secondary });
  repaint(career.weekend, team);
  if (cost) postTransaction(career, { amount: -cost, category: "other", kind: "rebrand", countsForCap: false, meta: { groups } });
  if (fans) loseFans(career.ownTeam, -fans);
  if (!beforeFirstRace(career)) {
    const midSeason = !designOpen(career);
    if (groups.some((group) => group !== "details")) {
      career.ownTeam.rebrands.push({ year: career.year, round: career.round, groups, cost, ...(midSeason ? { midSeason } : {}), ...(from !== next.name ? { from, to: next.name } : {}) });
      addNews(career, { kind: "rebrand", teamId: team.id, groups, from, to: next.name });
    }
  }
  return { ok: true, cost, groups };
};
