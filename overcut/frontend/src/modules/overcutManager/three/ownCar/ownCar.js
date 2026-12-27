/**
 * The player's own car, painted (RF-CAR-06, RF-3D-01/02/05/06, RNF-02, RNF-04; docs/manager/MI-EQUIPO.md).
 *
 *   const car = createOwnCar({ brand, year, number, name, short, renderer, closeUp });
 *   car.userData.own.set({ brand, number, name, short });   // live: colours at once, drawings a moment later
 *   car.userData.own.dispose();                             // textures and materials of this car
 *
 * The car is the era's GLB with the chosen parts showing, over the procedural car of the era, which wears the same
 * livery and stays when there is no GLB. In a race the two cars of the team share their sheets and differ only in the
 * number's texture. A close-up owns its sheets and redraws them in place while a slider moves.
 */
import * as THREE from "three";
import CONFIG from "../../data/balance/own-livery.json";
import { brandKey, brandOf, colorOf } from "../../engine/ownTeam/brand";
import { loadLogoImage } from "../../components/ownTeam/logo/draw";
import { buildCar, liveryMaterials } from "../carModel";
import { createAssetCar } from "../assets/assetCar";
import { tyreProfileOf } from "../assets/carTyres";
import { sidewallUvs } from "../tyreSidewall";
import { layoutDecals, paletteOf } from "./liveryLayout";
import { NUMBER_PX, canvas2d, groundProbe, numberGrounds, paintDecals, paintMask, paintNumber } from "./liveryCanvas";
import { applyFinish, createOwnPaint, createPaintUniforms, setColours, setPlaces } from "./ownPaint";
import { ownCarAssetFor } from "./ownCarAsset";
import { createField } from "./surfaceField";
import { ZONES, zoneIndex } from "./sheetSpace";

// ------------------------------------------------------------- the nodes

const NODE = new RegExp(`^([a-z]+)_(${ZONES.join("|")})(?:_([abc]))?(?![A-Za-z])`);

/**
 * The zone and variant a GLB node belongs to: `p_<zone>` or `p_<zone>_<a|b|c>` (painted), and any other prefix for the
 * bare parts that come and go with a variant. GLTFLoader appends _1, _2 to repeated names. Null for the rest.
 */
export const partOf = (name = "") => {
  const match = NODE.exec(name);
  if (!match) return /halo/i.test(name) ? { zone: "halo", variant: null, painted: false } : null;
  return { zone: match[2], variant: match[3] || null, painted: match[1] === "p" };
};

export const partVisible = ({ zone, variant }, brand, year) => (zone !== "halo" || year >= CONFIG.haloFrom) && (!variant || (brand.parts[zone] || "a") === variant);

// ------------------------------------------------------- car space, baked

/** GLB frame (nose to -Z, origin on the rear axle) to (s, y, t). */
const FROM_GLB = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const fromProcedural = (rear) => new THREE.Matrix4().makeTranslation(-rear, 0, 0);

const baked = new WeakMap();
/**
 * `geometry` with where each vertex is on the resting car and its zone. The first use adds the two attributes to the
 * geometry itself (every clone of the car shares it); a second place for the same geometry gets its own shell.
 */
export const bakeGeometry = (geometry, matrix, zone) => {
  const key = `${zone}|${matrix.elements.map((v) => v.toFixed(4)).join()}`;
  const known = baked.get(geometry) || new Map();
  baked.set(geometry, known);
  if (known.has(key)) return known.get(key);
  let target = geometry;
  if (known.size) {
    target = new THREE.BufferGeometry();
    Object.entries(geometry.attributes).forEach(([name, attribute]) => target.setAttribute(name, attribute));
    target.setIndex(geometry.index);
    geometry.groups.forEach((group) => target.addGroup(group.start, group.count, group.materialIndex));
    target.boundingBox = geometry.boundingBox;
    target.boundingSphere = geometry.boundingSphere;
  }
  const { position, normal } = geometry.attributes;
  const at = new Float32Array(position.count * 3);
  const towards = new Int8Array(position.count * 4);
  const v = new THREE.Vector3();
  const normals = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let k = 0; k < position.count; k += 1) {
    v.fromBufferAttribute(position, k).applyMatrix4(matrix).toArray(at, k * 3);
    if (normal) v.fromBufferAttribute(normal, k).applyMatrix3(normals).normalize().multiplyScalar(127);
    else v.set(0, 0, 127);
    towards.set([Math.round(v.x), Math.round(v.y), Math.round(v.z), zone], k * 4);
  }
  target.setAttribute("ocPos", new THREE.BufferAttribute(at, 3));
  target.setAttribute("ocNrm", new THREE.BufferAttribute(towards, 4));
  known.set(key, target);
  return target;
};

/**
 * The separate surfaces of a mesh: a number per vertex, the same for all that touch (by place: a crease or a colour
 * splits vertices that are one point). `next` is the first free number; returns [numbers, next].
 */
export const skinsOf = (points, index, next = 0) => {
  const count = points.length / 3;
  const parent = new Int32Array(count).map((_, k) => k);
  const find = (k) => {
    let at = k;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]];
      at = parent[at];
    }
    return at;
  };
  const first = new Map();
  for (let k = 0; k < count; k += 1) {
    // Tenths of a millimetre, 14 bits and a sign for each axis.
    const key = Math.round(points[k * 3] * 1e4) * 1.6e10 + Math.round(points[k * 3 + 1] * 1e4) * 1.2e5 + Math.round(points[k * 3 + 2] * 1e4);
    if (first.has(key)) parent[k] = find(first.get(key));
    else first.set(key, k);
  }
  const corners = index ? index.count : count;
  const at = (k) => (index ? index.getX(k) : k);
  for (let k = 0; k + 2 < corners; k += 3) {
    const a = find(at(k));
    parent[find(at(k + 1))] = a;
    parent[find(at(k + 2))] = a;
  }
  const numbers = new Map();
  const skins = new Int32Array(count);
  for (let k = 0; k < count; k += 1) {
    const root = find(k);
    if (!numbers.has(root)) numbers.set(root, next + numbers.size);
    skins[k] = numbers.get(root);
  }
  return [skins, next + numbers.size];
};

/** Measures what can be seen of each zone (surfaceField.js) over every visible mesh under `root`. */
const measureField = (root, toCar, id, zoneOf) => {
  const field = createField();
  field.id = id;
  root.updateWorldMatrix(true, true);
  const base = toCar.clone().multiply(new THREE.Matrix4().copy(root.matrixWorld).invert());
  const m = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let next = 1;
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const { position, normal } = mesh.geometry.attributes;
    m.copy(base).multiply(mesh.matrixWorld);
    n3.getNormalMatrix(m);
    const points = new Float32Array(position.count * 3);
    for (let k = 0; k < position.count; k += 1) v.fromBufferAttribute(position, k).applyMatrix4(m).toArray(points, k * 3);
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const zones = mesh.geometry.attributes.ocNrm;
    const painted = Boolean(zoneOf(mesh));
    let skins = null;
    if (painted) [skins, next] = skinsOf(points, index, next);
    const p = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const n = [0, 0, 0];
    for (let k = 0; k + 2 < count; k += 3) {
      n[0] = 0;
      n[1] = 0;
      n[2] = 0;
      let first = 0;
      for (let c = 0; c < 3; c += 1) {
        const i = index ? index.getX(k + c) : k + c;
        if (!c) first = i;
        p[c][0] = points[i * 3];
        p[c][1] = points[i * 3 + 1];
        p[c][2] = points[i * 3 + 2];
        if (painted && normal) {
          v.fromBufferAttribute(normal, i).applyMatrix3(n3).normalize();
          n[0] += v.x;
          n[1] += v.y;
          n[2] += v.z;
        }
      }
      field.addTriangle(p[0], p[1], p[2], n, painted ? zones.getW(first) : -1, painted ? skins[first] : 0);
    }
  });
  return field;
};

const isPaint = (mesh) => mesh.material?.name === "own_paint";

const fields = new Map();
const fieldOnce = (id, measure) => {
  if (!fields.has(id)) fields.set(id, measure());
  return fields.get(id);
};

// ------------------------------------------------------------ the sheets

const NO_COLOUR = THREE.NoColorSpace;
const textureOf = (sheet, { premultiply = false } = {}) => {
  if (!sheet) return new THREE.Texture();
  const texture = new THREE.CanvasTexture(sheet.canvas);
  texture.flipY = false;
  texture.colorSpace = NO_COLOUR; // the shader mixes in sRGB and converts at the end
  texture.premultiplyAlpha = premultiply;
  texture.anisotropy = CONFIG.sheet.anisotropy;
  return texture;
};

const createSheets = (size) => {
  const decals = canvas2d(size, size);
  const mask = canvas2d(size, size / 2);
  const decalTexture = textureOf(decals, { premultiply: true });
  const maskTexture = textureOf(mask);
  let decalKey = null;
  let maskKey = null;
  return {
    decals: decalTexture,
    mask: maskTexture,
    paint(state, layout, palette, grounds, force = false) {
      const { brand, field, name, short, year } = state;
      const { livery } = brand;
      const nextMask = [livery.pattern, livery.angle, livery.scale, livery.offset, field.id].join("|");
      if (mask && nextMask !== maskKey) {
        maskKey = nextMask;
        paintMask(mask, brand, field.extent);
        maskTexture.needsUpdate = true;
      }
      const nextDecals = JSON.stringify([brand.colors, brand.logo, livery.zones, livery.pattern, livery.number, livery.logoSize, nextMask, brand.sponsors, name, short, field.id]);
      if (decals && (force || nextDecals !== decalKey)) {
        decalKey = nextDecals;
        paintDecals(decals, brand, layout, { palette, grounds, year, short, name });
        decalTexture.needsUpdate = true;
      }
    },
    dispose() {
      decalTexture.dispose();
      maskTexture.dispose();
    },
  };
};

const shared = new Map();
/** The sheets the cars of one team share in a race, drawn once and freed with the last of them. */
const acquireShared = (key, size) => {
  if (!shared.has(key)) shared.set(key, { sheets: createSheets(size), users: 0 });
  const entry = shared.get(key);
  entry.users += 1;
  return entry.sheets;
};
const releaseShared = (key) => {
  const entry = shared.get(key);
  if (!entry) return;
  entry.users -= 1;
  if (entry.users <= 0) {
    entry.sheets.dispose();
    shared.delete(key);
  }
};
export const sharedSheetCount = () => shared.size;

let faces = null;
/** The lettering's web font, asked for once; sheets drawn before it came are drawn again. */
const fontReady = () => {
  if (!faces) {
    faces = typeof document !== "undefined" && document.fonts?.load
      ? Promise.all(["700", "800"].map((weight) => document.fonts.load(`${weight} 64px Archivo`, "OVERCUT 0123456789"))).then((lists) => lists.some((list) => list.length > 0), () => false)
      : Promise.resolve(false);
  }
  return faces;
};

// --------------------------------------------------------- the painter

/** Any brand, complete and valid (engine/ownTeam/brand.js), once per object. */
const complete = (brand) => brandOf({ custom: true, brand });

const createPainter = ({ closeUp, ...initial }) => {
  const uniforms = createPaintUniforms();
  const size = closeUp ? CONFIG.sheet.closeUp : CONFIG.sheet.race;
  const plate = canvas2d(...NUMBER_PX);
  const numberTexture = textureOf(plate, { premultiply: true });
  uniforms.ocNumber.value = numberTexture;
  const state = { ...initial, brand: complete(initial.brand), field: null };
  const paints = new Set();
  const tints = []; // [material, (brand) => colour]
  const parts = []; // { node, part }
  let remeasure = () => null;
  let own = closeUp ? createSheets(size) : null;
  let sharedKey = null;
  let numberKey = null;
  let timer = null;
  let places = { key: null, layout: [] };
  let gone = false;

  const showSheets = (sheets) => {
    uniforms.ocDecals.value = sheets.decals;
    uniforms.ocMask.value = sheets.mask;
  };

  const draw = (force = false) => {
    if (gone || !state.field) return;
    const { brand, field, name, number } = state;
    const palette = paletteOf(brand);
    // A colour or a pattern never moves a decal: only the shape, the names and the logo's size do.
    const placesKey = JSON.stringify([field.id, name, state.short, brand.fullName, brand.sponsors, brand.livery.logoSize]);
    if (places.key !== placesKey) places = { key: placesKey, layout: layoutDecals(brand, field, { name, short: state.short }) };
    const { layout } = places;
    const grounds = groundProbe(brand, field.extent, palette);
    if (own) {
      own.paint(state, layout, palette, grounds, force);
      showSheets(own);
    } else {
      const key = `${brandKey(brand)}|${name}|${state.short}|${field.id}|${size}`;
      if (key !== sharedKey) {
        const before = sharedKey;
        sharedKey = key;
        showSheets(acquireShared(key, size));
        if (before) releaseShared(before);
      }
      shared.get(key).sheets.paint(state, layout, palette, grounds, force);
    }
    setPlaces(uniforms, layout);
    const under = numberGrounds(layout, grounds);
    const nextNumber = JSON.stringify([number, brand.livery.number, brand.colors, brand.livery.numberColor, under]);
    if (plate && (force || nextNumber !== numberKey)) {
      numberKey = nextNumber;
      paintNumber(plate, brand, number, under);
      numberTexture.needsUpdate = true;
    }
  };

  /** What costs nothing: uniforms, visibility and material numbers. */
  const tint = () => {
    const { brand } = state;
    setColours(uniforms, paletteOf(brand), brand.livery.pattern);
    paints.forEach((material) => applyFinish(material, brand.livery.finish));
    tints.forEach(([material, colour]) => material.color.set(colour(brand)));
    parts.forEach(({ node, part }) => {
      node.visible = partVisible(part, brand, state.year);
    });
  };

  const fresh = () => {
    const { brand } = state;
    loadLogoImage(brand).then((picture) => {
      if (!gone && picture && state.brand.logo.image === brand.logo.image) draw(true);
    });
  };

  const later = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      draw();
    }, CONFIG.sheet.liveMs);
  };

  return {
    state,
    /** What is painted where, for the studio and for checks: { layout, field }. */
    places: () => ({ layout: places.layout, field: state.field }),
    uniforms,
    tints,
    parts,
    tint,
    paintFor(source) {
      const material = createOwnPaint(source, uniforms, state.brand.livery.finish);
      paints.add(material);
      return material;
    },
    setField(measure) {
      remeasure = measure;
      tint(); // the parts that show, before measuring them
      state.field = measure();
      draw();
    },
    start() {
      tint();
      fresh();
      fontReady().then((came) => came && draw(true));
    },
    set(next) {
      const image = state.brand.logo.image;
      const shape = JSON.stringify(state.brand.parts);
      Object.assign(state, next, next.brand ? { brand: complete(next.brand) } : null);
      tint();
      if (JSON.stringify(state.brand.parts) !== shape) state.field = remeasure() || state.field;
      later();
      if (state.brand.logo.image !== image) fresh();
    },
    dispose() {
      gone = true;
      clearTimeout(timer);
      if (own) own.dispose();
      own = null;
      if (sharedKey) releaseShared(sharedKey);
      sharedKey = null;
      numberTexture.dispose();
      paints.forEach((material) => material.dispose());
      tints.forEach(([material]) => material.dispose());
    },
  };
};

// ------------------------------------------------------------- the GLB

/**
 * RF-SIM-03: the compound's marking is drawn on the tyre's own sidewall, which needs texture coordinates; a GLB packed
 * without them gets them here, each face reading from its own side.
 */
const ensureSidewallUvs = (level, asset) => {
  Object.entries(level.userData.wheelNodes || {}).forEach(([name, node]) => {
    const profile = tyreProfileOf(asset, name);
    if (!profile) return;
    node.updateWorldMatrix(true, true);
    node.traverse((mesh) => {
      const { material, geometry } = mesh;
      if (!material?.userData?.periodSidewall || geometry.attributes.uv) return;
      const { centre, radius, rim } = profile;
      // In the wheel's frame: a packed mesh keeps its positions quantised, under a scale of its own.
      const matrix = node.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      const { position } = geometry.attributes;
      const at = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
      const v = new THREE.Vector3();
      for (let k = 0; k < position.count; k += 1) v.fromBufferAttribute(position, k).applyMatrix4(matrix).toArray(at.array, k * 3);
      const shape = new THREE.BufferGeometry().setAttribute("position", at);
      const face = (side) => sidewallUvs(shape, { axis: "x", side, rimR: rim, outerR: radius, centre }).attributes.uv.array;
      const [minus, uv] = [face(-1), face(1)];
      for (let k = 0; k < position.count; k += 1) if (at.getX(k) < centre[0]) uv.set([minus[k * 2], minus[k * 2 + 1]], k * 2);
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    });
  });
};

/** Dress one level of the own car's GLB (three/assets/assetCar.js levelFrom), before anything on it has moved. */
export const dressLevel = (painter, level, asset) => {
  ensureSidewallUvs(level, asset);
  const root = level.children[0];
  root.updateWorldMatrix(true, true);
  const toCar = FROM_GLB.clone().multiply(new THREE.Matrix4().copy(root.matrixWorld).invert());
  const paints = new Map();
  const found = [];
  const meshes = [];
  root.traverse((node) => {
    const part = partOf(node.name);
    if (part && !(node.parent && partOf(node.parent.name))) found.push({ node, part });
    if (node.isMesh) meshes.push(node);
  });
  painter.parts.push(...found);
  const partFor = (node) => {
    for (let at = node; at && at !== root; at = at.parent) {
      const part = partOf(at.name);
      if (part) return part;
    }
    return null;
  };
  const wheels = new Set(Object.values(level.userData.wheelNodes || {}));
  const inWheel = (node) => {
    for (let at = node; at && at !== root; at = at.parent) if (wheels.has(at)) return true;
    return false;
  };
  let rim = null;
  meshes.forEach((mesh) => {
    const part = partFor(mesh);
    const name = mesh.material?.name || "";
    if (part?.painted && /own_paint/i.test(name)) {
      if (!paints.has(mesh.material)) paints.set(mesh.material, painter.paintFor(mesh.material));
      const matrix = toCar.clone().multiply(mesh.matrixWorld);
      mesh.geometry = bakeGeometry(mesh.geometry, matrix, zoneIndex(part.zone));
      mesh.material = paints.get(mesh.material);
    } else if (/rim/i.test(name) && inWheel(mesh)) {
      if (!rim) {
        rim = mesh.material.clone();
        painter.tints.push([rim, (brand) => brand.livery.rim]);
      }
      mesh.material = rim;
    }
  });
  const { state } = painter;
  // Decals are placed on the finest level that has come, so they sit in the same place whichever loads first.
  const detail = meshes.reduce((sum, { geometry }) => sum + (geometry.index?.count || geometry.attributes.position.count), 0);
  if (detail > (painter.detail || 0)) {
    painter.detail = detail;
    painter.setField(() => {
      const id = `${asset.era}|${detail}|${state.year >= CONFIG.haloFrom}|${Object.values(state.brand.parts).join("")}`;
      return fieldOnce(id, () => measureField(root, FROM_GLB, id, isPaint));
    });
  } else painter.tint();
};

// ------------------------------------------------- the procedural car

/** The zone of a triangle of the procedural bodywork, from where it is; `x` and `z` in that car's frame. */
export const proceduralZone = (spec, kind, x, y, z) => {
  const { cockpit } = spec;
  if (kind === "trim") {
    if (x < spec.rear + 0.25) return "rearWing";
    if (x > spec.front - 0.1) return "frontWing";
    return "mirrors";
  }
  if (x > spec.front - 0.45) return "nose";
  const podded = spec.pods && x <= spec.pods[0].x + 0.02 && x >= spec.pods[spec.pods.length - 1].x - 0.02;
  if (podded && Math.abs(z) > 0.27 && y < (spec.pods[1]?.yt ?? 0.5) + 0.06) return "sidepods";
  return x < (cockpit?.x0 ?? 0) - 0.08 ? "cover" : "tub";
};

const split = new WeakMap();
/** The procedural geometry with one zone per triangle: unindexed, so a zone ends on an edge and never blends. */
const zoned = (geometry, matrix, spec, kind) => {
  if (split.has(geometry)) return split.get(geometry);
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const { position, normal } = flat.attributes;
  const at = new Float32Array(position.count * 3);
  const towards = new Int8Array(position.count * 4);
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const mid = new THREE.Vector3();
  for (let k = 0; k + 2 < position.count; k += 3) {
    corners.forEach((v, c) => v.fromBufferAttribute(position, k + c).applyMatrix4(matrix));
    mid.copy(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3);
    const zone = zoneIndex(proceduralZone(spec, kind, mid.x, mid.y, mid.z));
    corners.forEach((v, c) => {
      at.set([v.x - spec.rear, v.y, v.z], (k + c) * 3);
      towards.set([Math.round(normal.getX(k + c) * 127), Math.round(normal.getY(k + c) * 127), Math.round(normal.getZ(k + c) * 127), zone], (k + c) * 4);
    });
  }
  flat.setAttribute("ocPos", new THREE.BufferAttribute(at, 3));
  flat.setAttribute("ocNrm", new THREE.BufferAttribute(towards, 4));
  split.set(geometry, flat);
  return flat;
};

// One neutral set of procedural materials for every own car: the livery replaces what shows.
const NEUTRAL = { color: "#8a8f98", color2: "#3a3f48", name: "", number: null };

const dressProcedural = (painter, car, year) => {
  const { spec } = car.userData;
  const materials = liveryMaterials({ ...NEUTRAL, year });
  const paint = painter.paintFor(materials.trim);
  const swap = (key, colour) => {
    const material = materials[key].clone();
    painter.tints.push([material, colour]);
    return material;
  };
  const rim = swap("rim", (brand) => brand.livery.rim);
  const suit = swap("suit", (brand) => colorOf(brand, brand.suit.base));
  const remove = [];
  car.updateMatrixWorld(true);
  car.traverse((mesh) => {
    if (!mesh.isMesh || mesh.parent?.name === "driver-head") return;
    if (mesh.renderOrder === 2) remove.push(mesh); // the plain car's name and number stickers
    else if (mesh.material === materials.rim) mesh.material = rim;
    else if (mesh.material === materials.suit) mesh.material = suit;
    else if (mesh.material === materials.paint || mesh.material === materials.trim) {
      // The front wing and the flaps hang from their own pivots: placed as they are at rest.
      mesh.geometry = zoned(mesh.geometry, mesh.matrixWorld, spec, mesh.material === materials.paint ? "paint" : "trim");
      mesh.material = paint;
    }
  });
  remove.forEach((mesh) => mesh.removeFromParent());
  const id = `procedural-${year}`;
  painter.setField(() => fieldOnce(id, () => measureField(car, fromProcedural(spec.rear), id, isPaint)));
};

// ------------------------------------------------------------- the car

export const createOwnCar = ({ brand, year, number = null, name = "", short = "", compound = null, tcam, renderer, closeUp = false, hero = closeUp, sheets = closeUp ? "closeUp" : "race" }) => {
  const painter = createPainter({ closeUp: sheets === "closeUp", brand, year, number, name, short });
  const placeholder = buildCar({ ...NEUTRAL, year, compound, ...(tcam ? { tcam } : {}) });
  dressProcedural(painter, placeholder, year);
  const asset = ownCarAssetFor(year, brand);
  const car = asset ? createAssetCar({ asset, placeholder, renderer, year, closeUp, hero, dress: (level) => dressLevel(painter, level, asset) }) : placeholder;
  painter.start();
  car.userData.own = { set: painter.set, dispose: painter.dispose, places: painter.places };
  return car;
};
