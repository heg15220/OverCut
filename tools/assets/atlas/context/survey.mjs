/** RF-3D-02/03 RNF-05, SRS §7.2. Orthophoto digitizer for unmapped seating.
 * Working pixels are in a fixed, north-up Web Mercator chip. Published
 * coordinates are WGS84. No imagery is copied into source control.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { projection } from '../elevation.mjs';

const root = new URL('../../.cache/',import.meta.url);
const chips = new URL('atlas-context/measure/',root);
const historic=process.argv.includes('--historic');
const output = new URL(historic?'history/':'stands/',import.meta.url);
const read = path=>JSON.parse(fs.readFileSync(path));
const write = (path,v)=>fs.writeFileSync(path,JSON.stringify(v)+'\n');
const id = Number(process.argv[2]);
const site = read(new URL('atlas-stage/data/atlasCatalog.json',root)).find(s=>s.id===id);
const {geo} = projection(site);
const source = process.argv.includes('--period') ? 'atlas-naip/'+id+'.period'
  : process.argv.includes('--wide') ? 'atlas-naip/'+id+'.wide'
  : (process.argv.includes('--naip') ? 'atlas-naip/' : 'atlas-ortho/')+id;
const ortho = read(new URL(source+'.json',root));
const image = fs.readFileSync(new URL(source+'.jpg',root));
const sha256 = createHash('sha256').update(image).digest('hex');
const [west,south,east,north] = ortho.bbox;
const pixels = ortho.width;
const rad=Math.PI/180;
const toMercator=([lon,lat])=>[6378137*lon*rad,6378137*Math.asinh(Math.tan(lat*rad))];
const mapped = ([lon,lat])=>{
  const [x,y]=toMercator([lon,lat]);
  return [(x-west)/(east-west)*pixels,(north-y)/(north-south)*pixels];
};
const local = ([x,z])=>mapped(geo([x,z]));
const degrees = ([u,v])=>{
  const x=west+u/pixels*(east-west),y=north-v/pixels*(north-south);
  return [x/6378137/rad,Math.atan(Math.sinh(y/6378137))/rad].map(v=>Math.round(v*1e8)/1e8);
};
const path = new URL(id+'.json',output);
fs.mkdirSync(chips,{recursive:true});
fs.mkdirSync(output,{recursive:true});
if(process.argv.includes('--record')) {
  const values=JSON.parse(fs.readFileSync(0,'utf8'));
  const all=values.rectangles.flatMap(({key,polygons})=>{
    const chip=read(new URL(key+'.json',chips));
    if(chip.sha256!==sha256 || chip.id!==id)throw Error('Mismatched reference '+key);
    return polygons.map(row=>{
      const attrs=Array.isArray(row)?{points:row}:row;
      const {points,...tags}=attrs;
      const coordinates=points.map(([u,v])=>degrees([chip.left+u*chip.width/chip.w,chip.top+v*chip.height/chip.h]));
      return {...tags,coordinates};
    });
  });
  const result={id,source:ortho.source,sha256,bbox:ortho.bbox,pixels,reference:ortho.url || ortho.reference,
    dates:ortho.flights ? [...new Set(ortho.flights.map(f=>f.date))].sort() : undefined,
    metadata:values.metadata,features:all};
  write(path,result);
  console.log(id,all.length,all.reduce((n,f)=>n+f.coordinates.length,0));
} else {
  const route=read(new URL('atlas-stage/data/atlas/'+id+'.json',root)).points.map(([x,,z])=>local([x,z]));
  const xs=route.map(p=>p[0]),ys=route.map(p=>p[1]);
  const margin=Math.round((process.argv.includes('--whole')?450:145)*pixels/ortho.size);
  const x=Math.max(0,Math.floor(Math.min(...xs))-margin), y=Math.max(0,Math.floor(Math.min(...ys))-margin);
  const args=process.argv.slice(3).filter(a=>!a.startsWith('--')).map(Number);
  const target=Number(process.argv.find(a=>a.startsWith('--max='))?.split('=')[1]) || 1140;
  const [left=x,top=y,width=Math.min(pixels,Math.ceil(Math.max(...xs))+margin)-x,
    height=Math.min(pixels,Math.ceil(Math.max(...ys))+margin)-y,max=target] = args;
  // When the colour base is coarser than the laser survey, allow a
  // larger inspection canvas without changing the source pixel mapping.
  const limit=process.argv.includes('--laser-scale')?Math.max(2,2*ortho.size/pixels):2;
  const scale=Math.min(limit,max/Math.max(width,height));
  const w=Math.round(width*scale), h=Math.round(height*scale);
  const canvas=sharp(image).extract({left,top,width,height}).resize(w,h,{fit:'fill'});
  const svg=[];
  const layers=[];
  // Overlay the independently measured 3DEP height field, without using it
  // as the source for WGS84 positions or writing it into the orthophoto.
  if(process.argv.includes('--heights') || process.argv.includes('--intensity')) {
    const intensity=process.argv.includes('--intensity');
    const lidar=ext=>new URL('atlas-lidar/'+id+ext,root);
    const {x:ox,z:oz,n,spacingM}=read(lidar('.json'));
    const bytes=fs.readFileSync(lidar(intensity?'.intensity':'.f32'));
    const values=intensity?new Uint16Array(bytes.buffer,bytes.byteOffset,n*n)
      :new Float32Array(bytes.buffer,bytes.byteOffset,n*n);
    const { local:world }=projection(site);
    const dx=new Int32Array(w);
    for(let i=0;i<w;i++){
      const [x]=world(degrees([left+(i+0.5)*width/w,top]));
      dx[i]=Math.floor((x-ox)/spacingM);
    }
    const pixels=Buffer.alloc(w*h*4);
    for(let j=0;j<h;j++) {
      const [,z]=world(degrees([left,top+(j+0.5)*height/h]));
      const iz=Math.floor((z-oz)/spacingM);
      if(iz<0||iz>=n)continue;
      for(let i=0;i<w;i++) {
        const ix=dx[i];
        if(ix<0||ix>=n)continue;
        const v=values[n*iz+ix],k=4*(j*w+i);
        if(intensity) {
          if(v<1)continue;
          const shade=Math.round(255*Math.log1p(v)/Math.log(65536));
          pixels[k]=pixels[k+1]=pixels[k+2]=shade;
          pixels[k+3]=242;
        }else if(v>0.6) {
          const t=Math.min(1,Math.sqrt((v-0.6)/25));
          pixels[k]=Math.min(255,510*t);
          pixels[k+1]=255-Math.round(255*Math.abs(2*t-1));
          pixels[k+2]=Math.max(0,255-510*t);
          pixels[k+3]=210;
        }
      }
    }
    layers.push({input:pixels,raw:{width:w,height:h,channels:4}});
  }
  if(!process.argv.includes('--plain')) {
    for(let i=0;i<w;i+=50)svg.push('<path d="M'+i+' 0 V'+h+'" stroke="#bce9ff" stroke-width="1" opacity="'+(i%100?'.25':'.5')+'"/>');
    for(let i=0;i<h;i+=50)svg.push('<path d="M0 '+i+' H'+w+'" stroke="#bce9ff" stroke-width="1" opacity="'+(i%100?'.25':'.5')+'"/>');
    for(let i=0;i<w;i+=100)for(const v of [13,h-6])svg.push('<text x="'+(i+2)+'" y="'+v+'">'+i+'</text>');
    for(let i=100;i<h;i+=100)for(const u of [2,w-38])svg.push('<text x="'+u+'" y="'+(i-3)+'">'+i+'</text>');
  }
  const screen=([x,y])=>[(x-left)*w/width,(y-top)*h/height].map(t=>t.toFixed(2)).join(',');
  const polygon=(points,colour)=>svg.push('<polygon points="'+points.map(screen).join(' ')+'" stroke="'+colour+'" fill="'+colour+'" fill-opacity=".26" stroke-width="1.5"/>');
  if(process.argv.includes('--check') || process.argv.includes('--mapped')) {
    const current=read(new URL('atlas-context/'+id+'.json',root)).features;
    for (const f of current) if(f.kind==='grandstand')polygon(f.points.map(local),'#00ffdb');
    const stands=new URL('stands/'+id+'.json',import.meta.url);
    if(fs.existsSync(stands))for(const f of read(stands).features)polygon(f.coordinates.map(mapped),'#ffbd12');
  }
  const overlay=(f,points)=>{
    const colour=({service:'#38ffba',pit:'#fdda20',road:'#ff366b',barrier:'#f06600',path:'#f773f9',
      water:'#0095fc',grass:'#7cdc19',wood:'#178c13',parking:'#5a24eb',building:'#ff88dc',canopy:'#fc3497',remove:'#cc2222'})[f.kind];
    if(!colour)return;
    if(['service','pit','road','barrier','path'].includes(f.kind))
      svg.push('<polyline points="'+points.map(screen).join(' ')+'" fill="none" stroke="'+colour+'" stroke-width="2"/>');
    else polygon(points,colour);
  };
  if(process.argv.includes('--context')){
    const checked=process.argv.includes('--final')?'confirmed/':'';
    for(const f of read(new URL('atlas-context/'+checked+id+'.json',root)).features)overlay(f,f.points.map(local));
  }
  if(historic&&fs.existsSync(path))for(const f of read(path).features)overlay(f,f.coordinates.map(mapped));
  if(process.argv.includes('--buildings')) {
    for(const f of read(new URL('atlas-context/'+id+'.json',root)).features)
      if(['building','canopy'].includes(f.kind)){
        polygon(f.points.map(local),'#da96fb');
        for(const hole of f.holes || [])polygon(hole.map(local),'#9ee8ff');
      }
  }
  if(process.argv.includes('--center'))svg.push('<polyline points="'+route.map(screen).join(' ')+'" fill="none" stroke="#fe6420" stroke-width="2"/>');
  const xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" style="font: bold 13px Arial;fill:white;stroke:#0b0b0b;stroke-width:2px;paint-order:stroke">'+svg.join('')+'</svg>';
  const key=[id,...args].join('-');
  const chip={id,left,top,width,height,w,h,sha256};
  const filename=new URL(key+'.jpg',chips);
  await canvas.composite([...layers,{input:Buffer.from(xml)}]).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile(filename.pathname.replace(/^\/(.:\/)/,'$1'));
  write(new URL(key+'.json',chips),chip);
  console.log(key,ortho.source,w,h,Math.round(100*ortho.size*width/w/pixels)/100,'m/px');
}
