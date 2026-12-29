/** Projection templates for the split engine covers and slotted front
 * planes of 2008–2014. RF-3D-01/02/04/05/06, SRS §7.2.
 *
 * The UV author cut these signs diagonally through the lettering. The
 * rectangles isolate the in-scope stock charts. Registration is in metres
 * on the unmodified body, independent of resolution and chart winding.
 */
import fs from 'node:fs';

const between=(v,a,b)=>a<=v&&v<=b;
// Axial registrations for the front planes. Each main row gives the inner
// and outer transverse edge followed by the trailing and leading stations
// at those edges. A second row is the small, raised flaperon where fitted.
// UV selections exclude endplates, sponsor panels and the paint strip on
// the wing tips even when the endplate shares the station of a wing slot.
const wings={
  '0860':{base:[8,14,31],main:[.17,.48,3.491,3.491,3.982,3.982],chart:(s,t)=>s>704},
  '0881':{base:[16,26,41],main:[.17,.48,3.491,3.491,3.982,3.982],chart:(s,t)=>s>704},
  '1001':{base:[3,2,35],main:[.446,.798,3.81,3.713,4.03,3.907],
    flap:[.427,.812,4.053,4.131],full:true,chart:(s,t)=>s<344&&t>852,top:(s,t)=>t<895},
  '1023':{base:[5,16,60],main:[.363,.819,4.005,3.799,4.239,4.09],
    flap:[.42,.825,4.197,4.307],full:true,chart:(s,t)=>s<333&&t>874,top:(s,t,y,z)=>y>.18&&z>4.157},
  '1026':{base:[0,5,41],main:[.409,.808,3.84,3.744,4.07,3.988],
    flap:[.409,.811,4.084,4.207],full:true,chart:(s,t)=>s<339&&t>871,top:(s,t,y,z)=>y>.18&&z>4.079},
  '1062':{base:[8,8,41],main:[.292,.761,4.09,3.886,4.378,4.166],
    flap:[.615,.801,4.225,4.404],chart:(s,t)=>s<518&&t<210,top:(s,t)=>s>147&&s<243&&t>90},
  '1081':{base:[3,4,16],main:[.301,.731,3.974,3.85,4.311,4.113],
    flap:[.571,.738,4.16,4.31],chart:(s,t)=>s<106&&t<222||s<469&&t>839||s>887&&t>752&&t<858,top:s=>s>830},
  '1119':{base:[0,1,33],main:[.29,.738,4.115,3.92,4.391,4.203],
    flap:[.615,.81,4.235,4.4],chart:(s,t)=>s>851&&t>368||s>110&&s<487&&t>891||s>524&&s<650&&t>718&&t<862,
    top:(s,t)=>s>524&&s<650&&t>718&&t<862},
  '1127':{base:[3,7,33],main:[.294,.7,4.034,3.901,4.315,4.265],
    flap:[.48,.737,4.307,4.392],full:true,chart:(s,t)=>s<314&&t>727,top:(s,t)=>t>909},
  '1144':{base:[0,4,33],main:[.282,.742,3.955,3.796,4.218,4.085],
    flap:[.594,.805,4.098,4.257],chart:(s,t)=>s>642&&s<777&&t>468&&t<710||s>813&&t<86,top:(s,t)=>t<86},
  // The left flap on this body is 50 mm further inboard than the right.
  '1146':{base:[0,4,16],main:[.296,.704,3.92,3.777,4.207,4.134],
    flap:[.616,.725,4.185,4.241],leftInset:.05,chart:(s,t)=>s>306&&s<802&&t>677&&t<862,top:s=>s>481&&s<618},
  '1196':{base:[0,7,38],main:[.301,.71,3.851,3.664,4.099,3.966],
    flap:[.616,.754,3.99,4.15],chart:(s,t)=>s<156&&t>84&&t<367||s>532&&s<657&&t>289&&t<355,top:s=>s>530},
  '1203':{base:[0,3,36],main:[.34,.707,4.162,4.04,4.49,4.337],
    flap:[.488,.732,4.416,4.502],full:true,chart:(s,t)=>s<271&&t>233&&t<507,top:(s,t)=>t<321},
};
wings['1120']={...wings['1119'],base:[0,7,38]};
export const hasWrap10=id=>id==='1131'||Object.hasOwn(wings,id);

export async function wrap10(frame,data,{surface,vinyl}){
  const {w,h,id,src,dst}=frame;
  const scale=Math.max(w,h)/1024;
  // Both layers use exactly the same artwork layout. The internal carbon
  // layer lacks the external engine-cover faces, so register its matching
  // ink on the complete exterior chart from the same source.
  if(id==='1120'){
    const meta=new URL('../.cache/identity/external/index.json',import.meta.url);
    const exterior=JSON.parse(fs.readFileSync(meta)).textures['1119'];
    if(data.sources[0].path!==exterior.sources[0].path||exterior.width!==w||exterior.height!==h)
      throw Error('Mismatched 2012 carbon layers');
    data=exterior;
  }
  const {xyz:p,mask}=surface(data,w,h,Math.max(3,Math.round(3*scale)));
  const white='#f7f7f7',red='#d60919',williams=id==='1131';
  const plan=wings[id],pods=id==='1119'||id==='1120';
  const base=williams?[8,11,33]:plan.base;
  const cowl=williams
    ?await vinyl('@randsley12',white,920,166)
    :pods?await vinyl('RENVAUX',white,980,151):null;
  const title=pods||plan?.full?await vinyl('@word12',red,1130,423):null;
  const port=williams?null:await vinyl('@red12',red,748,426);
  const starboard=williams?null:await vinyl('@lynx12',red,748,426);
  const hits={cowl:0,pods:0,wing:0,flaps:0};
  for(let n=0;n<mask.length;n++){
    if(!mask[n])continue;
    const tx=(n%w+.5)/scale,ty=(Math.floor(n/w)+.5)/scale;
    const X=p[3*n],x=Math.abs(X),y=p[3*n+1],z=p[3*n+2],right=X>0;
    const k=4*n;
    let col;
    if(williams){
      // Small logo on the airbox, the name splits across a removable cover.
      if(!(between(tx,18,206)&&between(ty,662,691) ||
           between(tx,783,832)&&(between(ty,476,505)||between(ty,739,770))))continue;
      if(!between(z,1.142,1.69)||!between(y,.835,.951))continue;
      const u=(z-1.153)/.52;
      col=cowl(right?u:1-u,(.942-y)/.093,base);
      hits.cowl++;
    }else if(pods&&between(tx,799,915)&&(between(ty,390,424)||between(ty,601,637))){
      // One word, split through the middle along the cowling's service seam.
      const u=(z-.272)/.602, v=(.521+.055*u-y)/.094;
      if(!between(u,-.04,1.03)||!between(v,-.18,1.115))continue;
      col=cowl(right?u:1-u,v,base);
      hits.cowl++;
    }else if(pods&&between(tx,491,645)&&(between(ty,295,393)||between(ty,630,728))){
      // Raised shoulder. Taper along the sidepod, without distorting the
      // rear maker's label immediately below the intake.
      if(x<.456||!between(z,1.239,2.104))continue;
      const u=(z-1.245)/.838,v=(.39+.196*u-y)/(.242+.14*u);
      col=title(right?u:1-u,v,base);
      hits.pods++;
    }else if(y<.39&&y>.045&&z>3.41&&plan.chart(tx,ty)){
      const {main,flap}=plan;
      const upper=flap&&plan.top(tx,ty,y,z);
      const [x0,x1]=upper?flap:main;
      const transverse=x+(upper&&!right&&plan.leftInset||0);
      if(!between(transverse,x0-.021,x1+.029))continue;
      const u=(transverse-x0)/(x1-x0);
      const start=upper?flap[2]:main[2]+(main[3]-main[2])*u;
      const end=upper?flap[3]:main[4]+(main[5]-main[4])*u;
      // Use the entire chord under each slot. A lower plane may extend
      // beyond the leading edge of the small printed region above it.
      if(z<Math.min(main[2],main[3])-.038 || z>Math.max(main[4],flap?.[3]||0)+.039)continue;
      const r=src[k],g=src[k+1],b=src[k+2];
      const prior=r>41&&r>g*1.41&&r>b*1.24 || Math.min(r,g,b)>61;
      const under=prior?base:[r,g,b];
      const logo=upper&&plan.full?title:right?port:starboard;
      col=logo(right?1-u:u,(z-start)/(end-start),under);
      hits[upper?'flaps':'wing']++;
    }
    if(!col)continue;
    // Keep the gaps between carbon slats untouched, even inside the UV pad.
    if(mask[n]>1&&Math.max(src[k],src[k+1],src[k+2])<13)continue;
    for(let i=0;i<3;i++)dst[k+i]=Math.round(col[i]);
  }
  if(cowl&&!hits.cowl||pods&&!hits.pods||plan&&!hits.wing||plan?.flap&&!hits.flaps)
    throw Error('Missing 2008–2014 projection on '+id+' '+JSON.stringify(hits));
  return hits;
}
