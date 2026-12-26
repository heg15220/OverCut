// RF-3D-02/03 §7.2. Shared sampled centreline and elevation for Blender,
// the atlas and a custom race. Driving line offsets belong to the simulator.
import fs from "node:fs";
import { projection, elevations, limitGrade } from "./elevation/index.mjs";
const raceSpecs=JSON.parse(fs.readFileSync(new URL("./elevation/race-specs.json",import.meta.url)));
import { readSections, refineSections } from "./elevation/sections.mjs";
import { reviewGrades, dirtGrades } from "./elevation/grades.mjs";
import { winton } from "./elevation/altimetry/winton.mjs";

const round = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const distance = ([x, z], [a, b]) => Math.hypot(x - a, z - b);
const length = (path) => path.reduce((sum, p, i) => (i ? sum + distance(path[i - 1], p) : 0), 0);
const at = (n, closed) => (i) => (closed ? (i + n) % n : clamp(i, 0, n - 1));

function resample(path, step) {
  const count = Math.ceil(length(path) / step),
    spacing = length(path) / count;
  let j = 0,
    start = 0;
  const samples = [];
  for (let i = 0; i < count; i++) {
    const d = i * spacing;
    while (j < path.length - 2 && start + distance(path[j], path[j + 1]) <= d) {
      start += distance(path[j], path[j + 1]);
      j++;
    }
    const a = path[j],
      b = path[j + 1],
      f = (d - start) / distance(a, b);
    samples.push(a.map((x, k) => x + f * (b[k] - x)));
  }
  samples.push(path.at(-1));
  return samples;
}

function filter(values, radius, closed) {
  const index = at(values.length, closed);
  return values.map((v, i) => {
    if (!closed && (i === 0 || i === values.length - 1)) return v;
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += values[index(i + k)] * (1 + radius - Math.abs(k));
    return sum / (1 + radius) ** 2;
  });
}

// Bare earth at an underpass belongs to the lower road. Detect a PAIR
// of opposed step discontinuities. Do not remove a genuine sustained grade
// or flatten a long crest. Preserve the datum at both approaches.
export function bridgeProfiles(raw,spacing,closed,kind) {
  const alt=raw.slice(),n=raw.length,atIndex=at(n,closed), intervals=[];
  const maxJump=(kind==="street"?.14:kind==="hill"?.30:.23)*spacing;
  const jump=i=>raw[atIndex(i+1)]-raw[atIndex(i)];
  const touched = new Set();
  for(let i=0;i<n-(closed?0:1);i++) {
    if(touched.has(i)||Math.abs(jump(i))<maxJump)continue;
    const sign=Math.sign(jump(i));
    let end=i+1;
    const stop=Math.min(n/4,Math.ceil(94/spacing));
    while(end<i+stop && (closed || end<n-1) && sign*jump(end)>-maxJump*.88)end++;
    if(end>=i+stop || (!closed && end>=n-1))continue;
    let a=i,b=end+1;
    while(a>i-3 && (closed||a>0) && sign*jump(a-1)>.105*spacing)a--;
    while(b<end+4 && (closed||b<n-1) && -sign*jump(b)>.105*spacing)b++;
    if(Math.abs(raw[atIndex(b)]-raw[atIndex(a)])/(spacing*(b-a))>.16)continue;
    const fitted=k=>raw[atIndex(a)]+(raw[atIndex(b)]-raw[atIndex(a)])*(k-a)/(b-a);
    const residual=Array.from({length:b-a-1},(_,j)=>sign*(raw[atIndex(a+j+1)]-fitted(a+j+1)));
    const height=Math.max(...residual);
    if(height<.84 || residual.filter(d=>d>height*.26).length<residual.length*.4)continue;
    for(let k=a+1;k<b;k++){
      alt[atIndex(k)]=fitted(k);
      touched.add(atIndex(k));
    }
    intervals.push([atIndex(a),atIndex(b),round(-sign*height)]);
  }
  return {alt,intervals};
}

function heightProfile(alt, spacing, closed, oval) {
  // Digital surface models can pick up individual structures and trees.
  // Limit isolated spikes from both directions without flattening long climbs.
  const index = at(alt.length, closed),
    grade = oval ? 0.055 : closed ? 0.19 : 0.25;
  const radius = Math.round((oval ? 35 : 20) / spacing);
  const y = filter(alt, radius, closed);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 2 * y.length; k++) {
      const i = pass ? y.length - 1 - (k % y.length) : k % y.length,
        next = y[index(i + (pass ? 1 : -1))];
      y[i] = clamp(y[i], next - grade * spacing, next + grade * spacing);
    }
  }
  return filter(y, radius, closed);
}

export function prepare(site, coords) {
  if (!coords?.length) return null;
  const { local } = projection(site),
    closed = site.kind !== "hill";
  const path = [];
  for (const p of coords.map(local)) if (!path.length || distance(p, path.at(-1)) > 0.2) path.push(p);
  if (path.length < 5) return null;
  if (closed) {
    if (distance(path[0], path.at(-1)) < 0.2) path.pop();
    path.push(path[0]);
  }
  const measured = length(path);
  return { path, closed, measured, error: Math.abs(measured / site.length - 1) };
}

// A mapped line can follow the edge of a banked apron. Use reviewed
// lateral controls, with a continuous normal and a cyclic smoothing kernel.
export function registerRibbon(site, route, review) {
  if (!review) return route;
  if (!route.closed || Math.abs(route.measured-review.length)>1)
    throw Error("Road calibration needs review " + site.id);
  const pts=resample(route.path,route.measured/(review.stations-.01)).slice(0,-1);
  if (pts.length!==review.stations) throw Error("Wrong station count");
  const controls=review.adjustment;
  const shift=filter(pts.map((_,i)=>{
    const j=controls.findIndex(([k])=>k>i);
    const [a,u]=controls[j-1], [b,v]=controls[j];
    return u+(i-a)/(b-a)*(v-u);
  }),3,true);
  const idx=at(pts.length,true);
  const path=pts.map(([x,z],i)=>{
    const a=pts[idx(i-3)], b=pts[idx(i+3)];
    const t=shift[i]/distance(a,b);
    return [x+t*(a[1]-b[1]),z+t*(b[0]-a[0])];
  });
  path.push(path[0]);
  const measured=length(path);
  return {...route,path,measured,error:Math.abs(measured/site.length-1),
    geometrySource:route.geometrySource+" + "+(review.label||"NOAA / NAIP"),reference:review.url};
}

// Half widths of the source vertices at the resampled stations.
function widths(path, halves, measured, n) {
  const marks = [0];
  for (let i = 1; i < path.length; i++) marks.push(marks[i - 1] + distance(path[i - 1], path[i]));
  let j = 0;
  return Array.from({ length: n }, (_, i) => {
    const s = (i * measured) / n;
    while (marks[j + 1] <= s) j++;
    const t = (s - marks[j]) / (marks[j + 1] - marks[j]);
    return round(halves[j] + t * (halves[(j + 1) % halves.length] - halves[j]));
  });
}

export async function makeLayout(site, { path, closed, measured, halves, kerbs }) {
  const oval = ["oval", "trioval"].includes(site.kind);
  // A measured course is already fair and needs its hairpins at full detail.
  const step = halves ? 3 : clamp(measured / 290, 1.3, 5);
  const raw = resample(path, step);
  if (closed) raw.pop();
  const spacing = measured / (closed ? raw.length : raw.length - 1);
  // Smooth the surveyed polyline over a short arc to avoid heading jumps.
  const radius = Math.ceil((oval ? 6 : 3) / spacing);
  const [xs, zs] = halves ? [0, 1].map((k) => raw.map((p) => p[k])) : [0, 1].map((k) =>
    filter(
      filter(
        raw.map((p) => p[k]),
        radius,
        closed,
      ),
      radius,
      closed,
    ),
  );
  const xy = xs.map((x, i) => [x, zs[i]]);
  const { alt, heightBase, terrain, source, spacingM, bankProfile } = await elevations(site, xy);
  const corrected = bridgeProfiles(alt,spacing,closed,site.kind);
  const fit=readSections(site,xy,heightBase);
  const refined=refineSections(fit,spacing,closed,limitGrade(site,corrected.alt,spacing),bankProfile || alt.map(()=>0));
  const profile = reviewGrades(site, xy, heightProfile(refined.alt, spacing, closed, oval), source, refined.survey);
  const y = site.id === 41 && source === "Mapterhorn" && !refined.survey && !fit
    ? winton(site, xy, profile) : dirtGrades(site, xy, profile, fit, refined.survey);
  if (refined.survey && y !== profile) refined.survey.longitudinal = "bare-ground";
  // https://mt-washington.com/mount-washington-road-race/course-details/
  // Constrain the last approach on the open hillclimb using actual plan
  // distances. Holding the final DEM sample during smoothing created a lip.
  if(site.id===55) {
    for(let i=1;i<y.length;i++) {
      const dz=.22*distance(xy[i],xy[i-1]);
      y[i]=clamp(y[i],y[i-1]-dz,y[i-1]+dz);
    }
  }
  // A stadium field / lower exhibition floor is planar. DEM tiles encode
  // adjacent stands, grading and occasionally the roof, not the event deck.
  if (site.id === 43 || site.id === 74) {
    const floor = site.id===43 ? raceSpecs[43].centreAltitudeM-heightBase :
      [...alt].sort((a,b)=>a-b)[Math.floor(alt.length/2)];
    y.fill(floor);
    for(let i=0;i<terrain.heights.length;i++) {
      const px=terrain.x+(i%terrain.n)*terrain.step, pz=terrain.z+Math.floor(i/terrain.n)*terrain.step;
      const outside = site.id===43 ? Math.hypot(Math.max(0,Math.abs(px+6.5)-55),pz-14)-41 :
        Math.max(Math.abs(px-120)-64, Math.abs(pz+4.8)-57);
      terrain.heights[i] = Math.round((floor + clamp(outside/(site.id===43?26:10),0,1)*(terrain.heights[i]-floor))*10)/10;
    }
  }
  const index = at(xy.length, closed);
  // A DEM encodes a single height at a crossing. Reconstruct the two decks
  // with a smooth transition. Suzuka's eastbound back straight is on top
  // (OSM way 175231434). For Oran Park use the later bridge approach.
  if (site.id === 106 || site.id === 116 || site.crossing) {
    let best = Infinity,
      upper,
      lower;
    for (let i = 0; i < xy.length; i++)
      for (let j = i + Math.floor(xy.length * 0.1); j < i + xy.length * 0.9 && j < xy.length; j++) {
        const d = distance(xy[i], xy[j]);
        if (d < best) {
          best = d;
          upper = j;
          lower = i;
        }
      }
    if (best < spacing * 1.1) {
      if (
        site.id === 106 &&
        Math.abs(xs[upper] - xs[index(upper - 1)]) < Math.abs(xs[lower] - xs[index(lower - 1)])
      )
        [upper, lower] = [lower, upper];
      if (site.crossing === "first") [upper, lower] = [lower, upper];
      const lift = Math.max(0, (site.crossingM || 7.2) + y[lower] - y[upper]);
      for (let k = -Math.floor(85 / spacing); k <= 85 / spacing; k++) {
        const change = (lift * (1 + Math.cos((Math.PI * k * spacing) / 85))) / 2;
        y[index(upper + k)] += change * 0.45;
        y[index(lower + k)] -= change * 0.55;
      }
    }
  }
  const span = Math.ceil(Math.min(measured * 0.035, oval ? 40 : 12) / spacing);
  const curvature = xy.map(([x, z], i) => {
    const [xa, za] = xy[index(i - span)],
      [xb, zb] = xy[index(i + span)];
    return Math.atan2((z - za) * (xb - x) - (x - xa) * (zb - z), (x - xa) * (xb - x) + (z - za) * (zb - z));
  });
  const peak = Math.max(0.01, ...curvature.map(Math.abs)) * 0.8;
  const bank = filter(
    curvature.map((v) => site.bank * clamp(v / peak, -1, 1)),
    span,
    closed,
  );
  const finalBank = bankProfile ? refined.banks :
    (refined.survey ? refineSections(fit,spacing,closed,corrected.alt,bank).banks : bank);
  const specification=site.specification || raceSpecs[site.id];
  const points = xy.map(([x,z],i)=>{
    const t=i/xy.length;
    let roll=finalBank[i], rise=0;
    if (specification?.maximumDeg) roll=Math.min(roll,specification.maximumDeg);
    if (specification?.controls) {
      const curves=specification.controls;
      const j=curves.findIndex(([s])=>s>t);
      const [a,u]=curves[j-1], [b,v]=curves[j];
      const k=(t-a)/(b-a);
      roll=u+(v-u)*k*k*(3-2*k);
    }
    if (specification?.jump) {
      const {at,spanM,riseM}=specification.jump;
      const d=(t-at)*measured;
      if (Math.abs(d)<spanM/2) rise=riseM*(1+Math.cos(2*Math.PI*d/spanM))*.5;
    }
    return [round(x),round(y[i]+rise),round(z),round(roll)];
  });
  const bankSamples = specification?.controls ? 0 :
    bankProfile?.filter(Number.isFinite).length || refined.survey?.accepted || 0;
  const wide = halves && widths(path, halves, measured, points.length);
  const own = wide && { halves: wide, kerbs,
    gridWidthM: round(2 * Math.min(...wide.slice(-Math.ceil(170 / spacing)))) };
  return { id: site.id, closed, points, ...own, terrain, heightBase, elevationSource:source,
    gridSpacingM: spacingM ? round(spacingM) : null, bankSamples, deckRepairs: corrected.intervals,
    sections:refined.survey || undefined, specification };
}
