/** Internal QA. Register a full-width Blender profile to a local source frame.
 * Never published. In a yawed view only the wheel centres agree by construction.
 * Cyan contours are the built geometry. Orange crosses are the measured hubs.
 * Usage: node trace.mjs build 1990-ferrari-641 2026 ...
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

const here=path.dirname(fileURLToPath(import.meta.url));
const cache=path.resolve(here,'../.cache/formula');
const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):null;
const sha=data=>createHash('sha256').update(data).digest('hex');
const [stage,...args]=process.argv.slice(2);
if(!['dev','check','build'].includes(stage)||!args.length)throw Error('Stage and chassis list required');
const list=read(path.join(here,'catalog.json')).filter(c=>!c.existing&&(args.includes(c.id)||args.includes(String(c.year))||args.includes('all')));
const ref=path.join(cache,'references');
function anchors({year,id}){
  const group=year<=1995?'classic':year<=2009?'v10':'modern';
  const base=path.join(ref,group);
  const rec=read(path.join(here,'research',group,'dimensions',year+'.json'))?.[id];
  const old=rec?.traces?.side;
  if(old?.src&&old?.hubs&&old?.grid){
    const [f,u,r,v]=old.hubs;
    const [frame,crop]=old.grid;
    const key=sha(old.src).slice(0,14);
    const source=[path.join(base,'imgs',key),path.join(cache,'classic-qa','extras',key)].find(f=>fs.existsSync(f));
    if(source)return {source,frame,hubs:[r,v+crop,f,u+crop],skew:old.nearMinusFar?.[0]};
  }
  const v10=rec?.profile;
  if(v10?.photo&&v10?.axles){
    return {source:path.join(base,'photos',v10.photo+'.jpg'),frame:v10.frame,hubs:v10.axles,skew:v10.yaw};
  }
  const side=rec?.anchors?.side;
  if(side?.sha256Prefix&&side?.rear&&side?.front&&fs.existsSync(path.join(base,id))){
    for(const f of fs.readdirSync(path.join(base,id)).filter(f=>f.endsWith('.photo'))){
      const source=path.join(base,id,f);
      if(sha(fs.readFileSync(source)).startsWith(side.sha256Prefix)){
        return {source,frame:side.width,hubs:[...side.rear.slice(0,2),...side.front.slice(0,2)]};
      }
    }
  }
}

async function align(car){
  const work=path.join(cache,stage,car.id);
  const a=anchors(car);
  const spec=read(path.join(work,'geometry.json'));
  if(!a||!spec||!fs.existsSync(a.source))return {id:car.id,reason:!spec?'no render':'no matching local lateral frame'};
  const [rx,ry,fx,fy]=a.hubs;
  const forward=Math.sign(fx-rx);
  if(!a.frame||!forward||![rx,ry,fx,fy].every(Number.isFinite))throw Error(car.id+' invalid hub trace');
  const view=forward>0?'side':'left';
  const model=path.join(work,view+'.png');
  if(!fs.existsSync(model))return {id:car.id,reason:'missing '+view};
  const W=1380,H=421,N=3*W*H;
  const refShot=await sharp(a.source).resize({width:Math.min(2200,a.frame*2)}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const body=await sharp(model).resize(W,H,{fit:'fill'}).ensureAlpha().toColourspace('srgb').raw().toBuffer();
  const {metrics:m}=spec;
  const scale=W/(1.087*Math.max(m.lengthM,m.heightM*W/H));
  const x0=W*.5-forward*scale*(m.lengthM*.5-m.tailZ);
  const y0=H*.5+scale*(m.heightM*.5-m.wheelRadiusM.wheel_rr);
  const dx=forward*scale*m.wheelbaseM;
  const dy=scale*(m.wheelRadiusM.wheel_rr-m.wheelRadiusM.wheel_fr);
  // Complex similarity transform keeps both reference points fixed. No
  // modification to the GLB and no independent scale on the vertical axis.
  const k=refShot.info.width/a.frame;
  const u=k*((fx-rx)*dx+(fy-ry)*dy)/(dx*dx+dy*dy);
  const v=k*((fy-ry)*dx-(fx-rx)*dy)/(dx*dx+dy*dy);
  const plate=Buffer.alloc(N*2);
  const opacity=j=>body[j*4+3]>100;
  const refW=refShot.info.width,refH=refShot.info.height;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const j=y*W+x;
    const X=Math.round(rx*k+u*(x-x0)-v*(y-y0));
    const Y=Math.round(ry*k+v*(x-x0)+u*(y-y0));
    const valid=X>=0&&X<refW&&Y>=0&&Y<refH;
    const edge=opacity(j)&&(!opacity(j+2)||!opacity(j-2)||!opacity(j-2*W)||!opacity(j+2*W));
    const cross=[[x0,y0],[x0+dx,y0+dy]].some(([cx,cy])=>Math.min(Math.abs(cx-x),Math.abs(cy-y))<1.6&&Math.max(Math.abs(cx-x),Math.abs(cy-y))<12);
    const alpha=body[4*j+3]/255;
    for(let i=0;i<3;i++){
      const after=body[j*4+i]*alpha+[35,43,52][i]*(1-alpha);
      const before=valid?refShot.data[(Y*refW+X)*3+i]:[24,27,34][i];
      plate[3*j+i]=cross?[254,180,25][i]:edge?[25,251,232][i]:before;
      plate[N+3*j+i]=cross?[254,180,25][i]:after;
    }
  }
  await sharp(plate,{raw:{width:W,height:H*2,channels:3}}).png({palette:true,colours:256,effort:2}).toFile(path.join(work,'trace.png'));
  return {id:car.id,view,skew:a.skew,roll:Math.round(Math.atan2(v,u)*1800/Math.PI)/10};
}
const results=[];
for(const car of list)results.push(await align(car));
console.log(JSON.stringify({compared:results.filter(x=>x.view).length,unavailable:results.filter(x=>!x.view).length}));
if(args.includes('all'))fs.writeFileSync(path.join(cache,stage+'-trace.json'),JSON.stringify(results,null,2));
