// SRS §7.2 RF-3D-02/03 RNF-02/03. Authoritative cross sections for the
// offline Blender scene. Coordinates match the engine's X east / Z south.
import "../engine_loader.mjs";
import {detailGrid} from "./elevation/index.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("../.cache/atlas-stage/", import.meta.url));
const manager = new URL("../../../overcut/frontend/src/modules/overcutManager/",import.meta.url);
const { roadProfile } = await import(new URL("three/atlas/roadTerrain.js",manager));
const { buildRoad, ribbonFrames } = await import(new URL("three/atlas/road.js",manager));
const read = p => JSON.parse(readFileSync(join(root,"data",p+".json")));
const ids = process.argv.slice(2).map(Number);
for (const row of read("atlasCatalog")) {
  if (!row.available || (ids.length && !ids.includes(row.id))) continue;
  const dir = join(root,"scene",String(row.id));
  mkdirSync(dir,{recursive:true});
  const site = {...row,...read("atlas/"+row.id)};
  const {grid,frames}=roadProfile(site);
  const {heights,...bounds}=grid;
  writeFileSync(join(dir,"grid.bin"),heights);
  writeFileSync(join(dir,"detail.f32"),await detailGrid(site));
  const section=f=>[f.x,f.z,f.y,f.nx,f.nz,f.slope,f.left,f.right,Number(!!f.bridge),f.distance,f.half];
  const visible=ribbonFrames(site);
  writeFileSync(join(dir,"frames.json"),JSON.stringify({grid:bounds,frames:frames.map(section),ribbons:visible.map(section)}));
  const road=buildRoad(site,visible);
  const skirt=road.getObjectByName("atlas-shoulder").geometry;
  writeFileSync(join(dir,"verge.f32"), skirt.attributes.position.array);
  writeFileSync(join(dir,"verge.u32"), Uint32Array.from(skirt.index.array));
  for (const mesh of road.children) {
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
  }
}
