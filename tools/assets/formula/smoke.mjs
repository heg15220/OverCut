/** Launch an isolated, local-only test of the actual OverCut loader and Three.js rig.
 * Usage: node smoke.mjs check 2026-williams-fw48 [...] [--levels hero,lod2] [--views hero,eye]
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import { chromium } from 'playwright-core';

const here=path.dirname(fileURLToPath(import.meta.url));
const front=path.resolve(here,'../../../overcut/frontend');
const cache=path.resolve(here,'../.cache/formula');
const stage=process.argv[2];
if(!['dev','check','build'].includes(stage))throw Error('Stage');
const require=createRequire(front+'/package.json');
const webpack=require('webpack');
const folder=path.join(cache,'smoke');
const output=path.join(folder,'bundle.js');
const option=(flag,otherwise)=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1].split(','):otherwise;
const levels=option('--levels',['hero','lod0','lod1','lod2']);
const views=option('--views',['hero','eye','back']);
const installed=process.argv.includes('--installed');
const withDriver=process.argv.includes('--driver');
// The car catalogue includes 2015 and 2017, which have no playable
// season pack. Use the actual race number and entrant from F1DB there.
const carOnly=JSON.parse(fs.readFileSync(path.join(here,'research/modern/qa-pilots.json'),'utf8'));
const localData=file=>JSON.parse(fs.readFileSync(path.join(front,'src/modules/overcutManager/data',file),'utf8').replace(/^\uFEFF/,''));
function testDriver(spec){
  const historic=spec.year>=1998&&spec.year<=2009;
  const classic=spec.id==='1993-mclaren-mp4-8';
  if(!withDriver||(!classic&&!historic&&spec.year<2015))return null;
  const entries=spec.year===2015||spec.year===2017
    ?[carOnly[spec.id]].filter(Boolean):localData('seasons/'+spec.year+'.json').entries;
  const entry=entries.find(
    e=>e.teamId===spec.teamRef && String(e.carNumber)===String(spec.number));
  if(!entry)throw Error('Missing season entry '+spec.id);
  const group=classic?'classic':historic?'v10':'modern';
  const guide=JSON.parse(fs.readFileSync(path.join(here,'research',group,spec.year+'.json'),'utf8'));
  const [color,color2]=guide[spec.id].colors;
  return {driverId:entry.driverId,year:spec.year,team:{id:spec.teamRef,color,color2}};
}
const catalog=JSON.parse(fs.readFileSync(path.join(here,'catalog.json'),'utf8'));
const idsOnDisk=new Set(catalog.filter(x=>x.entered&&!x.existing).map(x=>x.id));
const ids=process.argv.includes('--all')?catalog.filter(row=>!row.existing).map(row=>row.id):process.argv.slice(3)
  .filter(id=>/^\d{4}(-[a-z0-9-]+)?$/.test(id))
  .flatMap(id=>id.length===4?catalog.filter(x=>x.year===+id&&!x.existing).map(x=>x.id):[id]);
if(!ids.length)throw Error('At least one car required');
const files=new Map([['/bundle.js',output]]);
if(withDriver){
  const helmets=localData('manager-helmets.json');
  const wear=localData('manager-racewear.json');
  for(const entry of [...helmets.helmets,...helmets.bodies,...Object.values(wear.bodies).map(lods=>({lods}))]){
    for(const {file} of entry.lods){
      if(!/^(?:helmets|driver)\/[a-zA-Z0-9._-]+\.glb$/.test(file))throw Error('Unexpected equipment path '+file);
      files.set('/manager-assets/'+file,path.join(front,'public/manager-assets',file));
    }
  }
}
for(const base of ['basis_transcoder.js','basis_transcoder.wasm']){
  files.set('/manager-assets/basis/'+base,path.join(front,'public/manager-assets/basis',base));
}
for(const id of ids)for(const level of levels){
  if(!/^(?:hero|lod[012])$/.test(level))throw Error('Level');
  const name=id+'.'+level+'.glb';
  const file=installed&&idsOnDisk.has(id)?
    path.join(front,'public/manager-assets/cars/formula',id.slice(0,4),name):path.join(cache,stage,id,'web',name);
  if(!fs.existsSync(file))throw Error('Finish packing '+name+' before testing it');
  files.set('/cars/'+name,file);
}
const bundler=webpack({
  context:front,mode:'development',devtool:false,entry:path.join(here,'smoke-entry.mjs'),
  output:{path:folder,filename:'bundle.js'},
  resolve:{alias:{manager:path.join(front,'src/modules/overcutManager')},extensions:['.js','.mjs','.json'],
           modules:[path.join(front,'node_modules'),'node_modules']},
  module:{rules:[{test:/\.m?js$/,resolve:{fullySpecified:false}}]},
  plugins:[new webpack.DefinePlugin({'process.env.PUBLIC_URL':JSON.stringify(''),'process.env.REACT_APP_PUBLIC_BUILD':JSON.stringify('false')})],
});
await new Promise((ok,fail)=>bundler.run((e,result)=>bundler.close(()=>{
  if(e||result.hasErrors())fail(e||Error(result.toString('errors-only').slice(0,2000)));else ok();
})));
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/favicon.ico'){res.writeHead(204).end();return}
  if(url==='/'){
    res.setHeader('content-type','text/html');
    res.end('<!doctype html><meta charset="utf-8"><canvas></canvas><script src="/bundle.js"></script>');return;
  }
  const file=files.get(url);
  if(!file||!fs.existsSync(file)){res.writeHead(404).end();return}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('content-type',url.endsWith('wasm')?'application/wasm':url.endsWith('.js')?'application/javascript':'model/gltf-binary');
  fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  const executablePath=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1240,height:670}});
  const failures=[];
  page.on('pageerror',err=>{console.error(err.message);failures.push(err.message)});
  page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text().slice(0,550));failures.push(msg.text())}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>window.inspectVehicle!==undefined,undefined,{timeout:10000});
  for (const [i,id] of ids.entries()) {
    if(i>0&&i%12===0){
      await page.reload();
      await page.waitForFunction(()=>window.inspectVehicle!==undefined,undefined,{timeout:15000});
    }
    const dir=path.join(cache,stage,id);
    const spec=JSON.parse(fs.readFileSync(path.join(dir,'geometry.json')));
    const delivery=JSON.parse(fs.readFileSync(path.join(dir,'delivery.json')));
    if(spec.id!==id)throw Error('Mismatched geometry');
    const records=[];
    const driver=testDriver(spec);
    const activeViews=driver?views:views.filter(v=>
      !['profile','bow','podium','visor','cockpitHigh','headon','grips'].includes(v));
    if(!activeViews.length)activeViews.push('hero');
    for(const level of levels){
      const params={spec,level,driver,views:level===levels[0]?activeViews:['hero'],installed:installed&&idsOnDisk.has(id)};
      const {shots,stat}=await page.evaluate(opts=>window.inspectVehicle(opts),params);
      if(!stat.sha256.startsWith(delivery[level].sha256)||stat.bytes!==delivery[level].bytes)
        throw Error('WebGL loaded different bytes for '+id+' '+level);
      for(const [name,data] of Object.entries(shots)){
        fs.writeFileSync(path.join(dir,'webgl-'+level+'-'+name+'.png'),Buffer.from(data,'base64'));
      }
      console.log(JSON.stringify(stat));
      records.push(stat);
    }
    if(failures.length)throw Error(failures.join('; '));
    fs.writeFileSync(path.join(dir,installed?'webgl-installed.json':'webgl-check.json'),JSON.stringify({
      files:delivery,records,views:activeViews
    },null,2));
  }
  if(failures.length)throw Error(failures.join('; '));
}finally{
  await browser?.close();
  server.close();
}
