/** Browser integration harness, built only by smoke.mjs (RF-3D-01/04/05/06). */
import * as THREE from 'three';
import { createRenderer, studioEnvironmentFor, disposeTree } from 'manager/three/studio.js';
import { gltfLoader } from 'manager/three/assets/loader.js';
import { fitLevelCompound, levelFrom, poseFlap } from 'manager/three/assets/assetCar.js';
import { driverEyeOf } from 'manager/three/assets/steering.js';
import { carAssetFor } from 'manager/three/assets/manifest.js';
import { mountDriver, driverView } from './smoke-driver.mjs';

const canvas=document.querySelector('canvas');
const renderer=createRenderer(canvas,{shadows:false,tone:'neutral',alpha:true});
const scene=new THREE.Scene();
renderer.setClearColor(0x1d212b,1);
renderer.setPixelRatio(1);
renderer.setSize(1240,670);
scene.environment=studioEnvironmentFor(renderer);
scene.environmentIntensity=1.5;
scene.add(new THREE.HemisphereLight('#c9d8f2','#14181f',.5));
for(const [color,power,x,y,z] of [['#fff6ea',1.1,4,7,5],['#a9c8ff',2.2,-6,3.5,-5],['#ffd9a0',.6,6,1,-2]]){
  const light=new THREE.DirectionalLight(color,power);
  light.position.set(x,y,z);
  scene.add(light);
}

window.inspectVehicle=async ({spec,level,views,installed=false,driver=null})=>{
  const file=spec.id+'.'+level+'.glb';
  const response=await fetch('/cars/'+file);
  if(!response.ok)throw Error('Missing '+file+' (HTTP '+response.status+')');
  const data=await response.arrayBuffer();
  const signature=await crypto.subtle.digest('SHA-256',data);
  const sha256=[...new Uint8Array(signature)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const started=performance.now();
  const model=await gltfLoader(renderer).parseAsync(data,'');
  const elapsed=performance.now()-started;
  const wheelNodes=Object.keys(spec.metrics.wheelHubs);
  const count=/^197[67]-tyrrell-p34$/.test(spec.id)?6:4;
  // Exercise default race resolution for the primary chassis, explicit showroom selection for variants.
  const options=installed && carAssetFor(spec.year,spec.teamRef,{formulaId:spec.id})?.primary
    ?{}:{formulaId:spec.id};
  const asset=installed?carAssetFor(spec.year,spec.teamRef,options):{...spec,wheelNodes,season:spec.year,formulaId:spec.id,steeringNode:'steering_wheel',
       steering:{...spec.steering,eyeM:spec.cockpit?.eyeM},
       flapNodes:spec.mounts,tyres:{status:'split',wheels:spec.profiles,supplier:spec.supplier}};
  if(installed&&(!asset||asset.formulaId!==spec.id||asset.tyres.supplier!==spec.supplier||
    asset.metrics.wheelbaseM!==spec.metrics.wheelbaseM||asset.steering.fixed!==spec.steering.fixed))
    throw Error('Installed vehicle mismatch '+spec.id);
  if(installed){
    const item=level==='hero'?asset.hero:asset.lods[Number(level.at(-1))];
    if(item.file!=='cars/formula/'+spec.year+'/'+file||!sha256.startsWith(item.sha256)||item.bytes!==data.byteLength)
      throw Error('Installed file differs from the game index '+file);
    for(const key of ['lengthM','widthM','heightM','trackFrontM','trackRearM','noseZ','tailZ']){
      if(!Number.isFinite(asset.metrics[key])||asset.metrics[key]!==spec.metrics[key])
        throw Error('Wrong '+key+' for '+file);
    }
  }
  const car=levelFrom(model,asset,renderer);
  if(!car.userData.steeringNode || wheelNodes.length!==count || Object.keys(car.userData.wheelNodes).length!==count ||
     wheelNodes.some(k=>!car.userData.wheelNodes[k]) ||
     !car.userData.damageNodes?.wing)throw Error('Missing mechanical pivots');
  if(car.userData.flapNodes.length!==(spec.year===2026?3:spec.year>=2011?1:0))throw Error('Flap rig');
  scene.add(car);
  const aero=(share)=>{
    for(const f of car.userData.flapNodes)poseFlap(f,share);
    car.updateMatrixWorld(true);
  };
  const displacements=[];
  let drift=0;
  const toWorld=([x,y,z])=>new THREE.Vector3(y-spec.metrics.wheelbaseM*.5,z,x);
  for(const f of car.userData.flapNodes){
    aero(0);
    const port=f.node.name==='front_flap_l';
    const mount=f.part==='rear'?spec.mounts.rear:spec.mounts.front.find(q=>q.node===f.node.name);
    if(!mount||Math.abs(mount.angleRad-f.maxAngle)>.00001 || !Number.isFinite(mount.angleRad))
      throw Error('Uncalibrated pivot '+spec.id+' '+f.node.name);
    const points=f.part==='rear'?[-.3,.3].map(x=>[x,...spec.slot.pivot.slice(1)]):
      spec.wing.front.supports.map(([x,y,z])=>[port?-x:x,y,z]);
    // Independent points on the surveyed bearing line. They must be fixed in
    // vehicle space throughout the turn, including after mesh quantisation.
    const pins=points.map(toWorld).map(v=>({world:v,local:f.node.worldToLocal(v.clone())}));
    const a=new THREE.Box3().setFromObject(f.node,true);
    for (const fraction of [1,.37,0,.65,1]) {
      aero(fraction);
      for (const {world,local} of pins)
        drift=Math.max(drift,world.distanceTo(f.node.localToWorld(local.clone()))*1000);
    }
    if(!Number.isFinite(drift)||drift>.005)
      throw Error('Hinge drift in mm '+spec.id+' '+f.node.name+' '+level+' '+drift);
    const b=new THREE.Box3().setFromObject(f.node,true);
    const move=Math.max(Math.abs(a.min.y-b.min.y),Math.abs(a.max.y-b.max.y));
    if(!Number.isFinite(move)||move<.002||move>.18||b.min.y<.021)
      throw Error('Implausible travel '+spec.id+' '+f.part+' '+move);
    displacements.push(Math.round(move*10000)/10);
  }
  aero(0);
  car.traverse(o=>{if(o.isMesh && o.visible && !o.material.userData.shared && o.material.map && !o.material.map.isCompressedTexture)throw Error('Uncompressed albedo');});
  const checkFit=(compound)=>{
    fitLevelCompound(car,asset,spec.year,compound);
    if(!spec.supplier)return;
    const walls=car.userData.compoundBands.filter(o=>!o.userData.groove);
    if(walls.length!==count || walls.some(o=>!o.visible || !o.geometry.attributes.uv || !o.material.map?.isCanvasTexture))
      throw Error('Dynamic wall: '+spec.id+' '+walls.length);
    const treads=car.userData.treads;
    const rain=['wet','inter'].includes(compound);
    if(treads.length!==count || treads.some(t=>t.dry.visible===rain || Boolean(t.rain?.visible)!==rain))
      throw Error('Wrong tread: '+spec.id+' '+treads.length);
  };
  if(spec.supplier)for(const compound of ['wet','inter','hard','medium','soft'])checkFit(compound);
  const pilot=driver?await mountDriver(car,asset,spec,driver,renderer,level):null;
  const shots={};
  const aim=new THREE.Vector3((-spec.metrics.noseZ-spec.metrics.tailZ-spec.metrics.wheelbaseM)/2,.454,0);
  const length=spec.metrics.lengthM;
  for(const view of views){
    aero(view.startsWith('open')?1:0);
    const lens=new THREE.PerspectiveCamera(18,1240/670,.02,100);
    const dir={hero:[.849,.365,.745],front:[.87,.281,-.68],side:[.033,.067,1.35],back:[-.978,.374,-.841],top:[.06,1.167,.134]};
    checkFit(['wet','inter','hard','medium'].includes(view)?view:'soft');
    if(pilot&&driverView(car,pilot,view,lens)){
      // Fitted helmet, actual visor and the high cockpit camera.
    }else if(view==='openfront'||view==='wing'){
      const plane=spec.metrics.wheelbaseM/2;
      lens.position.set(plane+2.32,.594,1.441);
      lens.lookAt(plane+.74,.212,0);
      lens.fov=31;
    }else if(view==='openrear'||view==='flap'){
      const plane=-spec.metrics.wheelbaseM/2;
      lens.position.set(plane-1.83,1.008,-1.259);
      lens.lookAt(plane-.434,.763,0);
      lens.fov=29;
    }else if(view==='eye'){
      const eye=driverEyeOf(asset.steering,spec.metrics.wheelbaseM);
      lens.position.set(...eye);
      lens.fov=75;
      lens.lookAt(eye[0]+1,eye[1]-.169,0);
    }else if(['wheel','wet','inter','hard','medium'].includes(view)){
      const hub=car.userData.wheelNodes.wheel_fr.getWorldPosition(new THREE.Vector3());
      lens.position.copy(hub).add(new THREE.Vector3(1.6,.68,2.38));
      lens.lookAt(hub);
    }else{
      lens.position.copy(aim).addScaledVector(new THREE.Vector3(...dir[view]).normalize(),length*2.081);
      lens.lookAt(aim);
    }
    lens.updateProjectionMatrix();
    await renderer.compileAsync(scene,lens);
    renderer.render(scene,lens);
    shots[view]=canvas.toDataURL('image/png').split(',')[1];
  }
  const stat={id:spec.id,level,installed,sha256,bytes:data.byteLength,displacements,driver:pilot?.report,hingeDriftMm:+drift.toFixed(5),decodeMs:Math.round(elapsed),calls:renderer.info.render.calls,
    triangles:renderer.info.render.triangles,compound:car.userData.compoundBands.length};
  if(stat.triangles<3000 || !stat.compound)throw Error('No visible car '+JSON.stringify(stat));
  scene.remove(car);
  disposeTree(car);
  renderer.renderLists.dispose();
  return {stat,shots};
};
