/**
 * Quick mode byte-identity (RF-SIM-15, RNF-05) across the race.js refactor that split
 * stepLap into exported per-car pieces for the step simulator (SRS 4.2: "el modo rápido
 * usa el mismo modelo").
 *
 * The golden file (a SHA-256 of each race's full fingerprint, plus its classification
 * for a readable diff) was written from race.js *before* the refactor (commit 7c96164b) with
 * `WRITE_GOLDEN=1`; every later race.js must reproduce it exactly: classification,
 * events, radio, fastest lap and every car's line crossings, for several eras and seeds,
 * with player orders mid-race and with race control turned up (red flags, penalties).
 *
 * Regenerated on purpose (WRITE_GOLDEN=1) when the quick mode's model changes, never to make a
 * refactor pass. 2026-12-24 · RF-SIM-03/13. Replan stints for traffic, forecast, wear and SC track position.
 * 2026-12-26 · RF-STF-03. Packs 2.3.1: driver-model.json results.carDiscount 0.3 to 0.6 moves the driver ratings.
 * 2027-01-02 · RF-SIM-03/11/13. On wet grids the player's automatic plan changes
 * rain sets according to the forecast and wear. Only 1988:g2 and 1988:hot
 * change: both McLarens start on intermediates and plan a fresh set at lap 30.
 * 2027-01-01 · RF-HQ-02, RNF-05. Commit 43c180972 introduces crewRating and the factory bonus in practice.
 * Verified independently, 8c7fd963d reproduces all 48 prior fingerprints. Of those, 21 change at 43c180972.
 * All 48 results from that revision are identical in upstream 244ef0925 and in this integration.
 * 2027-01-01 · RF-CMD-01/03. A player pace order now adapts risk, defence, kerbs, clean air and battle assist.
 * A team swap waits for a valid pair, respects the era and cannot reverse direction after a stop. Comparing
 * the 48 races against the previous engine changes only the 12 :orders runs. All 36 g1/g2/hot cases match.
 * 2026-12-31 · RF-SIM-04/10/12/13. Refuelling years: the rig adds only what the tank lacks, stops left and loads are laid
 * again in the race (refuelPlansFrom), also behind the SC and in 2005, and the lane closed in 2007-08 no longer loses a
 * stop. Only the 16 races of 1994, 2005, 2008 and 2009 move; the other 32 keep their fingerprint.
 * 2026-12-31 · RF-SIM-12, SRS §6.2. A planned stop of 2005 is fuel only again (race.js pitStopTime passed undefined and
 * planStop took it for a tyre stop): only the 2005 races move.
 * 2026-12-31 · RF-SIM-09/12. A broken front wing is changed on any tyre and at any stop where it pays (commit 9c12ce75c),
 * regenerated from that code: the selectable race length (raceLength.js) gives the same 48 fingerprints at full distance.
 * 2026-12-26 · RF-CAR-02, RF-3D-03. Former venues and layouts drive the surveyed Atlas path (atlasGrandPrix.js). Only
 * the 8 races of 1976 (interlagos-1) and 1988 (jacarepagua-1) move; the other 40 keep their fingerprint.
 * Earlier updates follow.
 * 2026-11-23: physical pit lane loss, stops by stages, pole from refLaps (SIM-FISICA
 * WP6/WP7/WP10), and the WP11 strategy (stops from the real ones, SC closing at racing pace). 2026-11-23 again:
 * dynamic weather and wet physics (RF-SIM-11: engine/weather, its own streams, water, grip by compound).
 * 2026-11-25: SIM-5 neutralisations (RF-SIM-10): SC/VSC pace measured in OpenF1 (1.52 / 1.39 of the base lap, was
 * 1.42 / 1.36 from memory), their length from the marshals' cleanup on its own seed::neutral stream instead of
 * scLaps/vscLaps on the race stream, the incident on the sc/vsc events, the pit lane closed in 2007-08.
 * 2026-11-25 again: SIM-6 tyre heat in °C (RF-SIM-03, engine/tyres/thermal.js, race-tyres.json): two nodes integrated
 * through each lap instead of the 0..1 drift at the line, blankets by era, the grid set after the formation lap, the
 * out-lap's cold calibrated with OpenF1; the cold-tyre pass bonus, the rivals' save call and the hot radio in °C.
 * 2026-11-25, SIM-7 (RF-SIM-09/10, RF-DEV-08, RF-CMD-03): track limits from 2023 (laps deleted, black-and-white flag,
 * 5 s / 10 s; OpenF1 race_control), floor damage by era from f1db, debris left by a touch that punctures cars passing
 * it, and the engineer's wing/floor/puncture radio - each on its own seed::limits / seed::damage stream. With default
 * tactics nothing else moves: 1976 and the 2012 classifications are unchanged; 1988/2008/2026 move by debris punctures
 * and floor damage, 2024/2026 by track-limits penalties.
 * 2026-11-26: the reference trace of each circuit runs with its season's physics era car (venue.js, was fixed
 * year buckets: 2009-2013 on the 2014-2016 car) and race-physics.json budget.sensitivity holds the weights
 * measured on OpenF1 race laps; the quick mode reads the trace's lap (pit lane scale, energy tables), so every
 * race moves.
 * 2026-11-27, WX-C2 (GS-11, RF-SIM-11): race-weather.json spray.lossSec measured on OpenF1 2023-2025 wet races
 * (1.83 s, was 0.6 from memory); only races with water on track move (11 of 48), the spray loss stays 0 in the dry.
 * 2026-11-29, wp/sim-traction (RF-SIM-03, RF-SIM-13, SRS 4.2): the strategists plan with the asphalt's wear the race
 * charges (suggestPlan trackWear: planWear on the day, strategyTrackWearOf for the real-stops scale), the rivals'
 * save call reads the same stint wear (stintWearOf), the graining reads the weekend's rubber at the start
 * (rubberStart) and the abrasion its seasons; every dry race moves (stops and stints), the wet ones by their dry laps.
 * 2026-12-07 (71ef6f01, RF-CMD-01): the player's cars bring an automatic engineer (driver-attributes.json
 * effects.engineer): pace, mix and energy run by rivalCalls' rules until the pit wall orders; every race with a
 * player's car moves.
 * 2026-12-07 (wp/pit-lane-real, HUD-PIT HP-4 capas 1 y 2; RF-SIM-12, RF-3D-03): the pit lanes of 16 mesh circuits
 * reviewed by hand (data/splines.json: ends on the pit-side edge, boxes along the row of garages - also past the line -,
 * Monaco's real lane instead of the procedural one), the rejoin on the traction limit charged with the stop
 * (pitLane.js rejoinTailLoss) and race-pit.json extraLoss recalibrated against its `calibration`: state.pitLane moves
 * on those circuits, and with it the strategies and every race run there.
 * 2026-12-07 (wp/circuits-real, RF-3D-03, criterio 7.2): race-physics.json downforce gains calibrated levels for
 * jeddah, indianapolis, red_bull_ring and marina_bay (new mesh splines); only the 2015 race moves, by microseconds.
 * Both regenerated together after merging the two branches (main checkout, 07/12/2026).
 * 2026-12-08 (wp/strategy, RF-SIM-13): the strategist lays each plan's stops at their cheapest laps (race.js optimalStops,
 * a dynamic programme on the stint cost) and never plans a set past strategy.maxLifeShare of its life: every rival's
 * stop laps move, and with them every race. Regenerated with WRITE_GOLDEN=1; criterio 7.2 re-run (OVERTAKE-AI §7.2).
 * The same day, again: the in-race re-planning (race.js replanFrom: SC/VSC stops, undercut/overcut on the tyre pace model).
 * 2026-12-07 (wp/pit-working-lane, RF-3D-03, RF-SIM-12, criterio 7.2): Albert Park's reviewed pit lane follows the
 * mesh's access road from the inside of T16 (entry at -400 m instead of -99 m across the pit wall) and keeps off the
 * exit wall and the bridge posts (data/splines.json melbourne-1.pit; 566 → 845 m, green stop loss 13.66 → 12.91 s):
 * the races run at Melbourne move.
 * 2026-12-09 (wp/inc-reliability, INCIDENTS INC-3/INC-4; RF-SIM-14, RF-DEV-02, RF-STF-05): each failure group reads the
 * parts the car runs (unit wear, damage, immaturity, heat) renormalised over the field, a failure says what broke on its
 * own seed::failure stream (dnf events carry it, the player's radio too) and the drivers' form and in-race tilt move
 * mistakes and touches (field mean 1): every race with a mechanical retirement or a mistake moves. Regenerated with
 * WRITE_GOLDEN=1 on purpose.
 * 2026-12-10 (wp/drv-ml, DRV-ML; RF-STF-03, RF-SIM-02): the pack drivers' rating is the trained model's media and its
 * extraction over the car enters the pace (drivers/model.js, driver-model.json engine): every race moves.
 * Regenerated with WRITE_GOLDEN=1 on purpose.
 *
 * RF-SIM-10/15, RF-CMD-02/03, RNF-05, SRS 7.2: dedicated penalty transits
 * now appear in pit history, consume their own lap and honour late conversions.
 * 2026-12-18 (RF-SIM-09/10, RNF-05, SRS 7.2): TIA adds case IDs, publishes
 * dismissals and adjudicates outstanding offences at the flag. The control
 * stream no longer draws a review delay, a suspect or a guilty verdict.
 *
 * 2026-12-17 (RF-SIM-04, RNF-05): c3cd942c7 calibrated the fixed top gear for 2014+
 * (seasonTopShare 1.01 -> 0.977). lapFuelOf uses those ratios. Restoring only the old
 * powertrain data on 82548ffbe reproduced all 48 prior fingerprints. The 16 updated
 * cases are the 2015, 2021, 2024 and 2026 races, identical to unmodified 82548ffbe.
 *
 * 2026-12-25 (RF-SIM-11/13, RF-HQ-02): the strategists read a calibrated forecast issued every lap from the water on the
 * road (weather/guidance.js) instead of the true afternoon shifted by one timing error, and the engineer announces the
 * rain. The weather itself does not move. 9 of the 48 races change: the four with rain, and five dry ones by the rain
 * radio or a threat that never came.
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { eraProfileFor } from "../../overcutTrayectoria/engine/eras";
import { reference } from "../data/reference";
import { createCareer, createContext, createWeekendRace, currentRace, entrantsFor, runPractice, runQualifyingSession, seasonWorld } from "./career";
import { classificationOf, createRace, requestPit, runToFinish, setErs, setMix, setMode, setTeamOrder, stepLap } from "./race";
import { raceBalance } from "./rules";
import { loadSeasonPack, seasonPackYears } from "./packs/seasonPacks";

const GOLDEN = path.join(__dirname, "__fixtures__", "quickRace.golden.json");
const FIELDED = [1976, 1988, 1998, 2005, 2008, 2012, 2016, 2024];
const YEARS = [1976, 1988, 1994, 2005, 2008, 2009, 2010, 2012, 2015, 2021, 2024, 2026];

let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)));
  const packs = Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack]));
  context = createContext(fallbackBootstrap, reference, packs);
});

/** Same set-up as rules.test.js startRace: a fielded weekend, raced under `year`'s rules. */
const startRace = (year, seed) => {
  const base = FIELDED.reduce((best, candidate) => (Math.abs(candidate - year) < Math.abs(best - year) ? candidate : best), FIELDED[0]);
  const world = seasonWorld(context, base, seed);
  const teamId = world.order.find((id) => !world.teams[id].partial);
  // Free mode: the golden pins race.js itself, not the strict anchors (RF-CAR-05) on top of it.
  const career = createCareer(context, { year: base, teamId, seed, mode: "free" });
  runPractice(career, {});
  runQualifyingSession(career, {});
  if (base === year) return createWeekendRace(career);
  const entrants = entrantsFor(career);
  return createRace({ race: currentRace(career), era: eraProfileFor(year), year, entrants, grid: career.weekend.qualifying.order.filter((id) => entrants.some((entrant) => entrant.id === id)), seed });
};

const fingerprint = (state) =>
  JSON.parse(
    JSON.stringify(
      {
        rows: classificationOf(state),
        events: state.events,
        radio: state.radio,
        fastest: state.fastestLap,
        history: state.cars.map((car) => [car.id, car.time, car.stops, car.compoundsUsed, car.history.map((entry) => [entry.lap, entry.start, entry.end, entry.pit, entry.compound])]),
      },
    ),
  );

/** A race with the player at the pit wall: pace, mix, battery, a pit call and a team order. */
const withOrders = (state) => {
  const mine = state.cars.filter((car) => car.isUser);
  for (let lap = 0; lap < 8; lap += 1) stepLap(state);
  mine.forEach((car) => {
    setMode(state, car.id, "push");
    setMix(state, car.id, "rich");
    setErs(state, car.id, "deploy");
  });
  for (let lap = 0; lap < 6; lap += 1) stepLap(state);
  if (mine[0]) requestPit(state, mine[0].id, state.cars.find((car) => car.id === mine[0].id).compound);
  if (mine[0]) setTeamOrder(state, mine[0].teamId, "swap");
  return runToFinish(state);
};

const hot = (fn) => {
  const { offences } = raceBalance.penalties;
  const saved = JSON.parse(JSON.stringify({ offences, red: raceBalance.raceControl.redFlag }));
  offences.jumpStart.chancePerCar = 0.3;
  offences.pitSpeeding.chancePerStop = 0.2;
  offences.unsafeRelease.chancePerStop = 0.2;
  raceBalance.raceControl.redFlag.crashChance = 0.6;
  try {
    return fn();
  } finally {
    Object.keys(saved.offences).forEach((key) => Object.assign(offences[key], saved.offences[key]));
    Object.assign(raceBalance.raceControl.redFlag, saved.red);
  }
};

/** What the golden file keeps per race: a SHA-256 of the whole fingerprint, the event types seen and the classification. */
const digest = (print) => ({
  sha256: crypto.createHash("sha256").update(JSON.stringify(print)).digest("hex"),
  types: [...new Set(print.events.map((event) => event.type))].sort(),
  rows: print.rows.map((row) => [row.id, row.status, row.gap, row.stops, row.penalty]),
});

const runAll = () => {
  const out = {};
  YEARS.forEach((year) => {
    ["g1", "g2"].forEach((seed) => {
      out[`${year}:${seed}`] = digest(fingerprint(runToFinish(startRace(year, `golden-${year}-${seed}`))));
    });
    out[`${year}:orders`] = digest(fingerprint(withOrders(startRace(year, `golden-${year}-orders`))));
    out[`${year}:hot`] = hot(() => digest(fingerprint(runToFinish(startRace(year, `golden-${year}-hot`)))));
  });
  return out;
};

describe("RNF-05 quick mode is byte-identical across the race.js refactor", () => {
  it("reproduces the golden races of race.js before the refactor", () => {
    const now = runAll();
    if (process.env.WRITE_GOLDEN) {
      fs.mkdirSync(path.dirname(GOLDEN), { recursive: true });
      fs.writeFileSync(GOLDEN, `${JSON.stringify(now, null, 1)}
`);
    }
    const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
    expect(Object.keys(now).sort()).toEqual(Object.keys(golden).sort());
    Object.keys(golden).forEach((key) => {
      expect({ key, race: now[key] }).toEqual({ key, race: golden[key] });
    });
    // And not trivially: the set covers red flags, penalties, SC and stops.
    const types = new Set(Object.values(golden).flatMap((race) => race.types));
    ["red", "restart", "penalty", "penalty-served", "pit", "pass", "dnf", "sc"].forEach((type) => expect(types.has(type)).toBe(true));
  });
});
