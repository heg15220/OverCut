/** RF-3D-03/04 RF-SIM-10 RNF-05/07 SRS §7.2.
 * Cast against the actual installed GLB in a browser using the same
 * field, tyre profile, first grid row, lens and lamp alignment as Race3D.
 */
import * as THREE from "three";
import { loadSite } from "manager/components/atlas/atlasData";
import { atlasRace } from "manager/engine/customSeason";
import { circuitFor } from "manager/engine/venue";
import { gridSlotOf, positionAt } from "manager/engine/trackData";
import { loadAtlasRace } from "manager/three/atlas/race";
import { buildHeightField, loadCircuitAsset } from "manager/three/assets/assetCircuit";
import { circuitAssetFor } from "manager/three/assets/manifest";
import { roadSurfaceSampler } from "manager/three/assets/roadHeight";
import { roadProfileLoader } from "manager/data/circuits/roadProfiles";
import { detailCircuit } from "manager/three/circuitDetail";
import { gantryCorrection, gantryLightPoints, gantryShareOf, scriptShot, setGantryShift } from "manager/three/cameras";
import { createRenderer } from "manager/three/studio";

const renderer = createRenderer(document.querySelector("canvas"));

window.inspectGrid = async id => {
  const asset = typeof id === "string" && circuitAssetFor({splineId:id});
  const circuit = asset ? circuitFor({layoutId:id, circuit:asset.circuitRef},asset.validFrom)
    : circuitFor(atlasRace(await loadSite(id)), 2014);
  if (asset && circuit.splineId !== id) throw Error("Wrong layout for "+id);
  const model = asset ? await loadCircuitAsset(asset, renderer, circuit)
    : await loadAtlasRace(circuit, renderer, () => false, 22);
  const profile = id === "yeongam-1" && await roadProfileLoader(id)?.();
  if (profile) model.heightAt = roadSurfaceSampler(profile.default || profile, circuit);
  if (!model) throw Error("No GLB for " + id);
  if (asset) model.detail = detailCircuit(model.scene,{id,renderer,quality:"high",circuit});
  const {scene, spline, heightAt, detail} = model;
  try {
    let roadVertices = 0;
    for (const mesh of asset ? [] : scene.getObjectByName("atlas-road").children) {
      if (!/^atlas-(asphalt|dirt|paint|kerb|extra-grid)$/.test(mesh.name)) continue;
      const {aOcLap:lap,position} = mesh.geometry.attributes;
      if (!lap || lap.count !== position.count || !lap.data.array.every(Number.isFinite))
        throw Error("Incomplete or non-finite road field "+id+" "+mesh.name);
      for (let k=0; k<lap.count; k++) {
        const s=lap.getX(k);
        if (s<0 || s>1) throw Error("Off-lap surface "+id+" "+mesh.name);
      }
      roadVertices += lap.count;
    }
    const field = await buildHeightField(scene, spline.points, {yieldTo:async()=>{}});
    if (!field) throw Error("No field for " + id);
    setGantryShift(circuit,0);
    const shot = aspect => scriptShot("startEnd",{y:0},circuit,{world:{field,heightAt,startScene:scene},gridCount:22,aspect});
    const {shift, drop} = gantryCorrection(circuit,shot(16/9).pos,scene,heightAt);
    if (shift || drop) setGantryShift(circuit,shift,drop);
    const normal = shot(16/9);
    const eye = normal.pos;
    const ray = new THREE.Raycaster();
    const blockers = [];
    const elements = [];
    scene.traverse(m => {
      if (m.isMesh && m.visible && !m.userData.cameraCutaway) elements.push(m);
    });
    const check = (v, name) => {
      const delta = v.clone().sub(eye);
      ray.far = delta.length() - 0.1;
      ray.set(eye,delta.normalize());
      const hit = ray.intersectObjects(elements,false)[0];
      if (hit) blockers.push([name,hit.object.name,Math.round(hit.distance*10)/10]);
      return v;
    };
    const probes = [];
    const lamps = gantryLightPoints(circuit,heightAt(gantryShareOf(circuit)));
    for (const {x,y,z,index} of lamps) probes.push(check(new THREE.Vector3(x,y,z), "light"+index));
    for (const slot of [0,1]) {
      const {P,lat,axis}=gridSlotOf(circuit,slot);
      const car = positionAt(circuit,P,lat);
      for (const shoulder of [-0.9,0,0.9]) {
        const p = positionAt(circuit,P,lat+shoulder);
        const y = heightAt(P,axis+shoulder);
        probes.push(check(new THREE.Vector3(p.x,y+0.32,p.y),"wheel"+slot+"@"+shoulder));
      }
      probes.push(check(new THREE.Vector3(car.x,heightAt(P,axis)+0.91,car.y),"head"+slot));
    }
    const edge = [];
    for (const aspect of [16/9,21/9,4/3,9/16]) {
      const s = shot(aspect);
      const camera = new THREE.PerspectiveCamera(s.fov,aspect,0.1,10000);
      camera.position.copy(s.pos);
      camera.lookAt(s.look);
      camera.updateMatrixWorld(true);
      const max = Math.max(...probes.map(p=>{
        const ndc = p.clone().project(camera);
        return Math.max(Math.abs(ndc.x),Math.abs(ndc.y));
      }));
      edge.push(Math.round(max * 1000)/1000);
    }
    return { id, ...normal.startEnd, blockers, edge, roadVertices };
  } finally {
    detail?.dispose();
  }
};
window.releaseScene = () => renderer.dispose();
