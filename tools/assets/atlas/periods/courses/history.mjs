// RF-3D-02/03. Demolished courses mapped in OpenHistoricalMap (CC0).
// Kept beside the present road map; locate.py reads both.
// node periods/courses/history.mjs ID ...
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
const at = p => fileURLToPath(new URL(p, import.meta.url));
const out = at("../../../.cache/atlas-courses/ohm/");
mkdirSync(out, { recursive: true });
const ids = process.argv.slice(2).map(Number);
const db = new DatabaseSync(at("../../../.cache/f1db/f1db.db"), { readOnly: true });
await Promise.all(JSON.parse(readFileSync(at("venues.json"))).venues.filter(v => ids.includes(v.id)).map(async ({ id, venue }) => {
  const c = db.prepare("select latitude lat, longitude lon, length km from circuit where id=?").get(venue);
  const { a, b } = db.prepare("select min(year) a, max(year) b from race where circuit_id=?").get(venue);
  const q = `[out:json][timeout:50];way(around:${Math.round(1200 + c.km * 500)},${c.lat},${c.lon})["highway"="raceway"];out tags geom;`;
  const res = await fetch("https://overpass-api.openhistoricalmap.org/api/interpreter", { method: "POST",
    body: new URLSearchParams({ data: q }), headers: { "User-Agent": "geographic-catalogue/2.0" }, signal: AbortSignal.timeout(55000) });
  const elements = (await res.json()).elements.filter(({ tags: t }) =>
    (parseInt(t.start_date) || 0) <= b && (parseInt(t.end_date) || 9999) >= a);
  writeFileSync(out + id + ".json", JSON.stringify(elements));
  console.log(id, venue, a, b, elements.length);
}));
