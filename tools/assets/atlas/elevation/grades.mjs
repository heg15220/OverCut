// RF-3D-02/03/04, RNF-05/07, SRS §7.2. Offline longitudinal repairs.
// Only modify the sampled road. Retain the source raster, vertical datum,
// station order, horizontal survey and transverse slopes.
import { projection } from "../elevation.mjs";

// https://download.mapterhorn.com/coverage-index.pmtiles (z12, 2026-09-14).
// The Bend and Winton have only the 30 m Copernicus GLO-30 surface model.
// The tile pixel pitch is finer than the observations. These estimates are
// restricted to the surveyed pit straights and taper out at both ends.
// Source and diagnostics in GRADES.md.
const straight = {
  8: { origin: [-499.3, -70.9], start: -350, end: 240, taper: 85, sigma: 44 },
  41: { origin: [19.1, 139.81], start: -260, end: 195, taper: 70, sigma: 40 },
};

const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);

function pitStraight({ origin, start, end, taper, sigma }, xy, y, s, length) {
  if (distance(origin, xy[0]) > 1) throw Error("Review pit straight after start-line change");
  const along = s.map((d) => (d > length / 2 ? d - length : d));
  return y.map((v, i) => {
    const t = Math.min(1, (along[i] - start) / taper, (end - along[i]) / taper);
    if (t <= 0) return v;
    // Gaussian-weighted local linear regression along the road, including
    // both sides of the lap seam. A constant grade is an exact fixed point.
    let w = 0,
      x = 0,
      xx = 0,
      h = 0,
      xh = 0;
    for (let j = 0; j < y.length; j++) {
      const d = (along[j] - along[i]) / sigma;
      if (Math.abs(d) > 4) continue;
      const weight = Math.exp(-0.5 * d * d);
      w += weight;
      x += weight * d;
      xx += weight * d * d;
      h += weight * y[j];
      xh += weight * d * y[j];
    }
    const estimate = (h * xx - x * xh) / (w * xx - x * x);
    return v + t * t * (3 - 2 * t) * (estimate - v);
  });
}

// © OpenStreetMap contributors, ODbL. Service tunnel under the main straight.
// https://www.openstreetmap.org/way/34404647 (layer -1, tunnel=yes).
function monza(site, xy, y, s) {
  const centre = projection(site).local([9.2808128, 45.6163702]);
  const offsets = xy.map((p) => distance(centre, p));
  const i = offsets.indexOf(Math.min(...offsets));
  if (offsets[i] > 3) throw Error("Review Monza underpass registration");
  // Include the shoulders of the DEM trough left by the existing grade
  // filter. Never apply the patch to an updated model with a sound deck.
  let a = i,
    b = i;
  while (a > 0 && s[i] - s[a] < 52) a--;
  while (b < s.length - 1 && s[b] - s[i] < 52) b++;
  if (a < 4 || b + 4 >= y.length) throw Error("Review Monza support stations");
  if (Math.min(y[a], y[b]) - y[i] < 0.8 || Math.abs(y[b] - y[a]) > 0.8) return y;
  const span = s[b] - s[a],
    delta = y[b] - y[a];
  // Estimate both approach tangents over 20 m. Limit their magnitude to
  // retain monotonicity without introducing a second crest or dip.
  const tangent = (lo, hi) => {
    const change = ((y[hi] - y[lo]) * span) / (s[hi] - s[lo]);
    return Math.sign(delta) * Math.max(0, Math.min(2 * Math.abs(delta), Math.sign(delta) * change));
  };
  const entry = tangent(a - 4, a),
    exit = tangent(b, b + 4);
  const out = y.slice();
  for (let k = a + 1; k < b; k++) {
    const t = (s[k] - s[a]) / span,
      u = 1 - t;
    out[k] = y[a] + delta * t * t * (3 - 2 * t) + u * t * (u * entry - t * exit);
  }
  return out;
}

// Bare earth is part of the driving surface at these four venues. The
// usual long filter for roofs, bridges and trees erases the McCoy crest
// and can carry a 3 m error down the Reno descent. Only the reviewed
// alignments with dense classified ground qualify. Daytona's temporary
// jump remains an event model.
export function dirtGrades(site, xy, prior, fit, survey) {
  if (site.kind !== "offroad" || ![44,49,54,68].includes(site.id) || !survey ||
      !fit || fit.gridM > 1 || fit.id !== site.id || survey.accepted < xy.length*.98)
    return prior;
  const n = xy.length;
  const measured = fit.rows.map(row => row.length === 6 && row[4] <= .112 && row[5] >= 14);
  const height = fit.rows.map(row => row[2]);
  const step = xy.map((p,i) => distance(p,xy[(i+n-1)%n]));
  if (step.some(d => d < 1 || d > 5.2)) return prior;
  // Three consecutive unaccepted sections in the 2017 Reno USGS survey.
  // Interpolate along this one flank only. Preserve the observed support
  // count and reject new gaps or a changed summit on a later survey.
  const missing = measured.flatMap((ok,i) => ok ? [] : [i]);
  if (missing.length) {
    if (site.id !== 68 || missing.join(",") !== "241,242,243" ||
        Math.abs(height[240]-21.438) > .12 || Math.abs(height[244]-15.658) > .12)
      return prior;
    const span = step.slice(241,245).reduce((a,b) => a+b,0);
    let s = 0;
    for (const i of missing) {
      s += step[i];
      height[i] = height[240] + (height[244]-height[240])*s/span;
    }
  }
  // Reject discontinuities before smoothing. The maximum measured
  // grade on this one flank is steeper than a tarmac road.
  const slope = height.map((h,i) => (h-height[(i+n-1)%n])/step[i]);
  if (slope.some((v,i) => !Number.isFinite(v) || Math.abs(v) >
      (site.id === 68 && i >= 241 && i <= 246 ? .31 : .24) ||
      Math.abs(v-slope[(i+n-1)%n]) > .175)) return prior;
  // Smooth in metres on both sides of the lap seam. A constant grade
  // and a level road are fixed points even at unevenly spaced samples.
  let result = height;
  for (let pass = 0; pass < 2; pass++) {
    result = result.map((h,i) => {
      const a = (i+n-1)%n, b = (i+1)%n;
      const mid = (result[a]*step[b] + result[b]*step[i])/(step[i]+step[b]);
      return h + .4*(mid-h);
    });
  }
  return result;
}

// RF-3D-03 §7.2. The surface model includes roofs, trees and pre-event
// works. Use a robust local estimate in metres along the lap, including
// the seam. Never mix the opposing carriageways of the Baku boulevard.
const profileRadiusM = {153: 28, 154: 44, 155: 65, 156: 29, 157: 26,
  158: 12, 159: 45, 160: 30, 161: 45, 163: 24};
// Boulevard Louis II and the Tunnel Louis II. The surface model returns the
// hotel deck overhead. Hold the road between the levels at both mouths.
const covered = {158: [1545, 1930]};
function underDeck([from,to],xy,y) {
  const s=[0];
  for(let i=1;i<xy.length;i++) s.push(s[i-1]+distance(xy[i],xy[i-1]));
  const a=s.findIndex(d=>d>=from), b=s.findIndex(d=>d>=to);
  return y.map((h,i)=>{
    if(i<=a || i>=b) return h;
    const t=(s[i]-s[a])/(s[b]-s[a]);
    return y[a]+(y[b]-y[a])*t*t*(3-2*t);
  });
}
function raceProfile(xy, y, sigma) {
  const n = xy.length;
  const step = xy.map((p,i) => distance(p,xy[(i+1)%n]));
  function smooth(values, radius, robust) {
    return values.map((h,i) => {
      const samples = [[h,1]];
      for (const dir of [-1,1]) {
        let d=0, j=i;
        while (d<radius*3) {
          const next=(j+dir+n)%n;
          d+=step[dir>0 ? j : next];
          if (next===i) break;
          samples.push([values[next], Math.exp(-0.5*(d/radius)**2)]);
          j=next;
        }
      }
      const heights=robust ? samples.map(p=>p[0]).sort((a,b)=>a-b) : [];
      const median=heights[Math.floor(heights.length/2)];
      let sum=0, weight=0;
      for (const [v,w] of samples) {
        const factor=robust ? w/Math.sqrt(1+((v-median)/3)**2) : w;
        sum+=factor*v;
        weight+=factor;
      }
      return sum/weight;
    });
  }
  return smooth(smooth(y,sigma,true),sigma*0.75,false);
}

export function reviewGrades(site, xy, y, source, survey) {
  // Decks measured over a street course: the model returns their top.
  for (const span of site.covered || []) if (!survey) y = underDeck(span, xy, y);
  if (source==="Mapterhorn" && !survey && profileRadiusM[site.id]) {
    // At Valencia the DEM records water between the two open leaves.
    // Interpolate between dry approaches before smoothing the closed deck.
    if (site.id===163) y = underDeck([1685,1905],xy,y);
    // Clear the deck first: its flanks would bleed into both approaches.
    const floor=covered[site.id] && !site.halves ? underDeck(covered[site.id],xy,y) : y;
    return raceProfile(xy,floor,profileRadiusM[site.id]);
  }
  const band = straight[site.id];
  if (source !== "Mapterhorn" || survey || (!band && site.id !== 93)) return y;
  const s = [0];
  for (let i = 1; i < xy.length; i++) s.push(s[i - 1] + distance(xy[i], xy[i - 1]));
  return band ? pitStraight(band, xy, y, s, s.at(-1) + distance(xy.at(-1), xy[0])) : monza(site, xy, y, s);
}
