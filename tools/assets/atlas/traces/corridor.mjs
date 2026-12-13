/** RF-3D-02/03 RNF-05/07 §7.2. Fit a periodic centreline between surveyed
 * edge pairs in local east/south metres. At Huset's and Fairbury the clay
 * continues across an apron below the bank. Keep the centre on the slope.
 */
import {projection} from '../elevation.mjs';

const gap=([x,z],[a,b])=>Math.hypot(x-a,z-b);
const spans=p=>p.map((a,i)=>gap(a,p[(i+1)%p.length]));

export function corridorTargets({pairs,bankedWidthM=Infinity}) {
  return pairs.map(([x,z,a,b])=>{
    const f=.5*Math.min(1,bankedWidthM/gap([x,z],[a,b]));
    return [a+(x-a)*f,b+(z-b)*f];
  });
}

// Regularise changes of curvature rather than straightening the bends.
// K is the third divided difference in metres of chord length, including
// the seam. Solve (I + fitM^6 K'K) p = observations for x and z together.
function regularise(targets,fitM) {
  const n=targets.length,ds=spans(targets);
  if(n<6||ds.some(d=>!Number.isFinite(d)||d<.5))throw Error('Overlapping or invalid edge controls');
  const matrix=targets.map(([x,z],i)=>{
    const row=new Float64Array(n+2);
    row[i]=1;row[n]=x;row[n+1]=z;
    return row;
  });
  for(let i=0;i<n;i++){
    const ids=[i+n-1,i,i+1,i+2].map(j=>j%n);
    const [a,b,c]=ids.map(j=>ds[j]);
    const l=2/((a+b)*a),m=2/(a*b),u=2/((a+b)*b);
    const r=2/((b+c)*b),s=2/(b*c),v=2/((b+c)*c);
    const k=[-l,m+r,-u-s,v].map(d=>d*fitM**3/b);
    for(let j=0;j<4;j++)for(let t=0;t<4;t++)matrix[ids[j]][ids[t]]+=k[j]*k[t];
  }
  // The system is positive definite, with fewer than sixty pairs per loop.
  for(let i=0;i<n;i++){
    const pivot=matrix[i][i];
    for(let k=i;k<n+2;k++)matrix[i][k]/=pivot;
    for(let j=0;j<n;j++)if(j!==i){
      const f=matrix[j][i];
      for(let k=i;k<n+2;k++)matrix[j][k]-=f*matrix[i][k];
    }
  }
  return matrix.map(row=>[row[n],row[n+1]]);
}

// Periodic Hermite with metre-valued tangents, also used on the rallycross
// infield where the permanent asphalt and the temporary path share tangents.
export function closedCurve(anchors,spacing=2) {
  const n=anchors.length,ds=spans(anchors);
  const tangent=anchors.map((_,i)=>{
    const prev=(i+n-1)%n,next=(i+1)%n;
    return anchors[next].map((p,k)=>(p-anchors[prev][k])/(ds[i]+ds[prev]));
  });
  const result=[];
  for(let i=0;i<n;i++){
    const next=(i+1)%n,count=Math.ceil(ds[i]/spacing);
    for(let j=0;j<count;j++){
      const t=j/count,t2=t*t,t3=t*t2;
      result.push(anchors[i].map((x,k)=>x+(anchors[next][k]-x)*(3*t2-2*t3)+
        ds[i]*((t3-2*t2+t)*tangent[i][k]+(t3-t2)*tangent[next][k])));
    }
  }
  return [...result,result[0]];
}

export function throughEdges(site,edges) {
  const {geo}=projection(site);
  if(site.lon!==edges.origin[0]||site.lat!==edges.origin[1])throw Error('Survey origin changed '+site.id);
  const anchors=regularise(corridorTargets(edges),edges.fitM);
  return closedCurve(anchors).map(p=>geo(p).map(v=>Number(v.toFixed(7))));
}
