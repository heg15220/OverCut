// RF-3D-03, RF-SIM-11, RNF-06. Only selected centrelines and sampled heights
// travel with a save and the simulation worker. Same x/z as splines.
import hydrology from "../data/balance/hydrology.json";
import weather from "../data/balance/race-weather.json";

// One sample per row of the drainage model. Use horizontal distance on the
// saved decimetre axis, not the vertex index or the terrain under a bridge.
export function elevationProfileCm(points) {
  const count = hydrology.grid.rowsPerSector * weather.sectors.count;
  const ds = [0];
  for (let i = 0; i < points.length; i++) {
    const [x, , z] = points[i];
    const [u, , v] = points[(i + 1) % points.length];
    ds.push(ds[i] + Math.hypot(Math.round(x * 10) - Math.round(u * 10), Math.round(z * 10) - Math.round(v * 10)));
  }
  let i = 0;
  return Array.from({ length: count }, (_, row) => {
    const s = ds[points.length] * row / count;
    while (i + 1 < points.length && ds[i + 1] <= s) i++;
    const t = (s - ds[i]) / (ds[i + 1] - ds[i] || 1);
    const y = points[i][1], next = points[(i + 1) % points.length][1];
    const cm = Math.round((y + (next - y) * t) * 100);
    if (!Number.isFinite(cm)) throw Error("invalid-elevation");
    return cm === 0 ? 0 : cm;  // JSON saves canonicalise negative zero.
  });
}

export function encodePath(site) {
  if (!site.closed || site.points.length < 3) throw Error("open-layout");
  const prev = [0, 0];
  let code = "";
  for (const [x, , z] of site.points) {
    for (let i = 0; i < 2; i++) {
      const value = i ? z : x;
      const current = Math.round(value * 10);
      const delta = current - prev[i];
      prev[i] = current;
      let v = delta < 0 ? -2 * delta - 1 : 2 * delta;
      while (v >= 32) {
        code += String.fromCharCode(95 + (v & 31));
        v >>>= 5;
      }
      code += String.fromCharCode(63 + v);
    }
  }
  return code;
}

export function decodePath(code) {
  const points = [];
  let v = 0;
  let shift = 0;
  for (const char of code) {
    const n = char.charCodeAt(0) - 63;
    if (n < 0 || n > 63 || shift > 25) throw Error("invalid-layout");
    v |= (n & 31) << shift;
    if (n >= 32) shift += 5;
    else {
      points.push((points[points.length - 2] || 0) + ((v >>> 1) ^ -(v & 1)));
      shift = v = 0;
    }
  }
  if (shift || points.length < 6 || points.length % 2) throw Error("invalid-layout");
  return points;
}

// Half widths of a measured course in decimetres, two hexadecimal digits per
// point of the path. They travel with the save next to the centreline.
export const encodeHalves = halves => halves.map(v => Math.round(v * 10).toString(16).padStart(2, "0")).join("");
export const decodeHalves = code => Array.from({ length: code.length / 2 }, (_, i) => parseInt(code.substr(i * 2, 2), 16) / 10);
