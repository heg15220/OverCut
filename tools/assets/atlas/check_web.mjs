// RF-3D-01/02/03/04, RNF-02/03/04/09, SRS §7.2. Run after installing the assets.
// node tools/assets/atlas/check_web.mjs [3 6 70 ...] [--software]
// node tools/assets/atlas/check_web.mjs --race [3 87 105] [--tv] [--wet] [--start=19:30] [--sky=0..2]
// node tools/assets/atlas/check_web.mjs --weekend [3 87 105]
// node tools/assets/atlas/check_web.mjs --weekend --historical yeongam-1 marina-bay-1
// node tools/assets/atlas/check_web.mjs --grid [3 87 105]
// node tools/assets/atlas/check_web.mjs --apex [1 31 87] (also save kerb review frames)
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { createReadStream, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { join, extname } from "node:path";
import { pipeline } from "node:stream/promises";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL(".", import.meta.url));
const frontend = fileURLToPath(new URL("../../../overcut/frontend/", import.meta.url));
const manager = join(frontend,"src/modules/overcutManager");
const assets = join(frontend,"public/manager-assets");
const require = createRequire(join(frontend, "package.json"));
const webpack = require("webpack");
const grid = process.argv.includes("--grid");
const weekend = process.argv.includes("--weekend");
const season = weekend && process.argv.includes("--2013") ? 2013 : 2014;
const seed = weekend ? process.argv.find(s=>s.startsWith("--seed="))?.slice(7) : undefined;
if (seed !== undefined) assert.match(seed,/^[a-zA-Z0-9_-]{1,48}$/);
const wet = process.argv.includes("--wet");
const option = name => process.argv.find(s=>s.startsWith(`--${name}=`))?.split("=")[1];
const start = option("start") ?? "14:00";
assert.match(start,/^\d{2}:\d{2}$/);
const sky = option("sky") === undefined ? undefined : Number(option("sky"));
assert.ok(sky === undefined || [0,1,2].includes(sky),"Dry sky states only");
const race = weekend || process.argv.includes("--race");
const output = join(root,"../.cache/atlas-stage/qa",grid?"grid":weekend?"weekend":race?"race":"browser");
const manifest = JSON.parse(readFileSync(join(manager,"data/atlasModels.json")));
const historical = (weekend || grid) && process.argv.includes("--historical");
const catalogue=JSON.parse(readFileSync(join(manager,"data/manager-assets.json")));
const legacy = new Map(catalogue.circuits.filter(c=>c.splineId && c.spline && c.file).map(c=>[c.splineId,c]));
const selection = process.argv.slice(2).filter(s=>!s.startsWith("--")).map(historical ? String : Number);
const ids = selection.length ? [...new Set(selection)] : historical && grid ? [...legacy.keys()] : race ? [3,87,105] : Object.keys(manifest.models).map(Number).filter(id=>!grid||id!==55);
if(race || grid) assert.ok(!ids.includes(55),"Open hill climb is available in the viewer only");
assert.ok(ids.length && ids.every(id=>historical ? legacy.has(id) : manifest.models[id]), "Invalid course selection");
const compiler = webpack({
  mode:race?"production":"development", devtool:false, entry:join(root,grid?"gridProbe.js":weekend?"weekendProbe.js":race?"raceProbe.js":"webScene.js"),
  optimization:{minimize:false},
  output:{path:output, filename:"scene.js", publicPath:"/"},
  resolve:{alias:{manager}, modules:[join(frontend,"node_modules"),"node_modules"]},
  plugins:[new webpack.DefinePlugin({"process.env":{
    NODE_ENV:JSON.stringify(race?"production":"development"), PUBLIC_URL:'""', REACT_APP_PUBLIC_BUILD:'"false"',
  }})],
  module:{rules:[{test:/\.js$/,exclude:/node_modules/,type:"javascript/auto",
    loader:require.resolve("babel-loader"),options:{presets:[[require.resolve("@babel/preset-react"),{runtime:"automatic"}]]}},
    {test:/\.css$/,use:[require.resolve("style-loader"),require.resolve("css-loader")]},
    {test:/\.(png|jpe?g|woff2?|svg)$/i,type:"asset/inline"}]},
});
await new Promise((resolve,reject) => compiler.run((err, stats) => {
  compiler.close(() => {
    if (err || stats.hasErrors()) reject(err || Error(stats.toString({all:false,errors:true})));
    else resolve();
  });
}));

// Serve an explicit allowlist to one isolated browser profile on loopback.
const files = new Map();
for (const name of readdirSync(output)) {
  if (name.endsWith(".js")) files.set("/"+name,join(output,name));
}
for (const f of ["basis_transcoder.js","basis_transcoder.wasm"]) files.set("/manager-assets/basis/"+f,join(assets,"basis",f));
if(race) {
  for (const folder of ["driver","crew","safety-car",...(weekend?["helmets"]:[])]) {
    for (const name of readdirSync(join(assets,folder))) {
      if (/^[\w.-]+\.glb$/.test(name)) {
        files.set("/manager-assets/"+folder+"/"+name,join(assets,folder,name));
      }
    }
  }
  if (weekend) {
    for(const name of readdirSync(join(assets,"sounds/engines"))) {
      if (/^[\w.-]+\.wav$/.test(name)) files.set("/manager-assets/sounds/engines/"+name,join(assets,"sounds/engines",name));
    }
  }
  const year=catalogue.cars.filter(c=>c.season===season && c.status==="ok");
  assert.equal(year.length,11);
  for(const team of year) {
    for(const entry of [...team.lods,team.hero].filter(Boolean)) {
      assert.match(entry.file,/^cars\/201[34]\/[\w.-]+\.glb$/);
      assert.equal(statSync(join(assets,entry.file)).size,entry.bytes);
      files.set("/manager-assets/"+entry.file,join(assets,entry.file));
    }
  }
}
const urls=ids.map(id => {
  const {path,bytes}=historical ? { ...legacy.get(id), path:legacy.get(id).file } : manifest.models[id];
  if (historical) {
    const {spline}=legacy.get(id);
    assert.match(spline,/^splines\/[a-z0-9-]+\.json$/);
    files.set("/manager-assets/"+spline,join(assets,spline));
    assert.match(path,/^circuits\/[a-z0-9-]+\.glb$/);
  } else assert.match(path,/^circuits\/atlas\/\d{3}-[a-z0-9-]+\.glb$/);
  const local=join(assets,path);
  assert.equal(statSync(local).size,bytes);
  files.set("/manager-assets/"+path,local);
  return "/manager-assets/"+path;
});
const counts=new Map();
const mime={".json":"application/json",".glb":"model/gltf-binary",".wasm":"application/wasm",".js":"application/javascript",".wav":"audio/wav"};
const server=createServer((req,res)=>{
  const path=req.url.split("?")[0];
  if (path==="/") {
    res.writeHead(200,{"content-type":"text/html","cache-control":"no-store"});
    res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><canvas></canvas><script src="/scene.js"></script>');
    return;
  }
  if (!files.has(path)) {
    if (!counts.has(path)) console.error("Missing file",path);
    counts.set(path,(counts.get(path)||0)+1);
    res.writeHead(404);
    res.end();
    return;
  }
  const file=files.get(path);
  counts.set(path,(counts.get(path)||0)+1);
  res.writeHead(200,{"content-type":mime[extname(file)],"content-length":statSync(file).size,"cache-control":"no-store"});
  pipeline(createReadStream(file),res).catch(()=>res.destroy());
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
let browser;
try {
  const software=process.argv.includes("--software");
  browser=await chromium.launch({channel:process.env.ATLAS_BROWSER || "chrome",headless:true,
    args:software?["--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--enable-gpu"]});
  const page=await browser.newPage({viewport:race?{width:1920,height:1080}:{width:720,height:405}});
  const failures=[];
  page.on("pageerror",error=>{
    failures.push(error.message);
    console.error((error.stack || error.message).slice(0,800));
  });
  page.on("console",m=>{
    if(m.type()==="error") { failures.push(m.text().slice(0,480)); console.error(m.text().slice(0,420)); }
    if(m.type()==="warning" && /WebGL:|CONTEXT_LOST|GL_INVALID|GL_OUT_OF_MEMORY/.test(m.text())) console.warn(m.text().slice(0,250));
  });
  await page.goto("http://127.0.0.1:"+server.address().port);
  assert.deepEqual(failures,[]);
  if (grid) {
    const results=[];
    for (const id of ids) {
      const row=await page.evaluate(i=>window.inspectGrid(i),id);
      assert.deepEqual(failures,[]);
      results.push(row);
      if (results.length%10===0 || results.length===1) console.log(results.length,"/",ids.length,id);
      if (row.blockers.length || !row.edge.every(x=>x<1)) console.log("Review",row);
      writeFileSync(join(output,selection.length?"sample.json":historical?"historical.json":"checked.json"),JSON.stringify({hash:historical ? catalogue.hash : manifest.hash,results})+"\n");
    }
    await page.evaluate(()=>window.releaseScene());
    assert.ok(urls.every(path=>counts.get(path)===1),"Unexpected circuit requests");
    assert.ok(results.every(row=>row.clear && !row.blockers.length && row.edge.every(x=>x<1)),"Starting view obstructed");
    console.log("OK",results.length,"courses, two cars, five lights, four aspect ratios");
  } else if (race) {
    const mode=weekend?"weekend":process.argv.includes("--tv")?"tv":"chase";
    for (const [k,id] of ids.entries()) {
      if(k) await page.reload();
      const stats=await page.evaluate(([i,m,water,y,s,at,state])=>m==="weekend"?window.runWeekend(i,y,s):window.runRace(i,m,0,water,at,state),[id,mode,wet,season,seed,start,sky]);
      assert.deepEqual(failures,[]);
      if (weekend) {
        assert.equal(stats.engine,"worker");
        assert.equal(stats.course,id);
      } else {
        assert.equal(stats.width,1920);
        assert.equal(stats.height,1080);
      }
      assert.equal(stats.cars,weekend ? stats.teams * 2 : 22);
      assert.equal(counts.get(urls[k]),1);
      const carTypes=new Set([...counts.keys()].map(s=>s.match(/cars\/201[34]\/(.+?)\./)?.[1]).filter(Boolean));
      assert.equal(carTypes.size,weekend ? stats.teams : 11,"Incomplete field for "+season);
      console.log(stats);
      const file=join(output,id+"-"+mode+(season===2013?"-2013":"")+(wet?"-wet":"")+(start==="14:00"?"":"-"+start.replace(":",""))+(sky===undefined?"":"-sky"+sky)+(seed?"-"+seed:""));
      writeFileSync(file+".json",JSON.stringify({hash:historical ? catalogue.hash : manifest.hash,stats},null,2)+"\n");
      await page.screenshot({path:file+".jpg",quality:90});
      if (weekend && process.argv.includes("--launch")) {
        for (const second of [3, 6, 10, 15]) {
          await page.waitForTimeout((second === 15 ? 5 : second === 10 ? 4 : 3)*1000);
          await page.screenshot({path:file+"-"+second+".jpg",quality:90});
        }
      }
      await page.evaluate(()=>window.releaseScene());
    }
  } else {
    const apex = process.argv.includes("--apex");
    const inspect=id=>page.evaluate(([id,review])=>window.inspectCourse(id,review),[id,apex]);
    const results=[];
    const device = await page.evaluate(()=>window.sceneState());
    console.log("Renderer",device.gpu);
    for(const id of ids) {
      try {
        const row=await inspect(id);
        if(row.apex){
          writeFileSync(join(output,id+"-apex.jpg"),Buffer.from(row.apex.split(",")[1],"base64"));
          delete row.apex;
        }
        assert.deepEqual(failures,[]);
        row.released = await page.evaluate(()=>window.sceneState());
        delete row.released.gpu;
        results.push(row);
        if(results.length===1) {
          await inspect(id);
          assert.equal(counts.get(urls[0]),1,"RNF-04 repeated GLB download");
        }
        if(results.length%10===0 || results.length===1) console.log(results.length,"/",ids.length,id,row.stats[0].calls,"draw calls",row.released);
      } catch(error) {
        console.error("Track",id,failures.slice(0,2));
        throw error;
      }
    }
    await page.evaluate(()=>window.releaseScene());
    assert.deepEqual(failures,[]);
    assert.ok(urls.every(path=>counts.get(path)===1),"Unexpected network requests");
    const name=selection.length?"sample.json":"checked.json";
    writeFileSync(join(output,name),JSON.stringify({hash:manifest.hash,software,device,results},null,2)+"\n");
    console.log("OK",results.length,"courses",results.length*2,"views and one cache read");
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
