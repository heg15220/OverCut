/**
 * What the board and the principal agree for the year (GESTION-VIVA §7.3; RF-FIN-04, RF-FIN-01, RF-CAR-06): a place in the
 * constructors' championship and money for it. The table is there twice a year. Without a mandate the board asks for what
 * the car's pace says, as always (board.js `setObjectives`).
 */

import tables from "../../data/balance/tables.json";
import { adjustConfidence } from "../board";
import { addInbox } from "../inbox";
import { roundMoney } from "../economy";
import { constructorStandings } from "../standings";
import { roundsRun } from "./clock";
import { dealError } from "./deals";
import { matter } from "./matters";

const B = tables.board;

/** Who sits on the other side: the board, or the investors of a team he founded. */
export const boardRef = (career) => (career.owner ? "investors" : "board");
export const voicesOf = (career) => (career.owner ? ["investor:1", "investor:2"] : ["board:1", "board:2"]);

/** { id: "start" | "mid", left } while they can sit down, or null. */
export const mandateWindow = (career) => {
  if (career.customSeason || career.ended || ["review", "offseason"].includes(career.phase)) return null;
  const round = roundsRun(career);
  const half = Math.ceil(career.world.races.length * B.midShare);
  if (round <= B.rounds.start) return { id: "start", left: B.rounds.start - round + 1 };
  return round >= half && round <= half + B.rounds.mid && round < career.world.races.length ? { id: "mid", left: half + B.rounds.mid - round + 1 } : null;
};
export const mandateOf = (career) => (career.gestion?.mandate?.year === career.year ? career.gestion.mandate : null);
export const canSitDown = (career) => {
  const window = mandateWindow(career);
  return Boolean(window) && mandateOf(career)?.window !== window.id;
};

const goalOf = (career) => career.board.objectives.find((objective) => objective.type === "constructors") || null;
export const targetNow = (career) => goalOf(career)?.target ?? career.board.expected;

/** The limits of the table: how far the place can move and how much money there is. The more there is to win, the more money. */
export const mandateIssues = (career) => {
  const target = targetNow(career);
  const teams = Object.keys(career.world.teams).length;
  const room = Math.min(B.harder, target - 1);
  const share = B.money * ((room + 1) / (B.harder + 1)) * (mandateWindow(career)?.id === "mid" ? B.mid : 1);
  return {
    position: { kind: "position", min: Math.max(1, target - B.harder), max: Math.max(2, Math.min(teams, target + B.easier)), better: "low" },
    amount: { kind: "money", min: 0, max: Math.max(1, roundMoney(career.finances.seasonIncome * share)), better: "low" },
  };
};

export const signMandate = (career, { position, amount = 0, clauses = [] }) => {
  const param = (id, key) => clauses.find((clause) => clause.id === id)?.params[key] ?? null;
  career.gestion.mandate = { year: career.year, window: mandateWindow(career)?.id || "start", position, amount, reserve: param("reserve", "share"), review: param("review", "round"), reviewed: false };
  const goal = goalOf(career);
  if (goal) goal.target = position;
};

const placeNow = (career) => (career.season?.results.length ? constructorStandings(career).find((row) => row.teamId === career.teamId)?.position ?? null : null);

/** The day they agreed to look at it together. */
export const mandateReview = (career) => {
  const mandate = mandateOf(career);
  const place = placeNow(career);
  if (!mandate?.review || mandate.reviewed || roundsRun(career) < mandate.review || place === null) return;
  mandate.reviewed = true;
  const delta = place <= mandate.position ? B.review.kept : B.review.missed;
  adjustConfidence(career, delta, "mandate");
  addInbox(career, { kind: "mandate-review", place, target: mandate.position, delta });
};

/** The verdict of the year on what was signed, on top of the review of the objectives. */
export const mandateSeasonEnd = (career) => {
  const mandate = mandateOf(career);
  const place = placeNow(career);
  if (!mandate || place === null) return;
  const missed = place - mandate.position;
  const delta = missed <= 0 ? B.result.kept : Math.max(B.result.worst, B.result.missed * missed);
  adjustConfidence(career, delta, "mandate");
  addInbox(career, { kind: "mandate-result", place, target: mandate.position, delta });
};
export const mandateNewSeason = (career) => {
  if (career.gestion.mandate && career.gestion.mandate.year !== career.year) career.gestion.mandate = null;
};

/** At the start of the year they are waiting; half way it is the player's call. */
export const mandateMatters = (career) => {
  const window = mandateWindow(career);
  const actor = boardRef(career);
  if (window?.id !== "start" || !canSitDown(career) || dealError(career, { type: "board_mandate", actor })) return [];
  return [matter(career, "mandate", String(career.year), { from: actor, ticks: window.left, open: { section: "talk", params: { type: "board_mandate", actor } } })];
};
