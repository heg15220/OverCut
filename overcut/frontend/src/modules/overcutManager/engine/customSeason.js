/** RF-CAR-01/02/03/05, RF-STF-02. Lazy championship editor data. F1DB IDs, never
 * display names, identify both seats and layouts. Only selected packs are loaded. */
import { seasonDriverRating } from "../../overcutTrayectoria/engine/world";
import { circuitProfile } from "../../overcutTrayectoria/engine/circuits";
import { makeDriver } from "./world";
import { packCalendar, selectableTeams, worldForSeason } from "./packs/packWorld";
import { ensureSeasonPacks } from "./packs/seasonPacks";
import { atlasRace } from "./atlasRace";
import pitLanes from "../data/atlasPitLanes.json";
import { circuitFor } from "./venue";
import { layoutBySite, siteByLayout } from "./atlasGrandPrix";
import { catalog, loadSite } from "../components/atlas/atlasData";
import archive from "../data/customCatalog.json";
import balance from "../data/balance/custom-season.json";

export const drivers = Object.entries(archive.drivers).map(([id, d]) => ({ id, ...d }));
export const byDriver = archive.drivers;
export const presets = balance.presets;
export const maxLaps = balance.maxLaps;
export const tracks = [
  ...Object.values(archive.layouts),
  ...catalog.map(a => ({
    id: "atlas-" + a.id, atlasId: a.id, name: a.name, country: a.country?.toLowerCase(), type: a.kind,
    km: (a.measured || a.length) / 1000, surface: a.surface,
    laps: Math.min(maxLaps, Math.ceil(balance.distanceKm * 1000 / (a.measured || a.length))),
    disabled: !a.available ? "missing" : a.kind === "hill" ? "open" : null,
  })),
].sort((a,b) => a.name.localeCompare(b.name) || (b.year || 0) - (a.year || 0));
export const byTrack = Object.fromEntries(tracks.map(track => [track.id, track]));
export const maxRounds = tracks.filter(track => !track.disabled).length;
export const closestYear = (id, year) => byDriver[id].years.reduce((a,b) => Math.abs(b-year) < Math.abs(a-year) ? b : a);
// Older offline saves can contain rounds without a catalog layout.
export const baseCalendar = world => world.races.filter(r => byTrack[r.layoutId]?.id)
  .map(r => ({ id:r.layoutId, laps:r.fullLaps ?? r.laps, sprint:!!r.sprint }));
export function baseGrid(world) {
  // One-car entrants can be filled from the generated junior pool by
  // fillEmptySeats. Use a real, unassigned contemporary instead in this editor.
  const teams = selectableTeams(world);
  const used = new Set(teams.flatMap(team=>team.drivers));
  const free = drivers.filter(d=>d.years.includes(world.year) && !used.has(d.id));
  return teams.map(team => ({
    id:team.id, seats:[0,1].map(i => {
      const current = team.drivers[i];
      const id = byDriver[current] ? current : free.shift()?.id || drivers.find(d=>!used.has(d.id)).id;
      used.add(id);
      return {id, year:closestYear(id,world.year)};
    }),
  }));
}

// Replacing an assigned driver exchanges the two seats. Changing vintage in
// place never evicts a second driver.
export function assignSeat(grid, teamId, index, pick) {
  const prior = grid.find(entry => entry.id === teamId).seats[index];
  return grid.map(entry => ({ ...entry, seats:entry.seats.map((seat,i) =>
    entry.id === teamId && i === index ? pick : seat.id === pick.id ? prior : seat) }));
}

export function basePoints(world) {
  const {race, sprint, pole, fastestLap, doubleLastRace} = world.regulations.pointsScheme;
  return {race:[...race], sprint:[...sprint], pole, fastestLap, doubleLastRace, requiresTopTen:true};
}

function driverSnapshot({id, year}, worlds, seed) {
  const info = byDriver[id];
  const trained = info.packs?.includes(year) && worlds[year].drivers[id];
  if (trained) return { ...trained, sourceYear:year };
  const age = year - info.born;
  const rating = seasonDriverRating({careerRating:info.rating, seasonsRaced:info.years.indexOf(year), age});
  return { ...makeDriver({id, name:info.name, nat:info.nat, age, rating, careerRating:info.rating, year, seed}), sourceYear:year };
}

export { atlasRace };

// RF-3D-03, RNF-06, §7.2. Only unstarted weekends may adopt a newer
// surveyed centreline. A missing offline chunk leaves its saved path usable.
export async function refreshAtlasRounds(career, fetchSite = loadSite) {
  if (!(career?.customSeason || career?.world?.customCalendar) || !career.world?.races) return;
  const next = career.round + (career.weekend?.round === career.round ? 1 : 0);
  const pending = career.world.races.slice(next).filter(race => {
    if (!race.atlasId) return false;
    const row = catalog.find(s => s.id === race.atlasId);
    return row?.available && row.kind !== "hill" && (!row.revision || row.revision !== race.atlasRevision ||
      !race.atlasElevationCm?.length || pitLanes[row.id]?.hash !== race.atlasPit?.hash);
  });
  async function load() {
    while (pending.length) {
      const race = pending.shift();
      try {
        const site = await fetchSite(race.atlasId);
        if (!site.closed || site.id !== race.atlasId) continue;
        const updated = { ...race, ...atlasRace(site) };
        if (!race.refLaps) updated.baseLap = Math.round(circuitFor(updated,career.year).simulatedLap * 100) / 100;
        Object.assign(race, updated);
      } catch {
        // Preserve the saved geometry for a later retry.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, pending.length) }, load));
}

async function makeRound({id, laps, sprint}, index, world, count, fetchSite) {
  const track = byTrack[id];
  const year = world.year;
  const historical = world.races.find(r => r.layoutId === id);
  // Match climate and evening schedule to the GP, even for an Atlas pick.
  const venue = track.venue || archive.layouts[layoutBySite[track.atlasId]]?.venue;
  const event = { round:index+1, layoutId:id, circuitId:venue || id, name:track.name,
    place:track.place || track.name, country:track.country, laps, date:track.date || year + "-01-01",
    lengthKm:track.km, circuitType:track.atlasId ? (track.type === "street" ? "STREET" : "RACE") : track.type };
  const [basis] = packCalendar({ pack:{year:track.year || year, entries:[], calendar:[event]}, reference:{racesByYear:{}} });
  const race = { ...(historical || basis), name:track.name, circuit:track.ref || null, layoutYear:track.year,
    laps, sprint:!!sprint, round:index+1, qualifyingFormat:world.regulations?.qualifyingFormats.find(f=>f !== "SPRINT_RACE"),
    date:new Date(Date.UTC(year, 1, 1 + Math.round(320 * index / Math.max(1,count-1)))).toISOString().slice(0,10) };
  race.personalized = true;
  delete race.fullLaps; // the length of the career is applied to the finished calendar
  delete race.entries;
  if (!historical && track.gp) {
    const { overtaking, power, aero, attrition, rain, prestige } = circuitProfile(track.gp);
    race.profile = { overtaking, power, aero, attrition, rain, prestige };
  }
  if (sprint) race.sprintLaps = Math.max(1, Math.ceil(laps * balance.sprintKm / balance.distanceKm));
  else delete race.sprintLaps;
  const modelSite = track.atlasId || siteByLayout[id];
  if (modelSite) Object.assign(race,atlasRace(await fetchSite(modelSite)));
  else if (track.path) race.customPath = track.path;
  // A round of that season keeps its real reference lap on the Atlas path.
  if (!race.refLaps) race.baseLap = Math.round(circuitFor(race,year).simulatedLap * 100) / 100;
  return race;
}

export const validPoints = scheme => Array.isArray(scheme.race) && scheme.race.length > 0 &&
  Array.isArray(scheme.sprint) && scheme.race.some(p => p > 0) &&
  [...scheme.race,...scheme.sprint,scheme.fastestLap,scheme.pole].every(n=>Number.isInteger(n) && n>=0 && n<=999);

// RF-CAR-02/03/06. Keep the editor and its catalog lazy even in a multi-year career.
export const validCalendar = (world, calendar, points = world.regulations?.pointsScheme) =>
  Array.isArray(calendar) && calendar.length > 0 && calendar.length <= maxRounds &&
  calendar.every(r => byTrack[r?.id]?.id && !byTrack[r.id].disabled &&
    Number.isInteger(r.laps) && r.laps >= 1 && r.laps <= maxLaps &&
    (!r.sprint || (world.year >= 2021 && (!points || points.sprint.length > 0))));

async function buildRounds(world, calendar, fetchSite) {
  const races = [];
  // Bound simultaneous lazy imports on long calendars.
  for (let i=0;i<calendar.length;i+=6) {
    const batch = calendar.slice(i,i+6).map((round,k)=>makeRound(round,i+k,world,calendar.length,fetchSite));
    races.push(...await Promise.all(batch));
  }
  return races;
}

// Each stop on the career timeline needs its own day (1 February + 320 days).
export const careerRoundLimit = Math.min(maxRounds, 321);
export async function prepareCareerCalendar(world, calendar, fetchSite = loadSite) {
  if (!validCalendar(world, calendar) || calendar.length > careerRoundLimit) throw Error("invalid-calendar");
  return buildRounds(world, calendar, fetchSite);
}

export async function prepareCustomSeason(context, {world, seed, grid, calendar, points, teamId, name}, fetchSite = loadSite) {
  const {year} = world;
  const seats = grid.flatMap(entry=>entry.seats);
  if (!name.trim()) throw Error("missing-title");
  if (!grid.some(entry=>entry.id===teamId) || grid.length<2 || new Set(grid.map(t=>t.id)).size!==grid.length ||
      grid.some(entry=>!world.teams[entry.id] || world.teams[entry.id].partial || entry.seats.length!==2) ||
      new Set(seats.map(d=>d.id)).size!==seats.length ||
      seats.some(d=>!byDriver[d.id]?.years.includes(d.year))) throw Error("invalid-grid");
  if (!validCalendar(world, calendar, points)) throw Error("invalid-calendar");
  if (!validPoints(points)) throw Error("invalid-points");
  const years = [...new Set(seats.filter(d=>byDriver[d.id].packs?.includes(d.year)).map(d=>d.year))];
  if ((await ensureSeasonPacks(context,years)).some(pack=>!pack)) throw Error("missing-pack");
  const worlds = { [year]:world };
  for (const y of years) if (!worlds[y]) worlds[y] = worldForSeason({...context,year:y,seed});
  const races = await buildRounds(world, calendar, fetchSite);
  return {
    name:name.trim().slice(0,48), races,
    grid:grid.map(entry=>({id:entry.id, drivers:entry.seats.map(d=>driverSnapshot(d, worlds, seed))})),
    points:{...points, personalized:true, constructorsBestCarOnly:false, bestResults:null},
  };
}
