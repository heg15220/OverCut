/**
 * What of each painted zone can be seen square-on, and the biggest place on it for a decal (RF-CAR-06, RNF-02). Pure.
 *
 * The car's triangles are drawn into three small depth grids - from the right, from above, from behind. A cell belongs
 * to a zone when that zone is the nearest thing there and faces the viewer, so a logo never lands under a wheel, on a
 * wishbone, over an edge or on a surface it would stretch across. One measure per car shape; decals of any era and any
 * set of parts then find their own place.
 */
import { HALF, HEIGHT, LENGTH, S0 } from "./sheetSpace";

export const CELL = 0.02;
/** How square-on a surface must be: at the limit a drawing lies on 1.8 times its own width. */
const FACING = 0.55;

/** Axes of each view: [a, b, depth] from (s, y, t), and the grid's origin and size in metres. */
export const VIEWS = {
  side: { a: 0, b: 1, d: 2, sign: 1, a0: S0, b0: 0, w: LENGTH, h: HEIGHT },
  top: { a: 0, b: 2, d: 1, sign: 1, a0: S0, b0: -HALF, w: LENGTH, h: 2 * HALF },
  rear: { a: 2, b: 1, d: 0, sign: -1, a0: -HALF, b0: 0, w: 2 * HALF, h: HEIGHT },
};

const newGrid = (view) => {
  const cols = Math.round(view.w / CELL);
  const rows = Math.round(view.h / CELL);
  return { ...view, cols, rows, depth: new Float32Array(cols * rows).fill(-Infinity), zone: new Int8Array(cols * rows).fill(-1), facing: new Uint8Array(cols * rows), skin: new Int32Array(cols * rows) };
};

const drawTriangle = (grid, p, q, r, facing, zone, skin) => {
  const { a, b, d, sign, cols, rows } = grid;
  const ax = (p[a] - grid.a0) / CELL;
  const ay = (p[b] - grid.b0) / CELL;
  const bx = (q[a] - grid.a0) / CELL;
  const by = (q[b] - grid.b0) / CELL;
  const cx = (r[a] - grid.a0) / CELL;
  const cy = (r[b] - grid.b0) / CELL;
  const put = (col, row, depth) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    const k = row * cols + col;
    if (depth <= grid.depth[k]) return;
    grid.depth[k] = depth;
    grid.zone[k] = zone;
    grid.facing[k] = facing ? 1 : 0;
    grid.skin[k] = skin;
  };
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  // A sliver or a triangle smaller than a cell still has to hide what is behind it.
  put(Math.floor((ax + bx + cx) / 3), Math.floor((ay + by + cy) / 3), (sign * (p[d] + q[d] + r[d])) / 3);
  if (Math.abs(area) < 1e-6) return;
  const c0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5));
  const c1 = Math.min(cols - 1, Math.ceil(Math.max(ax, bx, cx)));
  const r0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
  const r1 = Math.min(rows - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      const x = col + 0.5;
      const y = row + 0.5;
      const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
      const w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
      if (v >= -1e-4 && w >= -1e-4 && v + w <= 1.0001) put(col, row, sign * (p[d] * (1 - v - w) + q[d] * v + r[d] * w));
    }
  }
};

/** Empty grids; `addTriangle(p, q, r, n, zone, skin)` with points and mean normal in (s, y, t), zone -1 for unpainted parts and
 * `skin` the number of the closed surface it belongs to: a wing's plane and its flap are two, though they share a zone. */
export const createField = () => {
  const grids = { side: newGrid(VIEWS.side), top: newGrid(VIEWS.top), rear: newGrid(VIEWS.rear) };
  const extent = { s0: Infinity, s1: -Infinity, y1: 0 };
  return {
    grids,
    extent,
    addTriangle(p, q, r, n, zone, skin = 0) {
      const size = Math.hypot(n[0], n[1], n[2]) || 1;
      Object.values(grids).forEach((grid) => {
        // The nearest surface is the one that shows, whichever way its normals were wound (the procedural lofts' point in).
        const towards = Math.abs(n[grid.d]) / size;
        drawTriangle(grid, p, q, r, towards > FACING, zone, skin);
      });
      if (zone < 0) return;
      [p, q, r].forEach((v) => {
        extent.s0 = Math.min(extent.s0, v[0]);
        extent.s1 = Math.max(extent.s1, v[0]);
        extent.y1 = Math.max(extent.y1, v[1]);
      });
    },
  };
};

/**
 * Cells of `zone` in a view, still free: 1 or 0. The ones along a seam between two of its surfaces are left out: half of
 * such a cell belongs to the other one, and a letter there would be cut by the gap.
 */
export const freeCells = (grid, zone) => {
  const { cols, rows, skin } = grid;
  const free = new Uint8Array(cols * rows);
  const other = (k, at) => grid.zone[at] === zone && skin[at] !== skin[k];
  for (let k = 0; k < free.length; k += 1) {
    if (grid.zone[k] !== zone || !grid.facing[k]) continue;
    const c = k % cols;
    const seam = (c > 0 && other(k, k - 1)) || (c < cols - 1 && other(k, k + 1)) || (k >= cols && other(k, k - cols)) || (k + cols < free.length && other(k, k + cols));
    free[k] = seam ? 0 : 1;
  }
  return free;
};

const integral = (cells, cols, rows) => {
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let r = 0; r < rows; r += 1) {
    let line = 0;
    for (let c = 0; c < cols; c += 1) {
      line += cells[r * cols + c];
      sum[(r + 1) * (cols + 1) + c + 1] = sum[r * (cols + 1) + c + 1] + line;
    }
  }
  return sum;
};

/**
 * The tallest rectangle of `aspect` (width along a / height along b; the caller swaps them for text across the car)
 * inside the free cells, no taller than `maxB` metres, nearest to the middle of the zone among equals. It lies on one
 * surface only: never half on a wing's plane and half on its flap, or on the engine cover and its fin. `centred` pins it
 * to b = 0. Returns { a, b, w, h, lo, hi } (centre and size in metres, and between which depths that surface lies there:
 * distance from the centreline from the side, height from above, s from behind) or null under `minB`.
 */
export const placeRect = (grid, cells, { aspect, maxB, minB = 0.04, fill = 0.97, centred = false, half = false }) => {
  const { cols, rows, a0, b0, skin } = grid;
  const sizes = new Map();
  let total = 0;
  let ma = 0;
  let mb = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const k = r * cols + c;
      if (cells[k]) {
        total += 1;
        ma += c;
        mb += r;
        sizes.set(skin[k], (sizes.get(skin[k]) || 0) + 1);
      }
    }
  }
  if (!total) return null;
  const goal = [ma / total, mb / total];
  let found = null;
  let foundRows = 0;
  let foundCost = Infinity;
  sizes.forEach((size, one) => {
    const mine = new Uint8Array(cells.length);
    for (let k = 0; k < cells.length; k += 1) mine[k] = cells[k] && skin[k] === one ? 1 : 0;
    const sum = integral(mine, cols, rows);
    for (let hb = Math.min(rows, Math.floor(maxB / CELL + 1e-6)); hb > 0 && hb >= foundRows && hb * CELL >= minB - 1e-6; hb -= 1) {
      const wa = Math.max(1, Math.round(hb * aspect));
      if (wa > cols || size < fill * wa * hb) continue;
      const r0 = centred ? Math.round(-b0 / CELL - hb / 2) : half ? Math.round(-b0 / CELL) : 0;
      const r1 = centred ? r0 : rows - hb;
      let fits = false;
      for (let r = r0; r <= r1; r += 1) {
        for (let c = 0; c + wa <= cols; c += 1) {
          const inside = sum[(r + hb) * (cols + 1) + c + wa] - sum[r * (cols + 1) + c + wa] - sum[(r + hb) * (cols + 1) + c] + sum[r * (cols + 1) + c];
          if (inside < fill * wa * hb) continue;
          fits = true;
          const cost = Math.abs(c + wa / 2 - goal[0]) + Math.abs(r + hb / 2 - goal[1]);
          if (hb > foundRows || cost < foundCost) {
            foundRows = hb;
            foundCost = cost;
            found = { c, r, wa, hb, one };
          }
        }
      }
      if (fits) break;
    }
  });
  if (!found) return null;
  const { c, r, wa, hb, one } = found;
  let [lo, hi] = [Infinity, -Infinity];
  for (let y = r; y < r + hb; y += 1) {
    for (let x = c; x < c + wa; x += 1) {
      const k = y * cols + x;
      if (cells[k] && skin[k] === one) {
        lo = Math.min(lo, grid.sign * grid.depth[k]);
        hi = Math.max(hi, grid.sign * grid.depth[k]);
      }
    }
  }
  return { a: a0 + (c + wa / 2) * CELL, b: b0 + (r + hb / 2) * CELL, w: wa * CELL, h: hb * CELL, lo, hi };
};

/** Take a placed rectangle, and `margin` metres round it, out of the free cells. */
export const occupy = (grid, cells, rect, margin) => {
  const c0 = Math.max(0, Math.floor((rect.a - rect.w / 2 - margin - grid.a0) / CELL));
  const c1 = Math.min(grid.cols, Math.ceil((rect.a + rect.w / 2 + margin - grid.a0) / CELL));
  const r0 = Math.max(0, Math.floor((rect.b - rect.h / 2 - margin - grid.b0) / CELL));
  const r1 = Math.min(grid.rows, Math.ceil((rect.b + rect.h / 2 + margin - grid.b0) / CELL));
  for (let r = r0; r < r1; r += 1) cells.fill(0, r * grid.cols + c0, r * grid.cols + Math.max(c0, c1));
};
