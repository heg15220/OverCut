/** RF-3D-02/03 RNF-05/07 §7.2. Open geodata cache for independent centreline checks.
 * No originals are included in shipped assets. No credentials or external data uploads.
 */
import fs from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
await fs.mkdir(root,{recursive:true});
const sites=JSON.parse(await fs.readFile(new URL('../sites.json',import.meta.url)));
const userAgent='OverCut-Atlas/1.0 (offline closed track validation; https://github.com/heg15220/OverCut)';
async function capture(url,name,meta){
  const to=new URL(name,root);
  if(await fs.stat(to).catch(()=>null))return;
  try {
    const res=await fetch(url,{headers:{'User-Agent':userAgent},signal:AbortSignal.timeout(105000)});
    const data=Buffer.from(await res.arrayBuffer());
    if(!res.ok)throw Error(res.status+' '+data.toString('utf8',0,120));
    if(name.endsWith('.json')){
      const result=JSON.parse(data);
      if(result.remark || !result.elements)throw Error(result.remark || 'no elements');
      console.log(name,result.elements.length);
    }else if(!res.headers.get('content-type').includes('image'))throw Error(data.toString('utf8',0,220));
    else console.log(name,data.length);
    await fs.writeFile(to,data);
    await fs.writeFile(new URL(name+'.meta',root),JSON.stringify({url:String(url),...meta}));
  } catch(e){console.error('unavailable',name,e.message,e.cause?.message)}
}
function bounds(site,radius){
  const lat=site.lat*Math.PI/180,lon=site.lon*Math.PI/180;
  const X=6378137*lon,Y=6378137*Math.asinh(Math.tan(lat)),r=radius/Math.cos(lat);
  return [X-r,Y-r,X+r,Y+r];
}
for(const [id,radius] of [[15,155],[39,215],[50,130],[136,250],[47,840],[82,1170],[147,850],[43,170],[146,570],[4,2700]]){
  if(process.argv.length>2 && !process.argv.includes(String(id)))continue;
  const site=sites.find(s=>s.id===id);
  const url=new URL(id===136?'https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials/Aerial_Imagery_2011/ImageServer/exportImage':'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export');
  const box=bounds(site,radius),size=radius>550?2600:1200;
  url.search=new URLSearchParams({bbox:box.join(','),bboxSR:'3857',imageSR:'3857',size:[size,size],format:'jpg',f:'image'});
  await capture(url,id+'.jpg',{box,size});
}
const shots=[
  [2012,[100,116,146,61,149,150],'["highway"="raceway"]'],
  // 2012 is the earliest Overpass archive. Changesets cover older layouts.
  [2021,[82],'["highway"~"secondary|tertiary|unclassified|raceway|residential|service"]'],
  [null,[6,47],'["highway"~"trunk|motorway|primary|secondary|tertiary|raceway|unclassified|residential|service"]'],
  [null,[4],'["highway"~"secondary|tertiary|raceway"]'],
];
for(const [year,ids,filter] of shots){
  const batch=sites.filter(s=>ids.includes(s.id) && (process.argv.length===2||process.argv.includes(String(s.id))));
  if(batch.length===0)continue;
  const date=year?'[date:"'+year+'-10-01T00:00:00Z"]':'';
  const query=batch[0].id===4?'[out:json][timeout:25];(way["highway"~"secondary|tertiary|raceway"](32.7009,-117.2057,32.7158,-117.1859);way(857391853);way(30932697););out geom;':
    '[out:json][timeout:80]'+date+';('+batch.map(s=>'way'+filter+'(around:'+Math.round(Math.max(s.length*0.52,1100))+','+s.lat+','+s.lon+');').join('')+');out geom;';
  const url=new URL('https://overpass-api.de/api/interpreter');
  url.searchParams.set('data',query);
  await capture(url,(batch[0].id===4?'race':year||'now')+'-'+batch.map(s=>s.id).join('-')+'.json',{year});
  await delay(7000);
}
