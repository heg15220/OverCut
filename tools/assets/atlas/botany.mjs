// RF-3D-02/04, RNF-02/03/05, SRS §7.2. One cutout per prototype. All
// sprays, pinnate fronds and leaves are authored here in normalized space.
// Colours modulate the tone sampled at each crown in survey.py.
import "../engine_loader.mjs";
const frontend = new URL("../../../overcut/frontend/", import.meta.url);
const THREE = await import(new URL("node_modules/three/build/three.module.js", frontend));
const { seededStream } = await import(new URL("src/modules/overcutManager/three/crowd/crowdModel.js", frontend));

const textures = new Map();
const cap = v => Math.min(255, Math.max(0, v));
function texture(kind) {
  const size = kind === "bark" ? 128 : 512;
  const random = seededStream("atlas-botany/" + kind);
  const bytes = new Uint8Array(size * size * 4);
  // Fill the colour of transparent texels as well. This prevents a black
  // fringe around sunlit foliage in the lower mip levels of a KTX2 map.
  for (let i=0; i<bytes.length; i+=4) bytes.set([186,198,152,0],i);
  if (kind === "bark") {
    const grain = Array.from({length:size},()=>random()*36);
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const phase = Math.sin(y*Math.PI/64 + Math.sin(x*Math.PI/32)) * 1.8;
      const vein = grain[(x+size+Math.round(phase))%size];
      const b = cap(169 + vein + 22*Math.sin((x+phase)*Math.PI/8) + random()*34);
      bytes.set([b, b*.97, b*.91, 255],4*(y*size+x));
    }
  } else {
    // Stamp tapered stems and elliptical, two-tone leaves with midribs.
    function stroke(x,y,xx,yy,width,light,leaf=false) {
      const dx=xx-x,dy=yy-y, length=Math.hypot(dx,dy);
      if (length<.7) return;
      const i0=Math.max(0,Math.floor(Math.min(x,xx)-width));
      const i1=Math.min(size-1,Math.ceil(Math.max(x,xx)+width));
      const j0=Math.max(0,Math.floor(Math.min(y,yy)-width));
      const j1=Math.min(size-1,Math.ceil(Math.max(y,yy)+width));
      const warmth=random()*.25+.75;
      for(let j=j0; j<=j1; j++) for(let i=i0; i<=i1; i++) {
        const a=i-x,b=j-y,t=(a*dx+b*dy)/(length*length);
        if(t<0 || t>1) continue;
        const u=(a*dy-b*dx)/length;
        const radius=width*(leaf?Math.sqrt(t*(1-t))*2*(1.12-.33*t):1.03-.69*t);
        const alpha=Math.min(1,radius-Math.abs(u)+.5);
        if(alpha<=0) continue;
        const val=light*(leaf ? (.77+t*.24+(u>0?.09:-.06)+(Math.abs(u)<.43?.12:0)) : .86+t*.09);
        const k=(i+j*size)*4;
        const rgb=leaf?[val*warmth,val,val*(.62+warmth*.19)]:[val*1.21,val*.82,val*.59];
        for(let c=0;c<3;c++) bytes[k+c]=cap(bytes[k+c]*(1-alpha)+rgb[c]*alpha);
        bytes[k+3]=Math.max(bytes[k+3],Math.round(alpha*255));
      }
    }
    const palm=kind==="palm", pine=kind==="conifer";
    const bend=t=>256 + 11*Math.sin(t*5.7);
    for(let i=0;i<32;i++) stroke(bend(i/32),512-i*15.3,bend((i+1)/32),512-(i+1)*15.3,
      (1-i/36)*(palm?12:9),170);
    if(palm) {
      for(let side of [-1,1]) for(let i=0;i<87;i++) {
        const t=.055+i/94,x=bend(t),y=512-490*t;
        const reach=(.86+random()*.14)*224*Math.pow(Math.sin(Math.PI*t),.55);
        stroke(x,y,x+side*reach,y-38-random()*65,3+random()*5,184+random()*80,true);
      }
    } else {
      const count = pine ? 23 : 12;
      for(let i=0;i<count;i++) for(let side of [-1,1]) {
        const t=.095+(i+random()*.4)*.79/count;
        const x=bend(t), y=510-482*t;
        const length=(pine ? 220*(1.04-t) : 180*Math.sin(Math.PI*(t*.9+.065)))*(.74+random()*.3);
        const rise=(pine?65:92)*(1.26-.6*t)+random()*50;
        stroke(x,y,x+side*length,y-rise,pine?3.7:5.2,165);
        const shoots=pine?10:12;
        for(let j=0;j<shoots;j++) {
          const s=.1+.9*j/shoots;
          const sx=x+side*length*s, sy=y-rise*s;
          const dx=side*((j%2?53:-9)*(.57+random()*.46));
          const dy=(j%2?-22:-68)*(.67+random()*.52);
          const light=145+60*s+random()*52;
          stroke(sx,sy,sx+dx,sy+dy,2.4,light*.74);
          for(let k=0;k<19;k++) {
            const u=(k+.8)/19;
            const tx=sx+u*dx, ty=sy+u*dy;
            const direction=(k%2?1:-1)*side*(.35+random()*.94)+side*.32;
            const l=(pine?27:21)*(1.2+random()*.77-u*.66);
            stroke(tx,ty,tx+l*Math.sin(direction),ty-l*Math.cos(direction),
              pine?1.15+random()*1.7:3.3+random()*4.6,light+40*random(),true);
          }
        }
      }
    }
  }
  const map=new THREE.DataTexture(bytes,size,size);
  map.colorSpace=THREE.SRGBColorSpace;
  if(kind==="bark") map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function treeMap(kind) {
  if(!textures.has(kind)) textures.set(kind,texture(kind));
  return textures.get(kind);
}

// Bent, folded branches meet the leader at different heights. The normal
// field follows the envelope of the crown to avoid dark horizontal bands.
export function sprays(kind) {
  const random=seededStream("overcut-sprays-"+kind);
  const pos=[],uv=[],col=[],norm=[],ix=[];
  const tmp=new THREE.Vector3();
  function branch(angle,y,reach,rise,bow,width,roll,glow,steps=2) {
    const root=pos.length/3, a=Math.cos(angle), b=Math.sin(angle);
    const reverse=random()<.5;
    for(let j=0;j<=steps;j++) {
      const t=j/steps;
      const along=reach*t;
      const up=y+rise*t+bow*4*t*(1-t);
      for(let side=-1;side<=1;side++) {
        const lateral=width*side*Math.cos(roll);
        const h=up+width*(side*Math.sin(roll)-Math.abs(side)*.28);
        pos.push(a*along-b*lateral,h,b*along+a*lateral);
        uv.push(.5+(reverse?-.5:.5)*side,1-t);
        tmp.set(a*(.45+t)-b*side*.66,.53+t*.35-side*roll,b*(.45+t)+a*side*.66).normalize();
        norm.push(tmp.x,tmp.y,tmp.z);
        const value=Math.min(1,(.61+.44*t)*glow);
        col.push(value,value,Math.min(1,value*1.03));
        if(j && side!==1) {
          const k=root+3*(j-1)+side+1;
          ix.push(k,k+1,k+4,k,k+4,k+3);
        }
      }
    }
  }
  if(kind==="broad") {
    for(let i=0;i<20;i++) {
      const f=i/19,angle=i*2.4;
      const height=.295+.31*f+random()*.048;
      const reach=(.42-.26*Math.pow(f,3))*(.87+.22*random());
      const rise=.18+f*.154+random()*.058;
      const width=.176+random()*.074;
      const glow=.84+random()*.13+.11*f;
      branch(angle,height,reach,rise,.055,width,.32*random()-.16,glow);
      branch(angle+.13,height,reach*.97,rise+.016,.017,width*.83,(i%2?.91:-.91),glow*.92);
    }
  } else if(kind==="conifer") {
    for(let i=0;i<42;i++) {
      const t=i/41;
      branch(i*2.4,.225+t*.684,.228*(1-t*.86)*(.8+.24*random()),
        -.074+.166*t,.049,.112*(1-t*.72),.48*random()-.24,.85+.15*t);
    }
  } else {
    for(let i=0;i<15;i++) {
      const f=i/14;
      branch(i*2.4,.719,.426-f**3*.25,-.195+f*.42,.16-.09*f,
        .054+random()*.036,.5*random()-.25,.84+.16*f,5);
    }
  }
  const geo=new THREE.BufferGeometry();
  for(const [key,items,size] of [["position",pos,3],["normal",norm,3],["color",col,3],["uv",uv,2]])
    geo.setAttribute(key,new THREE.Float32BufferAttribute(items,size));
  geo.setIndex(ix);
  return geo;
}
