/**
 * Which team on screen is the player's own (RF-CAR-06). A race's cars carry only teamId and colours; the brand, which
 * may hold a whole picture, stays in the career's world and is looked up here instead of travelling in every snapshot.
 */
import CONFIG from "../../data/balance/own-livery.json";
import { brandOf } from "../../engine/ownTeam/brand";

const describe = (team) => (team?.custom ? { team, brand: brandOf(team), name: team.name || "", short: team.short || "" } : null);

/** { team, brand, name, short } of `teamId`, or null for a real team. */
export const ownTeamOf = (teams, teamId) => describe(teams?.[teamId]);

/** For the views that get only a team's name and colours (the podium's cars, the moments' livery). */
export const ownTeamLike = (teams, { teamRef = null, name = "", color = "" } = {}) => {
  if (teamRef || !teams) return null;
  return describe(Object.values(teams).find((team) => team.custom && team.name === name && team.color === color));
};

/** The number of one of the team's cars: the team's own choice, else the seat's (own-livery.json numbers). */
export const ownNumberOf = (team, seat = 0) => brandOf(team)?.livery.numbers[seat] ?? CONFIG.numbers[seat % CONFIG.numbers.length];
