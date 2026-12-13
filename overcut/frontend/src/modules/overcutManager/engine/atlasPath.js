// RF-3D-03, RNF-06. Only the chosen centrelines travel with a save and the
// simulation worker. Delta-coded decimetres, same x/z convention as splines.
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
