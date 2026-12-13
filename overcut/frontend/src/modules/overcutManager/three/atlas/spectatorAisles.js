/**
 * RF-3D-02/03/04, RNF-02/03/07, SRS §7.2.
 * tools/assets/atlas/stands.py bakes stairs into individual sectors, while
 * the seating descriptors contain only the front and back edges. Mirror
 * those stairs before projecting the occupied seats onto the actual treads.
 */
function circulation(stand) {
  if (stand.procedural !== false || !/^atlas-\d+-\d+$/.test(stand.id)) return null;
  const coliseum = stand.id.startsWith("atlas-43-");
  const segments = [];
  let span = 0;
  for (let j = 1; j < stand.slices.length; j++) {
    const a = stand.slices[j - 1];
    const b = stand.slices[j];
    const dx = b.f.x - a.f.x;
    const dz = b.f.z - a.f.z;
    const length = Math.hypot(dx, dz);
    const depth = point => Math.hypot(point.b.x - point.f.x, point.b.z - point.f.z);
    const depthA = depth(a), depthB = depth(b);
    segments.push({ x: a.f.x, z: a.f.z, dx, dz, length, start: span, depthA, depthB });
    span += length;
  }
  if (span < 10) return null;
  // Match Python's nearest even rounding when a frontage ends on a half.
  const sections = span / (coliseum ? 12 : 16);
  const nearest = sections % 2 === 0.5 ? Math.floor(sections) : Math.round(sections);
  const spacing = span / Math.max(1, nearest);
  const sector = s => Math.floor(s / spacing + 0.5);
  for (const edge of segments) {
    edge.stairs = edge.length > 0.65 && sector(edge.start) !== sector(edge.start + edge.length);
  }
  return { coliseum, edges: segments.filter(edge => coliseum || edge.stairs) };
}

function blocked(plan, layout, i, { firstRowM, rowPitchM }) {
  if (!plan) return false;
  const x = layout.position[i * 3], z = layout.position[i * 3 + 2];
  const fx = Math.sin(layout.yaw[i]), fz = Math.cos(layout.yaw[i]);
  // Intersect this seat's sight line with the front edge of the bank. This
  // also works when adjacent risers converge around a curved grandstand.
  for (const e of plan.edges) {
    const det = e.dx * fz - e.dz * fx;
    if (Math.abs(det) < 1e-5) continue;
    const t = ((x - e.x) * fz - (z - e.z) * fx) / det;
    if (t <= 0 || t >= 1) continue;
    const d = (e.x + e.dx * t - x) * fx + (e.z + e.dz * t - z) * fz;
    if (d < 0 || d > Math.max(e.depthA, e.depthB)) continue;
    const row = Math.round((d - firstRowM) / rowPitchM);
    if (Math.abs(firstRowM + row * rowPitchM - d) > 0.01) continue;
    if (plan.coliseum && (row === 24 || row === 25 || row === 49 || row === 50)) return true;
    const halfWidth = Math.min(e.length * 0.44, 0.55);
    if (e.stairs && d < Math.min(e.depthA, e.depthB) && Math.abs(t - 0.5) * e.length < halfWidth + 0.15) return true;
  }
  return false;
}

// These arrays are owned by this crowd. Compact once, before the controller
// reads the seat count. Keep the original seed, clothes, pole owner and source
// stand of every surviving seat, as well as conservative chunk bounds.
export function clearAisles(stands, layout, dress, seating) {
  const plans = stands.map(circulation);
  const streams = [
    [layout.position, 3], [layout.random, 4], [layout.yaw, 1], [layout.stand, 1],
    [dress.misc, 2], [dress.shirt, 3], [dress.other, 3], [dress.hair, 3], [dress.skin, 3],
  ];
  let kept = 0;
  for (const chunk of layout.chunks) {
    const [start, count, stand] = chunk;
    chunk[0] = kept;
    let run = start;
    for (let i = start; i <= start + count; i++) {
      if (i !== start + count && !blocked(plans[stand], layout, i, seating)) continue;
      if (run !== kept && i > run) {
        for (const [array, stride] of streams) array.copyWithin(kept * stride, run * stride, i * stride);
      }
      kept += i - run;
      run = i + 1;
    }
    chunk[1] = kept - chunk[0];
  }
  layout.count = kept;
}
