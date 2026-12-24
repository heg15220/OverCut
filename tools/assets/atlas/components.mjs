// SRS §7.2 RF-3D-02/03 RNF-02/03. Import the original OverCut vegetation
// prototypes, but use surveyed placements and heights from the site model.
import "../engine_loader.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const frontend = new URL("../../../overcut/frontend/", import.meta.url);
const atlas = new URL("src/modules/overcutManager/three/atlas/", frontend);
const THREE = await import(new URL("node_modules/three/build/three.module.js", frontend));
const { seededStream } = await import(new URL("../crowd/crowdModel.js", atlas));
import { treeMap } from "./botany.mjs";
import { treePrototype } from "./sprayBake.mjs";
const { batchesFor } = await import(new URL("surroundingsLayout.js", atlas));

export function mappedForest(survey) {
  const group = new THREE.Group();
  group.name = "atlas-surroundings";
  const { batch, finish } = batchesFor(group);
  const random = seededStream("atlas-canopy:"+survey.id);
  const stem = batch("atlas-trunks",new THREE.CylinderGeometry(0.0045,0.0175,1,7,1,true),
    new THREE.MeshStandardMaterial({roughness:0.98,map:treeMap("bark")}));
  const leaves = new Map();
  for (const [x,z,y,height,diameter,species,colour] of survey.trees) {
    if (!leaves.has(species)) {
      const {geometry,texture}=treePrototype(species);
      const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
        map:texture,alphaTest:.32,roughness:.89});
      leaves.set(species,batch("atlas-"+species,geometry,mat,true));
    }
    const plot = {x,y,z,yaw:random()*Math.PI*2};
    const top = species==="palm" ? .735 : species==="conifer" ? .934 : .682;
    stem(plot,"#785e47",0,height*(top-.2)/2,0,height,height*(top+.2),height);
    const scale = diameter/(species==="conifer"?.446:species==="broad"?.955:.863);
    // Compensate for leaf reflectance. The original photograph already
    // includes self-shadowing and records a whole canopy from above.
    const tint = new THREE.Color(colour).multiplyScalar(2.25);
    leaves.get(species)(plot,tint,0,0,0,scale,height,scale);
  }
  finish();
  group.userData.dispose = () => {
    for(const item of group.children) {
      item.dispose?.();
      item.geometry.dispose();
      item.material.map?.dispose();
      item.material.dispose();
    }
    group.clear();
  };
  return group;
}

// Blender receives one reusable prototype per batch and a compact attribute
// stream. Its Geometry Nodes keep the objects editable without 10k datablocks.
export function instanceStream(mesh,dir) {
  const count=mesh.count;
  const data = new Float32Array(count*10);
  const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
  const euler = new THREE.Euler(), matrix = new THREE.Matrix4();
  const axes = new THREE.Matrix4().makeRotationX(Math.PI/2), inverse = axes.clone().invert();
  for(let i=0;i<count;i++) {
    mesh.getMatrixAt(i,matrix);
    matrix.premultiply(axes).multiply(inverse).decompose(position,rotation,scale);
    position.toArray(data,i*10);
    euler.setFromQuaternion(rotation,"XYZ");
    data.set([euler.x,euler.y,euler.z],i*10+3);
    scale.toArray(data,i*10+6);
    data[i*10+9]=i;
  }
  writeFileSync(join(dir,mesh.name+".instances"),data);
  if(mesh.instanceColor)writeFileSync(join(dir,mesh.name+".colors"),mesh.instanceColor.array);
  return {name:mesh.name,count,colour:!!mesh.instanceColor};
}

// The Python writer stores vertices read back from Blender after construction.
// Preserve indexed meshes, UV seams, and hard edges without a second decimator.
export function fromBlender(dir,info) {
  const geo=new THREE.BufferGeometry();
  const read=(suffix,Type)=>{
    const bytes=readFileSync(join(dir,info.name+"."+suffix));
    return new Type(bytes.buffer,bytes.byteOffset,bytes.byteLength/Type.BYTES_PER_ELEMENT);
  };
  for (const key of ["position","normal","uv","color"]) {
    if(!info[key])continue;
    const array=read(key,Float32Array),size=key==="uv"?2:3;
    if(!array.every(Number.isFinite)||array.length!==info.vertices*size)throw Error(info.name+" "+key);
    geo.setAttribute(key,new THREE.BufferAttribute(array,size));
  }
  geo.setIndex(new THREE.BufferAttribute(read("index",Uint32Array),1));
  if (!geo.index.array.every(i=>i<info.vertices))throw Error(info.name+" invalid triangles");
  const mat=new THREE.MeshStandardMaterial({
    roughness:info.roughness,metalness:info.metalness,vertexColors:!!info.color,
    side:info.name==="atlas-expo-ceiling"?THREE.FrontSide:THREE.DoubleSide,
  });
  if(info.map){
    if(info.map==="wire.png"||info.map==="fence.png")mat.alphaTest=.36;
    mat.map=new THREE.Texture();
    mat.map.colorSpace=THREE.SRGBColorSpace;
    mat.map.userData.blenderFile=join(dir,info.map);
    if(info.repeat)mat.map.wrapS=mat.map.wrapT=THREE.RepeatWrapping;
  }
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name=info.name;
  mesh.castShadow=info.shadow;
  mesh.receiveShadow=true;
  return mesh;
}
