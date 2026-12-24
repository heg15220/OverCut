// SRS §7.2 RF-3D-02/03 RNF-05/07. Do not mix heights with a different
// alignment or datum. Densely supported sections supersede coarse DEM
// crossfall, with a continuous transition to the DEM at coverage edges.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const dir = new URL("../../.cache/atlas-sections/", import.meta.url);
const heightLayers = new URL("../../.cache/atlas-lidar/", import.meta.url);
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

export function readSections(site, xy, heightBase) {
  const file = new URL(site.id + ".json", dir);
  // Exhibition and stadium floors, an archived course and an event-only jump
  // are not described by a bare-earth grid of the present-day site.
  if ([43,74,116,147].includes(site.id) || !existsSync(file) ||
      process.env.ATLAS_SKIP_SECTIONS === "1") return null;
  const meta = JSON.parse(readFileSync(new URL(site.id + ".json", heightLayers)));
  if (meta.eraMismatch || (meta.date && Number(meta.date) >
      ({84:2020,130:2019,136:2008,145:2008}[site.id] ?? Infinity))) return null;
  const fit = JSON.parse(readFileSync(file));
  const fine = new URL(site.id + ".fine", heightLayers);
  if (fit.id !== site.id || (!site.halves && fit.width !== site.width) || fit.heightBase !== heightBase ||
      fit.n !== xy.length || fit.rows.length !== xy.length || fit.rows.some(([x,z],i) =>
        Math.hypot(x-xy[i][0],z-xy[i][1]) > .008) ||
      (fit.fineSha??null) !== (existsSync(fine)?hash(fine):null) ||
      fit.cloudSha !== hash(new URL(site.id + ".json", heightLayers)) ||
      fit.groundSha !== hash(new URL(site.id + ".ground", heightLayers))) {
    throw Error("Cross sections do not match survey for site " + site.id);
  }
  return fit;
}

function median(values) {
  const sorted = values.slice().sort((a,b)=>a-b);
  return sorted[Math.floor(values.length/2)];
}

export function refineSections(fit, spacing, closed, base, banks) {
  if (!fit || fit.valid < base.length*.48) return { alt:base, banks, survey:null };
  const n=base.length;
  const idx=i=>closed ? (i+n)%n : Math.min(n-1,Math.max(0,i));
  const maxDifference=[84,123,136,145].includes(fit.id)?7:fit.id===95?4:2;
  const ok=fit.rows.map((row,i)=>row.length===6 && Math.abs(row[2]-base[i])<maxDifference &&
    row[4]<=.112 && row[5]>=14);
  const local=(i,half,fn)=>{
    const values=[];
    for (let k=-half;k<=half;k++) values.push(fn(idx(i+k),k));
    return values;
  };
  // Reject isolated walls/trenches in the classified ground. The gate
  // compares *differences* so it also works on steep climbs and descents.
  const gate=Math.max(2,Math.round(7/spacing));
  const centre=ok.map((good,i)=>{
    if (!good) return false;
    const support=local(i,gate,j=>ok[j]?j:-1).filter(j=>j>=0);
    if (support.length < gate+1) return false;
    const residual=j=>fit.rows[j][2]-base[j];
    return Math.abs(residual(i)-median(support.map(residual)))<.48 &&
      Math.abs(fit.rows[i][3]-median(support.map(j=>fit.rows[j][3])))<4.2;
  });
  // Interpolate across small occlusions along the same strand of track.
  // Never hop across a hairpin, across a long unmapped stretch, or across
  // a grade-separated bridge. Preserve holes in the reported support.
  const stations=centre.flatMap((ok,i)=>ok?[i]:[]);
  const values=centre.map((v,i)=>v?fit.rows[i].slice(2,4):null);
  for (let k=0;k<stations.length;k++) {
    const a=stations[k], b=stations[k+1] ?? (closed?stations[0]+n:a);
    const length=(b-a)*spacing;
    if (b<=a+1 || length>65) continue;
    const [y0,b0]=values[a], [y1,b1]=values[idx(b)];
    if (Math.abs(y0-y1)>length*.17 || Math.abs(b0-b1)>length*.55) continue;
    for(let i=a+1;i<b;i++) {
      const t=(i-a)/(b-a), y=y0+(y1-y0)*t;
      if(Math.abs(y-base[idx(i)])<maxDifference) values[idx(i)]=[y,b0+(b1-b0)*t];
    }
  }
  const radius=Math.max(3,Math.round(14/spacing));
  const alt=base.slice(), result=banks.slice();
  let influenced=0;
  for(let i=0;i<n;i++) {
    let count=0,y=0,b=0;
    for (let k=-radius;k<=radius;k++) {
      const j=idx(i+k);
      if (!values[j]) continue;
      const weight=radius+1-Math.abs(k);
      count+=weight;
      y+=weight*(values[j][0]-base[j]);
      b+=weight*values[j][1];
    }
    const ratio=count/(radius+1)**2;
    if (ratio<.28) continue;
    const u=Math.min(1,(ratio-.28)/.72);
    const mix=u*u*(3-2*u);
    // Retain the local grade. Only a smooth difference between datasets
    // may pass into the longitudinal profile.
    alt[i]=base[i]+y/count*mix;
    result[i]=banks[i]*(1-mix)+b/count*mix;
    influenced++;
  }
  // Enforce continuous roll at survey boundaries. Local smoothing is
  // symmetric even across the start line and never wraps an open course.
  for(let pass=0;pass<4;pass++) {
    const old=result.slice();
    for(let i=0;i<n;i++) {
      if(Math.max(Math.abs(old[i]-old[idx(i-1)]),Math.abs(old[i]-old[idx(i+1)]))>.38*spacing) {
        result[i]=old[i]*.5+(old[idx(i-1)]+old[idx(i+1)])*.25;
      }
    }
  }
  return {alt,banks:result,survey:{source:fit.source,gridM:fit.gridM,accepted:centre.filter(Boolean).length,
    influenced,sections:n,medianResidualM:fit.medianResidualM,groundSha:fit.groundSha}};
}
