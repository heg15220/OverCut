/** RF-WKD-01, RF-3D-04. A single fallback for the HUD and the solar clock.
 * Preserve the race key (UTC) used for weather, saves and championship data. */
import starts from "../data/circuits/eveningStarts.json";
import sites from "../data/circuits/sites.json";

export const eveningStart = (ref, date) => {
  const id = sites.aliases[ref] || ref;
  const race = starts.races[date];
  if (race && race[0] === id) return race[1];
  // The Strip GP changed start time. A career may not carry the full
  // weekend schedule, even when f1db has a time for the race itself.
  if (id !== "las-vegas" || !date) return null;
  const rows = sites.races[String(date).slice(0, 4)] || [];
  return rows.find(row => row[0] === id && row[1] === date && row[3] === "f1db")?.[2] ?? null;
};

const hmToSec = text => {
  const match = typeof text === "string" && /^(\d{1,2}):(\d{2})/.exec(text);
  return match && +match[1] < 24 && +match[2] < 60 ? +match[1] * 3600 + +match[2] * 60 : null;
};

// RF-WKD-01, RF-SIM-11. The HUD, thermal solver and renderer all run
// from the same civil time. A practice session supplies its own date.
export function raceSchedule(race) {
  for (const session of Array.isArray(race?.sessions) ? race.sessions : []) {
    if (session?.kind !== "race") continue;
    const startSec = hmToSec(session.startLocal);
    if (startSec !== null) return { startSec, source: "pack" };
  }
  const ref = race?.packCircuitId || race?.circuitId || race?.circuit;
  const startSec = hmToSec(eveningStart(ref, race?.date));
  return startSec === null ? null : { startSec, source: "schedule" };
}

export function raceCivilDate(id, date, hour, offset) {
  if (id !== "las-vegas" || hour - offset < 24 || !Number.isFinite(offset)) return date;
  const rows = sites.races[String(date).slice(0, 4)] || [];
  if (!rows.some(row => row[0] === id && row[1] === date)) return date;
  return new Date(Date.parse(date + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
}
