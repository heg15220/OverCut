/** Offline review of UV text direction on both flanks, the nose and wings.
 * A mirrored atlas isn't necessarily a mirrored car. Estimate two physical
 * typesetting axes by sampling the actual UV chart, even through seams.
 * RF-3D-01/02/04/05/06. Never changes the asset or annotation files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {surface} from './surface.mjs';
const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../.cache/identity/external');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const layers=read('decals.json'),meta=read('index.json').textures;
const [start=1,end=start]=process.argv.slice(2).map(Number);
const plus=(a,b)=>a.map((v,k)=>v+b[k]);
const unit=p=>{const d=Math.hypot(...p);return d?p.map(v=>v/d):[0,0,0]};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const at=(ax,k)=>ax[k].sort((a,b)=>a-b)[Math.floor(ax[k].length/2)];
const round=x=>Math.round(x*100)/100;
function direction(zone,s){
  const {w,h,mask,xyz}=s;
  const scale=Math.max(w,h)/1024;
  const a=zone.angle*Math.PI/180,c=Math.cos(a),r=Math.sin(a);
  const x=zone.x*scale,y=zone.y*scale;
  const spanU=zone.w*scale,spanV=zone.h*scale;
  const countU=Math.max(2,Math.min(26,Math.round(spanU))),countV=Math.max(2,Math.min(16,Math.round(spanV)));
  let U=[0,0,0],V=[0,0,0],N=[0,0,0];const P=[[],[],[]];
  let total=0;
  const winding=[0,0,0,0];
  for(let i=0;i<countU;i++)for(let j=0;j<countV;j++){
    const u=((i+.5)/countU-.5)*spanU,v=((j+.5)/countV-.5)*spanV;
    const px=Math.floor(x+c*u-r*v),py=Math.floor(y+r*u+c*v);
    const idx=py*w+px;
    if(px<0||py<0||px>=w-1||py>=h-1||!mask[idx]||!mask[idx+1]||!mask[idx+w])continue;
    winding[s.winding[idx]]++;
    const k=idx*3,dX=[],dY=[];
    for(let d=0;d<3;d++){
      dX.push(xyz[k+3+d]-xyz[k+d]);
      dY.push(xyz[k+3*w+d]-xyz[k+d]);
    }
    if(Math.hypot(...dX)>.036||Math.hypot(...dY)>.036)continue;
    const uV=unit(dX.map((t,d)=>(c*t+r*dY[d])*(zone.mirror?-1:1)));
    const vV=unit(dY.map((t,d)=>c*t-r*dX[d]));
    if(Math.hypot(...uV)<.5||Math.hypot(...vV)<.5)continue;
    U=plus(U,uV);V=plus(V,vV);N=plus(N,unit(cross(uV,vV)));
    P.forEach((v,d)=>v.push(xyz[k+d]));total++;
  }
  const handed=winding[1]+winding[2]+winding[3];
  const reverse=handed>0&&(zone.mirror?winding[2]:winding[1])>.8*handed;
  const orientation={wheel:s.wheel,winding,reverse};
  if(!total)return {total,...orientation};
  const pos=P.map((_,k)=>at(P,k));
  const [x0,y0,z0]=pos;
  const strength=Math.min(Math.hypot(...U),Math.hypot(...V),Math.hypot(...N))/total;
  [U,V,N]=[U,V,N].map(unit);
  let hint='';
  const side=Math.sign(x0);
  if(Math.abs(x0)>.035&&side&&Math.abs(N[0])>.43&&Math.abs(U[2])>.50&&Math.abs(V[1])>.35){
    if(side*U[2]<0)hint+='X';
    if(V[1]>0)hint+='Y';
  }else if(Math.abs(U[0])>.72&&Math.abs(V[2])>.52&&z0>2.12){
    if(U[0]>0)hint+='X';
    if(V[2]<0)hint+='Y';
  }
  return {...orientation,total,hint:s.wheel?'':hint,pos:pos.map(round),u:U.map(round),v:V.map(round),n:N.map(round),strength:round(strength)};
}
const result={};
for(const id of Object.keys(layers).sort()){
  if(+id<start||+id>end)continue;
  const m=meta[id];
  const scale=Math.min(1,1216/Math.max(m.width,m.height));
  try{
    const s=surface(m,Math.floor(m.width*scale),Math.floor(m.height*scale),0);
    result[id]=layers[id].map(z=>({...z,...direction(z,s)}));
  }catch(error){console.error(id,error.message)}
}
const out=path.join(dir,'orientation');
fs.mkdirSync(out,{recursive:true});
for(const [id,recs] of Object.entries(result))fs.writeFileSync(path.join(out,id+'.json'),JSON.stringify(recs));
console.log(Object.keys(result).length,'atlases',Object.values(result).flat().length,'zones');
