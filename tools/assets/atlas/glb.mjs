// SRS §7.2 RF-3D-01/02/03 RNF-02/03/04. Export the same local metre frame
// used by the viewer. No second tessellator and no projection round-trip.
import "../engine_loader.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, basename } from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";

const frontend = new URL("../../../overcut/frontend/", import.meta.url);
const manager = new URL("src/modules/overcutManager/", frontend);
const { buildRoad, ribbonFrames } = await import(new URL("three/atlas/road.js", manager));
const { mappedForest, instanceStream, fromBlender } = await import("./components.mjs");
const { Matrix4, Vector3, Quaternion, DoubleSide, RepeatWrapping } = await import(
  new URL("node_modules/three/build/three.module.js", frontend)
);
const cache = fileURLToPath(new URL("../.cache/atlas-models/", import.meta.url));
const stage = fileURLToPath(new URL("../.cache/atlas-stage/",import.meta.url));
const data = join(stage,"data");
const permanent = JSON.parse(readFileSync(new URL("./trackside/permanent.json", import.meta.url)));
const destination = join(stage,"web");
const foundation=process.argv.includes("--foundation");
const ktx = process.env.TOKTX || fileURLToPath(new URL("../.cache/ktx/bin/toktx.exe", import.meta.url));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const catalog = JSON.parse(readFileSync(join(data, "atlasCatalog.json"))).filter((e) => e.available);
const io = new NodeIO()
  .registerExtensions([EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

// A lossless PNG edition remains importable by DCC tools without Basis or
// meshopt support. KTX2 is encoded once per unique tile for the web edition.
function publishTile(part, file) {
  // Jobs generating the same shared texture can finish in any order.
  // Never read a partial KTX2 or PNG from another process.
  try { renameSync(part, file); }
  catch (error) {
    if (!existsSync(file) || !readFileSync(file).equals(readFileSync(part))) throw error;
    unlinkSync(part);
  }
}
async function image(map, rdo = 0) {
  const source=map.userData?.blenderFile;
  const {width,height,data:pixels}=source?{data:readFileSync(source)}:map.image;
  const linear = map.colorSpace !== "srgb";
  const key = join(cache, "tiles", digest(pixels) + (linear ? "-linear" : "-srgb"));
  // Rate-distortion pass for the aerial photograph of venues that would
  // otherwise exceed RNF-03. Resolution is untouched.
  const suffix = rdo === 0.6 ? "-rdo" : rdo ? "-rdo-" + rdo : "";
  const packed = key + suffix + ".ktx2";
  if(!existsSync(key+".png")){
    const raw = { width, height, channels: 4 };
    const png = source ? pixels : await sharp(pixels, { raw }).png().toBuffer();
    const part=key+"."+process.pid+".png";
    writeFileSync(part,png);
    publishTile(part,key+".png");
  }
  if(!foundation && !existsSync(packed)){
    const part=key+"."+process.pid+".ktx2";
    execFileSync(
      ktx,
      [
        "--t2",
        "--encode",
        "uastc",
        "--uastc_quality",
        source ? "1" : "2",
        ...(rdo ? ["--uastc_rdo_l", String(rdo)] : []),
        "--threads",
        source ? "3" : "1",
        "--zcmp",
        "5",
        "--genmipmap",
        "--assign_oetf",
        "srgb",
        part,
        key + ".png",
      ],
      { windowsHide: true },
    );
    publishTile(part,packed);
  }
  return { key, packed };
}

async function make(site, aerialRdo) {
  const dir=join(stage,"scene",String(site.id));
  const read=name=>JSON.parse(readFileSync(join(dir,name+".json")));
  const survey=read("survey");
  const constructed=foundation?null:read("blender");
  if(site.id!==survey.id || (constructed&&constructed.id!==site.id)) throw Error("Site mismatch");
  if(!foundation) {
    if(JSON.stringify(constructed.inputs)!==JSON.stringify(survey.sources))throw Error("Stale Blender model "+site.id);
    const bytes=readFileSync(join(dir,"canopy.f32"));
    if(bytes.length!==survey.trees.length*4)throw Error("Stale canopy "+site.id);
    survey.trees.forEach((point,i)=>{point[2]=bytes.readFloatLE(i*4);});
  }
  const visible = ribbonFrames(site);
  const rows = read("frames").ribbons;
  if (!rows || rows.length !== visible.length || rows.some(([x,z],i)=> x!==visible[i].x || z!==visible[i].z))
    throw Error("Run frames.mjs again for " + site.id);
  const road = buildRoad(site,visible), scenery = mappedForest(survey);
  if(survey.soilRGB){
    const map=road.getObjectByName("atlas-dirt").material.map;
    const {data,width,height}=map.image;
    const shift=survey.soilRGB.map((v,k)=>v-[170,121,77][k]);
    // Cross-raked clay and compacted wheel lines, periodic along the lap.
    for(let i=0;i<width*height;i++){
      const u=(i%width+.5)/width, v=(Math.floor(i/width)+.5)/height;
      const t=2*Math.PI, phase=t*(u*68+v*3+.6*Math.sin(t*v));
      const groove=Math.pow(Math.max(0,Math.sin(phase)),8);
      const grit=groove*(3+7*Math.abs(u-.5)) + 2.2*Math.sin(t*(5*u-v));
      for(let k=0;k<3;k++) data[i*4+k]=Math.max(0,Math.min(255,Math.round(data[i*4+k]+shift[k]-grit)));
    }
  }
  const transfers=[];
  // The georeferenced apron and relief, barriers, buildings, water and
  // bleachers are authored in Blender. Keep the shared driving strip.
  for(const old of [...road.children]){
    // Kerbs of a surveyed course are authored in Blender, unit by unit.
    if(/^atlas-(asphalt|dirt|kerb|paint)$/.test(old.name)&&!((site.kerbs||permanent[site.id])&&old.name==="atlas-kerb"))continue;
    old.removeFromParent();
    old.dispose?.();
    old.material.map?.dispose();
    old.material.dispose();
    old.geometry.dispose();
  }
  for(const info of constructed?.meshes||[]){
    (info.group==="road"?road:scenery).add(fromBlender(dir,info));
  }
  const doc = new Document(),
    buffer = doc.createBuffer();
  const scene = doc.createScene(site.name);
  doc.getRoot().setDefaultScene(scene);
  doc.getRoot().getAsset().copyright =
    "OverCut | © OpenStreetMap contributors, Overture Maps Foundation and contributors, OpenMapTiles. "+survey.source+" / "+site.elevationSource+". See atlas-credits.txt";
  scene.setExtras({
    atlasId: site.id,
    lat: site.lat,
    lon: site.lon,
    heightBase: site.heightBase,
    closed: site.closed,
    geometrySource: site.geometrySource,
    stands: constructed?.stands||[],
    source:survey.source,
    construction:constructed?.stats,
    registration:survey.sources,
    build:constructed?.version,
  });
  const instancing = foundation?null:doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
  const images = [], byFile=new Map();
  const attr = (array, size) =>
    doc
      .createAccessor()
      .setBuffer(buffer)
      .setType(["", "SCALAR", "VEC2", "VEC3", "VEC4"][size])
      .setArray(array);
  const rgb = (array) =>
    attr(
      Uint8Array.from(array, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)),
      3,
    ).setNormalized(true);
  const v = new Vector3(),
    s = new Vector3(),
    q = new Quaternion(),
    m = new Matrix4();
  let triangles = 0,
    instances = 0;
  async function add(mesh, parent, name = mesh.name) {
    const geo = mesh.geometry,
      mat = mesh.material;
    const { position, normal, color, uv } = geo.attributes;
    if (!position?.count) return;
    const material = doc
      .createMaterial(name)
      .setDoubleSided(mat.side === DoubleSide)
      .setBaseColorFactor([...mat.color.toArray(), mat.opacity])
      .setMetallicFactor(mat.metalness ?? 0)
      .setRoughnessFactor(mat.roughness ?? 0.91);
    if (mat.alphaTest) material.setAlphaMode("MASK").setAlphaCutoff(mat.alphaTest);
    if (mat.map) {
      const layer = basename(mat.map.userData?.blenderFile || "");
      const secondary = ["apron.png", "wall.png", "distance.png", "glazed.png"].includes(layer);
      const rate = layer === "ortho.png" ? aerialRdo : secondary && aerialRdo === 6 ? 3 : 0;
      const { key: file, packed } = await image(mat.map, rate);
      let tex = byFile.get(file);
      if(!tex){
        tex = doc.createTexture(name).setMimeType("image/png").setImage(readFileSync(file + ".png"));
        images.push({ tex,packed });
        byFile.set(file,tex);
      }
      material.setBaseColorTexture(tex);
      material
        .getBaseColorTextureInfo()
        .setWrapS(mat.map.wrapS === RepeatWrapping ? 10497 : 33071)
        .setWrapT(mat.map.wrapT === RepeatWrapping ? 10497 : 33071)
        .setMinFilter(9987)
        .setMagFilter(9729);
    }
    const prim = doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute("POSITION", attr(position.array, 3));
    if (geo.index) prim.setIndices(attr(geo.index.array, 1));
    if (normal) {
      const normals = normal.array.slice();
      // Closed kerb transitions can collapse a row into a single point.
      for (let i = 0; i < normals.length; i += 3) {
        v.fromArray(normals, i);
        if (v.lengthSq() < 1e-12) v.set(0, 1, 0);
        v.normalize().toArray(normals, i);
      }
      prim.setAttribute("NORMAL", attr(normals, 3));
    }
    if (color) prim.setAttribute("COLOR_0", rgb(color.array));
    // Service marks carry the same station chart as the pavement so
    // both surfaces can use the live rainfall field across the line.
    if (uv && (mat.map || name === "atlas-pit-paint")) prim.setAttribute("TEXCOORD_0", attr(uv.array, 2));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
    const planes = mat.map?.userData.canopyPlanes;
    node.setExtras({ castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow,
      ...(planes && !foundation ? { canopyPlanes: planes } : {}) });
    parent.addChild(node);
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    triangles += ((geo.index?.count || position.count) / 3) * count;
    instances += count;
    if (!mesh.isInstancedMesh) return;
    if(foundation){
      transfers.push(instanceStream(mesh,dir));
      return;
    }
    const translation = new Float32Array(count * 3),
      scale = new Float32Array(count * 3),
      rotation = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(v, q, s);
      v.toArray(translation, i * 3);
      q.normalize().toArray(rotation, i * 4);
      s.toArray(scale, i * 3);
    }
    const batch = instancing
      .createInstancedMesh()
      .setAttribute("TRANSLATION", attr(translation, 3))
      .setAttribute("ROTATION", attr(rotation, 4))
      .setAttribute("SCALE", attr(scale, 3));
    if (mesh.instanceColor) batch.setAttribute("_COLOR_0", attr(mesh.instanceColor.array, 3));
    node.setExtension("EXT_mesh_gpu_instancing", batch);
  }
  try {
    for (const group of [road, scenery]) {
      const parent = doc.createNode(group.name);
      scene.addChild(parent);
      for (const item of group.children) if (item.isMesh) await add(item, parent);
    }
    if(foundation){
      const base=await io.writeBinary(doc);
      writeFileSync(join(dir,"foundation.glb"),base);
      writeFileSync(join(dir,"inputs.json"),JSON.stringify({transfers,sha256:digest(base),sources:survey.sources}));
      return {bytes:base.length,maxDeviationM:"input"};
    }
    const filename =
      String(site.id).padStart(3, "0") +
      "-" +
      site.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/-$/, "") +
      ".glb";
    const master = await io.writeBinary(doc);
    writeFileSync(join(stage, "masters", filename), master);
    // Las Vegas, Valencia and Porto have dense skylines. Limit only the web
    // scenery's mantissa to a 1/256 m grid (under 2 mm per axis). Shared
    // corners snap to identical values. Never touch the road or pit deck.
    if (site.id === 160 || site.id === 163 || site.id === 248 || permanent[site.id]) {
      for (const mesh of doc.getRoot().listMeshes()) {
        const dense = site.id === 248 && /^atlas-(concrete|steel)/.test(mesh.getName());
        if (!dense && !/^atlas-(city-|relief-|street-|fence-|wall-|infrastructure-|masonry|towers|glazed|district|roofline|windows|frames|grandstands|stand-|sidewalk|access|hills)/.test(mesh.getName())) continue;
        const prim = mesh.listPrimitives()[0];
        const xyz = prim.getAttribute("POSITION").getArray();
        for (let i = 0; i < xyz.length; i++) xyz[i] = Math.round(xyz[i] * 256) / 256;
        // Quantize the decorative normals to 12 fractional bits. The
        // maximum change in unit length is sqrt(3)/8192.
        const normals = prim.getAttribute("NORMAL")?.getArray();
        if (normals) for (let i = 0; i < normals.length; i++) normals[i] = Math.round(normals[i] * 4096) / 4096;
      }
    }
    for (const { tex, packed } of images) {
      const payload = readFileSync(packed);
      // A KTX2 decoder alone accepts partial blocks, but D3D11 rejects
      // BCn uploads whose base dimensions are not both multiples of 4.
      const width = payload.readUInt32LE(20), height = payload.readUInt32LE(24);
      if (!width || !height || width % 4 || height % 4) {
        throw Error(`${filename}: ${tex.getName()} invalid KTX2 extent ${width}x${height}`);
      }
      tex.setMimeType("image/ktx2").setImage(payload);
    }
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const bytes = await io.writeBinary(doc);
    if (bytes.length > 60000000) throw Error("RNF-03 " + filename + " " + bytes.length);
    const deviation = await verify(site, bytes);
    writeFileSync(join(destination, filename), bytes);
    return {
      path: "circuits/atlas/" + filename,
      bytes: bytes.length,
      sha256: digest(bytes),
      triangles,
      instances,
      textures: images.length,
      maxDeviationM: Math.ceil(deviation * 10000) / 10000,
      build:constructed.version,
    };
  } finally {
    scenery.userData.dispose();
    for (const mesh of road.children) {
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
  }
}

// Verify the decoded payload, including every longitudinal row of mixed
// pavement, rather than trusting the generator's in-memory source geometry.
async function verify(site, bytes) {
  const decoded = await io.readBinary(bytes);
  const root = decoded.getRoot();
  if (root.getDefaultScene().getExtras().atlasId !== site.id) throw Error("Wrong site " + site.id);
  const rows = new Map();
  for (const mesh of root.listMeshes()) {
    const prim = mesh.listPrimitives()[0],
      pos = prim.getAttribute("POSITION");
    if (!pos.getArray().every(Number.isFinite)) throw Error("Invalid coordinates " + mesh.getName());
    if (!/^atlas-(asphalt|dirt)$/.test(mesh.getName())) continue;
    for (let i = 1; i < pos.getCount(); i += 3) {
      const [x, y, z] = pos.getElement(i, []);
      const left = pos.getElement(i - 1, []),
        right = pos.getElement(i + 1, []);
      const mid = left.map((v, k) => (v + right[k]) / 2);
      if (Math.hypot(mid[0] - x, mid[1] - y, mid[2] - z) > 0.01) throw Error("Off-centre deck");
      rows.set([x.toFixed(2), z.toFixed(2)].join("/"), mid);
    }
  }
  let max = 0;
  for (const [x, y, z] of site.points) {
    const p = rows.get([x.toFixed(2), z.toFixed(2)].join("/"));
    if (!p) throw Error("Missing row " + site.id + " " + x + " " + z);
    max = Math.max(max, Math.hypot(x - p[0], y - p[1], z - p[2]));
  }
  if (max > 0.01) throw Error("SRS §7.2 " + site.name);
  return max;
}

for (const folder of [destination, join(stage, "masters"), join(cache, "tiles")])
  mkdirSync(folder, { recursive: true });
// Compress aerial imagery first, then secondary textures for the largest
// scenes. Preserve dimensions, geometry, signs and the Blender/PNG originals.
const initialRdo = new Map([[4, .6], [47, .6], [158, 6], [160, 2.5], [163, 6]]);
const ids = process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number);
const models = {};
for (const entry of catalog) {
  if (ids.length && !ids.includes(entry.id)) continue;
  const site = { ...entry, ...JSON.parse(readFileSync(join(data, "atlas", entry.id + ".json"))) };
  let item;
  for (const rate of [0, .6, 2.5, 6]) {
    if (rate < (initialRdo.get(site.id) || 0)) continue;
    try { item = await make(site, rate); break; }
    catch (error) {
      if (foundation || rate === 6 || !/^RNF-03 /.test(error.message)) throw error;
      console.warn(error.message, "retrying with stronger aerial RDO");
    }
  }
  models[entry.id] = item;
  if(!foundation)writeFileSync(join(stage,"scene",String(site.id),"web.json"),JSON.stringify(item));
  console.log(entry.id,entry.name,item.bytes,item.maxDeviationM);
}
if (!ids.length && !foundation) {
  const hash = digest(JSON.stringify(models)).slice(0, 16);
  writeFileSync(
    join(data, "atlasModels.json"),
    JSON.stringify({ hash, author: "OverCut", credits: "atlas-credits.txt", models }, null, 2) + "\n",
  );
}
