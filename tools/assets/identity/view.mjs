/** Validate KTX2 + meshopt with the game's own browser loader and rig.
 * RF-3D-01/02/04/05/06 and RNF-02/03/04. Only imported by gallery.mjs.
 */
import * as THREE from 'three';
import {createRenderer, studioScene, disposeTree} from 'manager/three/studio.js';
import {gltfLoader} from 'manager/three/assets/loader.js';
import {fitLevelCompound,levelFrom} from 'manager/three/assets/assetCar.js';
import manifest from 'manager/three/assets/manifest.js';
import {expandFormulaCar} from 'manager/three/assets/formulaCars.js';

const canvas=document.querySelector('canvas');
const renderer=createRenderer(canvas,{shadows:false,tone:'neutral',alpha:true});
const scene=new THREE.Scene();
renderer.setClearColor(0,0);
renderer.setPixelRatio(1);
// A pair of wide neutral fill cards in the same room as the showroom.
// Dark chrome needs a long bright reflection behind black lettering.
const env=studioScene();
for(const side of [-1,1]){
  for(const [w,h,y,rgb,strength] of [[31,5.5,4.7,0xd4e1f3,.65],[36,4,-.8,0xc3cfde,.52]]){
    const colour=new THREE.Color(rgb).multiplyScalar(strength);
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:colour,side:THREE.DoubleSide}));
    plane.position.set(0,y,side*16);
    plane.lookAt(0,0,0);
    env.add(plane);
  }
}
const room=new THREE.PMREMGenerator(renderer);
scene.environment=room.fromScene(env,.02).texture;
room.dispose();
disposeTree(env);
scene.environmentIntensity=1.42;
scene.add(new THREE.HemisphereLight('#e4efff','#323241',.56));
for(const [color,power,x,y,z] of [['#fff8ea',1.22,4,7,5],['#b9d1ff',1.84,-6,3,-5],['#ffefd2',.51,6,1,-2]]){
  const light=new THREE.DirectionalLight(color,power);
  light.position.set(x,y,z);
  scene.add(light);
}

const angles={
  thumb:[.810,.393,.984], side:[.001,.061,1], left:[.001,.061,-1],
  top:[0,1,.003], front:[.93,.315,-.62], back:[-.89,.365,-.78],
  nose:[1,.19,.018], tail:[-1,.21,-.055], check:[.60,.28,1]
};
const vec=new THREE.Vector3(),vp=new THREE.Matrix4(),mvp=new THREE.Matrix4();
const projected=new THREE.Box3();
function frame(car,camera,wide,height,view){
  // Use projected *visible vertices*, not a standard wheelbase. This keeps
  // projecting wing tips and the P34's extra axle inside a transparent margin.
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  projected.makeEmpty();
  car.traverseVisible(node=>{
    if(!node.isMesh||node.material.visible===false)return;
    const attr=node.geometry.attributes.position;
    mvp.multiplyMatrices(vp,node.matrixWorld);
    for(let i=0;i<attr.count;i++){
      vec.fromBufferAttribute(attr,i).applyMatrix4(mvp);
      projected.expandByPoint(vec);
    }
  });
  const scale=projected.getSize(new THREE.Vector3());
  const center=projected.getCenter(new THREE.Vector3());
  const fit=(view==='thumb'?1.86:1.9)/Math.max(scale.x,scale.y);
  if(!Number.isFinite(fit)||fit<=0||fit>=80)throw Error('Projection failure');
  camera.zoom=fit;
  camera.setViewOffset(wide,height,center.x*fit*wide/2,-center.y*fit*height/2,wide,height);
  camera.updateProjectionMatrix();
}
const truth=Object.fromEntries(manifest.cars.map(m=>[m.season+'-'+m.teamRef,m]));
window.visualCheck=async function({id,level,views,formula,installed,expected}){
  const asset=formula?expandFormulaCar(id):truth[id];
  const unlisted=id==='2023-alfa-romeo'&&!formula;
  if(!asset&&!unlisted)throw Error('Unknown entry '+id);
  const ref=asset||(unlisted?{season:2023,teamRef:'alfa-romeo',wheelNodes:[],metrics:{}}:null);
  const name=id+'.'+level+'.glb';
  const response=await fetch('/cars/'+name);
  if(!response.ok)throw Error('HTTP '+response.status+' for '+name);
  const bytes=await response.arrayBuffer();
  const signature=await crypto.subtle.digest('SHA-256',bytes);
  const sha256=[...new Uint8Array(signature)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(expected!==sha256)throw Error('Digest differs '+name);
  if(installed&&asset){
    const registered=level==='hero'?asset.hero:asset.lods[Number(level.at(-1))];
    if(!registered||registered.bytes!==bytes.byteLength||!sha256.startsWith(registered.sha256))
      throw Error('Installed manifest mismatch '+name);
  }
  const model=await gltfLoader(renderer).parseAsync(bytes,'');
  const car=levelFrom(model,ref,renderer);
  if(!unlisted)fitLevelCompound(car,ref,ref.season,'medium');
  const wheels=Object.keys(car.userData.wheelNodes);
  const missing=(ref.wheelNodes||[]).filter(n=>!wheels.includes(n));
  if(missing.length&&ref.status==='ok')throw Error('Lost wheel pivots on '+name+' '+missing);
  if(formula&&(!car.userData.steeringNode||!car.userData.damageNodes?.wing||wheels.length<4||car.userData.compoundBands.length<wheels.length))
    throw Error('Incomplete suspension or controls '+name);
  scene.add(car);
  car.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(car,true);
  const aim=box.getCenter(new THREE.Vector3());
  const span=box.getSize(new THREE.Vector3());
  const ext=Math.max(...span.toArray());
  if(!Number.isFinite(ext)||!ext)throw Error('Non-finite extent '+name);
  const photos={};
  for(const view of (views.length?views:['check'])){
    const width=view==='check'?384:view==='thumb'?2016:1440;
    const height=width*9/16;
    const clear=view==='thumb';
    renderer.setSize(width,height,false);
    renderer.setClearColor(clear?0:0x303743,clear?0:1);
    const fov=['side','left','top'].includes(view)?3:18;
    const far=fov===3?19:3.2;
    const camera=new THREE.PerspectiveCamera(fov,16/9,ext*(far-1.25),ext*(far+1.25));
    camera.position.copy(aim).addScaledVector(new THREE.Vector3(...angles[view]).normalize(),ext*(fov===3?19:3.2));
    camera.lookAt(aim);
    camera.updateMatrixWorld(true);
    frame(car,camera,width,height,view);
    await renderer.compileAsync(scene,camera);
    renderer.render(scene,camera);
    if(renderer.getContext().isContextLost()||!renderer.info.render.triangles)throw Error('Render failed '+name);
    if(view!=='check'){
      photos[view]=clear?canvas.toDataURL('image/png').split(',')[1]:
        canvas.toDataURL('image/webp',.94).split(',')[1];
    }
  }
  const stat={id,level,bytes:bytes.byteLength,sha256,triangles:renderer.info.render.triangles,
    calls:renderer.info.render.calls,wheels:wheels.length,missing,
    compound:car.userData.compoundBands.length,steering:Boolean(car.userData.steeringNode),
    flaps:car.userData.flapNodes.length,extent:span.toArray().map(x=>+x.toFixed(5))};
  scene.remove(car);
  disposeTree(car);
  renderer.renderLists.dispose();
  return {stat,photos};
};
