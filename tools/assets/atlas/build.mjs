// SRS §7.2 RF-3D-02/03 RNF-02/05/08/09. Offline compiler. No external
// requests, no changes to the F1 season packs, GLB catalogue or race splines.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loop } from "./loops.mjs";
import { cover } from "./cover.mjs";
import { buildings } from "./buildings.mjs";
import { projection } from "./elevation.mjs";
import { prepare, makeLayout } from "./layout.mjs";

const dir = fileURLToPath(new URL("./", import.meta.url));
const root = dir + "../.cache/atlas/";
const out = dir + "../../../overcut/frontend/src/modules/overcutManager/data/";
const read = (p) => JSON.parse(fs.readFileSync(p));
const write = (p, v) => fs.writeFileSync(out + p, JSON.stringify(v) + "\n");
const sites = read(dir + "sites.json"),
  names = read(dir + "names.json");
const specials = ["special.json", "ovals.json"].flatMap((file) =>
  fs.existsSync(dir + file) ? read(dir + file) : [],
);
const f1 = read(root + "f1.geojson").features;
const tracks = {
  1: "paul-ricard",
  3: "le-mans",
  7: "miami",
  9: "mexico",
  12: "mid-ohio",
  13: "laguna-seca",
  14: "road-america",
  20: "sachsenring",
  21: "portimao",
  23: "misano",
  24: "mugello",
  28: "zandvoort",
  29: "aragon",
  31: "jerez",
  38: "fuji",
  48: "catalunya",
  52: "hockenheim",
  53: "hungaroring",
  60: "red-bull-ring",
  66: "silverstone",
  69: "daytona",
  70: "nordschleife",
  71: "indianapolis",
  72: "imola",
  73: "tsukuba",
  75: "mount-panorama",
  81: "cota",
  87: "spa",
  89: "talladega",
  92: "watkins-glen",
  93: "monza",
  94: "nurburgring-gp",
  95: "interlagos",
  98: "montreal",
  99: "brands-hatch",
  105: "phillip-island",
  106: "suzuka",
  107: "mosport",
  109: "sebring",
  110: "motegi",
  118: "donington",
  124: "okayama",
  139: "road-atlanta",
  141: "barber",
  151: "long-beach",
};

function select(site) {
  const { id } = site;
  if (site.kind === "fictional") return null;
  const special = specials.find((s) => s.id === id);
  if (special)
    return {
      ...prepare(site, special.points),
      geometrySource: special.estimated ? "approximate" : special.source,
      reference: special.url,
    };
  const choices = [];
  let start;
  function consider(coords, geometrySource, reference) {
    const path = prepare(site, coords);
    if (path) choices.push({ ...path, geometrySource, reference });
  }
  if (tracks[id] && ![69, 71].includes(id)) {
    const features = read(root + "tracks/geojson/" + tracks[id] + ".geojson").features;
    start = features.find((f) => f.properties.kind === "start_finish")?.geometry.coordinates;
    const ways = features
      .filter((f) => f.properties.kind === "track_centerline")
      .map((f) => f.geometry.coordinates);
    consider(loop(site, ways), "OpenTrackData", tracks[id]);
  }
  const archived = [84, 114, 130].includes(id);
  const osm = archived ? root + "osm-extra/" + id + "-2018.json" : root + "osm/" + id + ".json";
  if (fs.existsSync(osm)) {
    const ways = read(osm).elements.filter((w) => {
      // Lanier's main oval also hosts karts. The interior course is a different loop.
      if (id === 101 || id === 135) return w.id === 1076890520;
      if (id === 20) return w.id === 31321783;
      if (id === 40) return w.tags.name === "Sandown Motor Circuit";
      if (id === 42) return w.id === 1307735228;
      if (id === 69) return !/chicane|pit/i.test(w.tags.name);
      if (id === 71) return /^Indianapolis Motor Speedway/.test(w.tags.name);
      if (id === 76) return /^Charlotte Motor Speedway($|;)/.test(w.tags.name);
      if (id === 125) return w.id === 288853230;
      if (id === 132) return w.id === 42851888;
      if (id === 90) return w.id === 130628714;
      if (id === 67) return w.id === 317246340;
      if (id === 68) return w.id === 392708748;
      if (id === 84) return w.id === 44768980;
      if (archived && w.tags?.highway !== "raceway") return false;
      return !/pit[_ ]?(lane|road)|kart/i.test([w.tags?.name, w.tags?.raceway, w.tags?.sport].join(" "));
    });
    const coords = ways.map((w) => w.geometry.map((p) => [p.lon, p.lat]));
    consider(loop(site, coords), archived ? "OpenStreetMap (2018)" : "OpenStreetMap");
  }
  if (site.kind === "road" || site.kind === "street") {
    for (const f of f1) {
      const [[lon, lat]] = f.geometry.coordinates;
      if (Math.abs(lon - site.lon) < 0.03 && Math.abs(lat - site.lat) < 0.03 && id !== 100 && id !== 70) {
        start = [lon, lat];
        consider(f.geometry.coordinates, "bacinger/f1-circuits", f.properties.id);
      }
    }
  }
  const best = choices.sort((a, b) => a.error - b.error)[0];
  if (!best) return null;
  const path = best.path.slice(0, -1);
  // +Z is south, hence positive signed area denotes clockwise travel.
  const clockwise =
    path.reduce((sum, [x, z], i) => {
      const [a, b] = best.path[i + 1];
      return sum + x * b - z * a;
    }, 0) > 0;
  const ccw =
    ["oval", "trioval"].includes(site.kind) || [7, 13, 20, 26, 29, 40, 72, 75, 81, 95, 105].includes(id);
  if (clockwise === ccw) path.reverse();
  if (start) {
    const [x, z] = projection(site).local(start);
    const dist = ([a, b]) => Math.hypot(x - a, z - b);
    const from = path.reduce((k, p, i) => (dist(p) < dist(path[k]) ? i : k), 0);
    path.push(...path.splice(0, from));
  }
  path.push(path[0]);
  return { ...best, path };
}

const catalog = [],
  missing = [],
  totals = {},
  layouts = [];
fs.mkdirSync(out + "atlas", { recursive: true });
for (const site of sites) {
  const { id, name } = site;
  if (names[id - 1].name !== name) throw Error("Catalogue mismatch " + id);
  const entry = { ...site, available: false };
  catalog.push(entry);
  const route = select(site);
  // Several short ovals publish the length near the outer wall. Retain
  // the measured centreline, never stretch it to meet the advertised length.
  const shortOval = [19, 22, 42, 46, 59, 79, 91, 119].includes(id);
  if (!route || route.error > (shortOval ? 0.23 : 0.145)) {
    if (site.kind !== "fictional")
      missing.push(id + " " + name + (route ? " " + Math.round(route.measured) + "/" + site.length : ""));
    continue;
  }
  const layout = await makeLayout(site, route);
  layout.terrain.cover = cover(site, layout.terrain);
  layout.buildings = buildings(site, layout.points);
  if (route.error > 0.035) console.log(id, name, Math.round(route.measured), site.length);
  if (route.error > 0.035 || [101, 135].includes(id)) entry.estimated = [...entry.estimated, "variant"];
  if ([61, 146, 149, 150].includes(id)) entry.estimated = [...entry.estimated, "era"];
  const source = route.geometrySource;
  totals[source] = (totals[source] || 0) + 1;
  Object.assign(entry, {
    available: true,
    geometrySource: source,
    elevationSource: "Mapzen",
    reference: route.reference,
    measured: Math.round(route.measured),
  });
  layouts.push(layout);
}
if (missing.length || catalog.length !== names.length) throw Error("Incomplete atlas: " + missing.join(", "));
for (const layout of layouts) write("atlas/" + layout.id + ".json", layout);
write("atlasCatalog.json", catalog);
console.log(totals, "pending", missing.length, missing.join(", "));
