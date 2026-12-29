/** Print continuous vinyl on separate transparent mesh strips.
 * RF-3D-01/02/04/05/06, SRS §7.2. Offline only.
 */
import {surface} from './surface.mjs';
import {graphic} from './marks.mjs';

async function decal(label,original,ink,w,h){
  const area={label,original,w,h,where:'foil'};
  const raw=await graphic(area,ink,'#171c23',w,h);
  return (dst,o,u,v,under)=>{
    const x=u*(w-1),y=v*(h-1),i=Math.floor(x),j=Math.floor(y);
    let r=0,g=0,b=0,a=0;
    for(let t=0;t<2;t++)for(let q=0;q<2;q++){
      if(i+q<0||i+q>=w||j+t<0||j+t>=h)continue;
      const n=(w*(j+t)+i+q)*4;
      const f=raw[n+3]/255*(1-Math.abs(x-i-q))*(1-Math.abs(y-j-t));
      r+=raw[n]*f;g+=raw[n+1]*f;b+=raw[n+2]*f;a+=f;
    }
    const ink=[r,g,b];
    for(let k=0;k<3;k++)dst[o+k]=Math.round(under?ink[k]+(1-a)*under[k]:a>0?ink[k]/a:0);
    dst[o+3]=under?255:Math.round(255*a);
  };
}
export async function foil(frame,data){
  const {w,h,id,dst}=frame,scale=Math.max(w,h)/1024;
  const sf=id==='1281';
  // The unlit backs of the rear wing share a patch of UV space with the
  // front flaps. Only the latter should drive the vinyl in this rectangle.
  const priority=sf?null:(n,x,y,z)=>n%w>327*scale||n<839*w*scale||z>3.9;
  const {xyz:p,mask}=surface(data,w,h,Math.round(scale*2),priority);
  if(!sf)for(let y=Math.ceil(839*scale);y<h;y++)dst.fill(0,4*y*w,4*(y*w+Math.floor(326*scale)));
  const main=sf?await decal('@pirelli','@pirelli','#d81621',900,270):
    await decal('Red Lynx','Red Bull','#cf2539',1400,432);
  const a=await decal('Red','Red','#cd2935',660,355);
  const b=await decal('Lynx','Bull','#cd2935',750,355);
  const hits={cowl:0,wing:0};
  for(let n=0;n<mask.length;n++){
    if(!mask[n])continue;
    const X=p[3*n],x=Math.abs(X),y=p[3*n+1],z=p[3*n+2];
    const tx=(n%w+.5)/scale,ty=(Math.floor(n/w)+.5)/scale;
    if(sf){
      // The centre of the nose has two charts, one of them a thin strip.
      // Print the ground only on the footprint of the original decal.
      if(tx<940||ty>495||tx>955&&ty>390||z<4.268||z>4.349||x>.105||y<.309)continue;
      if(dst[4*n+3]<60)continue;
      main(dst,4*n,.5-X/.185,(z-4.278)/.061,[255,224,14]);
      hits.cowl++;
    }else if(tx>583&&ty>653&&x>.32&&x<.71&&z>.801&&z<2.1&&y>.164&&y<.58){
      // Project from the outside so the logotype stays parallel even as the
      // waist tapers in. Let the baseline gently follow the angled sill.
      const u=(z-.927)/1.088;
      const crown=0.034*Math.min(1,Math.pow((z-1.54)*2.21,2));
      const v=(.415+crown-y)/(.203+crown);
      main(dst,4*n,X>0?u:1-u,v);
      hits.cowl++;
    }else if(tx<332&&ty>826&&z>3.9&&x<.824&&y<.42){
      const u=X>0?(.766-x)/.565:(x-.201)/.565;
      const h=Math.min(.459,.194+.997*(x-.198));
      const v=1+(z+x*.548-(y-.16)*.16-(4.761+.172*x))/h;
      (X>0?a:b)(dst,4*n,u,v);
      hits.wing++;
    }
  }
  if(!hits.cowl||!sf&&!hits.wing)throw Error('Missing transparent panels '+id);
  return hits;
}
