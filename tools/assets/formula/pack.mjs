/** RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2. Blender source -> web edition.
 * No merge or quantization may move a pivot. Decode the actual delivery bytes to verify it.
 */
import fs from 'node:fs';
import { strict as assert } from 'node:assert';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO, Logger, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import validator from 'gltf-validator';

export const here=path.dirname(fileURLToPath(import.meta.url));
export const cache=path.resolve(here,'../.cache/formula');
const toktx = process.env.TOKTX || path.resolve(here,'../.cache/ktx/bin/toktx.exe');
const tiles=path.resolve(cache,'tiles');
export const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const cars=read(here+'/catalog.json');
const names=new Map(cars.map(obj=>[obj.id,obj]));
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
  .setLogger(new Logger(Logger.Verbosity.ERROR)); // tiled carbon/tyre UVs deliberately exceed [0,1]
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const animated=/^(?:front_wing|wheel_|carrier_|tyre_|(?:rear|front)_flap|steering_wheel)/;
const release=process.argv.includes('--preview');
const levels=[['lod0',2048,0],['lod1',1024,1],['lod2',512,2]];
if(!release)levels.push(['hero',4096,0]);
export const write=(file,bytes)=>{
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if(fs.existsSync(file)&&fs.readFileSync(file).equals(bytes)) return;
  const temp=file+'.'+process.pid+'.part';
  fs.writeFileSync(temp,bytes);
  fs.renameSync(temp,file);
};

async function ktx2(bytes,kind,max,quality){
  const linear=kind.startsWith('finish');
  const size=kind.startsWith('albedo')?max:Math.min(linear?512:max===4096?512:256,max);
  const target=path.resolve(tiles,digest(bytes)+'-'+size+'-'+(linear?'lin':'srgb')+'-u'+quality+'.ktx2');
  if(!fs.existsSync(target)){
    fs.mkdirSync(tiles,{recursive:true});
    const tmp=target+'.'+process.pid;
    await sharp(bytes).removeAlpha().resize({width:size,withoutEnlargement:true,fit:'inside',kernel:'lanczos3'})
      .png({compressionLevel:1}).toFile(tmp+'.png');
    try{
      execFileSync(toktx,['--t2','--encode','uastc','--uastc_quality',String(quality),
        '--threads',process.env.KTX_THREADS||'4','--zcmp',release?'3':'10','--genmipmap',
        '--assign_oetf',linear?'linear':'srgb',tmp+'.ktx2',tmp+'.png'],
        {windowsHide:true,stdio:['ignore','pipe','pipe']});
      const data=fs.readFileSync(tmp+'.ktx2');
      assert.ok(data.readUInt32LE(20)===size && data.readUInt32LE(40)>=9,'Invalid texture size/mip chain: '+kind);
      write(target,data);
    }finally{
      for(const suffix of ['.ktx2','.png']) if(fs.existsSync(tmp+suffix))fs.unlinkSync(tmp+suffix);
    }
  }
  return fs.readFileSync(target);
}

function collectBody(doc) {
  const root=doc.getRoot();
  const body=doc.createMesh('body');
  const groups=new Map();
  for(const node of [...root.listNodes()]){
    const mesh=node.getMesh();
    if(!mesh){assert.equal(node.listChildren().length,0);node.dispose(); continue}
    const name=node.getName();
    // Animated nodes contain the quantized shape as a child: position, scale and
    // orientation of the mechanical frame remain those authored in Blender.
    if(animated.test(name)){
      node.addChild(doc.createNode(name+'_shape').setMesh(mesh));
      node.setMesh(null);
      continue;
    }
    assert.ok(!node.listChildren().length && !node.getParentNode(),name+' must be static and top level');
    assert.deepEqual(node.getWorldMatrix(),[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    for(const primitive of mesh.listPrimitives()){
      const material=primitive.getMaterial();
      if(!groups.has(material))groups.set(material,[]);
      groups.get(material).push(primitive);
      const n=primitive.getAttribute('POSITION').getCount();
      if(!primitive.getAttribute('COLOR_0')){
        const white=doc.createAccessor().setBuffer(root.listBuffers()[0]).setType('VEC4')
          .setArray(new Uint16Array(n*4).fill(65535)).setNormalized(true);
        primitive.setAttribute('COLOR_0',white);
      }
    }
    node.dispose();
  }
  for(const parts of groups.values()){
    const union=parts.length===1?parts[0]:joinPrimitives(parts);
    body.addPrimitive(union);
  }
  root.listScenes()[0].addChild(doc.createNode('body').setMesh(body));
}

function measure(root){
  // Count instances after deduplication (e.g. the same rim bound to two hubs).
  const primitives=root.listNodes().flatMap(node=>node.getMesh()?.listPrimitives()||[]);
  const triangles=primitives.reduce((t,p)=>t+(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3,0);
  return {triangles,primitives:primitives.length};
}

function near(a,b,eps=0.00005){
  return a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<eps);
}

function frames(root){
  return new Map(root.listNodes().filter(n=>animated.test(n.getName())&&!n.getName().endsWith('_shape'))
    .map(n=>[n.getName(),n.getWorldMatrix()]));
}

export function inspect(root,report,expected,originalBounds){
  const nodes=Object.fromEntries(root.listNodes().map(node=>[node.getName(),node]));
  const {metrics,year}=report;
  const pivots=frames(root);
  if(expected){
    assert.equal(pivots.size,expected.size);
    for(const [name,matrix] of expected) assert.ok(near(pivots.get(name),matrix),name+' frame shifted in compression');
  }
  const extent=getBounds(root.listScenes()[0]);
  const dimensions=extent.max.map((n,i)=>n-extent.min[i]);
  // The simplified nut, cam and mirrors on LOD1/2 have their own bounds.
  // Measure each delivery against the actual Blender level before quantization.
  const original=originalBounds||[metrics.widthM,metrics.heightM,metrics.lengthM];
  assert.ok(near(dimensions,original,.006),'Bounds '+JSON.stringify(dimensions));
  assert.ok(Math.abs(extent.min[1])<.0015,'Not on ground '+extent.min[1]);
  for(const [key,hub] of Object.entries(metrics.wheelHubs)){
    assert.ok(near(nodes[key].getWorldTranslation(),hub),key+' hub');
    const fixed=nodes['carrier_'+key.slice(-2)];
    if(fixed){
      assert.equal(fixed.getParentNode(),nodes[key].getParentNode());
      assert.ok(near(fixed.getWorldTranslation(),hub),key+' upright');
      assert.ok(near(fixed.getScale(),[1,1,1]));
    }
    const tire=nodes['tyre_'+key.slice(-2)];
    assert.equal(tire.getParentNode(),nodes[key]);
    const wheel=getBounds(tire);
    assert.ok(Math.abs(wheel.min[1])<.0015,key+' contact '+wheel.min[1]);
    assert.ok(Math.abs(wheel.max[1]-2*metrics.wheelRadiusM[key])<.0015,key+' radius');
    assert.ok(near(nodes[key].getScale(),[1,1,1]));
  }
  const steering=nodes.steering_wheel;
  assert.ok(near(steering.getWorldTranslation(),report.steering.centre),'Shifted steering');
  assert.ok(near(steering.getWorldMatrix().slice(8,11),report.steering.normal),'Column axis');
  for(const side of ['l','r']){
    assert.equal(nodes['front_wing_ep_'+side].getParentNode(),nodes.front_wing);
    if(year===2026)assert.equal(nodes['front_flap_'+side].getParentNode(),nodes.front_wing);
  }
  if(year>=2011)assert.ok(nodes.rear_flap && report.mounts.rear);
  assert.equal(!!nodes.Halo,false); // baked into the static assembly if present
  const stats=measure(root);
  assert.ok(stats.triangles>4000 && stats.triangles<420000);
  assert.ok(stats.primitives<=43,'Excessive draw calls');
  assert.ok(root.listTextures().length>=2);
  for(const texture of root.listTextures())assert.equal(texture.getMimeType(),'image/ktx2');
  return stats;
}

async function validate(bytes){
  const result=await validator.validateBytes(new Uint8Array(bytes),{maxIssues:256});
  if(result.issues.numErrors>0)throw Error(JSON.stringify(result.issues).slice(0,2000));
  // The Khronos validator bundled by the parent project predates KHR_texture_basisu.
  // KTX2 is independently checked with the real Three.js transcoder in smoke.mjs.
  const extra=result.issues.messages.filter(m=>m.severity<2 && !(
    m.pointer?.startsWith('/images/')&&['VALUE_NOT_IN_LIST','IMAGE_UNRECOGNIZED_FORMAT'].includes(m.code)));
  if(extra.length)throw Error(JSON.stringify(extra).slice(0,800));
  return result.issues.numWarnings;
}

async function encode(source,report,level,size,fullCheck) {
  const doc=await io.read(source);
  const root=doc.getRoot();
  const expected=frames(root);
  const before=getBounds(root.listScenes()[0]);
  const original=before.max.map((n,i)=>n-before.min[i]);
  collectBody(doc);
  await doc.transform(prune({keepAttributes:true,keepSolidTextures:true}),dedup(),weld(),
    meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,
      quantizeNormal:level==='hero'?12:10,quantizeTexcoord:15,quantizeColor:8}));
  const credits={model:report.id,edition:level,source:'OverCut • original Blender surface model',
    units:'m',forward:'-Z',origin:'rear-axle-ground',author:'OverCut',artwork:report.artworkHash};
  root.setExtras(credits);
  const encoding=doc.createExtension(KHRTextureBasisu);
  encoding.setRequired(true);
  for(const map of root.listTextures()){
    const data=await ktx2(map.getImage(),map.getName(),size,release?0:level==='hero'?2:1);
    map.setImage(data).setMimeType('image/ktx2').setURI('');
  }
  const bytes=Buffer.from(await io.writeBinary(doc));
  const decoded=await io.readBinary(bytes);
  const receipt=inspect(decoded.getRoot(),report,expected,original);
  if(fullCheck)receipt.warnings=await validate(bytes);
  return {bytes,receipt};
}

export async function pack(id,stage,fullCheck) {
  const car=names.get(id);
  assert.ok(car && !car.existing,'Unknown or protected: '+id);
  const base=path.join(cache,stage,id);
  const report=read(path.join(base,'geometry.json'));
  assert.equal(report.id,id);
  assert.ok(fs.statSync(path.join(base,id+'.blend')).size>300000,'Missing source scene');
  const all={};
  let sum=0;
  const start=Date.now();
  for(const [level,size,src] of levels){
    const {bytes,receipt}=await encode(path.join(base,'level'+src+'.glb'),report,level,size,fullCheck);
    const file=id+'.'+level+'.glb';
    if(src===0) assert.ok(receipt.triangles>=90000,'Unexpected low detail model');
    if(level!=='hero')sum+=bytes.length;
    all[level]={...receipt,bytes:bytes.length,sha256:digest(bytes).slice(0,16),size};
    write(path.join(base,'web',file),bytes);
    if(release && level==='lod0'){
      all.hero=all.lod0;
      write(path.join(base,'web',id+'.hero.glb'),bytes);
    }
    console.log(id,level,receipt.triangles,'tris',receipt.primitives,'draws',bytes.length,'bytes');
  }
  assert.ok(sum<=8000000,'RNF-03 budget exceeded: '+sum);
  const cutout=await sharp(path.join(base,'hero.png')).resize(720,405,{fit:'contain',background:'#00000000'})
    .png(release?{compressionLevel:4}:{compressionLevel:9,palette:true,colours:256,dither:.4}).toBuffer();
  write(path.join(base,'web',id+'.png'),cutout);
  all.thumb={bytes:cutout.length,sha256:digest(cutout).slice(0,16)};
  write(path.join(base,'delivery.json'),Buffer.from(JSON.stringify(all,null,2)+'\n'));
  console.log('PACKED',id,sum,'race bytes',Math.round((Date.now()-start)/100)/10,'s');
  return all;
}

if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [stage,...ids]=process.argv.slice(2);
  assert.ok(['dev','check','build'].includes(stage)&&ids.length);
  for(const id of ids.filter(v=>!v.startsWith('--')))await pack(id,stage,ids.includes('--validate'));
}
