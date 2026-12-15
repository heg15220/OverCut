/**
 * RF-3D-01/02/04/05, SRS §7.2. Cockpit-to-nose photo review.
 *
 * Side and plan images are private local material. Only calibrated
 * measurements and provenance are tracked. Use 100 mm minor columns and
 * 50 mm minor rows. YF increases from the front axle towards the wing.
 *
 *   node research/modern/forebody.mjs 2021
 *   node research/modern/forebody.mjs w12 w13 --width=850
 *   node research/modern/forebody.mjs 2025 --cover
 */
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import sharp from 'sharp';
import {entries,records,record,reference,optical} from './gauge.mjs';

const root=import.meta.dirname;
const cache=resolve(root,'../../../.cache/formula');
const field=resolve(cache,'modern-qa');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const args=process.argv.slice(2);
const tags=args.filter(x=>!x.startsWith('--'));
const width=Number(args.find(x=>x.startsWith('--width='))?.slice(8)||650);
const show=!args.includes('--clean');
const cover=args.includes('--cover');
const probe=args.find(x=>x.startsWith('--probe='))?.slice(8);
if(probe&&!/^[a-zA-Z0-9_-]+$/.test(probe))throw Error('Use a probe directory name.');
const panels=tags.flatMap(tag=>/^20\d\d$/.test(tag)?entries.filter(c=>c.year===Number(tag)):[record(tag)]);
if(!panels.length)throw Error('Use a modern year or chassis code.');
if(!Number.isInteger(width)||width<320||width>1755)throw Error('Width must be 320–1755 pixels.');
const scale=width/2600;
const height=Math.ceil(scale*(cover?1150:850));
const layers=[];
const coord=(x,y)=>[Math.round(x),Math.round(y)];

function offAxis(a) {
    // On oblique shots (e.g. FW45, FW46) the axle landmarks can be
    // the two *near-side hubs*, suitable for estimating wheelbase only.
    // Do not put an orthogonal plan on an off-centre datum.
    if(!a.frontOutline?.length)return false;
    const [x,y]=a.front,[rx,ry]=a.rear;
    const offset=a.frontOutline.map(([u,v])=>(v-y)*(x-rx)-(u-x)*(y-ry));
    const left=Math.min(...offset),right=Math.max(...offset);
    return right===left||Math.abs(right+left)>.4*(right-left);
}

function projection(row,a,plan,wb) {
    // Split axle scale from the parallax onto the centreline. Retain the
    // raw profile where the far wheel and car attitude cannot be identified.
    const [x,y]=a.front,[rx,ry]=a.rear;
    const px=hypot(a.front,a.rear),u=(x-rx)/px,v=(y-ry)/px;
    // A perfectly vertical centreline is common in overhead photography.
    // Keep a transverse axis even when both axle X coordinates coincide.
    const face=u<0?-1:1;
    const ref=a.farFront || a.farRear;
    const [m,n]=a.farFront?a.front:a.rear;
    const drift=ref&&!plan?((ref[0]-m)*u+(ref[1]-n)*v)*.5:0;
    const lift=ref&&!plan?((ref[0]-m)*v-(ref[1]-n)*u)*.5:0;
    const lateral=plan&&a.diameterF?hypot(...a.diameterF)/row.spec.diamF[0]:
         plan?px/wb:a.front[2]*2/row.spec.diamF[0];
    const setup=plan?null:optical(row).setup;
    const pitch=(setup?.rake||0)*Math.PI/180;
    return (xf,z)=>{
        const advance=xf*px/wb+drift;
        const above=plan?z:(z+(setup?setup.rearHeight-(wb+xf)*Math.tan(pitch):46)-row.spec.diamF[0]/2);
        const rise=above*lateral*face+lift;
        return [x+advance*u+rise*v,y+advance*v-rise*u];
    };
}

async function prepare(q,plan) {
    const {id,year}=q;
    const row=records(year)[id];
    const loft=read(resolve(root,'../../forms/'+year+'.json'))[id];
    const a=plan?row.anchors.plan:row.anchors.side;
    const source=plan&&!a?reference(id,'top'):reference(id,a.sha256Prefix);
    const dir=resolve(cache,'references/modern/'+id);
    const i=read(resolve(dir,'index.json')).findIndex(r=>r.sha256===source.sha256);
    if(i<0)throw Error('Missing local frame '+source.sha256);
    const photo=readFileSync(resolve(dir,(i+1)+'.photo'));
    if(createHash('sha256').update(photo).digest('hex')!==source.sha256)throw Error('Photo identity changed');
    const label=id+' '+source.sha256.slice(0,8)+(plan?'  top':'  side');
    const normal=sharp(photo).removeAlpha().toColourspace('srgb');
    if(!a?.front||!a?.rear||(plan&&offAxis(a))) {
        const image=await normal.resize(width,height,{fit:'contain',background:'#1c2028'}).png().toBuffer();
        return [image,label+'   unscaled'];
    }
    const {data,info}=await normal.raw().toBuffer({resolveWithObject:true});
    const k=info.width/a.width;
    const wb=(row.spec.wheelbase||row.photo.wheelbase)[0];
    const render=probe&&resolve(cache,'probes',probe,id+'.json');
    const snapshot=render?read(render):null;
    const metric=snapshot?.built;
    const x0=cover?370:1250,z0=cover?(plan?575:1140):(plan?425:833);
    const map=projection(row,a,plan,wb);
    const frame=cover?(y,z)=>map(y-wb,plan?z:z-46):map;
    const img=Buffer.alloc(width*height*3);
    for(let cy=0;cy<height;cy++)for(let cx=0;cx<width;cx++){
        const [x,y]=frame(cx/scale-x0,z0-cy/scale);
        const px=Math.floor(x*k),py=Math.floor(y*k);
        if(px<0||py<0||px+1>=info.width||py+1>=info.height)continue;
        const fx=x*k-px,fy=y*k-py,pos=py*info.width+px;
        for(let i=0;i<3;i++){
            const start=3*pos+i,end=start+3*info.width;
            const a=(1-fx)*data[start]+fx*data[start+3];
            const b=(1-fx)*data[end]+fx*data[end+3];
            img[3*(cy*width+cx)+i]=Math.min(255,Math.round((1-fy)*a+fy*b));
        }
    }
    let svg='<svg width="'+width+'" height="'+height+'" xmlns="http://www.w3.org/2000/svg">';
    function line(x,y,a,b,ink,o=1,w=.7){
        svg+='<path d="M'+x+' '+y+' L'+a+' '+b+'" stroke="'+ink+'" stroke-opacity="'+o+'" stroke-width="'+w+'"/>';
    }
    function mark(x,y,s){
        svg+='<text x="'+x+'" y="'+y+'" font-size="11" font-family="Arial" fill="white" paint-order="stroke" stroke="#151a20" stroke-width="2">'+s+'</text>';
    }
    const point=(xf,z)=>coord((xf+x0)*scale,(z0-z)*scale);
    for(let i=cover?-300:-1200;i<=(cover?2200:1300);i+=100){
        const [x]=point(i,0);
        line(x,0,x,height,i===0?'#ffcd24':i%500?'#fff':'#9fe4ff',i%500?.29:.85,i===0?1.4:.6);
        if(i%200===0)mark(x+2,height-3,i);
    }
    for(let i=plan?(cover?-550:-400):0;i<z0;i+=50){
        const [,y]=point(0,i);
        line(0,y,width,y,i%100===0?'#89ffff':'#fff',i%100===0?.56:.19,i===0?1.3:.66);
        if(i%100===0&&i!==0){mark(1,y+4,i);mark(width-24,y+4,i);}
    }
    // The probe's built.front can belong either to the wing shoe or to
    // the protruding nose. The fitted shell starts from controls.front
    // in both cases. A negative setback is intentional on long 2015 cars.
    const setback=(loft.tipSetback??.081)*1000;
    const tip=(snapshot?.controls?.front??loft.front*1000)-setback;
    const length=(metric?.wheelbase??wb)-1000*(loft.headY+(loft.reach??.486)+.108);
    const draw=(pairs,color)=>{
        for(let i=1;i<pairs.length;i++)line(...point(...pairs[i-1]),...point(...pairs[i]),color,.91,1.08);
        for(let [x,z] of pairs)svg+='<circle cx="'+point(x,z)[0]+'" cy="'+point(x,z)[1]+'" r="1.32" fill="'+color+'"/>';
    };
    if(show&&cover) {
        const stations=loft.cowlTrace??[];
        if(plan){
            for(const sign of [-1,1])for(const [i,tone] of [[3,'#ffd547'],[4,'#ff5773'],[5,'#38f0ee']]){
                draw(stations.map(s=>[1000*s[0],1000*s[i]*sign]),tone);
            }
        }else {
            draw(stations.map(([x,,z])=>[1000*x,1000*z]),'#ff5279');
            draw((loft.finTrace??[]).map(([x,z])=>[1000*x,1000*z]),'#ffe04d');
        }
    }else if(show) {
        const sections=[[-length,loft.scuttleWidth??568,loft.scuttleBottom??53,loft.coaming*1000-46],
            ...(loft.chassisLoft??[]).map(([f,...p])=>[length*(f-1),...p]),
            ...(loft.stepTrace??[]),
            ...(loft.noseRoot?[[150,...loft.noseRoot]]:[]),
            ...(loft.noseTrace??[]).map(([b,...p])=>[tip-b,...p])];
        const rings=sections.filter((v,i)=>!i||v[0]-sections[i-1][0]<650);
        if(!loft.chassisLoft&&sections.length>1)rings.unshift(sections[1]);
        rings.sort((a,b)=>a[0]-b[0]);
        if(rings.length>1&&rings[1][0]-rings[0][0]>650)rings.shift();
        if(plan){
            for(const sign of [-1,1])draw(rings.map(([x,w])=>[x,w*.5*sign]),'#ff5279');
        }else{
            draw(rings.map(([x,,,z])=>[x,z]),'#ff4f68');
            draw(rings.map(([x,,z])=>[x,z]),'#ffe04d');
        }
    }
    svg+='</svg>';
    const image=await sharp(img,{raw:{width,height,channels:3}})
        .composite([{input:Buffer.from(svg)}]).png().toBuffer();
    return [image,label+(cover?'   XR   +'+Math.round((loft.headY-.188)*1000):'   XF -'+Math.round(length)+' .. +'+Math.round(tip))];
}

for(let i=0;i<panels.length;i++)for(let j=0;j<2;j++){
    const q=panels[i];
    if(j&&!records(q.year)[q.id].anchors.plan&&q.id==='2015-force-india-vjm08')continue;
    const [input,label]=await prepare(q,j===1);
    const left=j*width,top=i*(height+16);
    const header='<svg width="'+width+'" height="16" xmlns="http://www.w3.org/2000/svg"><text x="4" y="12" font-family="Arial" font-size="12" fill="white">'+label+'</text></svg>';
    layers.push({input:Buffer.from(header),left,top},{input,left,top:top+16});
}
mkdirSync(field,{recursive:true});
await sharp({create:{width:width*2,height:(height+16)*panels.length,channels:3,background:'#191e26'}})
    .composite(layers).jpeg({quality:93}).toFile(resolve(field,cover?'cover.jpg':'forebody.jpg'));
