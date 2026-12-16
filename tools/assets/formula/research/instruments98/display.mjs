/** Run after check.py -- --emit. RF-3D-04/05, SRS §7.2–7.3, ADR-001.
 * Loads the actual game transforms and the screen mesh without WebGL.
 * The only browser stand-in is a no-op 2D context for the canvas material.
 */
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { registerHooks } from 'node:module'

const home=new URL('../../',import.meta.url)
const frontend=new URL('../../../overcut/frontend/',home)
const modules=new URL('src/modules/',frontend)
const client=new URL('overcutManager/',modules)
const rows=JSON.parse(readFileSync(new URL('../.cache/formula/instruments98-qa/runtime.json',home),'utf8'))
const camera=JSON.parse(readFileSync(new URL('data/balance/cameras.json',client),'utf8'))

// The frontend bundles extensionless ES modules, including JSON imports.
// Keep the loader scoped to that source directory and to this process.
const hooks=registerHooks({
  resolve(name,ctx,next) {
    if(name.startsWith(modules.href) && name.endsWith('.js'))return {url:name,format:'module',shortCircuit:true}
    if(name.startsWith('.') && ctx.parentURL?.startsWith(modules.href)){
      const original=new URL(name,ctx.parentURL)
      for(const suffix of ['', '.js','/index.js']){
        const url=new URL(original.href+suffix)
        if(existsSync(url) && /\.(js|json)$/.test(url.pathname)) {
          return {url:url.href,format:'module',shortCircuit:true}
        }
      }
    }
    return next(name,ctx)
  },
  load(url,ctx,next) {
    if(url.startsWith(modules.href) && url.endsWith('.json')){
      const data=JSON.parse(readFileSync(new URL(url),'utf8'))
      return {format:'module',source:'export default '+JSON.stringify(data),shortCircuit:true}
    }
    return next(url,ctx)
  }
})
const own=path=>import(new URL('three/'+path,client))
const {driverEyeOf,glbPointToCar,glbDirToCar,steeringOf,wheelScreenPose}=await own('assets/steering.js')
const {wheelLayoutFor}=await own('wheelDisplay.js')
const {createWheelPivot,wheelFrameOf,turnQuaternion}=await own('steeringRig.js')
const {attachWheelDisplay}=await own('carModel.js')
const THREE=await import(new URL('node_modules/three/build/three.module.js',frontend))
hooks.deregister()

const g={fillRect(){},fillText(){},clearRect(){},strokeRect(){},beginPath(){},arc(){},fill(){}}
globalThis.document={createElement(type){
  assert.equal(type,'canvas')
  return {getContext(kind){assert.equal(kind,'2d');return g}}
}}

const checks=[-.73,-.22,0,.33,.79]
let fixed=0
for(const {id,year,wb,steering,corners,eye} of rows){
  const read=steeringOf({formulaId:id,steering})
  assert.equal(read,steering,id)
  const {node}=read
  const pose=wheelScreenPose(read,wb,wheelLayoutFor(year).size||camera.wheelDisplay.size)
  const centre=new THREE.Vector3(...glbPointToCar(node.pivot,wb))
  const frame=wheelFrameOf({centre:centre.toArray(),axis:glbDirToCar(node.axis),up:glbDirToCar(node.up)})
  const pivot=createWheelPivot(frame)
  const car=new THREE.Group()
  car.add(pivot)
  const toFrame=p=>new THREE.Vector3(...glbPointToCar(p,wb))
  const glass=corners.map(toFrame)
  const c=glass.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(.25)
  const lift=camera.wheelDisplay.onRim.liftM
  const halfWidth=glass[0].distanceTo(glass[1])*.5
  const halfHeight=glass[1].distanceTo(glass[2])*.5
  const viewpoint=new THREE.Vector3(...driverEyeOf(read,wb))
  assert.ok(viewpoint.distanceTo(toFrame(eye))<.000015,id+' eye')
  assert.ok(new THREE.Vector3(...pose.position).addScaledVector(frame.axis,-lift).distanceTo(c)<.000015,id+' pose')
  if(read.fixed)fixed++
  attachWheelDisplay(car,{year},undefined,pose,read.fixed?null:pivot)
  car.userData.setGear(3)
  const screen=car.getObjectByName('wheel-display')
  assert.ok(screen && screen.parent===(read.fixed?car:pivot),id+' mount')
  for(const angle of checks){
    pivot.userData.turn(angle)
    car.updateMatrixWorld(true)
    const rotation=turnQuaternion(frame,read.fixed?0:angle).invert()
    const position=screen.geometry.attributes.position
    for(let i=0;i<position.count;i++){
      const v=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(screen.matrixWorld)
      v.sub(centre).applyQuaternion(rotation).add(centre).sub(c)
      assert.ok(Math.abs(frame.axis.dot(v)-lift)<.000015,id+' lift')
      assert.ok(Math.abs(frame.right.dot(v))<=halfWidth+.000015,id+' width')
      assert.ok(Math.abs(frame.up.dot(v))<=halfHeight+.000015,id+' height')
    }
  }
  screen.material.map.dispose()
  screen.material.dispose()
  screen.geometry.dispose()
}
delete globalThis.document
assert.ok(rows.length)
console.log(rows.length+' chassis, '+fixed+' dashboard, '+(rows.length-fixed)+' wheel. '+checks.length+' angles per display.')
