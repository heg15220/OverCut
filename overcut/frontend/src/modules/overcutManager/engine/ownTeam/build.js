/**
 * Founding a team (RF-CAR-06, RF-DEV-01, RF-HQ-03, RF-FIN-01, RF-STF-01): the founder, the philosophy of the first car
 * and the budget points, over the backer and engine choices the basic mode already had. A `custom` with none of them
 * gives the very team it always gave. Everything is pure but `foundTeam`, which settles the choices on a new career
 * through the systems that already exist (staff, HQ, parts, books), so nothing else needs to know about them.
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { eraProfileFor } from "../../../overcutTrayectoria/engine/eras";
import { AREAS, PACE_AREAS, carFromRating, carRatingOf, roundCar } from "../car";
import { AREA_LIST, partSpec, roundStat, statArea } from "../development/parts";
import { driverSalary, moneyScale, operatingCostPerRace, prizeMoney, roundMoney, sponsorIncome, staffSalary } from "../economy";
import { HQ_BUILDINGS, HQ_MAX_LEVEL, buildingSpec, startingLevels, syncFacility } from "../hq";
import { startingStaffRating } from "../market";
import { BACKERS, HEADQUARTERS, enginesFor, shortCode } from "../identity";
import balance from "../../data/balance/own-team.json";
import development from "../../data/balance/development.json";
import { normalizeBrand } from "./brand";

export { balance };

const ids = (table) => Object.keys(table).filter((key) => !key.startsWith("$"));
export const FOUNDERS = ids(balance.founders);
export const PHILOSOPHIES = ids(balance.philosophies.list);
export const BUDGET_ITEMS = ["car", "factory", "design", "staff", "crew", "cash"];
export const BUDGET_TOTAL = balance.budget.total;

/** The founder's two effects, or null. */
export const founderOf = (id) => (FOUNDERS.includes(id) ? { id, ...balance.founders[id] } : null);
const philosophyOf = (id) => balance.philosophies.list[PHILOSOPHIES.includes(id) ? id : "balanced"];

/** The six amounts, whole and within range; the neutral share where one is missing. */
export const budgetOf = (input) =>
  Object.fromEntries(BUDGET_ITEMS.map((key) => {
    const value = input?.[key];
    return [key, Number.isFinite(value) ? clamp(Math.round(value), balance.budget.min, balance.budget.max) : balance.budget.neutral];
  }));

export const budgetSpent = (budget) => BUDGET_ITEMS.reduce((sum, key) => sum + budget[key], 0);

/** A budget that adds up: anything over the total comes off the largest amounts (the form never sends one; an import may). */
const settledBudget = (input) => {
  const budget = budgetOf(input);
  while (budgetSpent(budget) > BUDGET_TOTAL) {
    const top = BUDGET_ITEMS.reduce((best, key) => (budget[key] > budget[best] ? key : best));
    budget[top] -= 1;
  }
  return budget;
};

/** Points over the neutral share. */
const over = (budget, key) => budget[key] - balance.budget.neutral;

/** One effect of the founder, over his advantage and his cost. */
const founderEffect = (founder, key, fallback) => founder?.advantage[key] ?? founder?.cost[key] ?? fallback;
const founderStaff = (founder, role) => (founder?.advantage.staff?.[role] ?? 0) + (founder?.cost.staff?.[role] ?? 0);

// ------------------------------------------------------------------- the car

/**
 * The first car's areas rearranged at the same overall rating: the pace areas are re-centred on the rating they had, and
 * the reliability and tyre care a philosophy adds are paid for in pace, at what `worth` says they are worth.
 */
export const philosophyCar = (car, id) => {
  const { worth } = balance.philosophies;
  const spec = philosophyOf(id);
  const reliability = clamp(car.reliability + spec.reliability, 5, 99);
  const paid = worth.reliability * (reliability - car.reliability) + worth.smoothness * spec.smoothness;
  const next = { ...car, reliability };
  PACE_AREAS.forEach((area) => {
    next[area] = clamp(car[area] + (spec.areas[area] || 0), 20, 100);
  });
  // Twice: an area against its limit leaves a little for the other two.
  for (let pass = 0; pass < 2; pass += 1) {
    const drift = carRatingOf(car) - paid - carRatingOf(next);
    PACE_AREAS.forEach((area) => {
      next[area] = clamp(next[area] + drift, 20, 100);
    });
  }
  return roundCar(next);
};

/** Pace, reliability and tyre care on one scale: what every philosophy keeps equal. */
export const overallOf = (car, id = "balanced") => {
  const { worth } = balance.philosophies;
  return carRatingOf(car) + worth.reliability * (car.reliability - 60) + worth.smoothness * philosophyOf(id).smoothness;
};

/** What is left of the founding philosophy: it fades like any advantage of the car (development.json nextYear.carry). */
const philosophyLeft = (team, year) => Math.pow(development.nextYear.carry, Math.max(0, year - (team.origin?.entered ?? year)));

/**
 * RF-DEV-01: inside each area, the part stats the philosophy favours, re-centred under the parts' weights so the four
 * areas the race reads do not move. Call it on freshly seeded designs (one per part).
 */
export const emphasiseParts = (team, year) => {
  const stats = philosophyOf(team.origin?.philosophy).stats;
  if (!team.parts || !Object.keys(stats).length) return;
  const left = philosophyLeft(team, year);
  const designs = Object.values(team.parts.designs);
  const mean = Object.fromEntries(AREA_LIST.map((area) => {
    let sum = 0;
    let total = 0;
    designs.forEach(({ part }) => Object.entries(partSpec(part).stats).forEach(([stat, weight]) => {
      if (statArea(stat) !== area) return;
      sum += weight * (stats[stat] || 0);
      total += weight;
    }));
    return [area, total ? sum / total : 0];
  }));
  designs.forEach((design) => Object.keys(design.stats).forEach((stat) => {
    design.stats[stat] = roundStat(design.stats[stat] + ((stats[stat] || 0) - mean[statArea(stat)]) * left);
  }));
};

/** RF-SIM-03: a car that is kind to its tyres helps its driver look after them. Any other team's skills come back as they are. */
export const ownTeamSkills = (team, year, skills) => {
  const extra = team.origin ? philosophyOf(team.origin.philosophy).smoothness : 0;
  return extra ? { ...skills, smoothness: clamp(skills.smoothness + extra * philosophyLeft(team, year), 1, 99) } : skills;
};

// ------------------------------------------------------------------ the team

/**
 * A team built from nothing. Its first car is placed in the field by how it was
 * funded; the engine it buys moves its power up or down; the drivers the player
 * picks are signed, and any taken from a real team leaves a seat the real team
 * fills from the market. Does not touch the world.
 */
export const buildCustomTeam = ({ world, custom, year }) => {
  const era = eraProfileFor(year);
  const backer = BACKERS[custom.backer] || BACKERS.corporate;
  const ratings = Object.values(world.teams).map((team) => carRatingOf(team.car)).sort((a, b) => a - b);
  const quantile = (q) => ratings[Math.round(clamp(q, 0, 1) * (ratings.length - 1))];
  const carRating = backer.carPercentile < 0 ? (ratings[0] ?? 60) - 1.5 : quantile(backer.carPercentile);
  const engines = enginesFor(year);
  const engine = engines.find((entry) => entry.id === custom.engineId) || engines[Math.floor(engines.length / 2)];
  let car = carFromRating({ carRating, reliability: era.finishRate, era, teamName: custom.name, year });
  car.power = clamp(car.power + engine.power, 20, 100);
  car.reliability = clamp(backer.reliability + engine.reliability, 5, 99);
  const budget = settledBudget(custom.budget);
  const philosophy = PHILOSOPHIES.includes(custom.philosophy) ? custom.philosophy : "balanced";
  if (custom.budget && ratings.length) {
    const { spreadPerPoint, behindTop, margin } = balance.budget.car;
    const spread = ratings[ratings.length - 1] - ratings[0];
    const ceiling = ratings[Math.max(0, ratings.length - behindTop)] - margin;
    const before = carRatingOf(car);
    const shift = Math.min(over(budget, "car") * spreadPerPoint * spread, ceiling - before);
    PACE_AREAS.forEach((area) => {
      car[area] = clamp(car[area] + shift, 20, 100);
    });
    car = roundCar(car);
  }
  if (philosophy !== "balanced") car = philosophyCar(car, philosophy);
  const name = String(custom.name || "OverCut Racing").trim().slice(0, 28) || "OverCut Racing";
  const hq = HEADQUARTERS.find((entry) => entry.id === custom.hq) || HEADQUARTERS[0];
  // Without a brand, the two colours the form always sent are the brand's; with one, the brand's are the team's.
  const color = custom.color || "#f2b705";
  const color2 = custom.color2 || "#10294f";
  const brand = brandForYear(custom.brand || { colors: { primary: color, secondary: color2 } }, year);
  return {
    id: `custom-${shortCode(name).toLowerCase()}-${year}`,
    name,
    short: (custom.short || shortCode(name)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || shortCode(name),
    color: custom.brand ? brand.colors.primary : color,
    color2: custom.brand ? brand.colors.secondary : color2,
    country: custom.country || hq.country,
    hq: hq.id,
    real: false,
    custom: true,
    brand,
    origin: { entered: year, founder: founderOf(custom.founder)?.id || null, philosophy, budget },
    car,
    devSlope: 0,
    prestige: backer.prestige,
    drivers: [],
    reserve: null,
    realPosition: null,
    engine: { id: engine.id, name: engine.name, price: engine.price, tier: engine.tier },
    backer: backer.id,
    facility: backer.facility,
  };
};

/** A brand cannot be founded after the season it races in. */
export const brandForYear = (input, year) => {
  const brand = normalizeBrand(input);
  return brand.founded > year ? { ...brand, founded: year } : brand;
};

/** What a driver signed at the founding earns (RF-STF-04): the founder may have a name among them. */
export const foundingSalary = (team, driver, year) => {
  const factor = founderEffect(founderOf(team.origin?.founder), "driverSalary", 1);
  const salary = driverSalary(driver.rating, team.prestige, year);
  return factor === 1 ? salary : roundMoney(salary * factor);
};

/**
 * RF-CAR-06, RF-STF-04: the drivers who will not join a team with no results behind it - the best rated and the best
 * paid of the grid (own-team.json drivers.outOfReach), and anyone without a race seat (retired, free, reserve or
 * prospect) rated as high as the lowest of them. Asked of the world before the new team signs anyone.
 */
export const outOfReachDrivers = (world) => {
  const grid = Object.values(world.drivers).filter((driver) => driver.status === "grid");
  const count = Math.ceil(grid.length * balance.drivers.outOfReach);
  const topBy = (value) => [...grid].sort((a, b) => value(b) - value(a) || a.id.localeCompare(b.id)).slice(0, count);
  const stars = [...topBy((driver) => driver.rating), ...topBy((driver) => driver.contract?.salary ?? 0)];
  const limit = Math.min(...stars.map((driver) => driver.rating));
  const seatless = Object.values(world.drivers).filter((driver) => driver.status !== "grid" && driver.rating >= limit);
  return new Set([...stars, ...seatless].map((driver) => driver.id));
};

/** The drivers a founding team really signs, of those it asked for: two at most, none out of its reach. */
export const foundingDrivers = (world, driverIds, closed = outOfReachDrivers(world)) => {
  return [...new Set(driverIds || [])].slice(0, 2).map((id) => world.drivers[id]).filter((driver) => driver && !closed.has(driver.id));
};

// ------------------------------------------------------- what the budget buys

/** Building levels after the budget (RF-HQ-01..03), and the levels a small base did not have to give up. */
const foundingLevels = (team, year) => {
  const levels = startingLevels(team, year);
  const missing = {};
  ["factory", "design"].forEach((item) => Object.entries(balance.budget[item].levels).forEach(([id, steps]) => {
    if (!levels[id]) return; // not invented yet
    const wanted = levels[id] + steps[team.origin.budget[item]];
    levels[id] = clamp(wanted, 1, HQ_MAX_LEVEL);
    if (wanted < 1) missing[id] = 1 - wanted;
  }));
  return { levels, missing };
};

/** A level there was nothing to save on is rented instead, so an empty item is never free. */
const rentOf = (missing, year) =>
  roundMoney(Object.entries(missing).reduce((sum, [id, count]) => sum + count * buildingSpec(id).upgradeCost[0], 0) * balance.budget.rentShare * moneyScale(year));

/** Rating points each head of department gains or loses. */
export const staffShiftOf = (origin) => {
  const founder = founderOf(origin?.founder);
  const shift = { technical: 0, engineering: 0, operations: 0, commercial: 0 };
  Object.keys(shift).forEach((role) => {
    shift[role] += founderStaff(founder, role);
    ["staff", "crew"].forEach((item) => {
      shift[role] += (balance.budget[item].perPoint[role] || 0) * over(origin.budget, item);
    });
  });
  return shift;
};

/** The opening cash of a new owner, before signing fees. */
export const foundingCash = (team, seasonIncome, year) => {
  const founder = founderOf(team.origin.founder);
  const share = (BACKERS[team.backer]?.balance ?? 0.5) + over(team.origin.budget, "cash") * balance.budget.cash.perPoint + founderEffect(founder, "cash", 0);
  const rent = rentOf(foundingLevels(team, year).missing, year);
  return Math.max(seasonIncome * share - rent, seasonIncome * balance.budget.cash.floor);
};

export const foundingConfidence = (team) => founderEffect(founderOf(team.origin.founder), "confidence", 0);
export const foundingReputation = (team) => founderEffect(founderOf(team.origin.founder), "reputation", 0);

/** The followers a new team starts with, in thousands. */
export const foundingFans = (team) =>
  Math.round((balance.fans.start[team.backer] ?? balance.fans.start.corporate) * founderEffect(founderOf(team.origin?.founder), "fans", 1));

const staffRating = (value) => clamp(Math.round(value), balance.budget.staff.min, balance.budget.staff.max);

/** Settle the founding choices on a career whose parts, staff, HQ and books have just been created. */
export const foundTeam = (career) => {
  const team = career.world.teams[career.teamId];
  const { levels } = foundingLevels(team, career.year);
  Object.entries(levels).forEach(([id, level]) => {
    career.hq.buildings[id].level = level;
  });
  syncFacility(career);
  Object.entries(staffShiftOf(team.origin)).forEach(([role, points]) => {
    const person = career.staff[role];
    if (!points || !person) return;
    person.rating = staffRating(person.rating + points);
    person.salary = staffSalary(person.rating, career.year);
  });
  emphasiseParts(team, career.year);
};

// ------------------------------------------------------------------- the form

const plain = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Is another team on this grid already called that (`name`), or shown like that on the timing tower (`short`)? */
export const nameTaken = (world, name, exceptId = null) => Object.values(world.teams).some((team) => team.id !== exceptId && plain(team.name) === plain(name));
export const shortTaken = (world, short, exceptId = null) => Object.values(world.teams).some((team) => team.id !== exceptId && team.short === String(short || "").toUpperCase());

/**
 * What the form should fix before the entry is sent: [{ id, level }], "error" stops it, "warning" only tells.
 * name-short, name-taken, short-taken, engine-era, founded-future, budget-over, budget-left, drivers-reach, drivers-missing.
 */
export const ownTeamIssues = ({ world, year, custom }) => {
  const issues = [];
  const add = (id, level = "error") => issues.push({ id, level });
  const name = String(custom.name || "").trim();
  if (name.length < balance.limits.nameMin) add("name-short");
  else if (nameTaken(world, name)) add("name-taken");
  if (shortTaken(world, custom.short || shortCode(name))) add("short-taken", "warning");
  if (custom.engineId && !enginesFor(year).some((engine) => engine.id === custom.engineId)) add("engine-era");
  if (custom.brand?.founded > year) add("founded-future", "warning");
  const spent = budgetSpent(budgetOf(custom.budget));
  if (spent > BUDGET_TOTAL) add("budget-over");
  if (spent < BUDGET_TOTAL) add("budget-left", "warning");
  const picked = [...new Set(custom.driverIds || [])].map((id) => world.drivers[id]).filter(Boolean);
  const closed = outOfReachDrivers(world);
  if (picked.some((driver) => closed.has(driver.id))) add("drivers-reach");
  if (picked.length < 2) add("drivers-missing", "warning"); // an empty seat is filled from the market
  return issues;
};

/**
 * Everything the choices give, before the career exists: nothing here draws a number or changes the world. The real start
 * differs only by the draw of each head of department (± a few points around `staff`).
 */
export const ownTeamPreview = ({ world, year, custom }) => {
  const team = buildCustomTeam({ world, year, custom });
  const field = Object.values(world.teams);
  const teamCount = field.length + 1;
  const rating = carRatingOf(team.car);
  const sponsors = sponsorIncome(team.prestige, year);
  const prize = prizeMoney(teamCount, teamCount, year);
  const seasonIncome = sponsors + prize;
  const drivers = foundingDrivers(world, custom.driverIds);
  const signing = drivers.reduce((sum, driver) => sum + (driver.status === "grid" && driver.contract ? roundMoney(driver.contract.salary * 0.8) : 0), 0);
  const { levels, missing } = foundingLevels(team, year);
  const base = startingStaffRating({ prestige: team.prestige, headquarters: HEADQUARTERS.find((entry) => entry.id === team.hq)?.staff ?? 0 });
  const staff = Object.fromEntries(Object.entries(staffShiftOf(team.origin)).map(([role, points]) => [role, staffRating(base + points)]));
  const races = world.races.length || 1;
  const costs = {
    engine: roundMoney(team.engine.price * moneyScale(year)),
    operations: operatingCostPerRace(team.prestige, races, year) * races,
    drivers: drivers.reduce((sum, driver) => sum + foundingSalary(team, driver, year), 0),
    staff: Object.values(staff).reduce((sum, value) => sum + staffSalary(value, year), 0),
    facilities: roundMoney(HQ_BUILDINGS.reduce((sum, { id, maintenancePerSeason }) => sum + (levels[id] ? maintenancePerSeason[levels[id] - 1] : 0), 0) * moneyScale(year)),
  };
  const fans = foundingFans(team);
  return {
    team,
    areas: Object.fromEntries(AREAS.map((area) => [area, team.car[area]])),
    rating: Math.round(rating * 10) / 10,
    position: 1 + field.filter((other) => carRatingOf(other.car) >= rating).length,
    teams: teamCount,
    budget: { points: team.origin.budget, spent: budgetSpent(team.origin.budget), total: BUDGET_TOTAL, left: BUDGET_TOTAL - budgetSpent(team.origin.budget) },
    income: { sponsors, prize, merchandising: roundMoney(fans * 1000 * balance.fans.spendPerFan * moneyScale(year)), total: seasonIncome },
    cash: { balance: roundMoney(foundingCash(team, seasonIncome, year) - signing), signing, rent: rentOf(missing, year) },
    costs: { ...costs, total: Object.values(costs).reduce((sum, value) => sum + value, 0) },
    facilities: levels,
    staff,
    fans,
    issues: ownTeamIssues({ world, year, custom }),
  };
};
