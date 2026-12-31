/**
 * "Mi equipo", the engine side (docs/manager/MI-EQUIPO.md): everything the rest of the game may import. Pure and
 * deterministic (RNF-05): the same choices and results give the same team.
 *
 *   before the start   ownTeamPreview, ownTeamIssues, ambitionsFor
 *   during the career  ownTeamOf, previewRebrandCost, rebrandTeam, takeAmbition, merchandisingFor
 */

export { brandKey, brandOf, catalog, colorOf, eraIdFor, normalizeBrand } from "./brand";
export {
  BUDGET_ITEMS, BUDGET_TOTAL, FOUNDERS, PHILOSOPHIES, balance as OWN_TEAM_BALANCE, budgetOf, budgetSpent, buildCustomTeam, founderOf, foundingCash,
  foundingConfidence, foundingDrivers, foundingReputation, foundingSalary, nameTaken, outOfReachDrivers, overallOf, ownTeamIssues, ownTeamPreview, ownTeamSkills, philosophyCar, shortTaken, staffShiftOf,
} from "./build";
export { AMBITIONS, AMBITION_PICKS, ambitionTerms, ambitionsFor, takeAmbition } from "./ambitions";
export { merchandisingFor } from "./fans";
export { MILESTONES } from "./history";
export { REBRAND_GROUPS, designOpen, previewRebrandCost, rebrandTeam } from "./rebrand";
export { createOwnTeam, migrateOwnTeam, ownTeamAfterRace, ownTeamNewSeason, ownTeamOf, ownTeamSeasonEnd, refusesNewTeam } from "./state";
