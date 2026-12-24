// RF-3D-02/03. Public OpenFreeMap vector tiles, © OpenMapTiles, data
// © OpenStreetMap contributors (ODbL). Offline preparation, no runtime API.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { projection } from "./elevation.mjs";
const dir = fileURLToPath(new URL("../.cache/atlas/maps/", import.meta.url));
export function tiles(site) {
  const z = site.length > 8000 ? 12 : site.length > 3500 ? 13 : 14;
  const n = 2 ** z,
    phi = (site.lat * Math.PI) / 180;
  const x = ((site.lon + 180) / 360) * n,
    y = ((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2) * n;
  const radius = (site.length * 0.43 + 520) / ((40075016.68 * Math.cos(phi)) / n);
  const items = [];
  for (let i = Math.floor(x - radius); i <= x + radius; i++)
    for (let j = Math.floor(y - radius); j <= y + radius; j++) {
      items.push({ x: i, y: j, z, file: dir + z + "-" + i + "-" + j + ".pbf" });
    }
  return items;
}

// Only z14 has individual footprints. Restrict extra tiles to the corridor
// seen by the cameras, independent of the width of the elevation grid.
export function buildingTiles(site, points) {
  const entries = new Map();
  const { geo } = projection(site),
    z = 14,
    n = 2 ** z;
  const radius = (265 * n) / (40075016.68 * Math.cos((site.lat * Math.PI) / 180));
  for (let k = 0; k < points.length; k += 8) {
    const [lon, lat] = geo([points[k][0], points[k][2]]);
    const x = ((lon + 180) / 360) * n,
      y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
    for (let i = Math.floor(x - radius); i <= x + radius; i++)
      for (let j = Math.floor(y - radius); j <= y + radius; j++) {
        const file = dir + z + "-" + i + "-" + j + ".pbf";
        entries.set(file, { x: i, y: j, z, file });
      }
  }
  return [...entries.values()];
}

async function download() {
  fs.mkdirSync(dir, { recursive: true });
  const headers = { "User-Agent": "geographic-catalogue/2.0" };
  const source = await fetch("https://tiles.openfreemap.org/planet", { headers });
  const [url] = (await source.json()).tiles;
  const ids = process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number);
  const sites = JSON.parse(fs.readFileSync(new URL("sites.json", import.meta.url))).filter(s=>!ids.length||ids.includes(s.id));
  const queue = new Map();
  for (const s of sites)
    if (s.lat != null) for (const t of tiles(s)) if (!fs.existsSync(t.file)) queue.set(t.file, t);
  if (process.argv.includes("--buildings")) {
    for (const s of sites)
      if (s.lat != null) {
        const file = new URL(
          (process.env.ATLAS_STAGE ? "../.cache/atlas-stage/data/atlas/" : "../../../overcut/frontend/src/modules/overcutManager/data/atlas/") + s.id + ".json",
          import.meta.url,
        );
        const survey = new URL("./fieldwork/"+s.id+"/ref.json",import.meta.url);
        const { points } = !fs.existsSync(file) && fs.existsSync(survey)
          ? {points:JSON.parse(fs.readFileSync(survey)).xy.map(([x,y])=>[x,0,-y])}
          : JSON.parse(fs.readFileSync(file));
        for (const t of buildingTiles(s, points)) if (!fs.existsSync(t.file)) queue.set(t.file, t);
      }
  }
  const jobs = Array.from(queue.values());
  console.log(jobs.length, url);
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (jobs.length) {
        const { x, y, z, file } = jobs.shift();
        for (let k = 0; k < 3; k++) {
          try {
            const r = await fetch(url.replace("{x}", x).replace("{y}", y).replace("{z}", z), {
              headers,
              signal: AbortSignal.timeout(20000),
            });
            if (!r.ok) throw Error(r.status);
            const data = Buffer.from(await r.arrayBuffer());
            if (data.length && data[0] !== 26) throw Error("Unexpected response");
            fs.writeFileSync(file, data);
            break;
          } catch (e) {
            if (k === 2) throw e;
            await wait(1500 * 2 ** k);
          }
        }
        if (jobs.length % 100 === 0) console.log(jobs.length);
        await wait(100);
      }
    }),
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await download();
