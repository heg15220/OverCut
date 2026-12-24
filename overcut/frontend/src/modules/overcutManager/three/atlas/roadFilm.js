/**
 * RF-3D-02/03/04, RF-SIM-10/11, RNF-02/05/07, SRS §7.2.
 * Attach the simulation's lap × lateral field to surveyed road vertices.
 * Two roads at the same XZ can belong to very different parts of a lap.
 * Preserve the GLB and the save's path. Only material attributes change.
 */
import * as THREE from "three";
import { gridOf, lineAt } from "../../engine/trackData";
import { laneGeometry, trackShareAt } from "../../engine/sim/pitLane";
import atlasPits from "../../data/balance/atlas-pits.json";
import { enableWetSurface, patchWetShader, puddleField, sectorCoordOf } from "../rain/wetSurface";
import { framesFor } from "./roadTerrain";
import { extendGridPaint, ribbonFrames, visitRoadSections } from "./road";
import { applyUsage } from "./usage";

const names = ["aOcLat", "aOcLine", "aOcSector", "aOcLowL", "aOcLowR", "aOcLap", "aAtBend"];

// The service deck's UVs are metric. U is station / 14, V goes from
// trackside to the garage edge even in left-hand pits. Use the runoff
// water on that side, not the dry racing line or a neighbouring hairpin.
// The field wraps vertically: do not interpolate from .999 to .001.
function pitCoordinates(site, circuit, road, batches, field) {
  const pit = circuit.pit;
  if (site.id === 74 || !pit?.atlas || !atlasPits[pit.kind]?.width || !(pit.path?.length >= 2)) return;
  const lane = laneGeometry(circuit);
  if (!(lane.total > 0 && lane.lineS > 0 && lane.total > lane.lineS)) return;
  const side = pit.side, { distShare } = circuit;
  const lows = side < 0 ? field.left : field.right;
  for (const kind of ["pit-lane", "pit-paint"]) {
    const mesh = road.getObjectByName("atlas-" + kind);
    const uv = mesh?.geometry?.attributes.uv;
    if (!mesh?.material?.isMeshStandardMaterial || !uv || uv.count !== mesh.geometry.attributes.position.count) continue;
    const values = new Float32Array(uv.count * names.length);
    let offset = 0, first = Infinity, last = -Infinity;
    for (let j = 0; j < uv.count; j++) {
      const along = uv.getX(j) * 14, cross = uv.getY(j);
      if (!(along >= -0.01 && along <= lane.total + 0.3 && cross >= -0.001 && cross <= 1.001)) break;
      first = Math.min(first, along);
      last = Math.max(last, along);
      const share = trackShareAt(lane, Math.min(lane.total, Math.max(0, along)));
      const lap = share % 1;
      let a = 0, b = distShare.length - 1;
      while (b > a + 1) {
        const mid = (a + b) >> 1;
        if (distShare[mid] <= lap) a = mid;
        else b = mid;
      }
      const t = (lap - distShare[a]) / (distShare[b] - distShare[a] || 1);
      const low = lows[a] + (lows[b % lows.length] - lows[a]) * t;
      values[offset] = side * (site.width * 0.5 + cross * atlasPits[pit.kind].width);
      values[offset + 2] = sectorCoordOf(lap, circuit.sectors);
      values[offset + 3] = values[offset + 4] = low;
      values[offset + 5] = share;
      offset += names.length;
    }
    // Older exports have no station chart on the paint. A repeating
    // albedo-only chart must not be interpreted as a complete route.
    if (offset === values.length && last - first > 14) batches.set(kind, { mesh, values, index:offset });
  }
}

// RF-3D-03. Blender kerbs are separate cast blocks, with no row correspondence
// to the procedural strip. Project each vertex onto a nearby 3D segment, so
// that an overpass does not take the rain field of the road underneath it.
function blockCoordinates(frames, circuit, mesh, field) {
  const p = mesh.geometry.attributes.position;
  const stride = names.length;
  const values = new Float32Array(p.count * stride);
  const bins = new Map();
  const cell = 20;
  const key = (x,z) => x*65536 + z;
  for (let i=0; i<frames.length-1; i++) {
    const a=frames[i], b=frames[i+1];
    const pad = Math.max(a.half,b.half)+4;
    for (let x=Math.floor((Math.min(a.x,b.x)-pad)/cell); x<=Math.floor((Math.max(a.x,b.x)+pad)/cell); x++) {
      for (let z=Math.floor((Math.min(a.z,b.z)-pad)/cell); z<=Math.floor((Math.max(a.z,b.z)+pad)/cell); z++) {
        const k=key(x,z);
        if (!bins.has(k)) bins.set(k,[]);
        bins.get(k).push(i);
      }
    }
  }
  const v = new THREE.Vector3();
  mesh.updateMatrix();
  for (let j=0; j<p.count; j++) {
    const {x,y,z}=v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrix);
    const candidates = bins.get(key(Math.floor(x/cell),Math.floor(z/cell)));
    if (!candidates) return null;
    let best=Infinity, i=0, t=0, lat=0;
    for (const k of candidates) {
      const a=frames[k], b=frames[k+1], dx=b.x-a.x, dz=b.z-a.z;
      const f=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz || 1)));
      const u=x-a.x-f*dx, w=z-a.z-f*dz;
      const cross=u*(a.nx+f*(b.nx-a.nx))+w*(a.nz+f*(b.nz-a.nz));
      const h=y-a.y-f*(b.y-a.y)-cross*(a.slope+f*(b.slope-a.slope));
      const d=u*u+w*w+h*h;
      if (d<best) { best=d; i=k; t=f; lat=cross; }
    }
    const mix = arr => arr[i] + t*(arr[(i+1)%arr.length]-arr[i]);
    const share=mix(circuit.distShare), off=j*stride;
    values[off]=lat;
    values[off+1]=lineAt(circuit,share).line;
    values[off+2]=sectorCoordOf(share,circuit.sectors);
    values[off+3]=mix(field.left);
    values[off+4]=mix(field.right);
    values[off+5]=share;
    values[off+6]=frames[i].bend+t*(frames[i+1].bend-frames[i].bend);
  }
  return {mesh,values,index:values.length};
}

// A 3D metre of inclined ribbon is not a metre on the saved XZ path.
// Convert by station, proportionally inside each individual segment.
export function roadCoordinates(site, circuit, road, slots) {
  const frames = framesFor(site);
  const visible = ribbonFrames(site, frames);
  extendGridPaint(site, road, slots, { frames, visible });
  const n = frames.length - 1;
  const { distShare } = circuit;
  const field = puddleField({ ...circuit, elevation: site.points.map(p => p[1]) });
  const batches = new Map();
  const stride = names.length;
  const strip = (name, section, period, rows = visible) => {
    const mesh = road.getObjectByName("atlas-" + name);
    if (!mesh?.geometry.attributes.position || !mesh.material?.isMeshStandardMaterial) return;
    if (!batches.has(name)) {
      const count = mesh.geometry.attributes.position.count;
      batches.set(name, { mesh, values: new Float32Array(count * stride), index: 0 });
    }
    const batch = batches.get(name);
    let i = 0;
    // Tiny boxes near the end of the lap do not need a full forward scan.
    if (rows !== visible && rows[0].distance > frames[n].distance / 2) {
      i = n - 1;
      while (i > 0 && rows[0].distance < frames[i].distance) i--;
    }
    rows.forEach((f, row) => {
      while (i < n - 1 && f.distance >= frames[i + 1].distance) i++;
      const a = frames[i], b = frames[i + 1];
      const t = (f.distance - a.distance) / (b.distance - a.distance || 1);
      const share = distShare[i] + (distShare[i + 1] - distShare[i]) * t;
      const line = lineAt(circuit, share).line;
      const low = arr => arr[i] + (arr[(i + 1) % n] - arr[i]) * t;
      const sector = sectorCoordOf(share, circuit.sectors);
      const left = low(field.left), right = low(field.right);
      const bend = a.bend + (b.bend - a.bend) * t;
      for (const [offset] of section(f, row)) {
        const { values } = batch;
        const k = batch.index;
        values[k] = offset;
        values[k + 1] = line;
        values[k + 2] = sector;
        values[k + 3] = left;
        values[k + 4] = right;
        values[k + 5] = share;
        values[k + 6] = bend;
        batch.index += stride;
      }
    });
  };
  visitRoadSections(site, visible, road, strip);
  const kerb = batches.get("kerb");
  if (site.kind === "road" && kerb && kerb.index !== kerb.values.length) {
    const cast = blockCoordinates(frames, circuit, kerb.mesh, field);
    if (cast) batches.set("kerb", cast);
  }
  pitCoordinates(site, circuit, road, batches, field);
  const materials = new Map();
  // A stale export must never sample another lane or another surface's
  // attributes. Keep its original dry material if its topology differs.
  const valid = new Set();
  const invalid = new Set();
  for (const { mesh, values, index } of batches.values()) {
    if (index && index === values.length) valid.add(mesh.material);
    else invalid.add(mesh.material);
  }
  for (const [kind, { mesh, values }] of batches) {
    if (!valid.has(mesh.material) || invalid.has(mesh.material)) continue;
    const buffer = new THREE.InterleavedBuffer(values, stride);
    names.forEach((name, k) => mesh.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 1, k)));
    if (!materials.has(mesh.material)) materials.set(mesh.material, kind);
  }
  return materials;
}

// Share one small GPU texture and one upload per weather sample. All the
// materials are owned by this single race and released with the GLB.
function shareFilm(material, uniforms) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    patchWetShader(shader, uniforms);
  };
  material.customProgramCacheKey = () => key + "|atlas-film";
  material.needsUpdate = true;
}

export function raceSurface(site, circuit, road, slots) {
  const batches = roadCoordinates(site, circuit, road, slots);
  const grid = gridOf(circuit);
  let film;
  for (const [material, kind] of batches) {
    if (film) shareFilm(material, film.uniforms);
    else film = enableWetSurface(material);
    if (kind === "asphalt" || kind === "dirt") applyUsage(material, kind, circuit, grid, slots);
  }
  return site.id === 74 ? null : film;
}
