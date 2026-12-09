/**
 * INC-4 (INCIDENTS §4.6; RF-STF-05, RF-SIM-09): the driver's form through a career and in a race.
 *
 *   driver.form   { streak, incidents, pressure }  saved with the career (v6)
 *     streak      results against expectation (grid → flag) over the last races, decaying
 *     incidents   own recent incidents (spins, trips off, touches, crashes), decaying
 *     pressure    the last race's pressure (team-mate ahead, contract year, board, home race)
 *   driver.morale (already there) drifts back to its baseline after every race (RF-STF-05).
 *
 * Before a race each entrant gets a raw risk `{ mistake, contact }` (formRiskOf); the race normalises
 * them to a field mean of 1 (normaliseFormRisk), so the era's mistake and contact rates calibrated against
 * f1db stay where they are and form only moves who makes them. In the race, a spin, a trip off or a touch
 * leaves a tilt that raises the next mistake's chance and fades lap by lap (same rule in both modes, no draws).
 *
 * Every number is in data/balance/driver-attributes.json effects.form.driverForm (RNF-07). Pure and
 * deterministic (RNF-05).
 */

import BALANCE from "../../data/balance/driver-attributes.json";

const F = BALANCE.effects.form.driverForm;

const clamp = (value, lo, hi) => (value < lo ? lo : value > hi ? hi : value);
const round3 = (value) => Math.round(value * 1000) / 1000;

export const FORM_BALANCE = F;

export const defaultForm = () => ({ streak: 0, incidents: 0, pressure: 0 });

/** A driver's form, created if missing (saves before v6, invented drivers). */
export const ensureForm = (driver) => {
  if (!driver) return null;
  if (!driver.form || typeof driver.form !== "object") driver.form = defaultForm();
  const form = driver.form;
  ["streak", "incidents", "pressure"].forEach((key) => {
    if (!Number.isFinite(form[key])) form[key] = 0;
  });
  return form;
};

/** Read-only form (no mutation): the driver's or the default. */
export const formOf = (driver) => (driver?.form && Number.isFinite(driver.form.streak) ? driver.form : defaultForm());

/**
 * The pressure on a driver this race: a team-mate on a better run, the last year of his contract, a board
 * about to lose patience (the player's drivers only), his home race.
 */
export const pressureOf = ({ driver, mate = null, year, boardConfidence = null, country = null }) => {
  const p = F.pressure;
  const own = formOf(driver);
  let value = 0;
  if (driver?.contract && Number.isFinite(driver.contract.until) && driver.contract.until <= year) value += p.contractYear;
  if (mate) value += p.teamMate * Math.max(0, formOf(mate).streak - own.streak);
  if (Number.isFinite(boardConfidence) && boardConfidence < p.board.below) value += p.board.value;
  if (driver?.nat && country && String(driver.nat).toLowerCase() === String(country).toLowerCase()) value += p.home;
  return round3(clamp(value, 0, p.max));
};

/** The raw risk factors a driver brings to a race (before the field's normalisation). */
export const formRiskOf = (driver, pressure = 0) => {
  const form = formOf(driver);
  const morale = Number.isFinite(driver?.morale) ? driver.morale : F.morale.baseline;
  const m = F.mistake;
  const c = F.contact;
  return {
    mistake: round3(clamp(1 - m.streak * form.streak + (m.morale * (F.morale.baseline - morale)) / 10 + m.incidents * form.incidents, m.range[0], m.range[1])),
    contact: round3(clamp(1 + c.pressure * pressure + c.desperation * Math.max(0, -form.streak), c.range[0], c.range[1])),
  };
};

/** In createRace: each car's formMistake / formContact, its raw risk over the field's mean (mean 1). */
export const normaliseFormRisk = (cars) => {
  if (!cars.length) return;
  const mean = (key) => cars.reduce((sum, car) => sum + (car.formRisk?.[key] ?? 1), 0) / cars.length || 1;
  const mistake = mean("mistake");
  const contact = mean("contact");
  cars.forEach((car) => {
    car.formMistake = round3((car.formRisk?.mistake ?? 1) / mistake);
    car.formContact = round3((car.formRisk?.contact ?? 1) / contact);
  });
};

/**
 * After a race: the streak and recent incidents of one driver. `row` is his classification row (`grid`,
 * `position`, `status`), `ownIncidents` the spins, trips off and touches he had.
 */
export const formAfterRace = (driver, { row, ownIncidents = 0, pressure = 0 }) => {
  const form = ensureForm(driver);
  if (!form || !row) return form;
  const s = F.streak;
  let delta = 0;
  if (row.status === "finished") {
    const grid = Number.isFinite(row.grid) && row.grid > 0 ? row.grid : row.position;
    delta = clamp((grid - row.position) * s.perPlace, -s.deltaMax, s.deltaMax);
  } else if (row.status === "accident" || row.status === "collision") delta = s.dnfOwn;
  form.streak = round3(clamp(form.streak * s.decay + delta, s.clip[0], s.clip[1]));
  form.incidents = round3(clamp(form.incidents * F.incidents.decay + ownIncidents, 0, F.incidents.max));
  form.pressure = round3(pressure);
  return form;
};

/** RF-STF-05: morale drifts back towards its baseline after every race. */
export const moraleDrift = (driver) => {
  if (!driver || !Number.isFinite(driver.morale)) return;
  driver.morale = Math.round((driver.morale + (F.morale.baseline - driver.morale) * F.morale.towardBaseline) * 100) / 100;
};

/** The own incidents of each car in a race's events (spins, trips off, touches, crashes). */
export const ownIncidentsOf = (events = []) => {
  const out = {};
  const add = (id) => {
    if (id) out[id] = (out[id] || 0) + 1;
  };
  events.forEach((event) => {
    if (event.type === "mistake" && (event.kind === "spin" || event.kind === "wide")) add(event.carId);
    else if (event.type === "contact") add(event.carId);
    else if (event.type === "dnf" && (event.reason === "accident" || event.reason === "collision")) add(event.carId);
  });
  return out;
};

// ------------------------------------------------------------------ in the race (tilt)

/** A lap goes by: the tilt fades (called once per car and lap before its mistake roll). */
export const fadeTilt = (car) => {
  if (!(car.tilt > 0)) return;
  car.tilt = car.tilt * F.tilt.decayPerLap;
  if (car.tilt < 0.01) car.tilt = 0;
};

/** A spin, a trip off or a touch: the driver is rattled. */
export const addTilt = (car) => {
  if (!car || car.tilt === undefined) return;
  car.tilt = Math.min(F.tilt.max, (car.tilt || 0) + F.tilt.gain);
};

/** The mistake factor of form and tilt (1 for a car outside a race, e.g. a session). */
export const formMistakeFactorOf = (car) => {
  if (!car || car.tilt === undefined) return car?.formMistake ?? 1;
  return (car.formMistake ?? 1) * (1 + car.tilt) * F.tilt.norm;
};
