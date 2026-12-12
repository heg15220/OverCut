/** RF-3D-03/05, RNF-02/05. Keep only the road corridor, in world metres.
 * The camera field's minimum per cell is too coarse for tyre contact. Reuse
 * its first triangle pass and the calibrated profile to select the right deck. */
import LOOK from "../../data/balance/view-look.json";

const { bandM, maxCorrectionM } = LOOK.tyreContact;

export function tyreSurface(points) {
  const size = 4;
  const radius = Math.ceil(bandM / size);
  const cells = new Map();
  const key = (i, j) => i * 100003 + j;
  const tile = (v) => Math.floor(v / size);
  for (const [x, y, z] of points) {
    const u = tile(x);
    const v = tile(z);
    for (let i = u - radius; i <= u + radius; i++) {
      for (let j = v - radius; j <= v + radius; j++) {
        const id = key(i, j);
        let cell = cells.get(id);
        if (!cell) {
          cell = { low: y, high: y, faces: [] };
          cells.set(id, cell);
        }
        cell.low = Math.min(cell.low, y);
        cell.high = Math.max(cell.high, y);
      }
    }
  }
  function add(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-9 || 3 * det * det < (uy * vz - uz * vy) ** 2 + (ux * vy - uy * vx) ** 2) return;
    const left = tile(Math.min(ax, bx, cx)), right = tile(Math.max(ax, bx, cx));
    const top = tile(Math.min(az, bz, cz)), bottom = tile(Math.max(az, bz, cz));
    // Huge backdrops are not road meshes.
    if ((right - left + 1) * (bottom - top + 1) > 4096) return;
    const low = Math.min(ay, by, cy), high = Math.max(ay, by, cy);
    let face;
    for (let i = left; i <= right; i++) {
      for (let j = top; j <= bottom; j++) {
        const cell = cells.get(key(i, j));
        if (!cell || low > cell.high + size || high < cell.low - size) continue;
        if (!face) face = [ax, ay, az, vz / det, -vx / det, uy, -uz / det, ux / det, vy];
        cell.faces.push(face);
      }
    }
  }
  function height(x, z, ref) {
    const cell = cells.get(key(tile(x), tile(z)));
    if (!cell) return ref;
    let best = ref, gap = maxCorrectionM;
    for (const f of cell.faces) {
      const dx = x - f[0], dz = z - f[2];
      const u = dx * f[3] + dz * f[4];
      if (u < -1e-7 || u > 1.0000001) continue;
      const v = dx * f[6] + dz * f[7];
      if (v < -1e-7 || u + v > 1.0000001) continue;
      const y = f[1] + u * f[5] + v * f[8];
      const distance = Math.abs(y - ref);
      if (distance < gap) {
        best = y;
        gap = distance;
      }
    }
    return best;
  }
  return { add, height };
}

// FL, FR, RL, RR. Carry the common displacement on the chassis and
// leave the difference at each hub to the suspension. No per-frame rays.
export function fitTyres(height, road, x, z, yaw, spec, offsets) {
  const fx = Math.cos(yaw), fz = Math.sin(yaw);
  const rise = Math.sin(road.pitch), bank = Math.sin(road.roll);
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const along = i < 2 ? spec.front : spec.rear;
    const side = (i < 2 ? spec.frontHalf : spec.rearHalf) * (i % 2 ? 1 : -1);
    const ref = road.y + along * rise + side * bank;
    offsets[i] = height(x + along * fx - side * fz, z + along * fz + side * fx, ref) - ref;
    sum += offsets[i];
  }
  const heave = sum / 4;
  for (let i = 0; i < 4; i++) offsets[i] -= heave;
  return road.y + heave;
}

// RF-3D-03/05. The chassis follows the continuous road profile. Filter
// only its residual above that profile, in metres travelled so a pause,
// replay speed or a variable frame interval cannot pump the suspension.
// The tyres respond faster and their contact shadows stay on the mesh.
export function settleRide(ride, road, ground, x, z, offsets, reset = false) {
  const { rideResponseM, wheelResponseM, maxWheelLagM } = LOOK.tyreContact;
  const residual = ground - road.y;
  const travel = reset || ride.x === undefined ? Infinity : Math.hypot(x - ride.x, z - ride.z);
  ride.x = x;
  ride.z = z;
  // Two cascaded first-order filters, integrated analytically over the
  // travelled distance. Initialise at the actual level after cuts/seeks.
  const h = travel / rideResponseM;
  if (h > 8) {
    ride.input = ride.body = residual;
  } else {
    const decay = Math.exp(-h);
    ride.body = residual + (ride.body - residual + (ride.input - residual) * h) * decay;
    ride.input = residual + (ride.input - residual) * decay;
  }
  const memory = Math.exp(-travel / wheelResponseM);
  if (!ride.hubs) ride.hubs = new Float64Array(4);
  if (!ride.lift) ride.lift = new Float64Array(4);
  for (let i = 0; i < 4; i++) {
    const patch = residual + offsets[i];
    const lag = (ride.hubs[i] - patch) * memory;
    ride.hubs[i] = patch + Math.max(-maxWheelLagM, Math.min(maxWheelLagM, lag));
    ride.lift[i] = ride.hubs[i] - ride.body;
    offsets[i] = patch - ride.body;
  }
  return road.y + ride.body;
}
