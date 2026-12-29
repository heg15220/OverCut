/** Map a single vector across separate carbon pieces in chassis coordinates.
 * Avoids a second UV unwrap for oblique carbon slats, split cowls and bargeboards.
 * Authoring only. RF-3D-01/02/04/05/06, SRS §7.2.
 */
import {surface} from './surface.mjs';
import {graphic} from './marks.mjs';
import {foil} from './foil.mjs';
import {hasWrap10,wrap10} from './studio_wrap.mjs';

const plans={
  '1283':{base:[17,24,32],red:'#d31b27',gold:[253,181,13],
    cowl:[.49,1.56,.586,1.037],sun:[1.375,.897,.425,.354],
    wing:[.289,.897,4.27,.375,.442,.17],pods:true},
  '1338':{base:[15,17,23],red:'#d41119',gold:[255,166,1],
    cowl:[.685,1.816,.715,1.153],sun:[1.596,.970,.393,.313],
    wing:[.267,.915,4.673,.41,.30,.15]},
  '1415':{base:[11,13,16],red:'#ed191e',gold:[252,124,3],
    cowl:[.483,1.604,.744,1.075],sun:[1.40,.929,.39,.33]}
};
const clamp=t=>Math.max(0,Math.min(1,t));
const contains=(t,a,b)=>t>=a&&t<=b;
const mix=(a,b,t)=>a.map((v,k)=>v*(1-t)+b[k]*t);
const floating=(raw,k)=>[raw[k],raw[k+1],raw[k+2]];
async function vinyl(label,ink,w,h){
  const area={label,original:label,w,h,where:'project'};
  const raw=await graphic(area,ink,'#161920',w,h);
  return (u,v,canvas)=>{
    if(!contains(u,0,1)||!contains(v,0,1))return canvas;
    const px=u*(w-1),py=v*(h-1),x=Math.floor(px),y=Math.floor(py);
    let r=0,g=0,b=0,a=1;
    for(let i=0;i<2&&x+i<w;i++)for(let j=0;j<2&&y+j<h;j++){
      const n=(x+i+(y+j)*w)*4;
      const t=raw[n+3]/255*(1-Math.abs(x+i-px))*(1-Math.abs(y+j-py));
      r+=raw[n]*t;g+=raw[n+1]*t;b+=raw[n+2]*t;a-=t;
    }
    return [r+a*canvas[0],g+a*canvas[1],b+a*canvas[2]];
  };
}

export async function wrapped(frame,data){
  const {w,h,id,src,dst}=frame;
  if(id==='1408')return rearWing(frame,data);
  if(['1260','1281'].includes(id))return foil(frame,data);
  if(hasWrap10(id))return wrap10(frame,data,{surface,vinyl});
  const plan=plans[id];
  if(!plan)return {};
  const {cowl,wing,sun,gold,base,red}=plan;
  const body=await vinyl('@runningcat',red,1200,480);
  const a=await vinyl('@rbred',red,832,410);
  const b=await vinyl('@rblynx',red,832,410);
  const word=await vinyl('@red21',red,1056,280);
  const maker=await vinyl('@engine19','#f2f1f0',480,132);
  const size=Math.max(w,h)/1024;
  // The RB15's underside has a few very thin UV triangles through the
  // cowl. Select the outer paint so the floor cannot cut through a letter.
  const priority=id==='1283'?(n,x,y,z)=>{
    const u=n%w/size,v=Math.floor(n/w)/size;
    if(u>640&&v>286&&v<484)return y>.358&&z<1.98;
    if(u>589&&u<820&&(v>108&&v<271||v>495&&v<663))return y>.145&&z<2.17;
    return true;
  }:null;
  const {xyz:p,mask}=surface(data,w,h,Math.max(4,Math.round(4*size)),priority);
  const hits={cowl:0,wing:0,pods:0,maker:0,nose:0};
  for(let n=0;n<mask.length;n++){
    if(!mask[n])continue;
    const X=p[3*n],x=Math.abs(X),y=p[3*n+1],z=p[3*n+2];
    const k=4*n,right=X>0;
    const tx=(n%w+.5)/size,ty=(Math.floor(n/w)+.5)/size;
    let col;
    if(contains(z,cowl[0]-.025,cowl[1]+.014)&&contains(y,cowl[2]-.01,cowl[3]+.04)&&x<.328){
      if(id==='1415'&&(ty<516||ty>770&&tx<740||ty>775&&ty<790))continue;
      if(id==='1283'&&(!contains(ty,283,486)||tx<600))continue;
      // Preserve the contour of the air intake, the team stripe, camera,
      // numbers and safety labels, even on an overlapping UV island.
      const u=(z-cowl[0])/(cowl[1]-cowl[0]);
      const v=(cowl[3]-y)/(cowl[3]-cowl[2]);
      const paint=floating(src,k);
      const old=paint[0]>56&&paint[1]<paint[0]*.91&&paint[2]<paint[0]*.82;
      const d=Math.hypot((z-sun[0])/sun[2],(y-sun[1])/sun[3]);
      const sunPanel=clamp(.5+(1-d)*120*size);
      // The yellow sun sits behind the animal. Keep authored highlights
      // along the forward portion of each intake.
      const under=id==='1283'&&tx>692?mix(base,gold,sunPanel):old?mix(base,gold,sunPanel):paint;
      if(paint[2]>85&&paint[1]>88)continue;
      col=body(u,v,under);
      hits.cowl++;
    }else if(id==='1415'&&ty>785&&contains(tx,298,624)&&contains(z,3.762,4.298)){
      const u=(z-3.77)/.514,v=(.56-y-.14*(z-3.83))/.27;
      const panel=clamp(.5+(z+.196*(y-.42)-3.982)*270);
      col=body(u,v,mix(base,gold,panel));
      hits.nose++;
    }else if(wing&&contains(x,.223,.97)&&y<.39&&y>.068&&z>3.9){
      if(id==='1283'&&!(ty>815&&(contains(tx,50,194)||contains(tx,291,450))))continue;
      // In projection the letters advance across the change in chord
      // from the centre section to the outboard flaps.
      const [x0,x1,start,rake,length,tilt]=wing;
      const u=right?(x1-x)/(x1-x0):(x-x0)/(x1-x0);
      const v=(z+x*rake-start-tilt*(y-.18))/length;
      const backdrop=src[k]>50&&src[k+1]<src[k]*.77&&src[k+2]<src[k]*.71?base:floating(src,k);
      col=(right?a:b)(u,v,backdrop);
      hits.wing++;
    }else if(plan.pods&&contains(z,.848,2.038)&&x>.316&&y>.156&&y<.531){
      if(tx<590||tx>821)continue;
      if(contains(ty,220,560)&&Math.abs(Math.abs(ty-384)-116+.0017*(tx-691)**2)<10)continue;
      const u=(z-.856)/1.17;
      const v=(.421+.061*u-y)/(.236+.061*u);
      col=word(right?u:1-u,v,base);
      hits.pods++;
    }else if(plan.pods&&contains(z,.31,.858)&&x<.399&&contains(y,.43,.558)){
      if(tx<797||!contains(ty,278,482))continue;
      const u=(z-.337)/.492;
      col=maker(right?u:1-u,(.551-y)/.11,base);
      hits.maker++;
    }
    if(col)for(let d=0;d<3;d++)dst[k+d]=Math.round(col[d]);
  }
  if(!hits.cowl||wing&&!hits.wing||plan.pods&&(!hits.pods||!hits.maker))throw Error('Missing projection '+id);
  return hits;
}

async function rearWing(frame,data){
  // The letter strokes on the RB20 are interrupted by the DRS gap. Both
  // charts are inverted, on different scales and offset from the centre.
  const {w,h,dst}=frame,scale=Math.max(w,h)/1024;
  const {xyz:p,mask}=surface(data,w,h,Math.round(scale*2));
  const decal=await vinyl('@vybit','#f0f0f0',1100,271);
  const hits=[0,0],black=[0,0,0];
  for(let n=0;n<mask.length;n++){
    const tx=(n%w+.5)/scale,ty=(Math.floor(n/w)+.5)/scale;
    const upper=ty>345&&ty<443&&tx<481;
    const lower=ty>521&&ty<645&&tx>282&&tx<693;
    if(!upper&&!lower)continue;
    const x=p[3*n],y=p[3*n+1],z=p[3*n+2];
    const u=(.378-x)/.753;
    const v=(1.068+.077*x*x-y+.27*z)/.163;
    const col=mask[n]&&z<-.26?decal(u,v,black):black;
    if(col!==black)hits[+upper]++;
    for(let d=0;d<3;d++)dst[4*n+d]=Math.round(col[d]);
  }
  if(!hits[0]||!hits[1])throw Error('Missing DRS chart');
  return {wing:hits[0]+hits[1],flaps:hits};
}
