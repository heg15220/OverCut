/** Browser integration harness, built only by smoke.mjs (RF-3D-01/04/05/06). */
import * as THREE from 'three';
import { createRenderer, studioEnvironmentFor, disposeTree } from 'manager/three/studio.js';
import { gltfLoader } from 'manager/three/assets/loader.js';
import { levelFrom } from 'manager/three/assets/assetCar.js';
import { driverEyeOf } from 'manager/three/assets/steering.js';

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

window.inspectVehicle=async ({spec,level,views})=>{
  const started=performance.now();
  const data=await fetch('/cars/'+spec.id+'.'+level+'.glb').then(r=>r.arrayBuffer());
  const model=await gltfLoader(renderer).parseAsync(data,'');
  const elapsed=performance.now()-started;
  const asset={...spec,season:spec.year,formulaId:spec.id,steeringNode:'steering_wheel',
       flapNodes:spec.mounts,tyres:{status:'split',wheels:spec.profiles}};
  const car=levelFrom(model,asset,renderer);
  if(!car.userData.steeringNode || Object.keys(car.userData.wheelNodes).length!==4 ||
     !car.userData.damageNodes?.wing)throw Error('Missing mechanical pivots');
  if(car.userData.flapNodes.length!==(spec.year===2026?3:spec.year>=2011?1:0))throw Error('Flap rig');
  scene.add(car);
  car.traverse(o=>{if(o.isMesh && o.visible && o.material.map && !o.material.map.isCompressedTexture)throw Error('Uncompressed albedo');});
  const shots={};
  const aim=new THREE.Vector3((-spec.metrics.noseZ-spec.metrics.tailZ-spec.metrics.wheelbaseM)/2,.454,0);
  const length=spec.metrics.lengthM;
  for(const view of views){
    const lens=new THREE.PerspectiveCamera(18,1240/670,.02,100);
    const dir={hero:[.849,.365,.745],front:[.87,.281,-.68],side:[.033,.067,1.35],back:[-.978,.374,-.841],top:[.06,1.167,.134]};
    if(view==='eye'){
      const eye=driverEyeOf(spec.steering,spec.metrics.wheelbaseM);
      lens.position.set(...eye);
      lens.fov=75;
      lens.lookAt(eye[0]+1,eye[1]-.169,0);
    }else{
      lens.position.copy(aim).addScaledVector(new THREE.Vector3(...dir[view]).normalize(),length*2.081);
      lens.lookAt(aim);
    }
    lens.updateProjectionMatrix();
    await renderer.compileAsync(scene,lens);
    renderer.render(scene,lens);
    shots[view]=canvas.toDataURL('image/png').split(',')[1];
  }
  const stat={id:spec.id,level,loadMs:Math.round(elapsed),calls:renderer.info.render.calls,
    triangles:renderer.info.render.triangles,compound:car.userData.compoundBands.length};
  if(stat.triangles<3000 || !stat.compound)throw Error('No visible car '+JSON.stringify(stat));
  scene.remove(car);
  disposeTree(car);
  renderer.renderLists.dispose();
  return {stat,shots};
};
