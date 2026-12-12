/** RF-3D-02/03, RNF-02. OpenMapTiles land cover in the terrain's local frame. */
const masks = new WeakMap();
export function coverAt(terrain, x, z) {
  if (!terrain?.cover) return 0;
  let cells = masks.get(terrain);
  if (!cells) {
    cells = new Uint8Array(256 * 256);
    let at = 0;
    for (const value of terrain.cover) {
      const end = at + Math.floor(value / 10);
      cells.fill(value % 10, at, end);
      at = end;
    }
    masks.set(terrain, cells);
  }
  const scale = 255 / ((terrain.n - 1) * terrain.step);
  const u = Math.round((x - terrain.x) * scale), v = Math.round((z - terrain.z) * scale);
  return u < 0 || v < 0 || u > 255 || v > 255 ? 0 : cells[v * 256 + u];
}

// Continuous low-frequency colour variation with no repeating tile boundaries.
function hash(x, y) {
  const h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  const m = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((m ^ (m >>> 16)) >>> 0) / 4294967296;
}

function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = x - i, v = z - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (1 - b) * (hash(i, j) * (1 - a) + hash(i + 1, j) * a)
    + b * (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a);
}

export const coverTint = (x, z) =>
  0.41 * noise(x / 175, z / 175) + 0.34 * noise(x / 58, z / 58)
  + 0.17 * noise(x / 19, z / 19) + 0.08 * noise(x / 5, z / 5);
