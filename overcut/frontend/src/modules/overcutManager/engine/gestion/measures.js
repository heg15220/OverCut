/**
 * What the core can measure on its own, from the state the game already has (conditions.js; GESTION-VIVA §6). A lane that
 * knows better registers its own over these. Nothing registers on import: index.js calls `registerCoreMeasures`.
 */

import { isBodyPart } from "../development/parts";
import { seatOf } from "../development";
import { constructorStandings, driverStandings } from "../standings";
import { userTeam } from "../market";
import { nowTick, roundsRun, winterTicks } from "./clock";
import { refId, refKind } from "./dialogue/contract";
import { registerMeasure } from "./registry";

const subjectOf = (career, subject) => {
  const kind = refKind(subject);
  return { driverId: kind === "driver" ? refId(subject) : null, teamId: kind === "team" ? refId(subject) : career.teamId };
};
const isMine = (career, row, who) => (who.driverId ? row.driverId === who.driverId : row.teamId === who.teamId);

/** The rows of the player (or of a subject): the last race for a `race` window, the whole season otherwise. */
const rowsOf = (career, { subject, window }) => {
  const results = career.season?.results || [];
  if (!results.length) return null;
  const who = subjectOf(career, subject);
  return (window === "race" ? results.slice(-1) : results).flatMap((race) => race.rows.filter((row) => isMine(career, row, who)));
};
const count = (test) => (career, args) => {
  const rows = rowsOf(career, args);
  return rows && rows.filter(test).length;
};

/** The upgrades of this season finished after `since` (a step), newest first: [{ part, designId }]. */
export const upgradesSince = (career, since = null) => {
  // The winter moves the step and not the races: its steps do not go back in rounds.
  const from = since === null ? 0 : roundsRun(career) - Math.max(0, nowTick(career) - winterTicks(career) - since);
  return (career.rd?.done || []).filter((entry) => entry.designId && entry.year === career.year && entry.round > from);
};

/**
 * What was already so when the player promised to leave a driver free: the offers he had made him and the year his contract
 * ended. Only what comes after breaks the promise.
 */
export const talksMark = (career, ref) => {
  const id = refId(ref);
  return { offers: career.market.talks[id]?.rounds || 0, until: career.world.drivers[id]?.contract?.until || 0 };
};

const fittedTo = (team, seat, designId) => {
  const id = Object.values(team.parts?.loadout?.[seat] || {});
  return id.includes(designId) || (team.parts?.items || []).some((item) => item.design === designId && id.includes(item.id));
};

const seatIndex = (team, driverId) => ((team.drivers || []).includes(driverId) ? seatOf(team, driverId) : null);

export const registerCoreMeasures = () => {
  registerMeasure("constructorsPosition", (career, { subject }) => {
    if (!career.season?.results.length) return null;
    return constructorStandings(career).find((row) => row.teamId === subjectOf(career, subject).teamId)?.position ?? null;
  });
  registerMeasure("driverPosition", (career, { subject }) => (career.season?.results.length ? driverStandings(career).find((row) => row.driverId === refId(subject))?.position ?? null : null));
  registerMeasure("points", (career, args) => {
    const rows = rowsOf(career, args);
    if (!rows) return null;
    if (args.window === "race") return rows.reduce((sum, row) => sum + (row.points || 0), 0);
    const { driverId, teamId } = subjectOf(career, args.subject);
    return (driverId ? driverStandings(career).find((row) => row.driverId === driverId) : constructorStandings(career).find((row) => row.teamId === teamId))?.total ?? 0;
  });
  registerMeasure("wins", count((row) => row.status === "finished" && row.position === 1));
  registerMeasure("podiums", count((row) => row.status === "finished" && row.position <= 3));
  registerMeasure("topTenGrid", count((row) => row.grid && row.grid <= 10));
  registerMeasure("mechanicalDnfs", count((row) => row.status === "mechanical"));
  registerMeasure("bothFinish", (career, { subject }) => {
    const rows = rowsOf(career, { subject, window: "race" });
    return rows && rows.length >= 2 ? rows.every((row) => row.status === "finished") : null;
  });
  registerMeasure("beatsTeammate", (career, { subject, window }) => {
    const results = career.season?.results || [];
    const id = refId(subject);
    const mate = (userTeam(career)?.drivers || []).find((other) => other !== id);
    if (!results.length || !mate) return null;
    const table = window === "race" ? results[results.length - 1].rows : driverStandings(career);
    const [own, other] = [id, mate].map((driverId) => table.find((row) => row.driverId === driverId)?.position ?? null);
    return own === null || other === null ? null : own < other;
  });
  registerMeasure("beatsTeam", (career, { subject }) => {
    if (!career.season?.results.length) return null;
    const table = constructorStandings(career);
    const other = table.find((row) => row.teamId === refId(subject));
    return other ? table.find((row) => row.teamId === career.teamId).position < other.position : null;
  });
  registerMeasure("upgradeFitted", (career, { subject, since = null }) => {
    const team = userTeam(career);
    const { driverId } = subjectOf(career, subject);
    const seats = driverId ? [seatIndex(team, driverId)].filter((seat) => seat !== null) : [0, 1];
    return upgradesSince(career, since).some((entry) => seats.some((seat) => fittedTo(team, seat, entry.designId)));
  });
  registerMeasure("nextUpgradeTo", (career, { subject, since = null }) => {
    const team = userTeam(career);
    const seat = seatIndex(team, refId(subject));
    // The parts a driver can have before his teammate: the body, not the engine both get.
    const fresh = upgradesSince(career, since).filter((entry) => isBodyPart(entry.part) && (team.parts?.loadout || []).some((_, index) => fittedTo(team, index, entry.designId)));
    if (seat === null || !fresh.length) return null;
    return fresh.some((entry) => fittedTo(team, seat, entry.designId));
  });
  registerMeasure("roleHeld", (career, { subject }) => {
    const driver = career.world.drivers[refId(subject)];
    return driver?.contract?.teamId === career.teamId ? driver.contract.role || "equal" : "none";
  });
  registerMeasure("seatHeld", (career, { subject }) => {
    const id = refId(subject);
    const driver = career.world.drivers[id];
    const signed = career.market.signed?.[id];
    if ((signed && signed.seat !== "reserve") || (driver?.contract?.teamId === career.teamId && driver.contract.until > career.year)) return "next";
    return userTeam(career)?.drivers.includes(id) ? "now" : "none";
  });
  registerMeasure("activationDays", (career, { subject }) => {
    const id = refId(subject);
    const deal = (career.finances.sponsors || []).find((entry) => [entry.id, entry.root, entry.name].includes(id));
    return deal ? career.gestion?.sponsors[deal.id]?.days.done ?? null : null;
  });
  registerMeasure("paidOnTime", (career) => career.finances.balance >= 0);
  registerMeasure("cashAbove", (career) => (career.finances.seasonIncome > 0 ? career.finances.balance / career.finances.seasonIncome : null));
  registerMeasure("notSoldTo", (career, { subject }) => {
    const mine = userTeam(career)?.drivers || [];
    return !Object.entries(career.market.precontracts || {}).some(([id, deal]) => mine.includes(id) && deal.teamId === refId(subject));
  });
  registerMeasure("staffInPost", (career, { subject }) => Object.values(career.staff || {}).some((person) => person?.id === refId(subject)));
  // Free to listen to others: pressing him to renew with you in the meantime breaks it.
  registerMeasure("freeToTalk", (career, { subject, since = 0, base = null }) => {
    const id = refId(subject);
    const { offers, until } = talksMark(career, subject);
    const signed = Boolean(base) && (Boolean(career.market.signed?.[id]) || (career.world.drivers[id]?.contract?.teamId === career.teamId && until > base.until));
    return !(signed || (offers > (base?.offers || 0) && (career.gestion?.clock.tick ?? 0) > since));
  });
};
