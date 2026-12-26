// RF-3D-02/03 RNF-04. Road and racing ways around each former Grand Prix
// venue, © OpenStreetMap contributors (ODbL). Offline preparation only.
// node periods/courses/fetch.mjs [ID ...]
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
const at = p => fileURLToPath(new URL(p, import.meta.url));
const out = at("../../../.cache/atlas-courses/osm/");
mkdirSync(out, { recursive: true });
const only = process.argv.slice(2).map(Number);
const db = new DatabaseSync(at("../../../.cache/f1db/f1db.db"), { readOnly: true });
const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
for (const { id, venue } of JSON.parse(readFileSync(at("venues.json"))).venues) {
  if ((only.length && !only.includes(id)) || existsSync(out + id + ".json")) continue;
  const c = db.prepare("select latitude lat, longitude lon from circuit where id=?").get(venue);
  const km = db.prepare("select max(length) km from circuit_layout where circuit_id=?").get(venue).km;
  const r = Math.min(km * 420 + 900, 9000), dy = r / 111200, dx = dy / Math.cos(c.lat * Math.PI / 180);
  const box = [c.lat - dy, c.lon - dx, c.lat + dy, c.lon + dx].map(v => v.toFixed(5)).join(",");
  const roads = km > 12 ? "motorway|trunk|primary|secondary|tertiary|unclassified" :
    "motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|unclassified|residential|service|track|pedestrian|cycleway|footway|path|living_street|road";
  const query = `[out:json][timeout:90];(way["highway"~"^(raceway|${roads})$"](${box});way["abandoned:highway"](${box});way["disused:highway"](${box});way["historic"](${box});way["leisure"="track"](${box});way["aeroway"~"^(runway|taxiway)$"](${box}););out tags geom;`;
  for (let i = 0; ; i++) try {
    const res = await fetch(hosts[(i + 2) % 3], { method: "POST", body: new URLSearchParams({ data: query }),
      headers: { "User-Agent": "geographic-catalogue/2.0", Accept: "application/json" }, signal: AbortSignal.timeout(100000) });
    const text = await res.text();
    if (!res.ok || text[0] !== "{") throw Error(res.status + " " + text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 120));
    const data = JSON.parse(text);
    if (data.remark) throw Error(data.remark);
    writeFileSync(out + id + ".json", JSON.stringify({ id, venue, ...c, km, r, elements: data.elements }));
    console.log(id, venue, data.elements.length, data.elements.filter(w => w.tags?.highway === "raceway").length);
    break;
  } catch (e) {
    if (i === 5) { console.log("FAILED", id, venue, e.message); break; }
    await wait(5000 * (i + 1));
  }
  await wait(1500);
}
