// RF-3D-02/03/04, RNF-02/03/04/05, SRS §7.2. Low-frequency context outside
// the detailed orthophoto. One local window only; the game makes no web requests.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";
import { projection } from "../elevation.mjs";
import { mosaic, tilePath, tileUrl, tilesFor } from "./mapterhorn.mjs";

const cache = new URL("../../.cache/", import.meta.url);
const out = new URL("atlas-distance/", cache);
const stage = new URL("atlas-stage/", cache);
const read = f => JSON.parse(fs.readFileSync(f));
const digest = data => createHash("sha256").update(data).digest("hex");
const headers = { "User-Agent": "OverCut-Atlas/2.0 (+https://github.com/heg15220/OverCut)" };
const coords = ([lon, lat]) => [lon * Math.PI * 6378137 / 180, Math.asinh(Math.tan(lat * Math.PI / 180)) * 6378137];

async function obtain(url, width, format) {
  for (let turn = 0; ; turn++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(65000) });
      if (r.status === 429) {
        const retry = Math.max(50, Number(r.headers.get("retry-after")) || 0);
        await wait(retry * 1000);
      }
      if (!r.ok) throw Error("HTTP " + r.status);
      const data = Buffer.from(await r.arrayBuffer());
      const m = await sharp(data).metadata();
      if (m.format !== format || m.width !== width || m.height !== width) throw Error("Invalid raster");
      return data;
    } catch (e) {
      if (turn >= 2) throw e;
      await wait(1800 * (turn + 1));
    }
  }
}

async function source(site) {
  const { id } = site;
  const { grid } = read(new URL("scene/" + id + "/frames.json", stage));
  const inner = (grid.n - 1) * grid.step;
  const size = Math.max(11000, Math.round(inner * 3.8 / 100) * 100);
  const x = grid.x - (size - inner) / 2, z = grid.z - (size - inner) / 2;
  const width = size < 13500 ? 1024 : 1536;
  const { geo } = projection(site);
  const bbox = [...coords(geo([x, z + size])), ...coords(geo([x + size, z]))];
  const wms = new URL("https://titiler.terrascope.be/wms");
  wms.search = new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap",
    LAYERS: "esa-worldcover-s2rgbnir-10m-2021-v2_tcc", STYLES: "", CRS: "EPSG:3857",
    BBOX: bbox.join(","), WIDTH: width, HEIGHT: width, FORMAT: "image/jpeg", TIME: "2021-01-01" });
  const image = new URL(id + ".jpg", out);
  const height = new URL(id + ".f32", out);
  const metadata = new URL(id + ".json", out);
  const info = fs.existsSync(metadata) ? read(metadata) : null;
  if (info?.url === wms.href && fs.existsSync(height) && fs.existsSync(image)
      && info.heightSha === digest(fs.readFileSync(height)) && info.imageSha === digest(fs.readFileSync(image))) return;
  const photo = await obtain(wms.href, width, "jpeg");
  const check = await sharp(photo).resize(96,96).removeAlpha().raw().toBuffer();
  if (new Set(check).size < 28) throw Error("Blank imagery " + id);
  const n = 257;
  const step = size / (n - 1);
  const zoom = size < 16000 ? 11 : 10;
  // Include a guard pixel at the western and northern edge for bilinear reads.
  const extent = { x: x - 120, z: z - 120, n: 2, step: size + 240 };
  const tiles = [];
  for (const key of tilesFor(site, extent, zoom)) {
    const path = tilePath(key);
    if (!fs.existsSync(path)) {
      const tile = await obtain(tileUrl(key), 512, "webp");
      fs.writeFileSync(path, tile);
      await wait(160);
    }
    tiles.push({ url: tileUrl(key), sha256: digest(fs.readFileSync(path)) });
  }
  const sample = await mosaic(site, extent, zoom);
  const h = Buffer.alloc(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const y = sample([x + i * step, z + j * step]);
    if (!(y > -500 && y < 9000)) throw Error("Invalid elevation " + id + " " + y);
    h.writeFloatLE(y, (j * n + i) * 4);
  }
  fs.writeFileSync(image, photo);
  fs.writeFileSync(height, h);
  fs.writeFileSync(metadata, JSON.stringify({ id, lat:site.lat, lon:site.lon, x,z,size,n,step,width, bbox,
    source:"© ESA WorldCover project 2021 · modified Copernicus Sentinel-2 data + Mapterhorn",
    url:wms.href, terms:"https://esa-worldcover.org/en/data-access", credit:"https://mapterhorn.com/attribution/",
    imageSha:digest(photo), heightSha:digest(h), zoom, tiles }));
  console.log("OK", id, size, width, tiles.length);
  await wait(900);
}

fs.mkdirSync(out, { recursive:true });
fs.mkdirSync(new URL("atlas-elevation/webp/", cache), { recursive:true });
const ids = process.argv.slice(2).map(Number);
const queue = read(new URL("data/atlasCatalog.json", stage)).filter(s => s.available && (!ids.length || ids.includes(s.id)));
async function worker() {
  while (queue.length) {
    const site = queue.shift();
    try { await source(site); }
    catch (e) { console.error("FAILED",site.id,e.message,e.cause?.message || ""); process.exitCode = 1; }
  }
}
await Promise.all([worker(),worker()]);
