// RF-3D-02/03, RNF-03/04, SRS §7.2. Offline coordinate and heading QA.
// Public USGS orthoimagery is only for visual checks, never bundled in game assets.
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const sites = JSON.parse(await readFile(new URL("sites.json", import.meta.url)));
const ids =
  process.argv.length > 2
    ? process.argv.slice(2).map(Number)
    : [15, 39, 50, 74, 84, 114, 130, 136, 145, 68, 67, 43];
const directory = new URL("../.cache/atlas/", import.meta.url);
await mkdir(directory, { recursive: true });
const size = 384,
  columns = Math.min(4, ids.length);
const images = [];
let current = 0;
async function worker() {
  while (current < ids.length) {
    const index = current++,
      id = ids[index];
    const s = sites.find((site) => site.id === id);
    if (!s || s.country !== "US") throw Error("Expected a US site id: " + id);
    const lat = (s.lat * Math.PI) / 180,
      x = (s.lon * 20037508.34) / 180,
      y = Math.asinh(Math.tan(lat)) * 6378137;
    const radius = Math.max(400, Math.round(s.length * 0.4), s.kind === "offroad" ? 1600 : 0);
    const offset = radius / Math.cos(lat);
    const url = new URL(
      "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export",
    );
    url.search = new URLSearchParams({
      bbox: [x - offset, y - offset, x + offset, y + offset].join(","),
      bboxSR: 3857,
      imageSR: 3857,
      size: [size, size].join(","),
      format: "jpg",
      f: "image",
    });
    const left = (index % columns) * size,
      top = Math.floor(index / columns) * size;
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "OverCut-geographic-catalogue/1.0" },
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok || !r.headers.get("content-type")?.includes("image"))
        throw Error("Invalid response " + r.status);
      images.push({ input: Buffer.from(await r.arrayBuffer()), left, top });
      console.log(id, radius, s.lat, s.lon);
    } catch (e) {
      console.warn(id, e.message);
    }
    images.push({
      left,
      top,
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384">
      <path d="M182 192H202M192 182V202" stroke="#f55" stroke-width="2"/>
      <path d="M10 370h${19200 / radius}" stroke="white" stroke-width="4"/>
      <text x="6" y="24" font-size="21" fill="yellow" stroke="black" stroke-width=".5">${id} · ${radius} m</text>
    </svg>`),
    });
  }
}
await Promise.all([worker(), worker(), worker()]);
await sharp({
  create: {
    width: size * columns,
    height: size * Math.ceil(ids.length / columns),
    channels: 3,
    background: "black",
  },
})
  .composite(images)
  .jpeg({ quality: 91 })
  .toFile(fileURLToPath(new URL("sites-review.jpg", directory)));
