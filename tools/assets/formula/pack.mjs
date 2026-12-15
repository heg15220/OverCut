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
const regulations=read(here+'/envelopes.json');
const sidewall=read(path.resolve(here,'../../../overcut/frontend/src/modules/overcutManager/data/balance/tyre-markings.json')).sidewall;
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
  const size=kind.startsWith('albedo')?max:
    linear&&!kind.startsWith('finish-tread')?Math.min(max,max===4096?1024:512):max===4096?512:256;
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
      // Other workers may have finished the identical tyre/carbon tile while
      // toktx was running. Publish the *complete* immutable tile exactly once.
      // Replacing an open file in that race raises EPERM under Windows.
      try {
        fs.linkSync(tmp+'.ktx2',target);
      } catch(error) {
        if(!fs.existsSync(target)) {
          if(!['ENOTSUP','EXDEV','EPERM','EOPNOTSUPP'].includes(error.code))throw error;
          write(target,data);
        }
        assert.ok(fs.readFileSync(target).equals(data),'Conflicting tile in the content-addressed cache');
      }
    }finally{
      for(const suffix of ['.ktx2','.png']) if(fs.existsSync(tmp+suffix))fs.unlinkSync(tmp+suffix);
    }
  }
  return fs.readFileSync(target);
}

// The web car wears the compound fitted by the Manager. Do not layer a second
// decal over the static showroom lettering. Reuse its real bulge and shoulder,
// mapping both faces into the exact same canvas as the other split wheel assets.
function splitTyres(doc,report,level) {
  const root=doc.getRoot();
  const rubber=doc.createMaterial('tyre_rubber_formula').setBaseColorFactor([.009,.009,.011,1])
    .setMetallicFactor(0).setRoughnessFactor(.83).setExtras({periodSidewall:true, recessed:level!=='lod2'});
  for(const [key,profile] of Object.entries(report.profiles)){
    const node=root.listNodes().find(n=>n.getName()==='tyre_'+key.slice(-2));
    const rim=profile.rimM, outer=profile.profile.at(-1)[0];
    let wall=false, tread=false;
    for (const p of node.getMesh().listPrimitives()) {
      if(p.getMaterial().getName()==='slick'){
        p.getMaterial().setExtras({periodTread:true});
        tread=true;
        continue;
      }
      const positions=p.getAttribute('POSITION');
      const coords=new Float32Array(2*positions.getCount());
      const v=[];
      for(let i=0;i<positions.getCount();i++){
        const [x,y,z]=positions.getElement(i,v);
        const r=Math.hypot(y,z);
        const t=Math.max(0,Math.min(1,(r-rim)/(outer-rim)));
        const scale=.5*(sidewall.rimShare+t*(1-sidewall.rimShare))/r;
        // CanvasTexture flips Y at upload. Face direction is up cross axle.
        coords[2*i]=.5-Math.sign(x)*z*scale;
        coords[2*i+1]=.5+y*scale;
      }
      p.setAttribute('TEXCOORD_0',doc.createAccessor().setBuffer(root.listBuffers()[0])
        .setType('VEC2').setArray(coords));
      p.setMaterial(rubber);
      wall=true;
    }
    assert.ok(wall&&tread,'Missing separated tread or sidewall '+key);
  }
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
    if(report.supplier){
      const sections=nodes[tire.getName()+'_shape'].getMesh().listPrimitives();
      for(const field of ['periodSidewall','periodTread']){
        const part=sections.find(p=>p.getMaterial().getExtras()[field]);
        assert.ok(part?.getAttribute('TEXCOORD_0'),key+' missing '+field+' coordinates');
      }
    }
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

// A static rear wing can share one primitive with the body in the race GLB.
// Collect its actual extreme points before that join, and match each to a
// full xyz vertex in the decoded mesh. No new draw calls or made-up bounds.
function pointsOf(node,callback){
  const m=node.getWorldMatrix();
  const v=[0,0,0];
  for(const p of node.getMesh()?.listPrimitives()||[]){
    const a=p.getAttribute('POSITION');
    for(let i=0,n=a.getCount();i<n;i++){
      a.getElement(i,v);
      const x=v[0],y=v[1],z=v[2];
      callback(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
  }
}

function aftWitnesses(root){
  const markers={};
  for(const node of root.listNodes()){
    if(!/^(?:Rear wing|rear_flap)/.test(node.getName()))continue;
    pointsOf(node,(x,y,z)=>{
      if(!markers.l||x<markers.l[0])markers.l=[x,y,z];
      if(!markers.r||x>markers.r[0])markers.r=[x,y,z];
      if(!markers.top||y>markers.top[1])markers.top=[x,y,z];
      if(!markers.aft||z>markers.aft[2])markers.aft=[x,y,z];
      if(!markers.fore||z<markers.fore[2])markers.fore=[x,y,z];
    });
  }
  assert.ok(markers.l&&markers.r&&markers.top,'No rear wing in source');
  return markers;
}

// The race mesh folds both panels into "body". Keep every distinct source
// vertex of the two lofts, including opening lips and tips. Compare in world
// metres so that a shifted object cannot pass by retaining its local shape.
function profileVertices(root){
  const cowl=new Map(),nose=new Map();
  for(const node of root.listNodes()){
    const points=({'Monocoque • nose':nose,'Power unit • cowl':cowl})[node.getName()];
    if(!points)continue;
    pointsOf(node,(x,y,z)=>points.set(x+','+y+','+z,[x,y,z]));
  }
  assert.ok(cowl.size>60 && nose.size>60,'Missing engine cover or forebody');
  return {cowl,nose};
}

// A mm cell is much larger than the expected quantisation displacement.
// Search neighbouring cells at boundaries so a point can cross a grid line.
function verifyProfiles(root,sources){
  const bins=new Map(),limit=.2;
  const cell=(i,j,k)=>(i*8192+j)*16384+k;
  const body=root.listNodes().find(n=>n.getName()==='body');
  pointsOf(body,(x,y,z)=>{
    const a=1000*x,b=1000*y,c=1000*z;
    const k=cell(Math.floor(a),Math.floor(b),Math.floor(c));
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(a,b,c);
  });
  const result={};
  for(const [name,source] of Object.entries(sources)){
    let worst=0,sum=0;
    for(const [x,y,z] of source.values()){
      const a=1000*x,b=1000*y,c=1000*z;
      let best=Infinity;
      for(let i=Math.floor(a-limit);i<=a+limit;i++){
        for(let j=Math.floor(b-limit);j<=b+limit;j++){
          for(let k=Math.floor(c-limit);k<=c+limit;k++){
            const bin=bins.get(cell(i,j,k));
            if(!bin)continue;
            for(let u=0;u<bin.length;u+=3){
              const d=(bin[u]-a)**2+(bin[u+1]-b)**2+(bin[u+2]-c)**2;
              if(d<best)best=d;
            }
          }
        }
      }
      if(best>limit**2)throw Error(name+' vertex not retained at '+[a,b,c].join(', ')+' mm');
      worst=Math.max(worst,best);
      sum+=best;
    }
    result[name]={points:source.size,maxMm:+Math.sqrt(worst).toFixed(4),
      rmsMm:+Math.sqrt(sum/source.size).toFixed(4)};
  }
  return result;
}

function widthPlanes(root,report){
  const rule=regulations.rows.find(([from,to])=>from<=report.year && report.year<=to);
  const max=rule[regulations.columns.indexOf('width')]/2;
  const lateralMm=[Infinity,-Infinity];
  for(const node of root.listNodes()){
    if(!node.getMesh() || /^(tyre_|wheel_)/.test(node.getName()))continue;
    pointsOf(node,x=>{
      lateralMm[0]=Math.min(lateralMm[0],x*1000);
      lateralMm[1]=Math.max(lateralMm[1],x*1000);
    });
  }
  assert.ok(lateralMm[0]<0 && lateralMm[1]>0 && -lateralMm[0]<=max+.2 && lateralMm[1]<=max+.2,
    'Body exceeds width planes '+lateralMm);
  return lateralMm.map(mm=>+mm.toFixed(3));
}

function measured(root,report,markers){
  const nodes=Object.fromEntries(root.listNodes().map(node=>[node.getName(),node]));
  const labels=Object.keys(markers);
  const hits=labels.map(k=>({target:markers[k],err:Infinity}));
  for(const node of root.listNodes()){
    if(!['body','rear_flap_shape'].includes(node.getName()))continue;
    pointsOf(node,(x,y,z)=>{
      for(let i=0;i<hits.length;i++){
        const point=hits[i],a=point.target;
        const err=(x-a[0])**2+(y-a[1])**2+(z-a[2])**2;
        if(err<point.err){point.err=err;point.at=[x,y,z]}
      }
    });
  }
  const maxDeviation=Math.sqrt(Math.max(...hits.map(h=>h.err)));
  assert.ok(maxDeviation<.0004,'Rear wing extremes changed in web GLB '+maxDeviation);
  const found=Object.fromEntries(labels.map((k,i)=>[k,hits[i].at]));
  const fw=getBounds(nodes.front_wing);
  const bbox=getBounds(root.listScenes()[0]);
  const fr=nodes.wheel_fr.getWorldTranslation(),rr=nodes.wheel_rr.getWorldTranslation();
  const tf=getBounds(nodes.tyre_fr),tr=getBounds(nodes.tyre_rr);
  const mm=n=>Math.round(n*1e5)/100;
  const values={
    width:mm(bbox.max[0]-bbox.min[0]),height:mm(bbox.max[1]-bbox.min[1]),length:mm(bbox.max[2]-bbox.min[2]),
    front:mm(fr[2]-bbox.min[2]),rear:mm(bbox.max[2]-rr[2]),wheelbase:mm(rr[2]-fr[2]),
    trackFront:mm(fr[0]-nodes.wheel_fl.getWorldTranslation()[0]),trackRear:mm(rr[0]-nodes.wheel_rl.getWorldTranslation()[0]),
    wingF:mm(fw.max[0]-fw.min[0]),wingR:mm(found.r[0]-found.l[0]),topR:mm(found.top[1]),
    tyreF:mm(tf.max[0]-tf.min[0]),tyreR:mm(tr.max[0]-tr.min[0]),
    diamF:mm(tf.max[1]-tf.min[1]),diamR:mm(tr.max[1]-tr.min[1])
  };
  if(Object.values(values).some(x=>!Number.isFinite(x)||x<=0))throw Error('Invalid dimensions '+report.id);
  return {values,witnessErrorMm:mm(maxDeviation),contactMm:mm(bbox.min[1]),lateralMm:widthPlanes(root,report)};
}

async function encode(source,report,level,size,fullCheck) {
  const doc=await io.read(source);
  const root=doc.getRoot();
  const expected=frames(root);
  const markers=aftWitnesses(root);
  const surfaces=profileVertices(root);
  const before=getBounds(root.listScenes()[0]);
  const original=before.max.map((n,i)=>n-before.min[i]);
  if(report.supplier)splitTyres(doc,report,level);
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
  receipt.dimensions=measured(decoded.getRoot(),report,markers);
  receipt.profiles=verifyProfiles(decoded.getRoot(),surfaces);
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
    .png({compressionLevel:release?4:8,adaptiveFiltering:true}).toBuffer();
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
