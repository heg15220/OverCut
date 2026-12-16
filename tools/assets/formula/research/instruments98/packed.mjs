/** Validate physical LCD corners after packing and meshopt quantization.
 * Read-only. Run check.py --emit first, then pass finished chassis or years.
 */
import assert from 'node:assert/strict'
import {cache,io,read} from '../../pack.mjs'

const filters=new Set(process.argv.slice(2))
const rows=read(cache+'/instruments98-qa/runtime.json')
  .filter(r=>!filters.size || filters.has(String(r.year)) || filters.has(r.id))
assert.ok(rows.length,'No selected chassis in the latest --emit report')

// The four corners of @dash in glTF UV order, after the Blender V flip.
const panel=[[1297,1179],[1541,1179],[1541,991],[1297,991]]
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))

async function scan(row,edition){
  const filename=cache+'/build/'+row.id+'/web/'+row.id+'.'+edition+'.glb'
  const document=await io.read(filename)
  const root=document.getRoot()
  const corners=[[],[],[],[]]
  for(const node of root.listNodes()){
    const mesh=node.getMesh()
    if(!mesh)continue
    let turns=false
    for(let n=node;n;n=n.getParentNode())if(n.getName()==='steering_wheel')turns=true
    const m=node.getWorldMatrix()
    for(const primitive of mesh.listPrimitives()){
      if(!primitive.getMaterial().getName().startsWith('Enamel'))continue
      const uv=primitive.getAttribute('TEXCOORD_0')
      const pos=primitive.getAttribute('POSITION')
      const pair=[],xyz=[]
      for(let j=0;j<uv.getCount();j++){
        const [u,v]=uv.getElement(j,pair)
        const x=u*2048,y=v*2048
        if(x<1296||x>1542||y<990||y>1180)continue
        const k=panel.findIndex(p=>Math.abs(p[0]-x)<.13&&Math.abs(p[1]-y)<.13)
        if(k<0)continue
        assert.equal(turns,!row.steering.fixed,filename+' wrong mesh parent')
        const [a,b,c]=pos.getElement(j,xyz)
        corners[k].push([0,1,2].map(i=>a*m[i]+b*m[i+4]+c*m[i+8]+m[i+12]))
      }
    }
  }
  assert.ok(corners.every(v=>v.length),filename+' missing LCD')
  const error=Math.max(...corners.flatMap((list,i)=>list.map(p=>distance(p,row.corners[i]))))
  assert.ok(error<.00025,filename+' panel moved '+error+' m')
  return error
}

let peak=0
for(const row of rows){
  const meta=read(cache+'/build/'+row.id+'/geometry.json')
  assert.deepEqual(meta.steering,row.steering,row.id+' stale design')
  for(const edition of ['lod0','lod1','lod2','hero']){
    peak=Math.max(peak,await scan(row,edition))
  }
}
console.log(rows.length*4+' GLBs, peak corner displacement '+(peak*1000).toFixed(4)+' mm')
