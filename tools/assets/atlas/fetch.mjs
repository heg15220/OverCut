// RF-3D-02/03: cache the independent cartography offline, no network requests in the game.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
const root = fileURLToPath(new URL("../.cache/atlas/", import.meta.url));
const sites = JSON.parse(fs.readFileSync(new URL("sites.json", import.meta.url)));
fs.mkdirSync(root + "dem", { recursive: true });
const agent = { "User-Agent": "geographic-catalogue/2.0" };
async function save(url, path) {
  if (fs.existsSync(root + path)) return;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: agent, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw Error(r.status);
      const data = Buffer.from(await r.arrayBuffer());
      if (path.endsWith(".png") && data[0] !== 137) throw Error("PNG");
      if (path.endsWith(".json") || path.endsWith(".geojson")) JSON.parse(data.toString());
      fs.writeFileSync(root + path, data);
      return;
    } catch (e) {
      if (i === 2) console.warn(path, e.message);
      else await wait(1000 * 2 ** i);
    }
  }
}
async function circuits() {
  await save(
    "https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson",
    "f1.geojson",
  );
  await save("https://raw.githubusercontent.com/bacinger/f1-circuits/master/LICENSE.md", "f1-license.txt");
  await save("https://api.github.com/repos/chendo/opentrackdata/releases/tags/v0.1.0", "release.json");
  const release = JSON.parse(fs.readFileSync(root + "release.json"));
  console.log(release.tag_name);
  await save("https://raw.githubusercontent.com/chendo/opentrackdata/main/ATTRIBUTION.md", "credits.md");
  await save(
    release.assets.find((x) => x.name === "opentrackdata-geojson.zip").browser_download_url,
    "tracks.zip",
  );
}
async function terrain() {
  const urls = new Map();
  const selection = process.argv.slice(2).map(Number);
  for (const s of sites) {
    if (selection.length && !selection.includes(s.id)) continue;
    if (s.lat == null) continue;
    const z = s.length > 8000 ? 12 : s.length > 3500 ? 13 : 14;
    const lat = (s.lat * Math.PI) / 180,
      n = 2 ** z;
    const x = ((s.lon + 180) / 360) * n,
      y = ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * n;
    const margin = (s.length * 0.43 + 520) / ((40075016.68 * Math.cos(lat)) / n);
    for (let i = Math.floor(x - margin); i <= x + margin; i++)
      for (let j = Math.floor(y - margin); j <= y + margin; j++)
        urls.set(
          "dem/" + z + "-" + i + "-" + j + ".png",
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" + z + "/" + i + "/" + j + ".png",
        );
  }
  console.log("DEM tiles", urls.size);
  const items = Array.from(urls);
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (items.length) {
        const [path, url] = items.shift();
        await save(url, path);
        if (items.length % 100 === 0) console.log("tiles remaining", items.length);
      }
    }),
  );
}
if (process.argv.length > 2) await terrain();
else await Promise.all([circuits(), terrain()]);
