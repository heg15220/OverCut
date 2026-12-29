/** Print and validate local transparent showroom thumbnails with actual Three.js.
 * No frontend or backend needed. Serves only the selected GLBs on 127.0.0.1.
 * RF-3D-01/02/04/05/06 and RNF-02/03/04. Examples in README.md.
 */
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import sharp from 'sharp';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../../..');
const front=path.join(root,'overcut/frontend');
const web=path.join(front,'public/manager-assets');
const work=path.resolve(here,'../.cache/identity');
const backup=path.join(root,'outputs/OverCut-Libreas-20261229/backup/overcut/frontend/public/manager-assets');
const stage=path.join(work,'stage');
const cache=path.join(work,'gallery');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const args=process.argv.slice(2);
const option=(flag,d)=>args.find(x=>x.startsWith('--'+flag+'='))?.split('=')[1]||d;
const kind=option('from','stage');
const base={stage,stock:backup,installed:web}[kind];
const group=args.shift();
if(!base||!['formula','external','all'].includes(group))throw Error('node gallery.mjs formula|external|all [IDs or years] [--from=stock|stage|installed]');
const views=option('views','thumb,side,left,front,top,back').split(',').filter(Boolean);
const ids=args.filter(x=>!x.startsWith('--'));
const files=new Map();
const tasks=[];
const write=(target,content)=>{
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target+'.tmp',content);
  fs.renameSync(target+'.tmp',target);
};
const galleryRevision=hash(Buffer.concat(['gallery.mjs','view.mjs'].map(k=>fs.readFileSync(path.join(here,k)))));
const out=path.join(cache,kind);
const complete=path.join(out,'reports');
function add(id,formula,variants,thumb){
  if(ids.length&&!ids.includes(id)&&!ids.includes(id.slice(0,4)))return;
  const best=variants.hero?'hero':'lod0';
  if(!/^[0-9]{4}-[a-z0-9-]+$/.test(id))throw Error('Unexpected car ID '+id);
  for(const [level,file] of Object.entries(variants)){
    if(level!==best&&!args.includes('--all-levels'))continue;
    if(!/^cars\/(?:formula\/)?[0-9]{4}\/[0-9a-z-]+\.(hero|lod[012])\.glb$/.test(file))throw Error('Invalid asset '+file);
    const absolute=path.join(base,file);
    const receipt=path.join(work,'receipts',file+'.json');
    if(!fs.existsSync(absolute)||kind==='stage'&&!fs.existsSync(receipt)){
      if(args.includes('--ready'))continue;
      throw Error('Model not ready '+file);
    }
    const expected=kind==='stage'?read(receipt).sha256:hash(fs.readFileSync(absolute));
    const key=id+'.'+level+'.glb';
    const report=path.join(complete,key+'.json');
    const names=level===best?views:[];
    const dest=Object.fromEntries(names.map(v=>[v, v==='thumb'&&kind==='stage'?
      path.join(stage,thumb):path.join(out,id,v+(v==='thumb'?'.png':'.webp'))]));
    const prev=fs.existsSync(report)&&!args.includes('--force')?read(report):null;
    const valid=prev&&prev.revision===galleryRevision&&prev.sha256===expected;
    const pending=names.filter(k=>!valid||!prev.images[k]||!fs.existsSync(dest[k])||hash(fs.readFileSync(dest[k]))!==prev.images[k]);
    if(valid&&!pending.length)continue;
    const spec={id,formula,level,views:pending,expected,installed:kind==='installed'};
    files.set('/cars/'+key,absolute);
    tasks.push({spec,report,dest,images:valid?prev.images:{}});
  }
}
if(group!=='external'){
  const formula=read(path.join(front,'src/modules/overcutManager/data/formula-assets.json'));
  for(const id of Object.keys(formula.cars)){
    const rel='formula/'+id.slice(0,4)+'/'+id;
    add(id,true,Object.fromEntries(['hero','lod0','lod1','lod2'].map(k=>[k,'cars/'+rel+'.'+k+'.glb'])),'thumbs/'+rel+'.png');
  }
}
if(group!=='formula'){
  for(const [id,row] of Object.entries(read(path.join(work,'external/index.json')).models))add(id,false,row.variants,'thumbs/'+id+'.png');
}
console.log(tasks.length,'loads',kind,group);
if(!tasks.length)process.exit(0);
const require=createRequire(front+'/package.json');
const webpack=require('webpack');
const bundle='gallery-'+group+'-'+kind+'.js';
const bundler=webpack({
  context:front,mode:'development',devtool:false,entry:path.join(here,'view.mjs'),
  output:{path:cache,filename:bundle},
  resolve:{alias:{manager:path.join(front,'src/modules/overcutManager')},extensions:['.js','.mjs','.json'],
           modules:[path.join(front,'node_modules'),'node_modules']},
  module:{rules:[{test:/\.m?js$/,resolve:{fullySpecified:false}}]},
  plugins:[new webpack.DefinePlugin({'process.env.PUBLIC_URL':JSON.stringify(''),'process.env.REACT_APP_PUBLIC_BUILD':JSON.stringify('false')})]
});
await new Promise((ok,fail)=>bundler.run((e,result)=>bundler.close(()=>{
  if(e||result.hasErrors())fail(e||Error(result.toString('errors-only').slice(0,2000)));else ok();
})));
files.set('/gallery.js',path.join(cache,bundle));
for(const f of ['basis_transcoder.js','basis_transcoder.wasm'])files.set('/manager-assets/basis/'+f,path.join(web,'basis',f));
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url==='/favicon.ico'){res.writeHead(204).end();return}
  if(url==='/'){
    res.setHeader('content-type','text/html');
    res.end('<!doctype html><meta charset="utf-8"><canvas></canvas><script src="/gallery.js"></script>');return;
  }
  const file=files.get(url);
  if(!file){res.writeHead(404).end();return}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('content-type',url.endsWith('wasm')?'application/wasm':url.endsWith('.js')?'application/javascript':'model/gltf-binary');
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser,page;
try{
  const executablePath=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader']});
  const failures=[];
  let errors=[];
  for(const [n,{spec,report,dest,images}] of tasks.entries()){
    if(!page||n%68===0){
      await page?.close().catch(()=>{});
      page=await browser.newPage({viewport:{width:1280,height:720}});
      page.on('pageerror',err=>errors.push(err.message));
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,550))});
      await page.goto('http://127.0.0.1:'+server.address().port+'/');
      await page.waitForFunction(()=>window.visualCheck!==undefined,undefined,{timeout:20000});
      if(!n)console.log(await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)}));
    }
    try{
      const {stat,photos}=await page.evaluate(spec=>window.visualCheck(spec),spec);
      if(errors.length)throw Error(errors.join(' | '));
      for(const [name,encoded] of Object.entries(photos)){
        let image=Buffer.from(encoded,'base64');
        if(name==='thumb'){
          const width=spec.formula?720:640;
          image=await sharp(image).resize(width,width*9/16).png({compressionLevel:8}).toBuffer();
          const {data,info}=await sharp(image).extractChannel(3).raw().toBuffer({resolveWithObject:true});
          let l=width,r=0,t=info.height,b=0,count=0;
          for(let i=0;i<data.length;i++)if(data[i]>64){
            const x=i%width,y=Math.floor(i/width);
            l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);count++;
          }
          if(count<width*info.height*.055||l<3||r>=width-3||t<3||b>=info.height-3)
            throw Error('Clipped or empty preview '+[l,r,t,b,count]);
          stat.bounds={l,r,t,b,count};
        }
        write(dest[name],image);
        images[name]=hash(image);
      }
      write(report,JSON.stringify({...stat,revision:galleryRevision,images},null,1));
      console.log(n+1,spec.id,spec.level,stat.triangles,stat.wheels,stat.compound);
    }catch(e){
      console.error('ERROR',spec.id,spec.level,e.message.slice(0,540));
      failures.push(spec.id+'.'+spec.level);
      errors=[];
      await page.close().catch(()=>{});page=null;
      if(failures.length>=5)break;
    }
  }
  if(failures.length)throw Error('Review '+failures.join(', '));
}finally{
  await browser?.close();
  server.close();
}
