/** Offline paint restoration for UV islands. SRS §7.2 RF-3D-01/02/04/05/06. */

// Keep both ends of a scanline. A single dominant swatch would turn a
// metallic reflection into horizontal bands wherever the brighter end wins.
// Sample in the local (rotated and, for rims, bowed) frame of the inscription.
export function fadePanel({w,h,src,channel},{x,y,c,s,width,height,rise},base){
  function edge(u,v,du,dv){
    const samples=[];
    for(let d=-1;d<=2;d++){
      const a=u+d*du,b=v+d*dv+rise(a);
      const col=Math.floor(x+c*a-s*b),row=Math.floor(y+s*a+c*b);
      if(col<0||row<0||col>=w||row>=h)continue;
      const at=(col+row*w)*4;
      if(channel&&src[at+3]<192)continue;
      samples.push(at);
    }
    if(!samples.length)return base;
    // A median suppresses isolated remnants of the old decal at a seam.
    samples.sort((a,b)=>(src[a]+2*src[a+1]+src[a+2])-(src[b]+2*src[b+1]+src[b+2]));
    const first=samples[(samples.length-1)>>1],last=samples[samples.length>>1];
    return [0,1,2].map(k=>(src[first+k]+src[last+k])*.5);
  }
  const left=[],right=[],top=[],bottom=[];
  for(let j=0;j<height;j++){
    const v=j+.5-height/2;
    left.push(edge(.5-width/2,v,-1,0));
    right.push(edge(width/2-.5,v,1,0));
  }
  for(let i=0;i<width;i++){
    const u=i+.5-width/2;
    top.push(edge(u,.5-height/2,0,-1));
    bottom.push(edge(u,height/2-.5,0,1));
  }
  // Blend the two pairs of opposing edges by proximity. Each boundary is
  // reproduced exactly, with no colour extrapolation beyond the four sides.
  return (px,py)=>{
    const i=Math.floor(px),j=Math.floor(py),a=px/width,b=py/height;
    const ax=(a*(1-a))**2,by=(b*(1-b))**2,t=ax/(ax+by||1);
    return [0,1,2].map(k=>(1-t)*((1-a)*left[j][k]+a*right[j][k])+
      t*((1-b)*top[i][k]+b*bottom[i][k]));
  };
}

// The two F2005 engine covers use the same five-sided patch. The black
// lettering in the source is itself shaded, so replacing only dark pixels
// leaves a second silver imprint. Fit the word to the actual print surface.
export function engineCover(id,zone,scale,height){
  if(id==='0397'&&zone.original==='Marlboro'&&zone.finish==='dark'){
    return (i,j)=>{
      const {top,bottom,y}=redPanel(zone,i,j,scale);
      const end=Math.min(bottom,zone.y+zone.h/2-(zone.y>700?514.5:0));
      return Math.max(0,Math.min(height-.01,(end-y)/(end-top)*height));
    };
  }
  if((id!=='0585'&&id!=='0586')||zone.original!=='Marlboro'||zone.finish!=='dark')return null;
  return (i,j)=>{
    const x=(i+.5)/scale,y=(j+.5)/scale;
    const top=Math.max(551-(x-392)*.35,445+(x-692)*.44),bottom=662-(x-392)*.049;
    if(y<top||y>bottom)return null;
    const span=Math.min(175,bottom-top);
    return Math.max(0,1-(bottom-y)/span)*height;
  };
}

function redPanel(zone,i,j,scale){
  const right=zone.y>700;
  const x=right?1024-(i+.5)/scale:(i+.5)/scale,y=(j+.5)/scale-(right?514.5:0);
  const a=x-145;
  const top=383.8+.132*a+.00019*a*a;
  const bottom=Math.min(410+.438*a+.00031*a*a,475.7-.64*(x-279.5));
  return {top,bottom,y};
}

// Two disjoint UV islands meet along a colour boundary. Restore the ground
// in the small overprint outside the panel, but keep the ink on its own side.
export function splitPaint({id,w,src,dst},zone,scale){
  if(id==='0465'&&zone.original==='PETRONAS'&&zone.y>340&&zone.y<690){
    // The C21 has an eight-row, tone-on-tone partner repeat on its nose.
    // Clip at the luminous turquoise streak and charcoal trim in the
    // source rather than painting squares over their curved edges. The
    // last stamp of each row also ends at the edge of the tapered repeat.
    return (i,j)=>{
      const p=4*(i+w*j), x=(i+.5)/scale, y=(j+.5)/scale;
      const right=y<500?519+.68*(y-402):525-.68*(y-626);
      if(x>right||src[p+1]>6||src[p+2]<100)return null;
      return {rgb:[11,0,178],coverage:1};
    };
  }
  if(id==='0529'&&zone.original==='SAP'){
    // Both the letters and the empty space outside the white plate are
    // pure black. Clip geometrically, retaining the antialiased edge.
    return (i,j)=>i+j+1>=1237*scale?null:{rgb:[255,255,255],coverage:1};
  }
  if(id==='0536'&&zone.original==='@west'&&zone.y>800){
    // The MP4-19 sidepod ovals are separate UV islands. Reconstruct the
    // contrast across the fairing seam even under the black lettering.
    const left=zone.x<250;
    return (i,j)=>{
      const x=(i+.5)/scale,y=(j+.5)/scale;
      const u=(x-(left?185.2:307.4))/(left?36.8:38.1);
      const v=(y-(left?896:892))/(left?87.5:89.2);
      if(u*u+v*v>1)return null;
      const d=left?x-187:307-x;
      const high=Math.max(0,-v-.1)*Math.exp(-Math.abs(d)/15);
      const low=Math.max(0,v)**2;
      const shade=d>0?118+Math.min(10,d*.35)-110*high-19*low:
        122+Math.min(10,-d*.6)+43*high-14*low;
      const value=Math.abs(d)<.8&&v<-.33?10:shade;
      return {rgb:[value,value,value+2],coverage:1};
    };
  }
  if(id==='0584'&&zone.original==='Marlboro'&&zone.x>250&&zone.y>450){
    // The #2 nose splits off at the very last glyph of the #1 nose.
    // Read the corresponding strip from the already printed common panel.
    return (i,j)=>{
      const at=4*(i-Math.round(200*scale)+j*w);
      return {rgb:dst.subarray(at,at+3),coverage:0};
    };
  }
  if(id==='0724'||id==='0725'){
    if(zone.original==='TEAM SPIRIT'&&zone.y>320&&zone.y<380){
      // The leading edge of the R26 airbox fades into a dark, sloped gap.
      // Pick up the vertical falloff in the blue without recolouring it.
      return (i,j)=>{
        const x=(i+.5)/scale,y=(j+.5)/scale;
        if(y>373.5||y<326+(x-519)*.51||y>367+(x-142)*.55)return null;
        const t=Math.max(0,Math.min(1,(x-150)/370));
        const a=(y-326)/48;
        const r=18+18*a*a,g=110+9*Math.sin(t*3)-a*(4+17*t);
        return {rgb:[r,g,1.66*g],coverage:1};
      };
    }
    if((zone.original==='RENAULT'||zone.original==='elf')&&zone.y>380&&zone.y<450){
      // Continuation of the yellow stripe above the main engine-cover
      // island. Its UV axes rotate nine degrees across the seam.
      return (i,j)=>{
        const x=(i+.5)/scale,y=(j+.5)/scale;
        const end=x<440?389+.0011*(x-350)**2:398+.25*(x-440);
        if(x<380||y<386||y>end)return null;
        const r=183-.002*(x-350)**2;
        // The narrow solid pass under the word removes the last stroke
        // of the old, wider lettering, including its antialiased edge.
        return {rgb:[r,.79*r,0],coverage:zone.finish==='solid'?0:1};
      };
    }
    if((zone.original==='RENAULT'||zone.original==='elf')&&zone.y>580){
      // The matching border on the lower island has a different curvature.
      return (i,j)=>{
        const x=(i+.5)/scale,y=(j+.5)/scale,d=x-360;
        const begin=554.5+.21*d+.00052*d*d;
        const end=601.8+.214*d-.000086*d*d;
        if(y<begin||y>end)return null;
        const r=199-.0007*(x-300)**2;
        return {rgb:[r,.818*r,4],coverage:1};
      };
    }
    if(zone.original==='ChronoTech'&&zone.x<400){
      return (i,j)=>{
        const x=(i+.5)/scale,y=(j+.5)/scale;
        if(y<459.6+.00115*(x-177)**2||y>494.7+.00042*(x-145)**2)return null;
        return {rgb:[228,189,0],coverage:1};
      };
    }
  }
  if(id==='0717'&&zone.original==='@redbull'&&zone.x<160&&zone.y<200){
    // The badge crosses all four squares on the tapered nose.
    return (i,j)=>{
      const x=(i+.5)/scale,y=(j+.5)/scale;
      const pale=(x<98-(y-127)*.193)===(y>=127);
      return {rgb:pale?[190,194,202]:[6,3,33],coverage:1};
    };
  }
  if((id==='0718'||id==='0719')&&zone.original==='@bull'){
    const cover=zone.y<200;
    // The yellow sun, the silver stripe and the body retain separate
    // boundaries even where the old silhouette bled onto the next island.
    return (i,j)=>{
      const x=(i+.5)/scale,y=(j+.5)/scale;
      const gold=cover?89.5-Math.hypot(x-526,y-82):305-x;
      const cut=cover?20+.49*(x-637):254-.39*(x-263)+.00085*(x-263)**2;
      const at=(i+w*j)*4;
      if(cover&&x>637&&y<cut){
        if(x<741||y<78||x>785)return null;
        return {rgb:[158,160,169],coverage:0};
      }
      if(!cover&&y<cut-2&&src[at]<25)return null;
      if(cover&&x>552&&x<573&&y>122&&y<140&&src[at]<50)return null;
      // Retain original shading, seams and fasteners on the unprinted
      // gold and navy areas. Rebuild only the silhouette and its keyline.
      const [r,g,b]=src.subarray(at,at+3);
      if((r>65&&g>.5*r&&b<.12*r)||r<12)return {rgb:[r,g,b],coverage:1};
      const amount=Math.max(0,Math.min(1,.5+gold*scale));
      const inlet=100*Math.exp(-(((x-500)/19)**2+((y-92)/11.5)**2));
      const light=cover?Math.min(208,206-(y-60)*.28)-inlet:215-(y-256)*1.3;
      const rgb=[light,light*.755,2].map((v,n)=>amount*v+(1-amount)*[4,2,27][n]);
      return {rgb,coverage:1};
    };
  }
  if(zone.original==='BBS'){
    const sample=(x,y)=>{const a=4*(x+y*w);return {rgb:src.subarray(a,a+3),coverage:1};};
    // The F248 brake shield weave repeats every 255 pixels horizontally
    // and 223 vertically. Offset into the empty sector towards the hub.
    if(id==='0680'){
      const dx=zone.x<400?255:0,dy=dx?0:zone.y<500?223:-223;
      return (i,j)=>sample(i+dx,j+dy);
    }
    // The flat carbon around the F2007 rim has a four-pixel tile.
    if(id==='0783')return (i,j)=>Math.hypot(i+.5-w/2,j+.5-w/2)<368*scale?
      null:sample(72+i%4,8+j%4);
    // Three equally spaced inscriptions leave the diametrically opposite
    // part of the spun aluminium clean at every radius.
    if(id==='0688'||id==='0715')return (i,j)=>sample(w-i-1,w-j-1);
  }
  if((id==='0721'||id==='0749')&&zone.original==='AVUS'){
    return (i,j)=>{
      const r=Math.hypot(i+.5-w/2,j+.5-w/2);
      const a=4*(Math.min(w-1,Math.floor(w/2+r))+w*(w/2));
      return {rgb:src.subarray(a,a+3),coverage:1};
    };
  }
  if(id==='0397'&&zone.original==='Marlboro'&&zone.finish==='dark'){
    const right=zone.y>700;
    return (i,j)=>{
      const {top,bottom,y}=redPanel(zone,i,j,scale);
      const source=(i+w*j)*4;
      if(!right&&y>bottom+2&&src[source]>25)return null;
      const coverage=Math.max(0,Math.min(1,.5+Math.min(y-top,bottom-y)*scale));
      return {rgb:[187+68*coverage,5+250*coverage,1+254*coverage],coverage};
    };
  }
  if((id!=='0615'&&id!=='0616')||zone.original!=='RENAULT'||zone.finish!=='dark')return null;
  const upper=zone.y<420;
  // Measure the edge on unobstructed columns. The top and bottom decals
  // continue each other on the mesh, with opposite vertical orientation.
  const edge=upper?[317,323,329,334,340,345,350,355,359,364,368,372,377,380,384,388,391,395,398,401,403,406,409]:
    [504,510,518,525,533,540,546,552,557,560,564,573,575,577,579,581,582,584,587,588,590,592,594,596,598];
  return (i,j)=>{
    const x=(i+.5)/scale,y=(j+.5)/scale;
    if(upper&&x<320)return null;
    const f=Math.max(0,Math.min(edge.length-1.00001,(x-295)/20));
    const k=Math.trunc(f),line=edge[k]+1+(edge[k+1]-edge[k])*(f-k);
    const rim=Math.min(567,452+.25*(x-295));
    if(!upper&&y<rim+1)return null;
    const coverage=Math.max(0,Math.min(1,.5+scale*(line-y)));
    if(!coverage&&(!upper||id==='0615'||y>line+16||src[(i+w*j)*4+2]>200))return null;
    // Sample only the clean lip above the lower word. Following a dark
    // letter vertically would otherwise bake antialiased grey streaks
    // into the yellow surface. Keep the shading of the cooling slots.
    const lip=(i+w*Math.floor((rim+5)*scale))*4;
    const shade=upper?Math.max(222,255-1.6*(line-y)):Math.max(106,src[lip]);
    const rgb=[shade,shade*.797,5].map((v,n)=>coverage*v+(1-coverage)*[19,125,255][n]);
    return {rgb,coverage};
  };
}
