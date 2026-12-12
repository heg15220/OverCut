/**
 * RF-3D-02/03, RNF-03/04, SRS §7.2. Offline OSM centreline inputs only.
 * node tools/assets/atlas/osm.mjs [site ids ...]
 * Results are ignored build inputs. Preserve attribution if exporting derived
 * data. A successful empty result is distinct from a failed download.
 */
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const folder = fileURLToPath(new URL("../.cache/atlas/osm/", import.meta.url));
const sites = JSON.parse(await readFile(new URL("sites.json", import.meta.url)));
const selected = new Set(process.argv.slice(2).map(Number));
const endpoint = "https://overpass-api.de/api/interpreter";
const attribution = "© OpenStreetMap contributors";
const licence = "https://www.openstreetmap.org/copyright";
const agent = "OverCut-Atlas/1.0 (offline circuit geometry; https://github.com/heg15220/OverCut)";

function bounds(site) {
  // A closed course fits in a disc of radius half its length around any
  // point of the track. Allow for approximate venue coordinates as well.
  const length = site.length || 2000;
  const radius = site.kind === "hill" ? length : Math.max(900, length / 2 + 450);
  const dy = radius / 111000;
  const dx = dy / Math.cos((site.lat * Math.PI) / 180);
  return [site.lat - dy, site.lon - dx, site.lat + dy, site.lon + dx].map((v) => Number(v.toFixed(6)));
}

const contains = ([s, w, n, e], p) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;
const nodesIn = (box, way) => way.geometry.some((p) => p && contains(box, p));

function selector(site, tag) {
  const box = site.box.join(",");
  if (site.kind === "hill") return 'way["highway"]["name"~"Washington Auto Road",i](' + box + ");";
  return 'way["highway"="' + tag + '"](' + box + ");";
}

async function download(batch, tag) {
  const clauses = new Set(batch.map((site) => selector(site, tag)));
  const query = "[out:json][timeout:60];(" + [...clauses].join("") + ");out geom;";
  const url = new URL(endpoint);
  url.searchParams.set("data", query);
  const response = await fetch(url, {
    headers: { "User-Agent": agent, Accept: "application/json" },
    signal: AbortSignal.timeout(90000),
  });
  const raw = await response.text();
  if (!response.ok || !raw.trimStart().startsWith("{")) {
    throw new Error(
      "Overpass " +
        response.status +
        " " +
        raw
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .slice(0, 750),
    );
  }
  const input = JSON.parse(raw);
  if (input.remark || !Array.isArray(input.elements))
    throw new Error(input.remark || "No elements in Overpass response");
  const ways = input.elements.filter((way) => way.type === "way" && way.geometry?.length > 1);
  console.log(
    "Batch " + batch.map((s) => s.id).join(",") + " • " + ways.length + " ways • " + raw.length + " bytes",
  );
  for (const site of batch) {
    const matches = ways.filter(
      (way) =>
        nodesIn(site.box, way) &&
        (site.kind === "hill" ? /Washington Auto Road/i.test(way.tags.name) : way.tags.highway === tag),
    );
    const elements = [...(site.elements || []), ...matches];
    const record = {
      version: input.version,
      generator: input.generator,
      osm3s: input.osm3s,
      provenance: {
        attribution,
        licence,
        endpoint,
        bbox: site.box,
        latitude: site.lat,
        longitude: site.lon,
        queries: [...(site.queries || []), selector(site, tag)],
        retrievedAt: new Date().toISOString(),
      },
      elements,
    };
    const file = join(folder, site.id + ".json");
    await writeFile(file + ".part", JSON.stringify(record));
    await rename(file + ".part", file);
    console.log("  " + site.id + " " + site.name + ": " + elements.length + " ways");
  }
}

async function pending(tag) {
  const jobs = [];
  for (const site of sites) {
    if (selected.size && !selected.has(site.id)) continue;
    if (site.kind === "fictional" || !Number.isFinite(site.lat) || !Number.isFinite(site.lon)) continue;
    const box = bounds(site);
    let cached;
    try {
      cached = JSON.parse(await readFile(join(folder, site.id + ".json")));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const valid =
      cached && cached.provenance.latitude === site.lat && cached.provenance.longitude === site.lon;
    if (tag === "raceway") {
      if (!valid) jobs.push({ ...site, box });
    } else if (
      valid &&
      site.kind === "offroad" &&
      cached.elements.length < 2 &&
      cached.provenance.queries.length < 2
    ) {
      jobs.push({ ...site, box, elements: cached.elements, queries: cached.provenance.queries });
    }
  }
  // Nearby versions of a circuit share a batch so duplicate clauses collapse.
  return jobs.sort((a, b) => a.lon - b.lon || a.lat - b.lat);
}

await mkdir(folder, { recursive: true });
let requests = 0;
for (const tag of ["raceway", "track"]) {
  const jobs = await pending(tag);
  console.log("Pending " + tag + ": " + jobs.length);
  for (let i = 0; i < jobs.length; i += 10) {
    if (requests++) await sleep(3500);
    const batch = jobs.slice(i, i + 10);
    try {
      await download(batch, tag);
    } catch (error) {
      if (!/Overpass 50[234]|timeout|timed out|fetch failed/i.test(error.message)) throw error;
      console.warn("Temporary Overpass error. Waiting 20 s before a single retry.", error.message);
      await sleep(20000);
      await download(batch, tag);
    }
  }
}
