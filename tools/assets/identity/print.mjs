/** Print reviewed vinyl placements onto each stock map at its native resolution.
 * RF-3D-01/02/04/05/06, SRS §7.2. Never writes to the original, the Web root
 * or the backup. Cut-out layers require coverage as well as an RGB replacement.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {graphic} from './marks.mjs';
import {wrapped} from './wrap.mjs';
import {sun10} from './marks10.mjs';
import {carbon25} from './marks25.mjs';
import {fadePanel,engineCover,splitPaint} from './gradients.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const dir=path.resolve(here,'../.cache/identity/external');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
const maps=read('index.json').textures;
const layers=read('decals.json');
const digest=buf=>createHash('sha256').update(buf).digest('hex');
// Follow local imports, including the car-specific projectors. If a stamp
// or one of its helpers changes, an old receipt must not pass verification.
const files=new Map();
function dependency(file){
  if(files.has(file))return;
  const source=fs.readFileSync(path.join(here,file),'utf8').replace(/\r\n/g,'\n');
  files.set(file,source);
  for(const [,name] of source.matchAll(/from\s+['"]\.\/([a-z0-9_]+\.mjs)['"]/gi))dependency(name);
}
dependency('print.mjs');
const revision=digest(JSON.stringify([...files]));
const verify=process.argv.includes('--verify');
const out=path.join(dir,'paint');
const proofs=path.join(dir,'proofs');
for(const folder of [out,proofs]) fs.mkdirSync(folder,{recursive:true});
const rgb=s=>s==='-'?null:s.match(/../g).map(x=>parseInt(x,16));
const hex=c=>'#'+c.slice(0,3).map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join('');
const luma=([r,g,b])=>.299*r+.587*g+.114*b;
const dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
function colour(samples,base,limit=0){
  const hist=new Map();
  for(const [r,g,b,a] of samples){
    if(a<72 || base&&dist([r,g,b],base)<limit)continue;
    const k=(r>>4)*256+(g>>4)*16+(b>>4);
    if(!hist.has(k))hist.set(k,[0,0,0,0]);
    const v=hist.get(k);
    v[0]+=r;v[1]+=g;v[2]+=b;v[3]++;
  }
  const top=[...hist.values()].sort((a,b)=>b[3]-a[3])[0];
  return top?top.slice(0,3).map(x=>x/top[3]):null;
}
function fitIllumination(edges,base){
  // Estimate the underlying panel's gradient, excluding non-paint pixels
  // (lettering, pinstripes and the adjacent island across a UV seam).
  let n=0,x=0,y=0,xx=0,yy=0,xy=0;
  const sum=[[0,0,0],[0,0,0],[0,0,0]];
  for(const point of edges){
    const [, , ,a,u,v]=point;
    if(a<200||dist(point,base)>1900)continue;
    n++;x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v;
    for(let i=0;i<3;i++){sum[i][0]+=point[i];sum[i][1]+=point[i]*u;sum[i][2]+=point[i]*v}
  }
  const det=n*(xx*yy-xy*xy)-x*(x*yy-xy*y)+y*(x*xy-xx*y);
  return sum.map(([s,t,r],i)=>n<6||det<.02?[base[i],0,0]:[
    (s*(xx*yy-xy*xy)-x*(t*yy-xy*r)+y*(t*xy-xx*r))/det,
    (n*(t*yy-xy*r)-s*(x*yy-xy*y)+y*(x*r-t*y))/det,
    (n*(xx*r-t*xy)-x*(x*r-t*y)+s*(x*xy-xx*y))/det]);
}
// Recover two-tone and shaded panels under monochrome ink. Sample in
// opposing pairs and prefer rays whose two endpoints have a similar tone.
function repairPaint(frame,i,j,dark,span,base){
  const {w,h,src}=frame;
  const allowed=k=>dark?
    Math.min(src[k],src[k+1],src[k+2])>143 ||
      src[k]>50&&src[k+1]<24&&src[k+2]<24 ||
      src[k]>155&&src[k+1]>130 :
    Math.min(src[k],src[k+1],src[k+2])<Math.min(96,Math.min(...base)+14);
  const at=(i+j*w)*4;
  if(allowed(at)&&allowed(at-4)&&allowed(at+4)&&allowed(at-4*w)&&allowed(at+4*w))
    return [src[at],src[at+1],src[at+2]];
  let best=Infinity, ink=base;
  for(const [a,b] of [[0,1],[1,0],[1,1],[1,-1]]){
    const points=[];
    for(const dir of [-1,1]){
      for(let d=1;d<span;d++){
        const col=i+a*d*dir,row=j+b*d*dir;
        if(col<=0||row<=0||col+1>=w||row+1>=h)break;
        const k=(col+row*w)*4;
        if(!allowed(k)||!allowed(k+dir*(a+w*b)*4))continue;
        points.push([src.subarray(k,k+3),d]);break;
      }
    }
    if(!points.length)continue;
    const [[q,m],[r,n]=points[0]]=points;
    const score=(m+n)*Math.hypot(a,b)+Math.sqrt(dist(q,r))+(points.length===2?0:span);
    if(score>=best)continue;
    best=score;
    ink=[0,1,2].map(k=>(n*q[k]+m*r[k])/(m+n));
  }
  return ink;
}
async function stamp(frame,z){
  const {w,h,src,dst,channel}=frame;
  const scale=Math.max(w,h)/1024;
  const a=z.angle*Math.PI/180, c=Math.cos(a),s=Math.sin(a);
  const x=z.x*scale,y=z.y*scale;
  const width=Math.max(2,Math.round(z.w*scale)),height=Math.max(2,Math.round(z.h*scale));
  const arch=(z.bow||0)*scale, rise=u=>arch*(4*u*u/(width*width)-.5);
  const span=height+Math.abs(arch);
  const dx=(Math.abs(width*c)+Math.abs(span*s))*.5,dy=(Math.abs(width*s)+Math.abs(span*c))*.5;
  const body=[],edges=[],inner=[];
  const stride=Math.max(1,Math.floor(Math.sqrt(width*height/32000)));
  for(let j=-1;j<=height;j+=stride){
    for(let i=-1;i<=width;i+=stride){
      const u=(i+.5)-width/2,v=(j+.5)-height/2;
      const col=Math.floor(x+c*u-s*(v+rise(u))),row=Math.floor(y+s*u+c*(v+rise(u)));
      if(col<0||row<0||col>=w||row>=h)continue;
      const k=(row*w+col)*4;
      const point=[src[k],src[k+1],src[k+2],channel?src[k+3]:255,u/width,v/height];
      const edge=Math.max(Math.abs(u/width),Math.abs(v/height));
      if(edge>.44)edges.push(point);
      if(edge>.412&&edge<.5)inner.push(point);
      if(edge<.49)body.push(point);
    }
  }
  if(!body.length)throw Error('empty zone at '+z.where);
  const alpha=channel&&edges.filter(e=>e[3]<95).length>edges.length*.42;
  const base=rgb(z.ground)||colour(inner)||colour(edges)||colour(body)||[28,30,34];
  const clear=z.finish==='clear' && channel || alpha && z.ground==='-' && z.finish!=='solid';
  const fallback=luma(base)>144?[18,21,24]:[248,249,250];
  let ink=rgb(z.ink)||colour(body,clear?null:base,9400)||fallback;
  if(!clear && z.ink==='-' && Math.abs(luma(ink)-luma(base))<52 && dist(ink,base)<19500)ink=fallback;
  const logo=await graphic(z,hex(ink),clear?(luma(ink)>130?'#141418':'#f3f5f7'):hex(base),width,height);
  // An explicit ground also acts as a colour key when the side panels
  // have small variations in the paint from baked lighting or compression.
  const plane=z.finish!=='solid'&&!clear?fitIllumination(edges,base):base.map(x=>[x,0,0]);
  const ferrariWing=frame.id==='0347'&&z.finish==='dark';
  const cover=engineCover(frame.id,z,scale,height);
  const split=splitPaint(frame,z,scale);
  const fade=z.finish==='fade'?fadePanel(frame,{x,y,c,s,width,height,rise},base):null;
  const rows=z.finish==='rows',cols=z.finish==='columns',profile=[];
  if(rows||cols){
    const length=rows?height:width, across=rows?width:height;
    for(let d=0;d<length;d++){
      const sample=[];
      for(const sign of [-1,1]) for(let m=-1;m<=2;m++){
        const q=sign*(across/2-.5-m),offset=d+.5-length/2;
        const u=rows?q:offset,v=rows?offset:q;
        const X=Math.floor(x+c*u-s*(v+rise(u))),Y=Math.floor(y+s*u+c*(v+rise(u)));
        if(X<0||Y<0||X>=w||Y>=h) continue;
        const at=(Y*w+X)*4;
        if(!channel||src[at+3]>192)sample.push([src[at],src[at+1],src[at+2],255]);
      }
      profile.push(colour(sample)||base);
    }
  }
  for(let j=Math.max(0,Math.floor(y-dy-1));j<Math.min(h,Math.ceil(y+dy+1));j++){
    for(let i=Math.max(0,Math.floor(x-dx-1));i<Math.min(w,Math.ceil(x+dx+1));i++){
      const u=(i+.5-x)*c+(j+.5-y)*s, v=-(i+.5-x)*s+(j+.5-y)*c-rise(u);
      const px=u+width/2,py=cover?cover(i,j):v+height/2;
      if(px<0||px>=width||py===null||py<0||py>=height)continue;
      const orig=(i+j*w)*4;
      if(z.finish==='island'&&Math.max(src[orig],src[orig+1],src[orig+2])<12)continue;
      if(frame.id==='1379'&&z.label==='@bwl'&&Math.max(src[orig],src[orig+1],src[orig+2])<75)continue;
      if(frame.id==='1378'&&z.label==='@tauriface'){
        // Two cropped stripes cross the rear-wing mount. The left head
        // faces downwards in UV space, the opposite side faces upwards.
        const px=i/scale,py=j/scale;
        if(px<120?(py>=253&&py<=261&&px>=97):(py>=207&&py<=216&&px>=261))continue;
      }
      if(frame.id==='1378'&&['TAURI','ALPHA'].includes(z.original)&&Math.max(src[orig],src[orig+1],src[orig+2])<68){
        // Slot gaps between the wing flaps are not painted surfaces.
        const px=i/scale,py=j/scale;
        const v=px>460?py-(px-486)*.35:py+(px-430)*.29;
        if((v>304&&v<308)||(v>321&&v<325))continue;
      }
      const ix=Math.floor(px-.5),iy=Math.floor(py-.5);
      const fx=px-.5-ix,fy=py-.5-iy;
      let cov=0,red=0,green=0,blue=0;
      for(let b=0;b<=1;b++)for(let d=0;d<=1;d++){
        if(ix+d<0||ix+d>=width||iy+b<0||iy+b>=height)continue;
        const pos=((iy+b)*width+(ix+d))*4;
        const f=(b?fy:1-fy)*(d?fx:1-fx)*logo[pos+3]/255;
        cov+=f;red+=f*logo[pos];green+=f*logo[pos+1];blue+=f*logo[pos+2];
      }
      const col=[red,green,blue];
      const panel=split&&split(i,j);
      if(split&&!panel)continue;
      if(panel&&panel.coverage<1){
        cov*=panel.coverage;
        for(let k=0;k<3;k++)col[k]*=panel.coverage;
      }
      const navy=frame.id==='1599'&&z.finish==='dark';
      let recovered=navy?carbon25(frame,i,j,height):panel?panel.rgb:cover?base:fade?fade(px,py):z.finish==='dark'||z.finish==='light'?
        repairPaint(frame,i,j,z.finish==='dark',Math.max(4,Math.min(width,height)),base):null;
      if(navy&&!recovered)continue;
      if(z.finish==='overlay')recovered=src.subarray(orig,orig+3);
      if(z.finish==='bull'&&frame.id==='1599'){
        const red=src[orig]>115&&src[orig+1]<105;
        const white=Math.min(src[orig],src[orig+1],src[orig+2])>105;
        recovered=red||white?base:src.subarray(orig,orig+3);
      }else if(z.finish==='bull'&&frame.id>='0785'&&frame.id<='1209'){
        recovered=sun10(frame,z,scale,i,j,base);
        if(!recovered)continue;
      }
      if(z.label==='@alpinepaint'){
        // Keep the edge of the tricolour hatching behind the 'A'.
        const row=j/scale;
        if(i/scale>174+.195*(row-270)&&row<509)recovered=src.subarray(orig,orig+3);
      }
      if(ferrariWing){
        // The small black end letters sit across the slanted white edge.
        // Keep the edge instead of propagating the inside colour across it.
        const edge=y/scale<400?34+(i/scale-733)*.455:679-(i/scale-879)*.439;
        const fade=Math.min(1,Math.max(0,(j/scale-edge+.5)*scale));
        if(fade<1)for(let k=0;k<3;k++)recovered[k]=Math.round(53*(1-fade)*(k===0)+fade*recovered[k]);
      }
      for(let k=0;k<3;k++){
        const [l,du,dv]=plane[k];
        const shade=recovered?recovered[k]:rows||cols?profile[Math.floor(rows?py:px)][k]:
          l+Math.max(-42,Math.min(42,du*u/width+dv*v/height));
        const value=clear?(cov>0?col[k]/cov:ink[k]):col[k]+(1-cov)*shade;
        dst[orig+k]=Math.max(0,Math.min(255,Math.round(value)));
      }
      dst[orig+3]=clear?Math.round(cov*255):channel?255:src[orig+3];
    }
  }
  return {ink:hex(ink),base:clear?'alpha':hex(base),label:z.label};
}
async function printMap(id){
  const data=maps[id],zones=layers[id];
  const filename=path.join(out,id+'.png');
  const log=path.join(out,id+'.json');
  const hash=digest(revision+data.sha256+JSON.stringify(zones));
  if(!data||!zones?.length)throw Error('Missing artwork '+id);
  const file=fs.readFileSync(path.join(dir,data.file));
  if(digest(file)!==data.sha256)throw Error('Unverified base '+id);
  if(fs.existsSync(filename)&&fs.existsSync(log)){
    const saved=JSON.parse(fs.readFileSync(log));
    if(saved.hash===hash&&saved.sha256===digest(fs.readFileSync(filename))&&
       saved.stamps?.length===zones.length&&saved.stamps.every((s,i)=>s.label===zones[i].label))return;
  }
  if(verify)throw Error('Stale artwork or missing print receipt for '+id);
  const source=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const {width:w,height:h,channels}=source.info;
  if(channels!==4||w!==data.width||h!==data.height)throw Error('Unexpected base '+id);
  const frame={id,w,h,src:source.data,dst:Buffer.from(source.data),channel:data.hasAlpha&&data.alpha.some(a=>a!=='OPAQUE')};
  const stamps=[];
  for(const zone of zones){
    if(zone.finish==='wrap'){stamps.push({label:zone.label,projection:true});continue}
    try{stamps.push(await stamp(frame,zone))}
    catch(error){console.error(id,zone.where,zone.original);throw error}
  }
  const projections=zones.some(z=>z.finish==='wrap')?await wrapped(frame,data):{};
  if(zones.some(z=>z.finish==='wrap')&&!projections.cowl&&!projections.wing)throw Error('Missing projection '+id);
  const converted=sharp(frame.dst,{raw:{width:w,height:h,channels}});
  if(!data.hasAlpha)converted.removeAlpha();
  const encoded=await converted.png({compressionLevel:2}).toBuffer();
  fs.writeFileSync(filename+'.part',encoded);
  fs.renameSync(filename+'.part',filename);
  const proof=sharp(encoded).resize({width:1024,height:1024,fit:'inside'});
  if(frame.channel)proof.flatten({background:'#646973'});else proof.removeAlpha();
  await proof.jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(proofs,id+'.jpg'));
  fs.writeFileSync(log,JSON.stringify({hash,sha256:digest(encoded),stamps,projections},null,1));
  console.log(id,stamps.length,data.cars[0]);
}
const ids=process.argv.slice(2).filter(f=>f!=='--verify');
const target=ids.length?ids.map(n=>n.padStart(4,'0')):Object.keys(layers).sort();
for(const id of target)await printMap(id);
if(verify)console.log(target.length,'print receipts verified',revision);
