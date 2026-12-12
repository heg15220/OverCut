// SRS §7.2 RF-3D-01/02/03 RNF-02/03/04. Export the same local metre frame
// used by the viewer. No second tessellator and no projection round-trip.
import "../engine_loader.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";

const frontend = new URL("../../../overcut/frontend/", import.meta.url);
const manager = new URL("src/modules/overcutManager/", frontend);
const { buildRoad } = await import(new URL("three/atlas/road.js", manager));
const { buildSurroundings } = await import(new URL("three/atlas/surroundings.js", manager));
const { Matrix4, Vector3, Quaternion, DoubleSide, RepeatWrapping } = await import(
  new URL("node_modules/three/build/three.module.js", frontend)
);
const cache = fileURLToPath(new URL("../.cache/atlas-models/", import.meta.url));
const data = fileURLToPath(new URL("data/", manager));
const destination = fileURLToPath(new URL("public/manager-assets/circuits/atlas/", frontend));
const ktx = process.env.TOKTX || fileURLToPath(new URL("../.cache/ktx/bin/toktx.exe", import.meta.url));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const catalog = JSON.parse(readFileSync(join(data, "atlasCatalog.json"))).filter((e) => e.available);
const io = new NodeIO()
  .registerExtensions([EXTMeshGPUInstancing, EXTMeshoptCompression, KHRTextureBasisu])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

// A lossless PNG edition remains importable by DCC tools without Basis or
// meshopt support. KTX2 is encoded once per unique tile for the web edition.
async function image(map) {
  const { width, height, data: pixels } = map.image;
  const linear = map.colorSpace !== "srgb";
  const key = join(cache, "tiles", digest(pixels) + (linear ? "-linear" : "-srgb"));
  if (!existsSync(key + ".ktx2")) {
    const raw = { width, height, channels: 4 };
    const png = await sharp(pixels, { raw }).png().toBuffer();
    writeFileSync(key + ".png", png);
    execFileSync(
      ktx,
      [
        "--t2",
        "--encode",
        "uastc",
        "--uastc_quality",
        "2",
        "--threads",
        "1",
        "--zcmp",
        "5",
        "--genmipmap",
        "--assign_oetf",
        "srgb",
        key + ".ktx2",
        key + ".png",
      ],
      { windowsHide: true },
    );
  }
  return key;
}

async function make(site) {
  const road = buildRoad(site),
    scenery = buildSurroundings(site);
  const doc = new Document(),
    buffer = doc.createBuffer();
  const scene = doc.createScene(site.name);
  doc.getRoot().setDefaultScene(scene);
  doc.getRoot().getAsset().copyright =
    "OverCut | Map data © OpenStreetMap contributors (ODbL), OpenTrackData, OpenFreeMap, OpenMapTiles, Mapzen. See atlas-credits.txt";
  scene.setExtras({
    atlasId: site.id,
    lat: site.lat,
    lon: site.lon,
    heightBase: site.heightBase,
    closed: site.closed,
    geometrySource: site.geometrySource,
    stands: scenery.userData.stands,
  });
  const instancing = doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
  const images = [];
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
      const file = await image(mat.map);
      const tex = doc
        .createTexture(name)
        .setMimeType("image/png")
        .setImage(readFileSync(file + ".png"));
      images.push({ tex, file });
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
    if (uv && mat.map) prim.setAttribute("TEXCOORD_0", attr(uv.array, 2));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
    node.setExtras({ castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow });
    parent.addChild(node);
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    triangles += ((geo.index?.count || position.count) / 3) * count;
    instances += count;
    if (!mesh.isInstancedMesh) return;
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
      const treads = group.getObjectByName("crowd-stands");
      if (treads) await add(treads.children[0], parent, "atlas-grandstands");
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
    writeFileSync(join(cache, "masters", filename), master);
    for (const { tex, file } of images) tex.setMimeType("image/ktx2").setImage(readFileSync(file + ".ktx2"));
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const bytes = await io.writeBinary(doc);
    if (bytes.length > 60000000) throw Error("RNF-03 " + filename);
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
  if (max > 2) throw Error("SRS §7.2 " + site.name);
  return max;
}

for (const folder of [destination, join(cache, "masters"), join(cache, "tiles")])
  mkdirSync(folder, { recursive: true });
const ids = process.argv.slice(2).map(Number);
const models = {};
for (const entry of catalog) {
  if (ids.length && !ids.includes(entry.id)) continue;
  const site = { ...entry, ...JSON.parse(readFileSync(join(data, "atlas", entry.id + ".json"))) };
  const item = await make(site);
  models[entry.id] = item;
  console.log(entry.id, entry.name, item.bytes, item.maxDeviationM);
}
if (!ids.length) {
  const hash = digest(JSON.stringify(models)).slice(0, 16);
  writeFileSync(
    join(data, "atlasModels.json"),
    JSON.stringify({ hash, author: "OverCut", credits: "atlas-credits.txt", models }, null, 2) + "\n",
  );
}
