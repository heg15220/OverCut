// SRS §7.2 RF-3D-01/02/03 RNF-02/03/04/05. Offline, resumable authoring.
// node compile.mjs [--jobs=2] [--force] [--to=foundation|blend|web|check] [ID ...]
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync,
  writeFileSync, renameSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname, basename } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const cache = join(here, "..", ".cache");
const stage = join(cache, "atlas-stage");
const manager = fileURLToPath(new URL("../../../overcut/frontend/src/modules/overcutManager/",import.meta.url));
const atlas = join(manager, "three/atlas");
const blender = process.env.BLENDER || (process.platform === "win32" ?
  "C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe" : "blender");
const python = process.env.ATLAS_PYTHON || (process.platform === "win32" ?
  join(dirname(blender),"5.2/python/bin/python.exe") : "python3");
const args=process.argv.slice(2);
const option=(key,fallback)=>args.find(s=>s.startsWith("--"+key+"="))?.split("=")[1]??fallback;
const jobs=Number(option("jobs","2"));
const batch=Number(option("batch","4"));
const force=args.includes("--force");
const phases=["survey","foundation","blend","web","check"];
const goal=phases.indexOf(option("to","check"));
if(!Number.isInteger(jobs)||jobs<1||jobs>5||!Number.isInteger(batch)||batch<1||goal<0)
  throw Error("Invalid job limit or phase");
const read=file=>JSON.parse(readFileSync(file));
const ids=args.filter(s=>/^[0-9]+$/.test(s)).map(Number);
const all=read(join(stage,"data/atlasCatalog.json")).filter(r=>r.available);
if(ids.some(id=>!all.some(r=>r.id===id))) throw Error("Not a geolocated circuit");
const sites=all.filter(r=>!ids.length||ids.includes(r.id));
const scene=id=>join(stage,"scene",String(id));
const proof=id=>join(scene(id),"proof.json");
const logDir=join(stage,"logs");
mkdirSync(logDir,{recursive:true});
const logs=join(logDir,String(Date.now()));
mkdirSync(logs,{recursive:true});
const digest=(...parts)=>{
  const hash=createHash("sha256");
  for(const p of parts) {
    const b=Buffer.isBuffer(p)?p:Buffer.from(String(p));
    hash.update(String(b.length)+"/").update(b);
  }
  return hash.digest("hex");
};
const files=names=>digest(...names.map(file=>readFileSync(file)));
const at=names=>names.map(name=>join(here,name));
const pits=read(join(here,"pit/ways.json"));
const infield=read(join(here,"pit/infield.json"));
const pitDimensions=read(join(manager,"data/balance/atlas-pits.json"));
const code={
  survey:files(at(["survey.py","atlasgeo.py","measured.py","groundwork.py","pointheight.py","distance.py","context/district.py","orthos/canopy.py","paddock.py","trackside/palms.json","pit/service.py"]))+JSON.stringify(read(join(here,"../assets.config.json")).atlasService),
  base:files([join(atlas,"../../data/balance/atlas-kerbs.json"),...at(["glb.mjs","components.mjs","botany.mjs","sprayBake.mjs"]),
    ...["road.js","roadMaterials.js","roadTerrain.js","surroundingsFlora.js","surroundingsLayout.js"].map(s=>join(atlas,s)),
    join(manager, "data/balance/atlas-grid.json"), join(manager, "data/balance/atlas-verges.json")]),
  blend:files([...at(["aprons.py","architecture.py","blender_mesh.py","earthwork.py","finishes.py",
    "pit/deck.py","pit/registry.py","pit/pack.py","water/surface.py","water/levels.py",
    "reconstruct.py","roadside.py","stands.py","cameras.py","roofsurvey.py","frontage.py","stand_support.py",
    "pit/front.py","measured.py","groundwork.py"]),
    ...readdirSync(join(here,"landmarks")).filter(s=>s.endsWith(".py")).sort().map(s=>join(here,"landmarks",s)),
    ...["__init__.py","circuit.py","corridor.py","facades.py","ground.py","kit.py","street.py","tunnel.py","venues.json"].map(s=>join(here,"trackside",s))]),
  check:files(at(["check_master.py"])),
};
const kerbSheets=read(join(here,"trackside/kerb_sheets.json"));
const landmarks=read(join(here,"landmarks/catalog.json"));
const wallReview=read(join(here,"trackside/wall_review.json")).venues;
const laserWalls=read(join(here,"trackside/laser_walls.json"));

function fingerprints(site){
  let kerb="";
  const id=site.id, dir=scene(id), file=ext=>join(cache,"atlas-lidar",id+ext);
  const local=["frames.json","grid.bin","detail.f32","verge.f32","verge.u32"].map(p=>join(dir,p));
  const sources=["ortho/"+id+".jpg","ortho/"+id+".json","context/"+id+".json","stage/data/atlas/"+id+".json"]
    .map(p=>join(cache,"atlas-"+p));
  if(site.kind==="road"){
    sources.push(...at(["trackside/permanent.json","trackside/edges.py"]));
    kerb=JSON.stringify(kerbSheets[id]||null);
    const edges=join(cache,"atlas-edges",String(id));
    if(existsSync(join(edges,"index.json"))) {
      sources.push(join(edges,"index.json"),...read(join(edges,"index.json")).entries.map(t=>join(edges,t.file)));
    }
  }
  for (const ext of ["json","jpg","f32"]) sources.push(join(cache,"atlas-distance",id+"."+ext));
  sources.push(join(cache,"atlas-hydro",id+".json"),join(cache,"atlas-skyline",id+".json"));
  for (const ext of ["json","u8"]) {
    const path = join(cache,"atlas-canopy",id+"."+ext);
    if(existsSync(path)) sources.push(path);
  }
  // Measured street courses: the sheet, its line and the venue's facilities.
  for (const f of ["fieldwork/line/"+id+".json","fieldwork/"+id+"/sheet.json","fieldwork/"+id+"/ref.json"]) if (existsSync(join(here,f))) sources.push(join(here,f));
  if(id===41) sources.push(...at(["elevation/altimetry/winton.mjs","elevation/altimetry/controls.json"]));
  if(id===3) sources.push(join(here,"venues/lemans.py"));
  if(id===47) sources.push(join(here,"venues/chicago.py"));
  if(id===9) sources.push(join(here,"venues/mexico.py"));
  if([70,94,105].includes(id)) sources.push(join(here,"venues/sightlines.py"));
  if(id===94) sources.push(join(here,"venues/nuerburgring.py"));
  if(id===31) sources.push(join(here,"venues/jerez.py"));
  if([10,14,17,30,92,140].includes(id)) sources.push(join(here,"venues/open_pits.py"));
  if([20,26,36,73,124].includes(id)) sources.push(join(here,"venues/east_pits.py"));
  if([39,79,80,88,91].includes(id)) sources.push(join(here,"pit/photo_extra.py"));
  if(infield[id]) sources.push(...at(["pit/infield.py","pit/infield.json"]));
  if(id===87) sources.push(join(here,"venues/spa.py"));
  if([26,139,140].includes(id)) sources.push(join(here,"venues/spectator_sites.py"));
  if([54,55,64,107,141].includes(id)) sources.push(join(here,"venues/spectator_sites2.py"));
  if(id===6) sources.push(join(here,"venues/adelaide.py"),join(cache,"atlas-city/6.json"));
  if(id===40) sources.push(join(here,"venues/sandown.py"),join(cache,"atlas-city/40.json"));
  if(id===116) sources.push(join(here,"periods/oran.py"));
  if(id===43||id===74) sources.push(join(here,"periods/events.py"));
  if(id===24) sources.push(join(cache,"atlas-elevation/local/24.objects"));
  const laser=[".json",".f32",".u8",".ground"].map(file).filter(existsSync);
  const survey=digest(code.survey,kerb,JSON.stringify(site),JSON.stringify(pits[id]||null),
    files(at(["pit/registry.py","pit/photo.py"])),files([...local,...sources,...laser]));
  const foundation=digest(survey,code.base);
  const extras=files(at(id===43||id===74?["pavilions.py"]:id===106||id===116||site.crossing?["bridges.py"]:
    id===6||id===8?["venues/sa.py"]:[]));
  const detail=files(at(id===31?["venues/jerez_stands.py"]:
    id===37?["venues/rudskogen.py"]:[70,94].includes(id)?["venues/nuerburgring.py"]:
    id===98?["venues/montreal.py"]:[5,47,75].includes(id)?["venues/urban.py"]:[]));
  const gp = [];
  if (goal>=2 && (id>=153 && id<=157 || id===160)) {
    gp.push(files(at(["venues/gp_stands.py","venues/east_pits.py"])));
    if (id===155) gp.push(files(at(["venues/flyer.py"])));
  }
  const city=join(here,"venues/city"), own="c"+String(id).padStart(3,"0");
  if ([5,47,82,151,163].includes(id)) gp.push(files([join(city,"waterfront.py")]));
  if (existsSync(city)) for (const f of readdirSync(city).filter(f=>(f.startsWith(own) || f==="__init__.py")).sort()) gp.push(files([join(city,f)]));
  const walls=laserWalls[id]||wallReview[id]?files(at(["trackside/evidence.py"]))+JSON.stringify([laserWalls[id],wallReview[id]]):"";
  const blend=digest(foundation,code.blend,walls,extras,detail,...gp,JSON.stringify(pits[id]||null),JSON.stringify(landmarks[id]||[]),
    JSON.stringify([pitDimensions.survey,pitDimensions.apron]));
  const web=digest(blend,code.base);
  return [survey,foundation,blend,web,digest(web,code.check)];
}
function product(id,phase){
  const path=scene(id);
  switch(phase){
    case 0:return join(path,"survey.json");
    case 1:return join(path,"foundation.glb");
    case 2:return join(stage,"blend",String(id).padStart(3,"0")+".blend");
    case 3:{
      const result=read(join(path,"web.json"));
      const glb=join(stage,"web",basename(result.path));
      if(statSync(glb).size!==result.bytes) throw Error("Missing or short GLB for " + id);
      return glb;
    }
    default:return join(path,"checked.json");
  }
}
function checkpoint(row){
  const temporary=proof(row.id)+".tmp";
  writeFileSync(temporary,JSON.stringify(row.saved));
  renameSync(temporary,proof(row.id));
}
function inspect(site) {
  const id=site.id;
  const saved=existsSync(proof(id))?read(proof(id)):{};
  const stamps=fingerprints(site);
  let phase=0;
  if (!force) {
    for (;phase<=goal;phase++) {
      const current=saved[phases[phase]];
      if (current?.input!==stamps[phase]) break;
      try {
        if (current.output!==files([product(id,phase)])) break;
      } catch { break; }
    }
  }
  for (let k=phase;k<phases.length;k++) delete saved[phases[k]];
  return {id,saved,stamps,phase};
}

async function run(phase,items){
  const codes=items.map(row=>String(row.id));
  const filename=join(logs,phases[phase]+"-"+codes.join("-")+".log");
  const bin=phase===0?python:phase===1||phase===3?process.execPath:blender;
  const cli=phase===0?["survey.py"]:phase===1?["glb.mjs","--foundation"]:phase===3?["glb.mjs"]:
    ["-b","-t","3","--factory-startup","--python-exit-code","1","--python",
      phase===2?"reconstruct.py":"check_master.py","--"];
  const stream=createWriteStream(filename,{flags:"a"});
  try {
    await new Promise((resolve,reject)=>{
      const child=spawn(bin,[...cli,...codes],{cwd:here,windowsHide:true,stdio:["ignore","pipe","pipe"],
        env:{...process.env,PYTHONUTF8:"1",OPENBLAS_NUM_THREADS:"1",OMP_NUM_THREADS:"1"}});
      child.stdout.pipe(stream,{end:false});
      child.stderr.pipe(stream,{end:false});
      child.on("error",reject);
      child.on("close",n=>n===0?resolve():reject(Error("Build failed, see "+filename)));
    });
    for(const row of items) {
      const output=files([product(row.id,phase)]);
      row.saved[phases[phase]]={input:row.stamps[phase],output};
      checkpoint(row);
      row.phase++;
    }
  } finally {stream.end();}
}

const failures=[];
let complete=0,skipped=0;
async function execute(block) {
  for(let k=0;k<=goal;k++){
    const tasks=block.filter(row=>row.phase===k);
    if(!tasks.length)continue;
    try{await run(k,tasks);}
    catch(e){
      if(tasks.length===1){failures.push(tasks[0].id);tasks[0].phase=-1;console.error(e.message);}
      else{
        // A bad scene must not hide another failing scene or interrupt
        // the unaffected circuits. Isolate by retrying each separately.
        for(const row of tasks.filter(row=>row.phase===k)){
          try{await run(k,[row]);}catch(err){failures.push(row.id);row.phase=-1;console.error(err.message);}
        }
      }
    }
  }
  complete+=block.filter(row=>row.phase>goal).length;
  console.log(new Date().toISOString(),phases[goal],complete+skipped,"/"+sites.length,
    "IDs",block.map(row=>row.id).join(","),"failures",failures.length);
}

let cursor=0;
async function worker(limit=batch) {
  while(cursor<sites.length){
    const block=[];
    while(cursor<sites.length&&block.length<limit) {
      const row=inspect(sites[cursor++]);
      if(row.phase<=goal){checkpoint(row);block.push(row);}
      else skipped++;
    }
    if(block.length) await execute(block);
    if(limit===1)break;
  }
}
console.log("Atlas",sites.length,phases[goal],jobs,"workers",logs);
// Seed shared material textures before processing unrelated sites.
if(jobs>1)await worker(1);
await Promise.all(Array.from({length:jobs},async()=>{
  while(cursor<sites.length)await worker();
}));
console.log("Complete",complete,"reused",skipped,"failures",failures.join(","));
if(failures.length||complete+skipped!==sites.length) process.exitCode=1;
