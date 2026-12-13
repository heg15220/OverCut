/** RF-3D-01/03 RNF-04/05 §7.2. Optional features omitted by the vector tile schema.
 * Small bounded OSM queries only. Never retries an empty successful result. */
import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {projection} from '../elevation.mjs';

const dir = new URL('../../.cache/atlas-context/osm/',import.meta.url);
const data = fs.existsSync(new URL('../../.cache/atlas-stage/data/atlasCatalog.json',import.meta.url))
  ? new URL('../../.cache/atlas-stage/data/',import.meta.url)
  : new URL('../../../../overcut/frontend/src/modules/overcutManager/data/',import.meta.url);
const sites = JSON.parse(fs.readFileSync(new URL('atlasCatalog.json',data)));
const selected = new Set(process.argv.slice(2).map(Number));
const endpoint = "https://overpass-api.de/api/interpreter";
fs.mkdirSync(dir,{recursive:true});
const tags = [
  'node[natural=tree]', 'way[natural=tree_row]', 'way[building=grandstand]', 'way[leisure=bleachers]',
  'way[building=roof]', 'way[barrier~"^(guard_rail|retaining_wall|wall|fence|hedge)$"]',
  'way[raceway]', 'way[area=yes][surface]', 'way[amenity=parking]',
  'way[natural~"^(sand|bare_rock|scree)$"]', 'way[landuse=construction][surface]'
];
async function fetchSite(s) {
  const file = new URL(s.id+'.json',dir);
  if (fs.existsSync(file)) return;
  const {points} = JSON.parse(fs.readFileSync(new URL('atlas/'+s.id+'.json',data)));
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[2]);
  const {geo}=projection(s);
  const buffer=180;
  const [west,south]=geo([Math.min(...xs)-buffer,Math.max(...zs)+buffer]);
  const [east,north]=geo([Math.max(...xs)+buffer,Math.min(...zs)-buffer]);
  const bbox=[south,west,north,east].map(v=>v.toFixed(6)).join(',');
  const q = '[out:json][timeout:35][bbox:'+bbox+'];('+tags.join(';')+';);out geom;';
  const response = await fetch(endpoint+'?'+new URLSearchParams({data:q}),{
    headers:{'User-Agent':'OverCut-Atlas/1.0 (+https://github.com/heg15220/OverCut)'},signal:AbortSignal.timeout(49000)});
  if (!response.ok) throw Error(response.status+' '+(await response.text()).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(-300));
  const raw=await response.text();
  if(!raw.trim().startsWith('{'))throw Error(raw.slice(0,350));
  const result=JSON.parse(raw);
  if (result.remark || !Array.isArray(result.elements)) throw Error(result.remark || 'missing OSM elements');
  const payload = JSON.stringify({...result,provenance:{attribution:'© OpenStreetMap contributors',license:'https://www.openstreetmap.org/copyright',query:q,endpoint}});
  fs.writeFileSync(file,payload);
  console.log(s.id,s.name,result.elements.length,payload.length);
  await wait(1000);
}
let failures=0;
for(const s of sites) {
  if(!s.available || s.lat==null || s.id===4 || s.kind==='hill' || (selected.size && !selected.has(s.id))) continue;
  try { await fetchSite(s); failures=0; }
  catch(e) {console.error(s.id,e.message); if(++failures>=3) break; await wait(12000);}
}
