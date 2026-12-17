/** Fitted-driver check of the delivered car. RF-3D-01/02/04/05, SRS §7.2.
 * Run with smoke.mjs --driver. These checks use the app's normal seat,
 * camera, skinning, asset resolver and racewear selection.
 */
import * as THREE from 'three';
import { dressDriver, headAboveRimFor, seatFor, setOwnHeadHidden } from 'manager/three/assets/helmets.js';
import { driverEyeOf, glbPointToCar } from 'manager/three/assets/steering.js';
import { gripsTurned, wheelFrameOf } from 'manager/three/steeringRig.js';
import { gltfLoader } from 'manager/three/assets/loader.js';
import cameras from 'manager/data/balance/cameras.json';

const mm=n=>Math.round(n*1e5)/100;
const diff=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

export async function mountDriver(car,asset,spec,driver,renderer,level) {
  const closeUp=level!=='lod2';
  const base=asset.metrics.wheelbaseM;
  const seat=seatFor({year:spec.year,asset});
  const eye=driverEyeOf(asset.steering,base);
  const {headM,eyeM,frontPinM,hoopM,rimM}=spec.cockpit;
  const haloCar=spec.year>=2018;
  if(haloCar&&(!headM||!eyeM||diff(seat.head,glbPointToCar(headM,base))>1e-5||
       diff(eye,glbPointToCar(eyeM,base))>1e-5))throw Error('Incorrect seat '+spec.id);
  const headOffset=headAboveRimFor(spec.year);
  if(!haloCar&&(!eye||!seat?.head||headOffset===null||Math.abs(seat.head[1]-rimM-headOffset)>1e-5||
      ![...eye,...seat.head].every(Number.isFinite)))throw Error('Incorrect period seat '+spec.id);
  const frame=wheelFrameOf(seat.wheel);
  Object.assign(car.userData,{asset,steeringFrame:frame,shown:true});
  const tasks=[];
  function load(url) {
    const task=fetch(url).then(resp=>{
      if(!resp.ok)throw Error('Missing racewear '+url);
      return resp.arrayBuffer();
    }).then(data=>gltfLoader(renderer).parseAsync(data,''));
    tasks.push(task);
    return task;
  }
  const controller=dressDriver(car,{...driver,closeUp,renderer},{isPublic:false,load});
  await Promise.all(tasks);
  const rig=controller.rigs[0];
  const helmet=controller.heads[0].getObjectByName('helmet-glb');
  if(!rig?.ik||!helmet?.visible||!rig.body||!controller.pick.asset)throw Error('Missing driver rig '+spec.id);
  const report={pilot:driver.driverId,helmet:controller.pick.asset.designId,
      lowerMm:mm(rimM-seat.head[1]),gripMm:0,capMm:0,lineMm:Infinity,turnedLineMm:Infinity};
  // The GLB grip empties are fixed in the bind pose. Express each contact
  // in hand-local space, then measure the animated palms after the IK solve.
  rig.ik.reset();
  car.updateMatrixWorld(true);
  const sockets=rig.ik.sides.map(({bones,grip})=>
    bones[3].worldToLocal(grip.getWorldPosition(new THREE.Vector3())));
  for (const angle of [-1.12,-.45,.45,1.12,0]){
    controller.steer(angle);
    car.updateMatrixWorld(true);
    const target=gripsTurned(frame,seat.grips,angle);
    for(const [j,side] of rig.ik.sides.entries()){
      const at=side.bones[3].localToWorld(sockets[j].clone());
      report.gripMm=Math.max(report.gripMm,mm(diff(at.toArray(),target[j])));
    }
  }
  if(!haloCar){
    // Measure the loaded shell in the car frame, without applying the
    // later halo's mandatory roll-over and side tube clearances.
    const box=new THREE.Box3().setFromObject(helmet,true);
    report.capMm=mm(box.max.y);
    report.helmetHeightMm=mm(box.max.y-box.min.y);
    report.visorDeltaMm=mm(eye[1]-seat.head[1]);
    delete report.lineMm;
    delete report.turnedLineMm;
    if(!(report.helmetHeightMm>220&&report.helmetHeightMm<310&&report.gripMm<1&&
        report.lowerMm===-mm(headOffset)&&report.capMm>mm(rimM)+100))
      throw Error('Period helmet or grip '+spec.id+' '+JSON.stringify(report));
    return {report,seat,eye};
  }
  const pin=glbPointToCar(frontPinM,base),hoop=glbPointToCar(hoopM,base);
  const slope=(hoop[1]-.075-pin[1])/(pin[0]-hoop[0]);
  const v=new THREE.Vector3();
  const sweep=[-15,-10,-5,0,5,10,15].map(angle=>{
    const yaw=THREE.MathUtils.degToRad(angle);
    return [Math.sin(yaw),Math.cos(yaw)];
  });
  // Check all the actual helmet meshes, including vent and rear spoiler.
  helmet.traverse(node=>{
    if(!node.isMesh)return;
    const pos=node.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld);
      report.capMm=Math.max(report.capMm,mm(v.y));
      report.lineMm=Math.min(report.lineMm,mm(pin[1]+(pin[0]-v.x)*slope-v.y));
      // Check the whole upper shell over a modest head turn, without
      // altering the rig, the asset or the camera used for the snapshots.
      if(v.y>seat.head[1]+.050)for(const [sin,cos] of sweep){
        const x=seat.head[0]+(v.x-seat.head[0])*cos+(v.z-seat.head[2])*sin;
        report.turnedLineMm=Math.min(report.turnedLineMm,mm(pin[1]+(pin[0]-x)*slope-v.y));
      }
    }
  });
  // Packing joins the static pieces as "body". Slice it at the centre of
  // the top vent, between the inner edge of the arm and the outer side wall.
  const halo=car.getObjectByName('Halo')||car.getObjectByName('body');
  if(!halo)throw Error('Halo node missing '+spec.id);
  const roof=[-Infinity,-Infinity];
  halo.traverse(node=>{
    if(!node.isMesh)return;
    const pos=node.geometry.getAttribute('position'),ix=node.geometry.index;
    const pts=Array.from({length:pos.count},(_,i)=>new THREE.Vector3()
      .fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld));
    const plane=seat.head[0]+.020;
    for(let i=0;i<(ix?.count??pos.count);i+=3){
      for(let j=0;j<3;j++){
        const k=i+j,l=i+(j+1)%3;
        const a=pts[ix?ix.getX(k):k],b=pts[ix?ix.getX(l):l];
        if((a.x>plane)===(b.x>plane))continue;
        v.lerpVectors(a,b,(plane-a.x)/(b.x-a.x));
        if(Math.abs(v.z)<.19||Math.abs(v.z)>.34)continue;
        const idx=v.z>0?1:0;
        roof[idx]=Math.max(roof[idx],v.y);
      }
    }
  });
  report.arcMm=mm(Math.min(...roof)-report.capMm/1000);
  if(!(report.gripMm<1))throw Error('Glove contact '+spec.id+' '+JSON.stringify(report));
  if(!Number.isFinite(report.arcMm)||report.arcMm<=0||report.lineMm<=0||report.turnedLineMm<=0||report.capMm<800||report.lowerMm<35)
    throw Error('Helmet position '+spec.id+' '+JSON.stringify(report));
  return {report,seat,eye};
}

export function driverView(car,pilot,view,lens){
  const {eye,seat}=pilot;
  const hiding=view==='eye'||view==='visor';
  setOwnHeadHidden(car,hiding);
  const {node,rest}=car.userData.steeringNode;
  const angle=view==='grips'?1.06:0;
  node.quaternion.copy(rest);
  node.rotateZ(-angle);
  car.userData.driver.steer(angle);
  if(view==='visor'||view==='cockpitHigh'){
    const cam=cameras.onboard.find(r=>r.id===view);
    lens.position.set(eye[0]+cam.eyeMount.ahead,eye[1]+cam.eyeMount.up,eye[2]);
    lens.near=cam.near;
    lens.fov=360/Math.PI*Math.atan(Math.tan(Math.PI*cam.hfovDeg/360)/lens.aspect);
    if(cam.aim.horizonShare){
      const tilt=(.5-cam.aim.horizonShare)*2*Math.tan(lens.fov*Math.PI/360);
      lens.lookAt(lens.position.x+1,lens.position.y-tilt,0);
    }else lens.lookAt(cam.aim.ahead,cam.aim.up,0);
    return true;
  }
  const views={
    driver:[.148,.788,1.57,.14,.765,0,20],
    bow:[1.336,1.109,.932,.255,.768,0,22],
    podium:[.754,1.413,.669,.186,.776,0,33],
    profile:[.195,.799,1.945,.195,.783,0,22],
    headon:[1.975,.908,0,.24,.751,0,23],
    grips:[-.072,1.484,.284,.359,.574,0,28],
  };
  if(!views[view])return false;
  const [x,y,z,tx,ty,tz,fov]=views[view];
  lens.position.set(seat.head[0]+x,y,z);
  lens.lookAt(seat.head[0]+tx,ty,tz);
  lens.fov=fov;
  return true;
}
