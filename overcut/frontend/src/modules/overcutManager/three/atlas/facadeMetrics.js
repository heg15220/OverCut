/** RF-3D-02/03/04, RNF-02/03/05, SRS §7.2.
 * Recover local metres on the existing Atlas wall quads. Each triangle
 * contains one upright. Its winding gives the end of the panel and its
 * length gives the height, even when the pit floor slopes along the row.
 * Keep the original indices, UVs and vertex colours for every finish.
 */
import * as THREE from "three";

export function facadeMetrics(geometry) {
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  if (!pos || !index) return null;
  const data = new Float32Array(pos.count * 4);
  const ids = index.array;
  const upright = (i, j) => Math.abs(pos.getX(i) - pos.getX(j)) < .002 &&
    Math.abs(pos.getZ(i) - pos.getZ(j)) < .002 && Math.abs(pos.getY(i) - pos.getY(j)) > .18;

  function endpoint(i, u, v, w, h) {
    const k = i * 4;
    // A vertex welded to two different panels cannot encode both sets
    // of coordinates. Leave the connected section at its authored finish.
    if (data[k + 2] && (Math.abs(data[k] - u) > .005 ||
        Math.abs(data[k + 1] - v) > .005 || Math.abs(data[k + 2] - w) > .005)) {
      data[k + 2] = -1;
      return;
    }
    data[k] = u;
    data[k + 1] = v;
    data[k + 2] = w;
    data[k + 3] = h;
  }

  for (let k = 0; k < ids.length; k += 3) {
    let a = ids[k], b = ids[k + 1], c = ids[k + 2];
    if (!upright(a, b)) {
      if (upright(b, c)) {
        const first = a;
        a = b; b = c; c = first;
      } else if (upright(c, a)) {
        const last = c;
        c = b; b = a; a = last;
      } else continue;
    }
    const w = Math.hypot(pos.getX(a) - pos.getX(c), pos.getZ(a) - pos.getZ(c));
    if (w < .025) continue;
    const rise = pos.getY(b) - pos.getY(a);
    const h = Math.abs(rise), u = rise > 0 ? 0 : w;
    endpoint(a, u, rise > 0 ? 0 : h, w, h);
    endpoint(b, u, rise > 0 ? h : 0, w, h);
  }

  // Reject triangles without a matching opposite upright, for example
  // roof gables, tapered towers or the triangular side of a catwalk.
  let found = false;
  for (let k = 0; k < ids.length; k += 3) {
    const a = ids[k] * 4, b = ids[k + 1] * 4, c = ids[k + 2] * 4;
    const w = data[a + 2];
    if (w <= 0 || Math.abs(w - data[b + 2]) > .005 || Math.abs(w - data[c + 2]) > .005) {
      data[a + 2] = data[b + 2] = data[c + 2] = 0;
    } else found = true;
  }
  return found ? new THREE.BufferAttribute(data, 4) : null;
}
