/**
 * RF-3D-02/03, RNF-03/04, SRS §7.2. Look for former speedways in
 * historical OSM snapshots and for alternate sports-area tagging.
 * This is a separate cache. A stadium outline is NOT a racing line.
 */
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const folder = fileURLToPath(new URL("../.cache/atlas/osm-extra/", import.meta.url));
const sites = JSON.parse(await readFile(new URL("sites.json", import.meta.url)));
const endpoint = "https://overpass-api.de/api/interpreter";
const agent = "OverCut-Atlas/1.0 (offline circuit geometry; https://github.com/heg15220/OverCut)";

const selections = [
  ["2018-06-01T00:00:00Z", [84, 114, 130, 136, 145]],
  [null, [15, 39, 50, 74, 84, 114, 130, 136, 145]],
  [null, [15, 39, 50, 74], "rings"],
];

function venue(site) {
  const d = Math.max(850, site.length / 2 + 450) / 111000;
  const w = d / Math.cos((site.lat * Math.PI) / 180);
  const box = [site.lat - d, site.lon - w, site.lat + d, site.lon + w].map((x) => Number(x.toFixed(6)));
  const tags = [
    '[~"^(highway|disused:highway|abandoned:highway|demolished:highway|was:highway|removed:highway)$"~"^raceway$"]',
    '["leisure"~"^(track|stadium|sports_centre)$"]',
    '["sport"~"motor|kart|speedway"]',
    '["name"~"speedway|raceway|motorsport|race track|racetrack",i]',
  ];
  if (site.id === 74) tags.push('["building"]["name"~"Expo|SageNet|QuikTrip|Exchange",i]');
  return { ...site, box, clauses: tags.map((tag) => "way" + tag + "(" + box.join(",") + ");") };
}

async function download(date, batch) {
  const prefix = date ? '[date:"' + date + '"]' : "";
  const parts = new Set(batch.flatMap((s) => s.clauses));
  const q = "[out:json][timeout:90]" + prefix + ";(" + [...parts].join("") + ");out geom;";
  const url = new URL(endpoint);
  url.searchParams.set("data", q);
  const result = await fetch(url, {
    headers: { "User-Agent": agent, Accept: "application/json" },
    signal: AbortSignal.timeout(105000),
  });
  const raw = await result.text();
  if (!result.ok || !raw.trimStart().startsWith("{")) {
    throw Error(
      "Overpass " +
        result.status +
        " " +
        raw
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .slice(0, 400),
    );
  }
  const input = JSON.parse(raw);
  if (input.remark || !Array.isArray(input.elements))
    throw Error(input.remark || "No elements in Overpass response");
  for (const site of batch) {
    const [south, west, north, east] = site.box;
    const intersects = (w) =>
      w.geometry?.some((p) => p && p.lat >= south && p.lat <= north && p.lon >= west && p.lon <= east);
    const elements = input.elements.filter((w) => intersects(w) || w.members?.some(intersects));
    const data = {
      ...input,
      provenance: {
        endpoint,
        date,
        retrievedAt: new Date().toISOString(),
        queries: site.clauses,
        attribution: "© OpenStreetMap contributors",
        licence: "https://www.openstreetmap.org/copyright",
      },
      elements,
    };
    await writeFile(site.file + ".part", JSON.stringify(data));
    await rename(site.file + ".part", site.file);
    console.log(
      site.id,
      site.name,
      date || "present",
      elements.length,
      elements.filter((w) => w.tags?.highway === "raceway").length,
    );
  }
}

await mkdir(folder, { recursive: true });
let requests = 0;
for (const [date, ids, name] of selections) {
  const batch = [];
  for (const id of ids) {
    const site = venue(sites.find((s) => s.id === id));
    if (name === "rings") {
      // Sporting surfaces in OpenFreeMap appear as points because they
      // represent OSM multipolygons. Keep their inner/outer roles in OSM.
      const queries = {
        15: "rel(3225375);",
        39: "rel(12019794);",
        50: 'way["highway"~"track|service"](40.7378,-88.5163,40.7422,-88.5120);',
        74: 'way["building"](36.1338,-95.9330,36.1354,-95.9286);',
      };
      site.clauses = [queries[id]];
    }
    site.file = join(folder, id + "-" + (name || date?.slice(0, 4) || "now") + ".json");
    try {
      const prior = JSON.parse(await readFile(site.file));
      if (JSON.stringify(prior.provenance.queries) === JSON.stringify(site.clauses)) continue;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    batch.push(site);
  }
  if (!batch.length) continue;
  if (requests++) await sleep(4000);
  try {
    await download(date, batch);
  } catch (error) {
    console.error("Could not retrieve " + (date || "present") + " data:", error.message);
    process.exitCode = 1;
  }
}
