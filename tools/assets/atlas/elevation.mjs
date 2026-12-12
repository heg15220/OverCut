// SRS §7.2 RF-3D-02/03. WGS84 local tangent scale, x east, z south.
// Decode Terrarium first, then interpolate elevations (including tile seams).
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const rad = Math.PI / 180;
const dir = fileURLToPath(new URL("../.cache/atlas/dem/", import.meta.url));

export function projection({ lat, lon }) {
  const e2 = 0.00669437999014;
  const d = 1 - e2 * Math.sin(lat * rad) ** 2;
  const east = (6378137 * rad * Math.cos(lat * rad)) / Math.sqrt(d);
  const north = (6378137 * rad * (1 - e2)) / d ** 1.5;
  return {
    local: ([lng, phi]) => [(lng - lon) * east, (lat - phi) * north],
    geo: ([x, z]) => [lon + x / east, lat - z / north],
  };
}

export async function elevations(site, points) {
  const zoom = site.length > 8000 ? 12 : site.length > 3500 ? 13 : 14;
  const { geo } = projection(site);
  const pixels = 256 * 2 ** zoom;
  function pixel(p) {
    const [lon, lat] = geo(p);
    return [
      ((lon + 180) / 360) * pixels - 0.5,
      ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * pixels - 0.5,
    ];
  }
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...zs),
    right = Math.max(...xs),
    bottom = Math.max(...zs);
  const n = 81,
    step = Math.ceil((Math.max(right - left, bottom - top) + 900) / (n - 1));
  const size = step * (n - 1);
  const x = Math.floor((left + right - size) / 2),
    z = Math.floor((top + bottom - size) / 2);
  const tiles = new Map();
  const [a, b] = pixel([x, z]),
    [c, d] = pixel([x + size, z + size]);
  for (let i = Math.floor(a / 256); i <= Math.floor((c + 1) / 256); i++) {
    for (let j = Math.floor(b / 256); j <= Math.floor((d + 1) / 256); j++) {
      const file = dir + zoom + "-" + i + "-" + j + ".png";
      if (!existsSync(file)) continue;
      const rgb = await sharp(file).removeAlpha().raw().toBuffer();
      if (rgb.length !== 256 * 256 * 3) throw Error("Invalid Terrarium tile " + file);
      tiles.set(i * 65536 + j, rgb);
    }
  }
  function sample(u, v) {
    const tile = tiles.get(Math.floor(u / 256) * 65536 + Math.floor(v / 256));
    if (!tile) return NaN;
    const k = 3 * ((v % 256) * 256 + (u % 256));
    return tile[k] * 256 + tile[k + 1] + tile[k + 2] / 256 - 32768;
  }
  function read(p) {
    const [u, v] = pixel(p),
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j;
    return (
      (1 - g) * ((1 - f) * sample(i, j) + f * sample(i + 1, j)) +
      g * ((1 - f) * sample(i, j + 1) + f * sample(i + 1, j + 1))
    );
  }
  const alt = points.map(read);
  if (!alt.every(Number.isFinite)) throw Error("Missing DEM along track " + site.id);
  const heightBase = Math.round(alt[0]);
  const heights = [];
  // Only the far corners of the square context can extend beyond the downloaded area.
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      let a = x + col * step,
        b = z + row * step;
      let h = read([a, b]);
      for (let k = 0; k < 32 && !Number.isFinite(h); k++) h = read([(a *= 0.94), (b *= 0.94)]);
      if (!Number.isFinite(h)) throw Error("Missing terrain " + site.id);
      heights.push(Math.round((h - heightBase) * 10) / 10);
    }
  return { alt: alt.map((h) => h - heightBase), heightBase, terrain: { x, z, n, step, heights } };
}
