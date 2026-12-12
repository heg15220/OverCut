/**
 * RF-3D-01/03/04, RNF-02/07. Stand slices can bridge a stairwell or the
 * gap between two blocks. During the camera height field's first pass,
 * intersect only seats in the horizontal projection of each walkable face.
 * A roof is often the top of a cell, so choose the nearest tread in height.
 */
export function seatSupport(layout, grid, tolerance, ready) {
  const { position, count } = layout;
  const { minX, minZ, size, nx, nz } = grid;
  const cells = new Map();
  const best = new Float32Array(count).fill(Infinity);
  for (let seat = 0; seat < count; seat++) {
    const i = Math.floor((position[seat * 3] - minX) / size);
    const j = Math.floor((position[seat * 3 + 2] - minZ) / size);
    if (i < 0 || j < 0 || i >= nx || j >= nz) {
      best[seat] = 0; // Outside the camera grid leave the measured profile intact.
      continue;
    }
    const key = j * nx + i;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(seat);
  }
  return {
    triangle(i0, i1, j0, j1, ax, ay, az, ux, uy, uz, wx, wy, wz, det) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const seats = cells.get(j * nx + i);
          if (!seats) continue;
          for (let k = 0; k < seats.length; k++) {
            const seat = seats[k];
            const x = position[seat * 3] - ax;
            const z = position[seat * 3 + 2] - az;
            const u = (x * wz - z * wx) / det;
            const w = (z * ux - x * uz) / det;
            if (u < -1e-6 || w < -1e-6 || u + w > 1.000001) continue;
            const delta = ay + u * uy + w * wy - position[seat * 3 + 1];
            if (Math.abs(delta) <= tolerance && Math.abs(delta) < Math.abs(best[seat])) best[seat] = delta;
          }
        }
      }
    },
    finish() {
      cells.clear();
      ready(best);
    },
  };
}
