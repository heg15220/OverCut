/**
 * A team principal's career: creation, the race weekend, the gaps between
 * Grands Prix and the end of every season.
 *
 * The career is one plain object, small enough to save whole (a season's world
 * is a few dozen drivers and a dozen teams), and every function here mutates it
 * in place and returns what the interface needs to show. React keeps it in a ref
 * and re-renders on a version counter, the way the GameLock manager does.
 *
 * The f1db bootstrap and the reference tables are not part of the career: they
 * live in a context object, built once per session, because the only time a
 * career needs history again is when a new season starts.
 */

import { clamp, substream } from "../../overcutTrayectoria/engine/rng";
import { prepareBootstrap } from "../../overcutTrayectoria/engine/world";
import {
  biasesOf, carRatingOf, expectedGain, failureChance, fieldBestOf, progressProjects,
  aiDevelopmentStep, projectCost, reliabilityOf, slotsFor, isRegulationReset, PROJECT_SIZES, AREAS,
} from "./car";
import { closeUnavailable } from "./availability";
import { driverSalary, prizeMoney, roundMoney, sponsorIncome } from "./economy";
import { HEADQUARTERS } from "./identity";
import {
  brandOf, buildCustomTeam, createOwnTeam, foundingCash, foundingConfidence, foundingDrivers, foundingReputation, foundingSalary, outOfReachDrivers, ownTeamAfterRace, ownTeamSeasonEnd, ownTeamSkills,
} from "./ownTeam";
import { addInbox, addNews, isPendingDecision } from "./inbox";
import { fileRaceReport, fileWelcome } from "./teamReports";
import { ledger, startingStaff, userTeam } from "./market";
import { boardAfterRace, checkJobSecurity, generateJobOffers, seasonReview, setObjectives } from "./board";
import { constructorStandings, driverStandings, emptySeason, recordRace, scoreSprint, scoreWeekend } from "./standings";
import { driversOf, fillEmptySeats, prepareReference, signForTeam, teamsByPace } from "./world";
import { eraWithRegulations, roundLineup, worldForSeason } from "./packs/packWorld";
import { applyCareerCalendar, checkCareerCalendar } from "./careerCalendar";
import { classificationOf, createRace, evaluatePlan, isWetTyre, MODE_KEYS, plannedStopsFor, raceLaps, runQualifying, runToFinish, strategyContextOf, suggestPlan, weatherTimeline } from "./race";
import { createStepRace, runStepToFinish } from "./sim";
import { createSession, fullSprintLaps, sessionFormat, sprintLaps } from "./sessionSim";
import { FULL_LENGTH, applyRaceLength, eraAtLength, raceLengthOf, windowLapsOf } from "./raceLength";
import { FULL_TANK, REAL_REFUELLING, applyRefuelling } from "./refuelling";
import { circuitFor } from "./venue";
import { timeShareAtDistance } from "./trackGeometry";
import { rulesFor } from "./rules";
import { createFinance, financeAfterRace, financeSeasonEnd } from "./finance";
import { crewRating, forecastAccuracy, hqAdvance, hqEffect } from "./hq";
import { WEATHER_BALANCE, sessionWetness } from "./weather";
import { deliverHistoryEvents, lineupWithAbsences, raceStarters } from "./history";
import {
  applyAreaGain, developmentAfterRace, developmentCapLeft as developmentCapLeftOf, gridPenaltiesFor, initDevelopment, raceIncidents,
  rivalDevelopmentStep, seatCar, seatConditionOf,
} from "./development";
import { bodyDamageOf, groupImmaturityOf, unitWearOf } from "./incidents";
import { formAfterRace, formRiskOf, moraleDrift, ownIncidentsOf, pressureOf } from "./drivers/form";
import { FEELINGS, SLIDERS, cleanSetup, feelingScores, feelingsOf, idealSetup, neutralSetup, practiceRun, preparationOf, setupModeOf } from "./setup";
import tuning from "../data/balance/setup.json";
import anchorBalance from "../data/balance/historical-anchors.json";
import { raceSkillsOf } from "./drivers/skills";
import { advancePaddock, initPaddock } from "./paddock";
import { beginInterval, beginPreseason, beginWinter, needsAdvance } from "./interval";
import { gestionAfterMarket, gestionAfterRace, gestionBeat, gestionNewSeason, gestionSeasonEnd } from "./gestion";
import { MARKET } from "./marketAI";
import { openSeasonMarket } from "./seasonMarket";

export const MANAGER_GAME = "overcut-manager";
/**
 * Save schema version (RNF-06). v2: parts, designs, expertise and units (RF-DEV-01..08, RF-SIM-14);
 * v3: books, sponsors, HQ (RF-FIN, RF-HQ); v4: historical mode (RF-CAR-05); v5: the twelve driver attributes
 * (RF-STF-02); v6: driver form (INC-4, RF-STF-05); v9: the own team's brand and record (RF-CAR-06); v10: the management layer
 * (RF-INB-04, GESTION-VIVA §5): relations, promises, conversations, tables and its clock. save.js migrates older saves.
 */
export const MANAGER_VERSION = 10; // v8: driver attributes on the overall rating's scale; v7: constructor policies, conversations, scouts and academy.

/**
 * RF-CAR-05: Histórico estricto or Libre. Strict (the default, data/balance/historical-anchors.json):
 * rivals the player does not alter tend to their real results race by race (SRS 6.1, guided anchor)
 * and history pulls them hard between seasons (SRS 6.5, k = seasonMix.strict); fixed-in-strict
 * events (SRS 6.4) apply. Free: the pack is only the starting point (k = seasonMix.free).
 */
export const MODES = { STRICT: "strict", FREE: "free" };
export const DEFAULT_MODE = anchorBalance.defaultMode === MODES.FREE ? MODES.FREE : MODES.STRICT;
export const modeOf = (career) => (career?.mode === MODES.FREE ? MODES.FREE : MODES.STRICT);
export const isStrict = (career) => modeOf(career) === MODES.STRICT;
/** SRS 6.5: how far history pulls a rival between seasons in this career's mode. */
export const seasonMixOf = (career) => anchorBalance.seasonMix[modeOf(career)];

export const PHASES = {
  PRESEASON: "preseason",
  RACING: "racing",
  REVIEW: "review",
  OFFSEASON: "offseason",
  ENDED: "ended",
};

/**
 * Built once per session: everything a career may need from history. `packs`
 * holds the validated season packs by year (RF-CAR-02); a year with a pack is
 * built from it, any other from the bootstrap.
 */
export const createContext = (bootstrap, reference, packs = {}) => ({
  bootstrap: bootstrap?.racesByYear && bootstrap.driverProfiles && !Array.isArray(bootstrap.driverProfiles) ? bootstrap : prepareBootstrap(bootstrap),
  reference: prepareReference(reference),
  packs: { ...packs },
});

/** Seasons a career can start in: a validated pack, or real data with a calendar and a grid. */
export const startableYears = (context) => {
  const years = new Set(context.bootstrap.seasonYears.filter((year) => (context.bootstrap.lineupsByYear[String(year)] || []).length >= 2));
  Object.keys(context.packs || {}).forEach((year) => years.add(Number(year)));
  return [...years].sort((a, b) => a - b);
};

/** The world of one season, as every caller must build it (RF-CAR-02). */
export const seasonWorld = (context, year, seed) =>
  worldForSeason({ bootstrap: context.bootstrap, reference: context.reference, year, seed, packs: context.packs });

// ------------------------------------------------------------ creation

// RF-CAR-06: a team built from nothing (engine/ownTeam/build.js).
export { buildCustomTeam };

/**
 * `mode` is RF-CAR-05's historical mode (default DEFAULT_MODE). `spectator` (validation, criterio
 * 7.2) runs the season with no principal at all: the nominal team races, develops and is guided as
 * a rival, and no board, books, events or mail are processed. `interactive` opens the preseason
 * diary (RF-CAR-03); without it its two steps run at once.
 */
export const createCareer = (context, { year, teamId = null, custom = null, personalized = null, calendar = null, managerName = "", seed = null, mode = DEFAULT_MODE, setupMode = "open", raceLength = FULL_LENGTH, refuelling = REAL_REFUELLING, spectator = false, interactive = false }) => {
  const careerSeed = seed || `M${year}-${teamId || "custom"}-${Date.now().toString(36)}`;
  const world = seasonWorld(context, year, careerSeed);
  checkCareerCalendar(year, calendar);
  applyCareerCalendar(world, calendar);
  if (personalized) {
    if (custom || calendar) throw Error("invalid-grid");
    world.events = [];
    world.anchors = null;
    world.races = personalized.races;
    world.regulations = { ...world.regulations, pointsScheme:personalized.points,
      sprintWeekends:world.races.filter(r => r.sprint).length };
    world.order = personalized.grid.map(entry => entry.id);
    for (const id of Object.keys(world.teams)) {
      if (!world.order.includes(id)) delete world.teams[id];
      else Object.assign(world.teams[id], { drivers:[], reserve:null, realPosition:null });
    }
    for (const driver of Object.values(world.drivers)) {
      if (driver.teamId) Object.assign(driver, {teamId:null, status:"free", contract:null});
    }
    for (const entry of personalized.grid) {
      const team = world.teams[entry.id];
      for (const source of entry.drivers) {
        const driver = JSON.parse(JSON.stringify(source));
        world.drivers[driver.id] = driver;
        signForTeam(world, driver, team, { year, until:year, salary:driverSalary(driver.rating, team.prestige, year) });
      }
    }
  }
  applyRaceLength(world, raceLength);
  applyRefuelling(world, refuelling);
  let team = teamId ? world.teams[teamId] : null;
  // A team that did not enter every Grand Prix of the year cannot be run (fixed anchor, SRS 6.1).
  if (team?.partial) team = null;
  const owner = Boolean(custom);
  let signingCosts = 0;

  if (custom) {
    team = buildCustomTeam({ world, custom, year });
    world.teams[team.id] = team;
    world.order.push(team.id);
    // The stars do not join a team that has yet to race: their seat is filled from the market.
    const closed = outOfReachDrivers(world);
    foundingDrivers(world, custom.driverIds, closed).forEach((driver) => {
      const salary = foundingSalary(team, driver, year);
      // Taking a driver off a real team costs that team's release fee.
      if (driver.status === "grid" && driver.contract) signingCosts += roundMoney(driver.contract.salary * 0.8);
      signForTeam(world, driver, team, { year, until: year + 1, salary, role: "equal" });
    });
    fillEmptySeats(world, year, { teamId: team.id, closed });
  }
  if (!team) throw new Error("team-unavailable");

  const teamCount = Object.keys(world.teams).length;
  const expected = teamsByPace(world).findIndex((entry) => entry.id === team.id) + 1;
  const lastPosition = owner ? teamCount : team.realPosition ?? expected;
  const seasonIncome = sponsorIncome(team.prestige, year) + prizeMoney(lastPosition, teamCount, year);
  const hq = HEADQUARTERS.find((entry) => entry.id === team.hq);

  const career = {
    game: MANAGER_GAME,
    v: MANAGER_VERSION,
    seed: careerSeed,
    setupMode: setupModeOf({ setupMode }),
    ...(raceLengthOf({ raceLength }) !== FULL_LENGTH ? { raceLength } : {}),
    ...(refuelling === FULL_TANK ? { refuelling } : {}),
    mode: personalized || mode === MODES.FREE ? MODES.FREE : MODES.STRICT,
    ...(personalized ? { customSeason: { name:personalized.name } } : {}),
    ...(spectator ? { spectator: true } : {}),
    created: new Date().toISOString(),
    managerName: String(managerName || "").trim().slice(0, 32) || "Team Principal",
    startYear: year,
    year,
    teamId: team.id,
    owner,
    phase: PHASES.PRESEASON,
    round: 0,
    globalRound: 0,
    world,
    season: emptySeason(year),
    weekend: null,
    staff: startingStaff({ prestige: team.prestige, year, seed: careerSeed, headquarters: hq?.staff ?? 0, teamId: owner ? null : team.id }),
    rd: { projects: [], done: [], nextGains: {}, seasonGain: {}, spend: 0 },
    finances: {
      balance: roundMoney((owner ? foundingCash(team, seasonIncome, year) : seasonIncome * 0.4) - signingCosts),
      seasonIncome,
      lastPosition,
      sponsors: [],
      ledger: [],
      season: { income: 0, spend: 0 },
    },
    board: { objectives: [], confidence: owner ? 70 + foundingConfidence(team) : 62, warned: false, expected },
    reputation: owner ? 22 + foundingReputation(team) : clamp(25 + team.prestige * 35, 10, 80),
    fans: 60,
    market: { talks: {}, signed: {}, leaving: [], shortlist: [], poached: {}, staffRefresh: 0 },
    inbox: [],
    news: [],
    promises: [],
    history: [],
    trophies: [],
    jobOffers: [],
    review: null,
    ended: null,
    serial: { inbox: 0, news: 0, events: 0, projects: 0 },
    flags: { stops: [] },
    eventCooldown: {},
    version: 0,
  };
  if (signingCosts) ledger(career, -signingCosts, "buyout");
  // RF-DEV-01..08, RF-SIM-14: every team's parts seeded from its car, the player's R&D and the grid's units.
  initDevelopment(career);
  // RF-HQ-01..03, RF-FIN-01..05: buildings by real size, books, sponsor offers and the board.
  createFinance(career);
  // RF-CAR-06: the founder, the philosophy, the budget and the ambitions of an own team.
  if (owner) createOwnTeam(career, custom.ambitions);

  setObjectives(career);
  fileWelcome(career);
  addInbox(career, { kind: "objectives" });
  addNews(career, { kind: owner ? "new-team" : "new-principal", teamId: team.id, manager: career.managerName });
  if (!personalized && isRegulationReset(year + 1)) addInbox(career, { kind: "regulations", year: year + 1 });
  // RF-INB-02: historical events already due at the start of the career.
  deliverHistoryEvents(career);
  initPaddock(career);
  // RF-INB-04: relations, promises and tables, and the two steps before the first race.
  gestionNewSeason(career, context);
  beginPreseason(career, { interactive });
  return career;
};

// ------------------------------------------------------------ the grid

/** The year's era, with the pack's regulations over it when the season has one. */
export const eraOf = (career) => {
  const regulations = career.world.regulations;
  // There is no opportunity to make a mandatory stop in a one-lap event.
  if ((career.customSeason || career.world.customCalendar) && regulations && career.world.races[career.round]?.laps === 1) {
    return eraWithRegulations(career.year, { ...regulations, mandatoryDryCompounds:0, refuelling:false });
  }
  return eraAtLength(eraWithRegulations(career.year, regulations), career.world.races[career.round]);
};

export const currentRace = (career) => career.world.races[career.round] || null;

/** RF-SIM-10, RNF-06. Retain the findings, not the live feature vectors. */
const decisionsOf = state => (state.events || [])
  .filter(e => e.tia && e.type !== "investigation" && e.type !== "penalty-warning")
  .map(({ scores, cause, ...decision }) => ({
    ...decision,
    ...(Number.isFinite(cause?.kmh) ? { cause: { kmh: cause.kmh, limit: cause.limit } } : {}),
    ...(Number.isFinite(cause?.distance) ? { cause: { distance: cause.distance } } : {}),
    ...(Number.isFinite(cause?.closure) ? { cause: { closure: cause.closure, overlap: cause.overlap,
      line: cause.line, wet: cause.wet, opening: cause.opening, crowd: cause.crowd } } : {}),
  }));

/** Is this team run by the player (a spectator career has no player)? */
const playerRuns = (career, teamId) => !career.spectator && teamId === career.teamId;

/**
 * RF-CAR-05, SRS 6.1 (guided anchor): in strict mode, how many rating points each
 * rival's car moves this Grand Prix towards the pace it really had that day. The
 * anchor is what the team really did (car and drivers together: a qualifying gap and
 * a race result), so it is compared with the team's car plus what its drivers of the
 * day add, in car-rating points (the era's driver and car weights). Targets are
 * re-centred on the guided rivals' current mean, so the anchor orders the rivals
 * without inflating or deflating the field against the player's car. Free mode, the
 * player's team and a custom team are never guided.
 */
export const guidanceFor = (career) => {
  const anchors = career.world.anchors;
  if (!isStrict(career) || !anchors) return {};
  const model = anchorBalance.guidance;
  const round = career.round;
  const race = currentRace(career);
  const era = eraOf(career);
  const field = career.world.order.map((teamId) => career.world.teams[teamId]).filter(Boolean);
  const lineups = Object.fromEntries(field.map((team) => [team.id, roundLineup({ world: career.world, team, race, isUser: playerRuns(career, team.id), userTeamId: career.spectator ? null : career.teamId })]));
  const guided = field.filter((team) => !team.custom && !playerRuns(career, team.id) && lineups[team.id].length && Number.isFinite(anchors[team.id]?.[round]));
  if (guided.length < 2) return {};
  const racing = field.filter((team) => lineups[team.id].length);
  const cars = racing.map((team) => carRatingOf(team.car));
  const drivers = racing.flatMap((team) => lineups[team.id].map((driver) => driver.rating));
  const sd = (values) => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return { mean, sd: Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length)) || 1 };
  };
  const carMoments = sd(cars);
  const driverMoments = sd(drivers);
  const driverToCar = model.driverShare * (era.driverWeight / era.carWeight) * (carMoments.sd / driverMoments.sd);
  const strengthOf = (team) => {
    const lineup = lineups[team.id];
    const driverMean = lineup.reduce((sum, driver) => sum + driver.rating, 0) / lineup.length;
    return carRatingOf(team.car) + driverToCar * (driverMean - driverMoments.mean);
  };
  const current = Object.fromEntries(guided.map((team) => [team.id, strengthOf(team)]));
  const meanCurrent = guided.reduce((sum, team) => sum + current[team.id], 0) / guided.length;
  const meanTarget = guided.reduce((sum, team) => sum + anchors[team.id][round], 0) / guided.length;
  return Object.fromEntries(
    guided.map((team) => {
      const pace = model.strength * (anchors[team.id][round] - meanTarget - (current[team.id] - meanCurrent));
      const reliability = Number.isFinite(team.realReliability) ? model.reliabilityStrength : 0;
      return [team.id, { pace, reliability, target: team.realReliability }];
    }),
  );
};

/** Every car on the grid as the race engine wants it. */
export const entrantsFor = (career) => {
  const era = eraOf(career);
  const race = currentRace(career);
  const entrants = [];
  const guidance = guidanceFor(career);
  career.world.order.forEach((teamId) => {
    const team = career.world.teams[teamId];
    if (!team) return;
    const isUser = playerRuns(career, teamId);
    const guide = guidance[teamId];
    // The pit crew and the factory's build quality keep cars running.
    const operations = isUser ? crewRating(career) : 50 + team.prestige * 30;
    // Pack seasons: only the teams and drivers really entered in this Grand Prix (SRS 6.1, criterio 7.2).
    const lineup = roundLineup({ world: career.world, team, race, isUser, userTeamId: career.spectator ? null : career.teamId });
    // SRS 6.1 fixed anchors: the player's driver who really missed this GP (injury, ban) is replaced by the reserve.
    (isUser ? lineupWithAbsences(career, team, lineup) : lineup).forEach((driver, index) => {
      // RF-DEV-01: each car races on its own loadout (the same areas as team.car on day one).
      const car = seatCar(team, driver.id, index);
      const { powerBias, aeroBias } = biasesOf(car);
      const own = reliabilityOf(car, era) + (operations - 60) * 0.0009;
      const reliability = clamp(guide?.reliability ? own + guide.reliability * (guide.target - own) : own, 0.25, 0.99);
      const morale = ((driver.morale ?? 70) - 65) * (isUser ? 0.05 : 0.01);
      // RF-SIM-14 / RF-DEV-08: worn units and damaged parts raise that group's failure hazard.
      const condition = seatConditionOf(career, team, driver.id, index);
      const unitWear = unitWearOf(condition.units);
      const bodyDamage = bodyDamageOf(condition.body);
      // INC-3 (INCIDENTS §4.5): the immaturity of the fitted parts by failure group and the sidepods' cooling.
      const immaturity = groupImmaturityOf(condition.immaturity);
      // INC-4 (INCIDENTS §4.6): the driver's form and the pressure on him this Grand Prix.
      const mate = lineup.find((other) => other.id !== driver.id) || null;
      const pressure = pressureOf({ driver, mate, year: career.year, boardConfidence: isUser ? career.board?.confidence : null, country: race?.country });
      const formRisk = formRiskOf(driver, pressure);
      entrants.push({
        id: driver.id,
        driverId: driver.id,
        driverName: driver.name,
        nat: driver.nat || null,
        teamId,
        teamName: team.name,
        short: team.short,
        color: team.color,
        color2: team.color2,
        carRating: carRatingOf(car) + (guide?.pace ?? 0),
        // RF-CMD-01 (engine/turboBoost.js): the team's engine has a turbo (pack seasons; the boost of 1977-1988).
        turbo: Boolean(team.turbo),
        reliability,
        developmentSlope: 0,
        powerBias,
        aeroBias,
        driverRating: clamp(driver.rating + morale, 30, 99),
        // DRV-ML (RF-SIM-02; drivers/model.js): what the trained model says he gets over the car (% of the lap).
        extraction: Number.isFinite(driver.model?.extractionPct) ? driver.model.extractionPct : null,
        qualifying: driver.attributes.qualifying,
        racecraft: driver.attributes.racecraft,
        consistency: driver.attributes.consistency,
        wet: driver.attributes.wet,
        technical: driver.attributes.technical,
        // RF-STF-02: the twelve attributes' race part (engine/drivers/skills.js).
        skills: ownTeamSkills(team, career.year, raceSkillsOf(driver)),
        ...(unitWear ? { unitWear } : {}),
        ...(bodyDamage ? { bodyDamage } : {}),
        ...(immaturity ? { immaturity } : {}),
        ...(Number.isFinite(condition.cooling) ? { cooling: condition.cooling } : {}),
        formRisk,
        isUser,
      });
    });
  });
  return entrants;
};

const crewsFor = (career) => {
  const crews = {};
  const strategists = {};
  Object.values(career.world.teams).forEach((team) => {
    const own = playerRuns(career, team.id);
    crews[team.id] = own ? crewRating(career) : 48 + team.prestige * 34;
    strategists[team.id] = own ? career.staff.engineering?.rating ?? 60 : 45 + team.prestige * 35;
  });
  return { crews, strategists };
};

// ------------------------------------------------------------ weekend

export const PRACTICE_PROGRAMS = ["setup", "longrun", "quali"];
export const QUALI_STYLES = ["safe", "normal", "push"];

export const startWeekend = (career) => {
  if (needsAdvance(career)) return null;
  if (career.phase === PHASES.PRESEASON) career.phase = PHASES.RACING;
  const race = currentRace(career);
  if (!race || career.ended) return null;
  if (career.weekend?.round === career.round) return career.weekend;
  delete career.interval;
  career.weekend = { round: career.round, stage: "practice", practice: null, qualifying: null, plans: {}, result: null, setups: {}, runs: {} };
  return career.weekend;
};

const weekendSeed = (career) => `${career.seed}::${career.year}::${career.round}`;

/** Blend the GP profile with the actual layout, including custom tracks and historic variants. */
export const setupProfile = career => {
  const race = currentRace(career);
  const circuit = circuitFor(race, career.year);
  const straight = clamp(circuit.straights.reduce((sum, s) => sum + s.metres, 0) / circuit.length, 0, 1);
  const weight = tuning.layoutShare;
  return {
    aero: (race.profile.aero ?? 0.6) * (1 - weight) + (1 - straight) * weight,
    power: (race.profile.power ?? 0.6) * (1 - weight) + straight * weight,
  };
};

const idealFor = (career, driverId, profile) => idealSetup({ driverId, profile, seed: weekendSeed(career) });

const adjustable = (career, weekend, id) => weekend?.stage === "practice" && !weekend.practice &&
  setupModeOf(career) === "open" && entrantsFor(career).some(e => e.id === id && e.isUser);

/** The player's current sliders for a driver, and what practice has learnt so far. */
export const setupStateOf = (career, driverId) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  weekend.setups = weekend.setups || {};
  weekend.runs = weekend.runs || {};
  return {
    setup: setupModeOf(career) === "fixed" ? neutralSetup() : weekend.setups[driverId] || neutralSetup(),
    runs: weekend.runs[driverId] || { count: 0, knowledge: 0, report: null, history: [] },
  };
};

export const setSetup = (career, driverId, setup) => {
  const weekend = startWeekend(career);
  if (adjustable(career, weekend, driverId)) weekend.setups[driverId] = cleanSetup(setup);
  return career;
};

/**
 * One run in practice for one of the player's drivers, on the current sliders:
 * the driver's report on the five feelings and a narrower idea of the ideal.
 */
export const runSetupLap = (career, driverId, program = "setup", run = {}) => {
  const weekend = startWeekend(career);
  if (!adjustable(career, weekend, driverId) || run.laps === 0) return null;
  const driver = career.world.drivers[driverId];
  const state = setupStateOf(career, driverId);
  const { runs } = state;
  const setup = cleanSetup(run.setup || state.setup);
  const profile = setupProfile(career);
  const ideal = idealFor(career, driverId, profile);
  const result = practiceRun({
    setup, ideal, profile, program, laps: run.laps, previous: runs.report,
    knowledge: runs.knowledge,
    technical: driver?.attributes?.technical ?? 50,
    engineering: career.staff.engineering?.rating ?? 60,
    bonus: hqEffect(career, "setupKnowledge"), // RF-HQ-02: the simulator prepares the run
    stream: substream(weekendSeed(career), `run::${driverId}::${runs.count}`),
  });
  const last = { setup, score: result.satisfaction, ratings: feelingScores(setup, ideal),
    bestLap: run.best ?? null, number: runs.count + 1 };
  const next = {
    count: last.number, laps: (runs.laps || 0) + (run.laps ?? tuning.standardLaps),
    knowledge: result.knowledge, report: result.report, satisfaction: result.satisfaction,
    last, best: !runs.best || last.score > runs.best.score ? last : runs.best,
    history: [...(runs.history || []), Math.round(result.satisfaction * 100)],
  };
  weekend.runs[driverId] = next;
  if (!weekend.setups[driverId]) weekend.setups[driverId] = setup;
  return next;
};

/** Per-entry streams keep rival preparation identical when the player edits or skips practice. */
const weekendSettings = (career, entrants, live) => {
  const fixed = setupModeOf(career) === "fixed";
  const profile = setupProfile(career);
  const setups = {};
  const setupTargets = {};
  for (const { id, isUser, teamId } of entrants) {
    if (fixed) {
      setups[id] = neutralSetup();
      continue;
    }
    const ideal = idealFor(career, id, profile);
    setupTargets[id] = ideal;
    const selected = career.weekend.setups?.[id];
    if (isUser && (live || selected || career.weekend.runs?.[id]?.count)) {
      setups[id] = cleanSetup(selected);
      continue;
    }
    const skill = isUser ? career.staff.engineering?.rating ?? 60
      : tuning.rivalSkillBase + career.world.teams[teamId].prestige * tuning.prestigeSkill;
    const error = tuning.engineerError * (1.1 - skill / 110);
    const stream = substream(weekendSeed(career), "engineers::" + id);
    setups[id] = cleanSetup(Object.fromEntries(SLIDERS.map(key => [key, ideal[key] + stream.normal(0, error)])));
  }
  return { setups, setupTargets, setupProfile: profile };
};

export const runPractice = (career, programs = {}) => {
  const weekend = startWeekend(career);
  if (!weekend || weekend.practice) return weekend?.feedback ?? null;
  const entrants = entrantsFor(career);
  const settings = weekendSettings(career, entrants, false);
  const practice = {};
  const feedback = {};
  for (const { id, isUser } of entrants) {
    const program = isUser && PRACTICE_PROGRAMS.includes(programs[id]) ? programs[id] : "setup";
    const setup = settings.setups[id];
    const ideal = settings.setupTargets[id];
    practice[id] = preparationOf(setup, ideal, settings.setupProfile, program);
    if (!isUser || !ideal) continue;
    const diff = feelingsOf(setup).oversteer - feelingsOf(ideal).oversteer;
    const scores = feelingScores(setup, ideal);
    feedback[id] = {
      program, score: Math.round(practice[id].score * 100),
      balance: Math.abs(diff) <= tuning.balanceThreshold ? "good" : diff > 0 ? "oversteer" : "understeer",
      feelings: Object.fromEntries(FEELINGS.map(key => [key, Math.round(scores[key] * 100)])),
    };
  }
  weekend.setups = settings.setups;
  weekend.practice = practice;
  weekend.feedback = feedback;
  weekend.stage = "qualifying";
  reviewSession(weekend, "practice");
  return feedback;
};

/** Saturday. Returns the grid. */
export const runQualifyingSession = (career, risk = {}) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  if (!weekend.practice) runPractice(career, {});
  const race = currentRace(career);
  const stream = substream(weekendSeed(career), "qualifying");
  const wetness = qualifyingWetness(career);
  const entrants = entrantsFor(career);
  const result = runQualifying({ entrants, race, era: eraOf(career), year: career.year, wetness, practice: weekend.practice, risk, stream });
  weekend.qualifying = { ...result, wetness, teams: Object.fromEntries(entrants.map((entrant) => [entrant.id, entrant.teamId])) };
  weekend.stage = afterQualifyingStage(career);
  reviewSession(weekend, "qualifying");
  // The strategist's plan for both cars, which the player may change.
  driversOf(career.world, career.teamId).forEach((driver) => {
    weekend.plans[driver.id] = defaultPlan(career);
  });
  return weekend.qualifying;
};

/**
 * Saturday's weather (RF-SIM-11, RF-WKD-02): the circuit's own weather chain and water over the
 * session (engine/weather sessionWetness, ERA5 climatology) for quick qualifying.
 * Playable sessions keep their own time-resolved wetness and actual traffic.
 */
const qualifyingWetness = (career) => sessionWetness({ race: currentRace(career), kind: "qualifying", stream: substream(weekendSeed(career), "quali-weather") });

/** Fallback for unplayed practice and saves from before the live surface model. */
const practiceWetness = (career) => sessionWetness({ race: currentRace(career), kind: "practice", stream: substream(weekendSeed(career), "practice-weather") });

/**
 * The rubber on Sunday morning (race-weather.json rubber): a wet qualifying (or practice) washed
 * the track, so the race starts below a dry weekend's grip.
 */
const sundayRubber = (career) => {
  const weekend = startWeekend(career);
  const r = WEATHER_BALANCE.rubber;
  const wet = WEATHER_BALANCE.kinds.mixedFrom;
  if ((weekend?.qualifying?.wetness ?? qualifyingWetness(career)) >= wet) return r.washedStart;
  return (weekend?.practiceWetness ?? practiceWetness(career)) >= wet ? r.practiceWashedStart : 0;
};

/** RF-HQ-02: the player's weather centre sets how good the race forecast is. */
const forecastAccuracyOf = (career) => {
  try {
    return forecastAccuracy(career, career.teamId);
  } catch (error) {
    return WEATHER_BALANCE.forecast.defaultAccuracy;
  }
};

/** RF-WKD-01: is this a sprint weekend in an era that has them (2021-)? */
export const isSprintWeekend = (career) => {
  const race = currentRace(career);
  return Boolean(race?.sprint) && career.year >= 2021;
};

/** 2023-: a sprint shootout sets the sprint grid; 2021-2022: qualifying does, and the sprint sets Sunday's. */
export const sprintHasShootout = (career) => isSprintWeekend(career) && career.year >= 2023;

const afterQualifyingStage = (career) => (isSprintWeekend(career) ? "sprint" : "strategy");

// ------------------------------------------------ session gate, live, results (WKD-1)

/**
 * session-options-transition / session-results-unified (RF-WKD-01, RF-WKD-02, RF-WKD-07): each
 * session of the weekend is one fixed loop - the gate (manage it, simulate it, or simulate up to
 * the race), the session itself, then its results - kept as `weekend.step` ("gate" | "live" |
 * "results") under `weekend.stage`, with `weekend.review` naming the session the results screen
 * shows. Saves without a step open at the gate. None of this draws a number: the seeded streams
 * (RF-SIM-15) are the same whichever way the player reaches a session.
 */
export const WEEKEND_STEPS = ["gate", "live", "results"];

/** The stages that open with a gate; Sunday's strategy screen is the race's own gate. */
export const GATED_STAGES = ["practice", "qualifying", "sprint"];

function reviewSession(weekend, kind) {
  weekend.step = "results";
  weekend.review = kind;
}

/** Where the player stands in the current session's loop (null without a weekend). */
export const weekendStepOf = (career) => {
  const weekend = career?.weekend;
  if (!weekend) return null;
  return WEEKEND_STEPS.includes(weekend.step) ? weekend.step : "gate";
};

/** The session the current stage opens with: the shootout before the sprint where the era has one (2023-). */
export const gateSessionOf = (career) => {
  const stage = career?.weekend?.stage;
  if (stage === "sprint") return sprintHasShootout(career) && !career.weekend.shootout ? "shootout" : "sprint";
  return GATED_STAGES.includes(stage) ? stage : null;
};

/** How many sessions are still to run before the race (the gate offers "up to the race" when it is more than one). */
export const sessionsBeforeRace = (career) => {
  const weekend = career?.weekend;
  if (!weekend) return 0;
  const sprint = isSprintWeekend(career);
  return [!weekend.practice, !weekend.qualifying, sprint && sprintHasShootout(career) && !weekend.shootout, sprint && !weekend.sprint].filter(Boolean).length;
};

/** Gate -> the session, run by the player. */
export const openWeekendSession = (career) => {
  const weekend = startWeekend(career);
  if (!weekend || !GATED_STAGES.includes(weekend.stage)) return null;
  weekend.step = "live";
  weekend.review = null;
  return weekend;
};

/** Results -> the next gate. */
export const closeSessionReview = (career) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  weekend.step = "gate";
  weekend.review = null;
  return weekend;
};

/**
 * Gate -> simulate the session at the gate, the way the quick buttons already do (the
 * engineers' setup in practice, normal risk in qualifying, the quick shootout and sprint).
 * Leaves the weekend on that session's results.
 */
export const simulateGateSession = (career) => {
  const weekend = startWeekend(career);
  const kind = gateSessionOf(career);
  if (!weekend || !kind) return null;
  if (kind === "practice") return runPractice(career, {});
  if (kind === "qualifying") return runQualifyingSession(career, {});
  if (kind === "shootout") return runShootout(career);
  const state = createSprintRace(career);
  return state ? completeSprint(career, state) : null;
};

/**
 * Gate -> simulate every session left before the race (RF-WKD-02), each on its own seeded
 * stream, so the grid is the one the same sessions simulated one by one give. Leaves the
 * weekend at Sunday's strategy screen.
 */
export const simulateToRace = (career) => {
  const weekend = startWeekend(career);
  if (!weekend || !GATED_STAGES.includes(weekend.stage)) return null;
  for (let guard = 0; guard < GATED_STAGES.length + 1 && GATED_STAGES.includes(weekend.stage); guard += 1) simulateGateSession(career);
  weekend.step = "gate";
  weekend.review = null;
  return weekend;
};

/**
 * The timing a played practice leaves (session-results-unified): each car's best lap over its
 * runs, the compound it was set on and the laps it ran. The quick practice has no timing.
 */
export const practiceTimesOf = (runs = {}) => {
  const best = {};
  Object.entries(runs || {}).forEach(([id, list]) => {
    const entry = { time: null, compound: null, laps: 0 };
    (list || []).forEach((run) => {
      entry.laps += Math.max(0, run.laps || 0);
      if (Number.isFinite(run.best) && (entry.time === null || run.best < entry.time)) {
        entry.time = run.best;
        entry.compound = run.compound || null;
      }
    });
    best[id] = entry;
  });
  const order = Object.keys(best).sort((a, b) => {
    const ta = best[a].time;
    const tb = best[b].time;
    if (ta !== null && tb !== null) return ta - tb;
    if (ta !== null) return -1;
    return tb !== null ? 1 : 0;
  });
  return { order, best };
};

/**
 * The arguments of a playable session (engine/sessionSim createSession, RF-WKD-02/03):
 * every entrant, the circuit's sector lines and pit entry, the day's weather, the
 * practice preparation, the race fuel each rival will declare where the era fuels for
 * the race in qualifying (its strategist's first stint), the single-lap run order
 * (reverse of the last race, else of car pace) and the tyre sets left (RF-WKD-05).
 */
export const sessionOptions = (career, kind) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  const race = currentRace(career);
  const era = eraOf(career);
  const rules = rulesFor(era);
  const entrants = entrantsFor(career);
  const circuit = circuitFor(race, career.year);
  const seed = weekendSeed(career);
  const raceFuel = {};
  if (kind === "qualifying" && rules.qualifying.raceFuel) {
    const base = defaultPlan(career);
    const first = base.stops[0] ?? Math.round(race.laps / 3);
    // A short race can be run on one load: then that is what every car declares.
    const oneLoad = race.fullLaps && !base.stops.length;
    const reach = planSpread(race);
    const stream = substream(seed, "quali-fuel");
    entrants.forEach((entrant) => {
      const spread = stream.int(-reach, reach);
      // Rivals declare their strategist's first stint; the player starts from the plain one and may change it.
      raceFuel[entrant.id] = oneLoad ? race.laps : clamp(first + (entrant.isUser ? 0 : spread), Math.min(4, race.laps - 2), race.laps - 2);
    });
  }
  const last = career.season.results[career.season.results.length - 1];
  const previous = last ? last.rows.slice().sort((a, b) => (a.status === "finished" ? a.position : 99) - (b.status === "finished" ? b.position : 99)).map((row) => row.driverId) : [];
  const byPace = entrants.slice().sort((a, b) => b.carRating + b.driverRating * 0.3 - (a.carRating + a.driverRating * 0.3)).map((entrant) => entrant.id);
  const ranked = [...previous.filter((id) => byPace.includes(id)), ...byPace.filter((id) => !previous.includes(id))];
  return {
    kind,
    entrants: branded(career, entrants),
    race,
    era,
    seed: `${seed}::${kind}`,
    liveClimate: true,
    forecastAccuracy: forecastAccuracyOf(career),
    setupMode: setupModeOf(career),
    ...(kind === "practice" ? { ...weekendSettings(career, entrants, true), crews: crewsFor(career).crews } : {}),
    practice: kind === "practice" ? {} : weekend.practice || {},
    raceFuel,
    runOrder: ranked.slice().reverse(),
    sectorShares: [timeShareAtDistance(circuit, 1 / 3), timeShareAtDistance(circuit, 2 / 3)],
    pitEntryShare: timeShareAtDistance(circuit, circuit.pit.entry),
    tyres: kind === "practice" ? null : weekend.tyres || null,
  };
};

/** A playable session for the current weekend (practice, qualifying or the sprint shootout). */
export const createWeekendSession = (career, kind) => {
  const options = sessionOptions(career, kind);
  return options ? createSession(options) : null;
};

/** The format of this weekend's qualifying or shootout, for the screens (RF-WKD-01). */
export const weekendSessionFormat = (career, kind) => sessionFormat({ kind, era: eraOf(career), race: currentRace(career), field: entrantsFor(career).length });

/**
 * Friday, played: the tyre sets the session left, the runs your drivers did, then the
 * practice the weekend keeps (runPractice with the programme each driver ran most).
 */
export const commitPracticeSession = (career, result, programmes = {}) => {
  const weekend = startWeekend(career);
  if (!weekend || weekend.practice) return weekend?.feedback || null;
  weekend.tyres = result.tyres;
  if (Number.isFinite(result.wetness)) weekend.practiceWetness = result.wetness;
  weekend.practiceRuns = Object.fromEntries(entrantsFor(career).filter((entrant) => entrant.isUser).map((entrant) => [entrant.id, result.runs[entrant.id] || []]));
  // A fast-forward or headless session may finish without delivering all live callbacks.
  if (setupModeOf(career) === "open") {
    for (const [id, runs] of Object.entries(weekend.practiceRuns)) {
      const timed = runs.filter(r => r.laps > 0);
      const selected = weekend.setups?.[id];
      for (const run of timed.slice(weekend.runs?.[id]?.count || 0)) {
        runSetupLap(career, id, run.programme, run);
      }
      const last = timed[timed.length - 1];
      if (!selected && last?.setup) weekend.setups[id] = cleanSetup(last.setup);
    }
  }
  weekend.practiceTimes = practiceTimesOf(result.runs);
  return runPractice(career, programmes);
};

/**
 * Saturday, played (engine/sessionSim sessionResult): the grid in runQualifying's shape,
 * plus the race fuel declared (2003-2009: the first stint, parc fermé) and the tyre the
 * top ten start on (2010-2021).
 */
export const commitQualifyingSession = (career, result) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  if (!weekend.practice) runPractice(career, {});
  const entrants = entrantsFor(career);
  const { tyres, runs, ...kept } = result;
  weekend.tyres = tyres;
  weekend.qualifying = { ...kept, wetness: result.wetness ?? qualifyingWetness(career), teams: Object.fromEntries(entrants.map((entrant) => [entrant.id, entrant.teamId])) };
  weekend.stage = afterQualifyingStage(career);
  reviewSession(weekend, "qualifying");
  driversOf(career.world, career.teamId).forEach((driver) => {
    weekend.plans[driver.id] = lockedPlan(career, driver.id, defaultPlan(career));
  });
  return weekend.qualifying;
};

/**
 * SRS 6.2 parc fermé: in the eras that qualified on race fuel, the first stop is the fuel
 * declared on Saturday; where the top ten start on their qualifying tyre, that is the
 * first set. A plan is held to both.
 */
const lockedPlan = (career, driverId, plan) => {
  const quali = career.weekend?.qualifying;
  const race = currentRace(career);
  if (!quali || !race) return plan;
  const next = { stops: [...(plan.stops || [])], compounds: [...(plan.compounds || [])] };
  const fuel = quali.fuel?.[driverId];
  if (Number.isFinite(fuel) && rulesFor(eraOf(career)).refuelling && next.stops.length) {
    next.stops[0] = clamp(Math.round(fuel), 2, race.laps - 2);
    next.stops = [...new Set(next.stops)].sort((a, b) => a - b);
  }
  const tyre = quali.startTyres?.[driverId];
  if (tyre && next.compounds.length && !isWetTyre(next.compounds[0])) next.compounds[0] = tyre;
  return next;
};

/** What Saturday fixed for a driver's race plan (the strategy screen shows it locked). */
export const parcFermeOf = (career, driverId) => {
  const quali = career.weekend?.qualifying;
  return { fuel: quali?.fuel?.[driverId] ?? null, tyre: quali?.startTyres?.[driverId] ?? null };
};

/** The shootout, played or simulated: the sprint grid (2023-). */
export const commitShootout = (career, result) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  const { tyres, runs, ...kept } = result;
  if (tyres) weekend.tyres = tyres;
  weekend.shootout = kept;
  reviewSession(weekend, "shootout");
  return weekend.shootout;
};

/** The shootout in one go (RF-WKD-02): the quick qualifying model on the shootout's own stream. */
export const runShootout = (career) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  const race = currentRace(career);
  const entrants = entrantsFor(career);
  const result = runQualifying({ entrants, race, era: eraOf(career), year: career.year, wetness: qualifyingWetness(career), practice: weekend.practice || {}, risk: {}, stream: substream(weekendSeed(career), "shootout") });
  return commitShootout(career, result);
};

/** The sprint's one set: the middle compound of the era (it has to last 100 km flat out). */
const sprintCompound = (rules) => {
  const options = rules.tyres.compounds;
  return options[Math.floor((options.length - 1) / 2)] || options[0];
};

/**
 * The sprint (2021-): about 100 km, no compulsory stop, the shootout's grid (2023-) or
 * qualifying's (2021-2022), the sprint's own seed. Same shape as weekendRaceArgs.
 */
export const sprintRaceArgs = (career) => {
  const weekend = startWeekend(career);
  if (!weekend || !isSprintWeekend(career)) return null;
  if (!weekend.qualifying) runQualifyingSession(career, {});
  if (sprintHasShootout(career) && !weekend.shootout) runShootout(career);
  const base = currentRace(career);
  const laps = sprintLaps(base);
  const race = { ...base, laps, ...(base.fullLaps ? { fullLaps: fullSprintLaps(base) } : {}) };
  const era = eraOf(career);
  const rules = rulesFor(era);
  const entrants = raceStarters(career, entrantsFor(career));
  const compound = sprintCompound(rules);
  const plans = Object.fromEntries(entrants.map((entrant) => [entrant.id, { stops: [], compounds: [compound] }]));
  const { crews, strategists } = crewsFor(career);
  const order = (sprintHasShootout(career) ? weekend.shootout.order : weekend.qualifying.order).filter((id) => entrants.some((entrant) => entrant.id === id));
  entrants.forEach((entrant) => {
    if (!order.includes(entrant.id)) order.push(entrant.id);
  });
  return { race, era, year: career.year, entrants: branded(career, entrants), grid: order, plans, practice: weekend.practice, seed: `${weekendSeed(career)}::sprint`, crews, strategists, gridPenalties: {}, sprint: true, liveClimate: true, linkedPace: true, forecastAccuracy: forecastAccuracyOf(career) };
};

/** The sprint quick: to the flag at once (RF-WKD-02). */
export const createSprintRace = (career) => {
  const args = sprintRaceArgs(career);
  return args ? createRace({ ...args, linkedPace: false }) : null;
};

/** Commit a finished sprint: its points (the pack's sprint scheme) and, in 2021-2022, Sunday's grid. */
export const completeSprint = (career, state) => {
  const weekend = startWeekend(career);
  if (!weekend || weekend.sprint) return weekend?.sprint || null;
  if (!state.finished) {
    if (state._sim) runStepToFinish(state);
    else if (state.mode === "step") throw new Error("completeSprint: a step race must be run to the flag in its simulator first");
    else runToFinish(state);
  }
  const era = eraOf(career);
  const names = Object.fromEntries(state.cars.map((car) => [car.id, car.name]));
  const classification = classificationOf(state);
  const { driverPoints, teamPoints } = scoreSprint(classification, era);
  const rows = classification.map((row) => {
    const points = driverPoints[row.driverId] ?? 0;
    return { driverId: row.driverId, teamId: row.teamId, name: names[row.id], position: row.position, grid: row.grid, status: row.status, gap: row.gap === null ? null : Math.round(row.gap * 10) / 10, lapsDown: row.lapsDown, points };
  });
  const finished = rows.filter((row) => row.status === "finished").map((row) => row.driverId);
  const others = rows.filter((row) => row.status !== "finished").map((row) => row.driverId);
  transferPenalties(career, state, true);
  weekend.sprint = { laps: state.laps, rows, driverPoints, teamPoints, order: [...finished, ...others], setsGrid: !sprintHasShootout(career), decisions: decisionsOf(state) };
  weekend.stage = "strategy";
  reviewSession(weekend, "sprint");
  return weekend.sprint;
};

/** How far a rival's stop moves from the strategist's lap: three laps of a full race. */
const planSpread = (race) => windowLapsOf(race, race.laps, 3);

export const defaultPlan = (career) => {
  const race = currentRace(career);
  // WP11: the circuit's real pit-lane loss and tyre wear (race.js strategyContextOf), as createRace plans.
  const context = strategyContextOf({ race, era: eraOf(career), year: career.year });
  const plan = suggestPlan({ year: career.year, era: eraOf(career), laps: race.laps, baseLap: race.baseLap, profile: race.profile, crew: crewRating(career), ...context });
  return { stops: plan.stops, compounds: plan.compounds };
};

/**
 * RF-SIM-13 (petición del usuario del 08/12/2026): the stop laps the strategist would lay for these compounds and this
 * many stops on this Grand Prix (race.js plannedStopsFor, the same costs and life cap as the race's own plans), for the
 * Weekend screen when the player changes the count or a compound.
 */
export const plannedStopsForCareer = (career, compounds, count) => {
  const race = currentRace(career);
  const context = strategyContextOf({ race, era: eraOf(career), year: career.year });
  return plannedStopsFor({ compounds, count, year: career.year, era: eraOf(career), laps: race.laps, baseLap: race.baseLap, profile: race.profile, wearScale: context.wearScale, fuel: context.fuel, trackWear: context.trackWear });
};

export const setPlan = (career, driverId, plan) => {
  if (!career.weekend) return career;
  const next = lockedPlan(career, driverId, { stops: [...(plan.stops || [])], compounds: [...(plan.compounds || [])] });
  if (MODE_KEYS.includes(plan.mode)) next.mode = plan.mode;
  if (plan.weatherPlan || next.compounds.some(isWetTyre)) next.weatherPlan = true;
  // The player's own choice: the strategy screen no longer keeps it on the recommended plan.
  if (plan.chosen) next.chosen = true;
  career.weekend.plans[driverId] = next;
  return career;
};

// The race worker and championship projections must agree about drivers
// who failed to qualify, including races with a local grid limit.
export function sundayStarters(career, eligible, source = sundayGrid(career)) {
  const { sprint, qualifying } = career.weekend;
  if (sprint?.setsGrid || source.length >= qualifying.order.length) return eligible;
  const qualified = new Set(source);
  return eligible.filter(entrant => qualified.has(entrant.id ?? entrant.driverId));
}

/** RF-WKD-02. Keep the full Saturday classification, including non-qualifiers. */
export const sundayGrid = (career) => {
  const { sprint, qualifying } = career.weekend;
  const order = sprint?.setsGrid ? sprint.order : qualifying.order;
  const limit = !career.customSeason && (currentRace(career)?.gridLimit ?? rulesFor(eraOf(career)).regulations.gridLimit);
  return limit ? order.slice(0, limit) : order;
};

/**
 * RF-CAR-06: the own team's entrants with its brand, for the live view (args.entrants[].brand). Only on what a race or a
 * session is created with: the engine does not copy it to its cars, so it crosses to the worker once and no tick has it.
 */
const branded = (career, entrants) => {
  const brands = Object.fromEntries(Object.values(career.world.teams).filter((team) => team.custom).map((team) => [team.id, brandOf(team)]));
  return entrants.map((entrant) => (brands[entrant.teamId] ? { ...entrant, brand: brands[entrant.teamId] } : entrant));
};

/**
 * Sunday's race arguments (race.js createRace / sim createStepRace take the same):
 * the grid, every car's plan, crews and strategists, the weekend seed. Plain data
 * that survives postMessage, so the live race can be built inside the race worker
 * (SRS 4, engine/worker). Rival strategies are the strategist's best plan with a
 * little spread on the stop laps, so the field does not pit in formation.
 */
export const weekendRaceArgs = (career) => {
  const weekend = startWeekend(career);
  if (!weekend) return null;
  if (!weekend.qualifying) runQualifyingSession(career, {});
  const race = currentRace(career);
  // SRS 6.1/6.4 fixed anchors: only the real starters (Indianapolis 2005: the six Bridgestone cars).
  const source = sundayGrid(career);
  const eligible = raceStarters(career, entrantsFor(career));
  const entrants = sundayStarters(career, eligible, source);
  const stream = substream(weekendSeed(career), "plans");
  const base = defaultPlan(career);
  const plans = {};
  const reach = planSpread(race);
  entrants.forEach((entrant) => {
    if (entrant.isUser && weekend.plans[entrant.id]) {
      plans[entrant.id] = weekend.plans[entrant.id];
      return;
    }
    plans[entrant.id] = { stops: base.stops.map((lap) => clamp(lap + stream.int(-reach, reach), 2, race.laps - 2)), compounds: base.compounds };
    // A played qualifying on race fuel: the rival's first stop is the fuel it declared (parc fermé).
    const declared = weekend.qualifying.fuel?.[entrant.id];
    if (Number.isFinite(declared) && plans[entrant.id].stops.length) {
      plans[entrant.id] = { ...plans[entrant.id], stops: [clamp(declared, 2, race.laps - 2), ...plans[entrant.id].stops.slice(1)].sort((a, b) => a - b) };
    }
  });
  const { crews, strategists } = crewsFor(career);
  // Anyone who has lost their seat since Saturday starts from the back. 2021-2022: the sprint sets the grid.
  const grid = source.filter((id) => entrants.some((entrant) => entrant.id === id));
  entrants.forEach((entrant) => {
    if (!grid.includes(entrant.id)) grid.push(entrant.id);
  });
  return {
    race,
    era: eraOf(career),
    year: career.year,
    entrants: branded(career, entrants),
    grid,
    plans,
    practice: weekend.practice,
    seed: weekendSeed(career),
    crews,
    strategists,
    // RF-SIM-11 / RF-HQ-02: the forecast's accuracy (weather centre) and Sunday's rubber.
    liveClimate: true,
    linkedPace: true,
    forecastAccuracy: forecastAccuracyOf(career),
    rubber: sundayRubber(career),
    // RF-SIM-14: places lost for units over the era's allocation, set after the previous race.
    gridPenalties: raceGridPenalties(career, entrants),
    autoGridWeather: true,
    qualifyingFuel: weekend.qualifying.fuel,
    // A played qualifying: the tyre each of the top ten set its time on (2010-2021).
    ...(weekend.qualifying.startTyres && Object.keys(weekend.qualifying.startTyres).length ? { startTyres: weekend.qualifying.startTyres } : {}),
  };
};

/**
 * Sunday in the quick mode (race.js, lap by lap): what "simulate" runs to the flag
 * at once (RF-WKD-02, RNF-01).
 */
export const createWeekendRace = (career) => {
  const args = weekendRaceArgs(career);
  // Skipping the session and previewing the grid use the existing automatic
  // strategy. Live sessions (including their quick fallback) use the HUD policy.
  return args ? createRace({ ...args, linkedPace: false }) : null;
};

/**
 * Sunday in fixed steps (RF-SIM-01): the race the live view watches, where passes,
 * duels and the safety car happen on the road. The live view builds the same race
 * inside the race worker from `weekendRaceArgs`; this in-thread twin gives the same
 * race for the same seed (RF-SIM-15, RNF-05).
 */
export const createLiveWeekendRace = (career) => {
  const args = weekendRaceArgs(career);
  return args ? createStepRace(args) : null;
};

/**
 * Friday's forecast for Sunday: the chance of rain the weather service gives.
 * It reads the same seeded draw the race will use, so it is honest - and only a
 * forecast, so it is sometimes wrong.
 */
export const weekendForecast = (career) => {
  const race = currentRace(career);
  if (!race) return null;
  const entrants = entrantsFor(career);
  return weatherTimeline({ race, laps: raceLaps(race), seed: weekendSeed(career), cars: entrants.length, accuracy: forecastAccuracyOf(career) }).forecast;
};

/** Seconds a plan gives away to the strategist's best one (0 = it is the best). */
export const planDelta = (career, plan) => {
  const race = currentRace(career);
  if (!race) return 0;
  const crew = crewRating(career);
  const args = { year: career.year, era: eraOf(career), laps: race.laps, baseLap: race.baseLap, profile: race.profile, crew, ...strategyContextOf({ race, era: eraOf(career), year: career.year }) };
  const best = suggestPlan(args);
  return Math.max(0, evaluatePlan({ ...args, plan }) - best.cost);
};

/** RF-SIM-10/14. A preview never consumes grid drops. A non-entrant keeps
 * their outstanding sanction until their next Grand Prix, even after a transfer. */
export function raceGridPenalties(career, entrants) {
  const places = { ...gridPenaltiesFor(career, entrants) };
  for (const { id } of entrants) {
    const owed = career.tiaGrid?.[id];
    if (owed > 0) places[id] = (places[id] || 0) + owed;
  }
  return places;
}

export function transferPenalties(career, state, sprint) {
  if (!career.tiaGrid && !state.carriedGridPenalties) return;
  const pending = { ...career.tiaGrid };
  if (!sprint) {
    for (const event of state.events) {
      if (event.type === "grid-penalty") delete pending[event.carId];
    }
  }
  for (const [id, places] of Object.entries(state.carriedGridPenalties || {})) {
    pending[id] = (pending[id] || 0) + places;
  }
  career.tiaGrid = pending;
}

/** Commit a finished race to the season. */
export const completeRace = (career, state) => {
  const weekend = startWeekend(career);
  if (!weekend || weekend.result) return weekend?.result || null;
  if (!state.finished) {
    // A step race (RF-SIM-01) finishes in its own simulator; one that has lost it
    // (toRaceState, a postMessage copy) cannot be finished here.
    if (state._sim) runStepToFinish(state);
    else if (state.mode === "step") throw new Error("completeRace: a step race must be run to the flag in its simulator first");
    else runToFinish(state);
  }
  const names = Object.fromEntries(state.cars.map((car) => [car.id, car.name]));
  const classification = classificationOf(state);
  const fastestLap = state.fastestLap?.carId || null;
  const sprint = weekend.sprint || null;
  const { driverPoints, teamPoints } = scoreWeekend({ round: career.round + 1, rows: classification, fastestLapDriverId: fastestLap,
    year: career.year, era: eraOf(career), poleDriverId: weekend.qualifying?.order?.[0],
    finalRound: career.round === career.world.races.length - 1 }, sprint);
  const rows = classification.map((row) => ({
    driverId: row.driverId,
    teamId: row.teamId,
    name: names[row.id],
    position: row.position,
    grid: row.grid,
    status: row.status,
    // RF-SIM-14: the failure group of a mechanical retirement, for the units it broke.
    ...(row.component ? { component: row.component } : {}),
    gap: row.gap === null ? null : Math.round(row.gap * 10) / 10,
    lapsDown: row.lapsDown,
    stops: row.stops,
    points: driverPoints[row.driverId] || 0,
    penalty: row.penalty || 0,
    ...(sprint ? { sprintPoints: sprint.driverPoints[row.driverId] || 0 } : {}),
  }));
  const summary = {
    round: career.round + 1,
    name: state.race.name,
    country: state.race.country,
    weather: state.weather.kind,
    wet: Math.round(Math.max(...state.weather.wetness) * 100) / 100,
    laps: state.laps,
    ...(state.race.fullLaps ? { fullLaps: state.race.fullLaps } : {}),
    rows,
    fastestLap,
    pole: weekend.qualifying?.order?.[0] || null,
    teamPoints,
    safetyCars: state.events.filter((event) => event.type === "sc").length,
    decisions: decisionsOf(state),
    ...(sprint ? { sprint: { laps: sprint.laps, winner: sprint.rows[0]?.driverId || null, decisions: sprint.decisions } } : {}),
  };
  transferPenalties(career, state, false);
  recordRace(career.season, summary);
  // The lap chart lives on the weekend only - the season keeps the summary, saves stay small.
  // RF-DEV-08: the race's incidents, for the damage closeWeekend applies.
  weekend.result = { ...summary, chart: lapChartOf(state), incidents: raceIncidents(state) };
  weekend.stage = "result";
  reviewSession(weekend, "race");
  // RF-STF-05: morale drifts back towards its baseline before this race's events move it.
  Object.values(career.world.drivers || {}).forEach(moraleDrift);
  afterRaceMorale(career, summary, state);
  // INC-4 (INCIDENTS §4.6): every driver's streak, recent incidents and pressure.
  formsAfterRace(career, summary, state);

  const winner = rows[0];
  if (winner) addNews(career, { kind: "race", race: summary.name, driverId: winner.driverId, teamId: winner.teamId, mine: winner.teamId === career.teamId });
  return summary;
};

/** Position of every car at the end of every lap, from the race's own line crossings. */
const lapChartOf = (state) => {
  const laps = state.laps;
  const positions = Object.fromEntries(state.cars.map((car) => [car.id, []]));
  for (let lap = 1; lap <= laps; lap += 1) {
    const crossed = state.cars
      .map((car) => ({ id: car.id, entry: car.history?.[lap - 1] }))
      .filter((row) => row.entry && !row.entry.retired)
      .sort((a, b) => a.entry.end - b.entry.end);
    crossed.forEach((row, index) => positions[row.id].push(index + 1));
  }
  return {
    laps,
    cars: state.cars.map((car) => ({ id: car.id, name: car.name, color: car.color, isUser: car.isUser, grid: car.grid, positions: positions[car.id], stops: (car.history || []).filter((entry) => entry.pit).map((entry) => entry.lap) })),
  };
};

/** INC-4 (INCIDENTS §4.6, RF-STF-05): the form of every driver who raced, from his result and his incidents. */
const formsAfterRace = (career, summary, state) => {
  const driverOfCar = Object.fromEntries(state.cars.map((car) => [car.id, car.driverId || car.id]));
  const incidents = {};
  Object.entries(ownIncidentsOf(state.events)).forEach(([carId, count]) => {
    const id = driverOfCar[carId] || carId;
    incidents[id] = (incidents[id] || 0) + count;
  });
  const race = currentRace(career);
  const pressures = Object.fromEntries(
    summary.rows.map((row) => {
      const driver = career.world.drivers[row.driverId];
      const mateRow = summary.rows.find((other) => other.teamId === row.teamId && other.driverId !== row.driverId);
      const mate = mateRow ? career.world.drivers[mateRow.driverId] : null;
      const boardConfidence = row.teamId === career.teamId && !career.spectator ? career.board?.confidence : null;
      return [row.driverId, driver ? pressureOf({ driver, mate, year: career.year, boardConfidence, country: race?.country ?? state.race.country }) : 0];
    }),
  );
  summary.rows.forEach((row) => {
    const driver = career.world.drivers[row.driverId];
    if (driver) formAfterRace(driver, { row, ownIncidents: incidents[row.driverId] || 0, pressure: pressures[row.driverId] });
  });
};

/** Drivers judge a Sunday against their team-mate and against the car. */
const afterRaceMorale = (career, summary, state) => {
  const own = summary.rows.filter((row) => row.teamId === career.teamId);
  const par = (career.board.expected || 5) * 2;
  own.forEach((row) => {
    const driver = career.world.drivers[row.driverId];
    if (!driver) return;
    const mate = own.find((other) => other.driverId !== row.driverId);
    let delta = 0;
    if (row.status === "finished") delta += clamp((par - row.position) * 0.6, -4, 5);
    else delta -= row.status === "mechanical" ? 2 : 3;
    if (mate && row.status === "finished" && mate.status === "finished") delta += row.position < mate.position ? 1.5 : -1.5;
    if (row.position === 1) delta += 4;
    driver.morale = clamp((driver.morale ?? 70) + delta, 0, 100);
  });
  // Being told to move over costs a driver who does not think of himself as a number two.
  state.events
    .filter((event) => event.type === "swap")
    .forEach((event) => {
      const yielded = career.world.drivers[event.otherId];
      if (yielded && yielded.contract?.teamId === career.teamId && yielded.contract.role !== "second") {
        yielded.morale = clamp(yielded.morale - 7, 0, 100);
      }
    });
};

/** The whole weekend in one go, with the strategist's plan and safe choices. */
export const simulateWeekend = (career) => {
  if (!startWeekend(career)) return null;
  if (!career.weekend.practice) runPractice(career, {});
  if (!career.weekend.qualifying) runQualifyingSession(career, {});
  if ((career.customSeason || career.world.customCalendar) && isSprintWeekend(career) && !career.weekend.sprint) completeSprint(career, createSprintRace(career));
  const state = createWeekendRace(career);
  runToFinish(state);
  return completeRace(career, state);
};

// ------------------------------------------------------ between races

/**
 * Close the weekend and move on to the next Grand Prix: the factory finishes
 * parts, rivals develop, money moves, the board reacts and something may land
 * on the desk. Returns the stops the interface should show.
 */
export const closeWeekend = (career, context = null, { interactive = false } = {}) => {
  const weekend = career.weekend;
  if (!weekend?.result) return { stops: [] };
  career.flags = { stops: [] };
  const summary = weekend.result;
  const raceCount = career.world.races.length;

  if (career.spectator) return closeSpectatorWeekend(career, summary, raceCount);

  progressDevelopment(career);
  // RF-HQ-01/02: building upgrades progress, maintenance and wear.
  hqAdvance(career, 1);
  // RF-DEV-02/03/08, RF-SIM-14: designs and builds, race damage, supplier upgrades, units and next grid penalties.
  developmentAfterRace(career);
  rivalDevelopment(career);
  // RF-FIN-01/03: sponsorship, prize instalment, bonuses, hospitality, engine sales, fixed costs and damage.
  const confidence = career.board.confidence;
  const settlement = financeAfterRace(career, summary);
  // RF-CAR-06: merchandising, the following, the team's firsts and the owner's ambitions.
  settlement.income += ownTeamAfterRace(career, summary);
  boardAfterRace(career, summary);
  // RF-INB-04, RF-STF-05: the clock of the management layer, clauses, promises and relations.
  const agreed = gestionAfterRace(career, summary);
  settlement.income += agreed.income;
  settlement.costs += agreed.costs;
  fileRaceReport(career, settlement, confidence);
  if (career.ended && !career.jobOffers.length) career.jobOffers = generateJobOffers(career, "sacked");

  const marketRound = Math.ceil(raceCount * MARKET.openShare);
  if (!career.customSeason && career.round + 1 === marketRound) addInbox(career, { kind: "market-open", year: career.year + 1, stop: false });
  if (!career.customSeason && career.round + 1 === raceCount - 3) {
    const expiring = driversOf(career.world, career.teamId).filter((driver) => driver.contract && driver.contract.until <= career.year);
    if (expiring.length) addInbox(career, { kind: "expiring", drivers: expiring.map((driver) => driver.id) });
  }

  career.weekend = null;
  career.round += 1;
  career.globalRound += 1;
  const diary = interactive && beginInterval(career);
  if (!diary) deliverHistoryEvents(career);
  closeUnavailable(career); // RF-HIS-00
  advancePaddock(career, summary);
  if (context && !career.ended) openSeasonMarket(context, career);
  gestionAfterMarket(career, context);
  // One milestone per step, after the market in both paths: here at once, or on its day in the diary (interval.js).
  if (!diary && !career.ended) gestionBeat(career);

  if (career.round >= raceCount) endSeason(career);
  return { stops: career.flags.stops, summary };
};

/** A spectator's weekend (criterio 7.2): the grid develops, nobody manages anything. */
const closeSpectatorWeekend = (career, summary, raceCount) => {
  developmentAfterRace(career);
  rivalDevelopment(career);
  career.weekend = null;
  career.round += 1;
  career.globalRound += 1;
  if (career.round >= raceCount) {
    career.phase = PHASES.REVIEW;
    career.flags.stops.push({ kind: "season-review" });
  }
  return { stops: career.flags.stops, summary };
};

const progressDevelopment = (career) => {
  const stream = substream(career.seed, "rd", career.year, career.round);
  const { active, finished } = progressProjects({ projects: career.rd.projects, stream });
  const team = userTeam(career);
  finished.forEach((project) => {
    if (project.target === "next") {
      career.rd.nextGains[project.area] = (career.rd.nextGains[project.area] || 0) + project.gain;
    } else {
      applyAreaGain(team, project.area, project.gain);
      career.rd.seasonGain[project.area] = (career.rd.seasonGain[project.area] || 0) + Math.max(0, project.gain);
    }
    career.rd.done.unshift({ ...project, year: career.year, round: career.round + 1 });
    addInbox(career, { kind: project.failed ? "rd-failed" : "rd-done", area: project.area, size: project.size, target: project.target, gain: project.gain });
  });
  career.rd.done = career.rd.done.slice(0, 16);
  career.rd.projects = active;
};

/** Rivals develop through their parts with aiDevelopmentStep's season-long amount (RF-DEV-04, task 9). */
const rivalDevelopment = (career) =>
  // A spectator's nominal team develops like every other rival (the shallow copy shares the world).
  rivalDevelopmentStep(career.spectator ? { ...career, teamId: null } : career, aiDevelopmentStep);


// ------------------------------------------------------------ R&D

/**
 * What is left under the cost cap. Money spent in the winter is next season's
 * money, so the off-season cannot be used to dodge the cap.
 */
export const developmentCapLeft = (career) => developmentCapLeftOf(career);

export const projectQuote = (career, { area, size, target = "now" }) => {
  const team = userTeam(career);
  const teams = Object.values(career.world.teams);
  const best = fieldBestOf(teams);
  const technical = career.staff.technical?.rating ?? 60;
  const cost = projectCost(area, size, career.year);
  const expected = expectedGain({
    area,
    size,
    target,
    technical,
    facility: team.facility ?? 2,
    current: team.car[area],
    fieldBest: best[area],
    // Work already in the factory counts too: three parallel aero projects do not each find the same tenth.
    seasonGain:
      (target === "now" ? career.rd.seasonGain[area] || 0 : career.rd.nextGains[area] || 0) +
      career.rd.projects.filter((project) => project.area === area && project.target === target).reduce((sum, project) => sum + project.expected, 0),
    regulationChange: isRegulationReset(career.year + 1),
  });
  const rounds = PROJECT_SIZES[size].rounds;
  const left = career.world.races.length - career.round;
  return { area, size, target, cost, expected: Math.round(expected * 100) / 100, failure: failureChance(size, technical), rounds, late: target === "now" && rounds > left };
};

export const startProject = (career, request) => {
  if (career.phase === PHASES.ENDED) return { error: "ended" };
  if (!AREAS.includes(request.area) || !PROJECT_SIZES[request.size]) return { error: "invalid" };
  const team = userTeam(career);
  // Area projects (v1) and part designs share the factory's slots (RF-DEV-02).
  if (career.rd.projects.length + (career.rd.designs?.length || 0) >= slotsFor(team.facility)) return { error: "slots" };
  const quote = projectQuote(career, request);
  if (quote.late) return { error: "late" };
  if (career.finances.balance < quote.cost) return { error: "money" };
  const capLeft = developmentCapLeft(career);
  if (capLeft !== null && quote.cost > capLeft) return { error: "cap" };
  career.serial.projects += 1;
  const project = { id: `rd-${career.serial.projects}`, area: quote.area, size: quote.size, target: quote.target, roundsLeft: quote.rounds, cost: quote.cost, expected: quote.expected, failure: quote.failure, started: career.round, winter: career.phase === PHASES.OFFSEASON || career.phase === PHASES.REVIEW };
  career.rd.projects.push(project);
  career.finances.balance -= quote.cost;
  if (career.phase === PHASES.OFFSEASON || career.phase === PHASES.REVIEW) career.rd.nextSpend = (career.rd.nextSpend || 0) + quote.cost;
  else career.rd.spend += quote.cost;
  ledger(career, -quote.cost, "development", { area: quote.area });
  return { ok: true, project };
};

// ------------------------------------------------------------ season end

const endSeason = (career) => {
  const review = seasonReview(career);
  // RF-FIN-02: the cost cap is assessed (fine and next-year aero penalty on a breach).
  financeSeasonEnd(career);
  gestionSeasonEnd(career);
  const drivers = driverStandings(career);
  const constructors = constructorStandings(career);
  const own = constructors.find((row) => row.teamId === career.teamId);
  const ownDrivers = drivers.filter((row) => row.teamId === career.teamId);
  const team = userTeam(career);
  const championDriver = drivers[0] || null;
  const championTeam = constructors[0] || null;
  ownTeamSeasonEnd(career, {
    row: own,
    drivers: ownDrivers.map((row) => ({ name: row.name, position: row.position, points: row.total })),
    titles: [championTeam?.teamId === career.teamId && "constructors", championDriver?.teamId === career.teamId && "drivers"].filter(Boolean),
  });

  career.history.push({
    year: career.year,
    teamId: team.id,
    teamName: team.name,
    color: team.color,
    position: own?.position ?? null,
    points: own?.total ?? 0,
    wins: own?.wins ?? 0,
    podiums: own?.podiums ?? 0,
    drivers: ownDrivers.map((row) => ({ name: row.name, position: row.position, points: row.total })),
    champion: championDriver ? { name: championDriver.name, teamId: championDriver.teamId } : null,
    constructorChampion: championTeam ? championTeam.teamId : null,
    grade: Math.round(review.grade * 100) / 100,
    balance: career.finances.balance,
  });
  if (championTeam?.teamId === career.teamId) career.trophies.push({ year: career.year, kind: "constructors", teamName: team.name });
  if (championDriver?.teamId === career.teamId) career.trophies.push({ year: career.year, kind: "drivers", name: championDriver.name, teamName: team.name });

  addNews(career, { kind: "champion", driverId: championDriver?.driverId, teamId: championTeam?.teamId });
  career.jobOffers = career.customSeason ? [] : career.ended ? generateJobOffers(career, "sacked") : generateJobOffers(career, "season");
  career.review = { ...review, year: career.year, position: own?.position ?? null, champion: championDriver, constructorChampion: championTeam };
  career.finances.lastPosition = own?.position ?? Object.keys(career.world.teams).length;
  if (!career.ended) career.phase = PHASES.REVIEW;
  career.flags.stops.push({ kind: "season-review" });
  checkJobSecurity(career);
};

/** `interactive` opens the winter diary; without it its three steps run when the next season starts. */
export const openOffseason = (career, { interactive = false } = {}) => {
  if (!career.customSeason && career.phase === PHASES.REVIEW) {
    career.phase = PHASES.OFFSEASON;
    if (interactive) beginWinter(career);
  }
  return career;
};

/** What the Continue button should do right now. */
export const nextAction = (career) => {
  if (career.ended) return { kind: "ended" };
  if (career.phase === PHASES.REVIEW) return { kind: "review" };
  if (career.phase === PHASES.OFFSEASON && needsAdvance(career)) return { kind: "calendar", race: null, interval: "winter" };
  if (career.phase === PHASES.OFFSEASON) return { kind: "new-season", year: career.year + 1 };
  const race = currentRace(career);
  if (!race) return { kind: "review" };
  if (needsAdvance(career)) return { kind: "calendar", race, interval: career.interval.kind || "race" };
  return { kind: "race", race, stage: career.weekend?.round === career.round ? career.weekend.stage : "preview" };
};

export const unresolvedEvents = (career) => career.inbox.filter(isPendingDecision);

export { constructorStandings, driverStandings };
