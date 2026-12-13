/** RF-3D-04 RF-SIM-11 RNF-05/07, SRS §7.2.
 * Civil offsets at local noon from tools/assets/atlas/sun_sites.py.
 * A custom round's date belongs to the player, independently of any GP.
 * No Date, Intl, live network or GPU state affects this lookup.
 */
import table from "../data/atlasSun.json";

const venueNumber = value => typeof value === "number" ? value : Number(/^atlas-([1-9]\d*)$/.exec(value)?.[1]);
export const isIndoorAtlas = value => table.indoor.includes(venueNumber(value));

function offsetFor(tz, date) {
  const match = /^(\d{4})-(\d\d)-(\d\d)(?:T.*)?$/.exec(date);
  if (!match || +match[1] < table.first || +match[1] > table.last) return null;
  const day = +match[1] * 10000 + +match[2] * 100 + +match[3];
  const rows = table.zones[tz];
  let lo = 0, hi = rows.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][0] > day) hi = mid;
    else lo = mid;
  }
  return rows[lo][1] / 60;
}

export function atlasSunSite(value, date) {
  const id = venueNumber(value);
  const point = table.sites[id];
  if (!point) return null;
  const [lat, lon, tz] = point;
  return { circuitId: "atlas-" + id, lat, lon, tz, date: date ?? null,
    startLocal: null, startSource: null, tzHours: offsetFor(tz, date), indoor: isIndoorAtlas(id) };
}
