/** RF-3D-02/03 RNF-03/05, §7.2. Geometries, not names, determine placement.
 * The GeoParquet query returns a rectangular shortlist in WGS84. Projection
 * and the final distance test are shared with OpenMapTiles in extract.mjs.
 */
import fs from 'node:fs';

const files = ['overture', 'infrastructure', 'land', 'structures'];
const numeric = value=>value>0 && Number.isFinite(value) ? Math.round(value*100)/100 : undefined;
function tags(layer, row) {
  const sub = row.class || undefined;
  if (layer === 'infrastructure') return sub === 'parking' ? {kind:'parking'} : {kind:'barrier',sub};
  if (layer === 'land') return {kind:sub};
  const kind = layer==='overture' ? 'grandstand' : sub==='roof' ? 'canopy' : 'building';
  return {kind,sub,height:numeric(row.height),min_height:numeric(row.min_height),
    levels:numeric(row.num_floors),roof:row.roof_shape || undefined,roof_height:numeric(row.roof_height),
    colour:row.facade_color || undefined,roof_colour:row.roof_color || undefined};
}

export function readOverture(output,selected) {
  const bySite = new Map();
  for (const layer of files) {
    const dir = new URL(layer+'/',output);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter(p=>/^\d+\.json$/.test(p)).sort()) {
      const rows = JSON.parse(fs.readFileSync(new URL(file,dir)));
      for (const row of rows) {
        const ids = row.sites.filter(id=>!selected.size || selected.has(id));
        if (!ids.length) continue;
        const meta = {source:'Overture',...tags(layer,row)};
        const {type,coordinates} = row.geometry;
        const polygons = type === 'Polygon' ? [coordinates] : type==='MultiPolygon' ? coordinates : [];
        const lines = type === 'LineString' ? [coordinates] : type==='MultiLineString' ? coordinates : [];
        const add = (outer, holes=[]) => {
          for (const id of ids) {
            if (!bySite.has(id)) bySite.set(id,[]);
            bySite.get(id).push({meta,outer,holes});
          }
        };
        // Parking signs do not define lots. A closed fence polygon is kept
        // as a line around the enclosure; its interior is not a wall.
        if (meta.kind === 'tree') {
          if (type === 'Point') add([coordinates]);
        } else if (['barrier','tree_row'].includes(meta.kind)) {
          for (const line of lines) add(line);
          for (const [outer] of polygons) add(outer);
        } else {
          for (const [outer,...holes] of polygons) add(outer,holes);
        }
      }
    }
  }
  return bySite;
}

const bounds = new WeakMap();
function bbox(feature) {
  if (!bounds.has(feature)) {
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for (const [x,z] of feature.points) {
      x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);
    }
    bounds.set(feature,{x0,x1,z0,z1});
  }
  return bounds.get(feature);
}

// Only test pairs whose envelopes intersect. This keeps dense city layouts
// practical and avoids incorrectly using a centroid to remove courtyards.
export function index(features) {
  const table = new Map();
  function visit(f, fn, buffer=0) {
    const {x0,x1,z0,z1}=bbox(f);
    for(let i=Math.floor((x0-buffer)/50);i<=Math.floor((x1+buffer)/50);i++) {
      for(let j=Math.floor((z0-buffer)/50);j<=Math.floor((z1+buffer)/50);j++)fn(100000*i+j);
    }
  }
  const insert=f=>visit(f,key=>{
    if(!table.has(key))table.set(key,[]);
    table.get(key).push(f);
  });
  for (const f of features) insert(f);
  return {insert,near(f,buffer=0) {
    const result = new Set(), a=bbox(f);
    visit(f,key=>{
      for (const g of table.get(key)||[]) {
        const b=bbox(g);
        if(a.x0>b.x1+buffer||a.z0>b.z1+buffer||a.x1<b.x0-buffer||a.z1<b.z0-buffer)continue;
        result.add(g);
      }
    },buffer);
    return result;
  }};
}

export function consolidate(features,area,overlap,distance) {
  const skip=new Set(), byKind=k=>features.filter(f=>f.kind===k);
  // Raw geometry from OSM supersedes its mirrored copies. Retain Overture
  // records where no matching OSM geometry survives clipping.
  const source = f=>({OSM:0,Overture:1,OpenMapTiles:2,Microsoft:3})[f.source];
  const order = (a,b)=>source(a)-source(b);
  for (const kind of ['tree','tree_row','barrier','parking','paved','sand','grandstand','canopy']) {
    const originals=byKind(kind).filter(f=>f.source==='OSM');
    if (!originals.length)continue;
    const raw=index(originals);
    for(const f of byKind(kind)){
      if (f.source==='OSM')continue;
      for(const g of raw.near(f,0.5)) {
        if(kind==='tree') {
          if (Math.hypot(f.points[0][0]-g.points[0][0],f.points[0][1]-g.points[0][1])<0.5)skip.add(f);
        } else if(kind==='tree_row'||kind==='barrier') {
          if(f.sub!==g.sub)continue;
          if(f.points.every(([x,z])=>g.points.some((p,i)=>i>0&&distance(x,z,p,g.points[i-1])<0.25)))skip.add(f);
        } else if(overlap(f,g)>0.6*area(f.points)) {
          skip.add(f);
        }
      }
    }
  }
  const covers=['grandstand','canopy'].flatMap(byKind).filter(f=>!skip.has(f));
  const footprint=index(covers);
  for(const f of byKind('building').sort(order)) {
    for(const g of footprint.near(f)) {
      if(skip.has(g))continue;
      const shared=overlap(f,g);
      if(!shared) continue;
      const size=area(f.points), other=area(g.points);
      if(shared>0.6*size && shared>0.6*other && !g.height && f.height) {
        g.height=f.height;
        g.heightSource=f.source;
      }
      // A more specific record can be one section of a single polygon in
      // the generalised vector tiles. Don't double-render these façades.
      if(shared>0.33*size || (f.source==='OpenMapTiles' && shared>0.51*other)) {
        skip.add(f);
        break;
      }
    }
    if (!skip.has(f))footprint.insert(f);
  }
  return features.filter(f=>!skip.has(f));
}
