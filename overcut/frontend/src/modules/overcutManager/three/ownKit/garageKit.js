/**
 * The own team's place in the pit lane (RF-CAR-06, RF-SIM-12, RF-3D-02, RNF-02, RNF-07): sign, wall, equipment and pit
 * wall stand in the brand's colours, built once at the box of its cars. Nothing measures the pits of every circuit, so
 * a few rays on the loaded circuit find the garage front and the pit wall. Three draw calls: painted boxes, the
 * printed sheet and the glowing screens.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colorOf } from "../../engine/ownTeam/brand";
import { own } from "../fx/strays";
import { pitBoxPoseOf, workingLaneOf } from "../pitLanePose";
import { garagePoseOf } from "../pitGarages";
import { inkOn, KIT, kitKey } from "./kit";
import { drawBrandLogo } from "./logo";
import { kitMaterial, kitTexture } from "./textures";

const G = KIT.garage;
const UP = new THREE.Vector3(0, 1, 0);

/** Parts of the printed sheet, [x0, y0, x1, y1] as shares of it, y down; read a hair inside their edges. */
const INSET = 0.006;
const PRINT = { logo: [0, 0, 0.5, 0.5], shield: [0.5, 0, 1, 0.5], name: [0, 0.5, 1, 0.62], partners: [0, 0.625, 1, 0.87], screen: [0.02, 0.89, 0.34, 0.99] };

const paletteOf = (brand) => {
  const { primary, secondary, accent } = brand.colors;
  return { primary, secondary, accent, dark: G.stand.colour };
};

const fitText = (g, text, x, y, width, height, weight = 800) => {
  g.font = `${weight} ${Math.round(height)}px Archivo, Arial, sans-serif`;
  g.textBaseline = "middle";
  g.fillText(text, x, y, width);
};

const paintSheet = (g, size, brand, { short, name, year }) => {
  const { primary, secondary, accent } = paletteOf(brand);
  const area = ([x0, y0, x1, y1], color) => {
    g.fillStyle = color;
    g.fillRect(x0 * size, y0 * size, (x1 - x0) * size, (y1 - y0) * size);
  };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, size, size);
  area(PRINT.logo, primary);
  area(PRINT.shield, secondary);
  [[PRINT.logo, primary], [PRINT.shield, secondary]].forEach(([[x0, , x1], on]) => drawBrandLogo(g, brand, { x: ((x0 + x1) / 2) * size, y: size / 4, size: size * 0.42, year, short, name, on }));
  area(PRINT.name, secondary);
  g.fillStyle = inkOn(secondary, [accent, primary]);
  g.textAlign = "center";
  const middle = ([, y0, , y1]) => ((y0 + y1) / 2) * size;
  const label = (brand.fullName || name || short || "").toUpperCase();
  fitText(g, label, size / 2, middle(PRINT.name) + 1, size * 0.9, size * 0.075);
  // The invented partners in two rows; a team without any shows its motto or its name.
  area(PRINT.partners, inkOn(primary) === "#ffffff" ? "#f4f4f1" : "#ffffff");
  const [, top, , bottom] = PRINT.partners;
  const names = brand.sponsors;
  if (!names.length) {
    g.fillStyle = "#1b1d21";
    fitText(g, (brand.motto || label).toUpperCase(), size / 2, middle(PRINT.partners), size * 0.86, size * 0.07);
  } else {
    const rows = names.length > 3 ? 2 : 1;
    const perRow = Math.ceil(names.length / rows);
    names.forEach((sponsor, k) => {
      const row = Math.floor(k / perRow);
      const inRow = Math.min(perRow, names.length - row * perRow);
      const cell = size / inRow;
      const h = ((bottom - top) * size) / rows;
      g.fillStyle = inkOn("#ffffff", [colorOf(brand, sponsor.color)]);
      fitText(g, sponsor.name.toUpperCase(), cell * ((k % perRow) + 0.5), top * size + h * (row + 0.5), cell * 0.84, Math.min(h * 0.5, size * 0.07));
    });
  }
  // A timing screen: rows of figures and a trace, too small to read as text.
  area(PRINT.screen, "#0b1220");
  const [sx, sy, ex, ey] = PRINT.screen.map((edge) => edge * size);
  const [sw, sh] = [ex - sx, ey - sy];
  for (let row = 0; row < 6; row += 1) {
    const y = sy + sh * (0.12 + row * 0.14);
    g.fillStyle = row % 3 ? "#8fa3bf" : accent;
    [0.06, 0.16, 0.36].forEach((x, k) => g.fillRect(sx + sw * x, y, sw * [0.06, 0.16, 0.1][k], sh * 0.055));
  }
  g.strokeStyle = primary;
  g.lineWidth = Math.max(1, size / 340);
  g.beginPath();
  for (let k = 0; k <= 24; k += 1) g.lineTo(sx + sw * (0.54 + (k / 24) * 0.4), sy + sh * (0.5 + 0.24 * Math.sin(k * 0.9) * Math.cos(k * 0.37)));
  g.stroke();
};

/** Collects boxes, cylinders and printed boards of one place, then merges them by material. */
const createBuilder = () => {
  const painted = [];
  const printed = [];
  const glowing = [];
  const tint = (geometry, color) => {
    const c = new THREE.Color(color);
    const count = geometry.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let k = 0; k < count; k += 1) c.toArray(colors, k * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.deleteAttribute("uv");
    return geometry;
  };
  return {
    /** Height of the ground under what is added next: the garage front and the pit wall are not level with the lane. */
    lift: 0,
    box(color, [w, h, d], [x, y, z]) {
      painted.push(tint(new THREE.BoxGeometry(w, h, d).translate(x, y + this.lift, z), color));
    },
    cylinder(color, radius, length, [x, y, z], segments = 14) {
      painted.push(tint(new THREE.CylinderGeometry(radius, radius, length, segments).translate(x, y + this.lift, z), color));
    },
    /** A polygon on a wall facing `normal`: points are [to the viewer's right, up] from `centre`. */
    patch(color, centre, normal, points) {
      const shape = new THREE.ShapeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b))));
      painted.push(tint(facing(shape, centre, normal, this.lift), color));
    },
    print(part, centre, normal, width, height, list = printed) {
      const plane = new THREE.PlaneGeometry(width, height);
      const [x0, y0, x1, y1] = PRINT[part].map((edge, k) => edge + (k < 2 ? INSET : -INSET));
      const uv = plane.attributes.uv;
      for (let k = 0; k < uv.count; k += 1) uv.setXY(k, x0 + (x1 - x0) * uv.getX(k), 1 - (y1 + (y0 - y1) * uv.getY(k)));
      list.push(facing(plane, centre, normal, this.lift));
    },
    glow(centre, normal, width, height) {
      this.print("screen", centre, normal, width, height, glowing);
    },
    parts: { painted, printed, glowing },
  };
};
const facing = (geometry, [x, y, z], normal, lift) => {
  const n = new THREE.Vector3(...normal);
  const right = new THREE.Vector3().crossVectors(UP, n);
  return geometry.applyMatrix4(new THREE.Matrix4().makeBasis(right, UP, n).setPosition(x, y + lift, z));
};

/**
 * The place as a group in the box's frame: x along the lane, z to the garage side when `side` is 1 (away from it
 * when -1). `plan`: { frontY and wallY (the ground at the garage front and at the pit wall, over the box's), facadeM, openM (how deep the open garage goes, 0 closed), wallM (to the pit wall, or null),
 * session, standX (where the wall is clear along the lane), cars: [{ x, z }] of the cars parked inside }.
 */
export const buildOwnGarage = (brand, plan, { short = "", name = "", year = 2024, closeUp = false } = {}) => {
  const { primary, secondary, accent, dark } = paletteOf(brand);
  const size = closeUp ? KIT.textures.previewSize : KIT.textures.raceSize;
  const sheet = kitTexture(`garage|${kitKey(brand)}|${short}|${name}|${size}`, brand, size, size, (g) => paintSheet(g, size, brand, { short, name, year }));
  const b = createBuilder();
  const s = plan.side < 0 ? -1 : 1;
  const out = [0, 0, -s];
  const { facadeM: front, openM = 0 } = plan;
  const W = G.widthM;
  const { wall, fascia, blade } = G;
  const rise = (from, height) => from + height / 2;

  if (front !== null) {
    b.lift = plan.frontY || 0;
    // The wall: flush on closed shutters, at the back of an open garage.
    const inside = (plan.cars || []).filter((car) => car.inside);
    const wallAt = (x, z, width) => {
      const h = wall.heightM;
      b.box(primary, [width, h + G.sinkM, wall.thickM], [x, rise(-G.sinkM, h + G.sinkM), z]);
      const face = z - s * (wall.thickM / 2 + 0.004);
      const half = width / 2;
      b.patch(secondary, [x, 0, face], out, [[-half, 0], [half, 0], [half, wall.skirtM], [half * 0.1, wall.skirtM], [-half * 0.12, h], [-half, h]]);
      b.patch(accent, [x, 0, face - s * 0.004], out, [[half, wall.skirtM], [half, wall.skirtM + wall.lineM], [half * 0.1 + 0.02, wall.skirtM + wall.lineM], [-half * 0.12 + 0.06, h], [-half * 0.12, h], [half * 0.1, wall.skirtM]]);
      const logo = Math.min(wall.logoM, width * 0.3);
      b.print("shield", [x + s * half * 0.58, wall.skirtM + (h - wall.skirtM) / 2, face - s * 0.008], out, logo, logo);
      const [bw, bh] = wall.bannerM;
      const w = Math.min(bw, width * 0.46);
      b.print("partners", [x - s * half * 0.48, h * 0.62, face - s * 0.008], out, w, (w * bh) / bw);
    };
    if (inside.length) inside.forEach((car) => wallAt(car.x, car.z, Math.min(W, 3.1)));
    else wallAt(0, s * (openM > 0 ? front + openM - 0.15 : front - wall.thickM), W);

    // The sign over the doors, on two posts where no car rolls out between them.
    const z = s * (front - fascia.thickM / 2 - 0.06);
    b.box(secondary, [W + 0.2, fascia.heightM, fascia.thickM], [0, rise(fascia.fromM, fascia.heightM), z]);
    b.box(accent, [W + 0.2, 0.05, fascia.thickM + 0.02], [0, fascia.fromM, z]);
    b.print("name", [0, rise(fascia.fromM, fascia.heightM), z - s * (fascia.thickM / 2 + 0.005)], out, W, W * 0.12 > fascia.heightM ? fascia.heightM : W * 0.12);
    if (!plan.session) [-1, 1].forEach((e) => b.box(dark, [fascia.postM, fascia.fromM + G.sinkM, fascia.postM], [(e * W) / 2, rise(-G.sinkM, fascia.fromM + G.sinkM), z]));
    // The board that sticks out over the lane, read from both ends of it.
    const bx = W / 2 + 0.05;
    const bz = z - s * (fascia.thickM / 2 + blade.outM + blade.sizeM / 2);
    const by = rise(blade.fromM, blade.sizeM);
    b.box(dark, [blade.thickM * 0.6, 0.05, blade.outM + 0.1], [bx, by, z - s * (fascia.thickM / 2 + blade.outM / 2)]);
    b.box(primary, [blade.thickM, blade.sizeM, blade.sizeM], [bx, by, bz]);
    [-1, 1].forEach((e) => b.print("logo", [bx + e * (blade.thickM / 2 + 0.004), by, bz], [e, 0, 0], blade.sizeM, blade.sizeM));

    if (!plan.session && front >= G.equipmentFacadeM) {
      const at = front - 0.12;
      const { cabinet, tyres, bottles } = G;
      // Clear of the logo on the wall, whichever way the lane runs.
      const cx = s * cabinet.x;
      const [cw, ch, cd] = cabinet.sizeM;
      const cz = s * (at - cd / 2);
      const cf = cz - s * (cd / 2 + 0.004);
      b.box(primary, [cw, ch - 0.1, cd], [cx, 0.1 + (ch - 0.1) / 2, cz]);
      b.box(dark, [cw + 0.04, 0.05, cd + 0.04], [cx, ch, cz]);
      b.box(dark, [cw - 0.15, 0.1, cd - 0.1], [cx, 0.05, cz]);
      for (let k = 0; k < cabinet.drawers; k += 1) b.box(accent, [cw * 0.8, 0.018, 0.02], [cx, 0.26 + (k * (ch - 0.32)) / cabinet.drawers, cf]);
      b.print("shield", [cx, ch - 0.14, cf - s * 0.012], out, 0.2, 0.2);
      tyres.x.forEach((place, stack) => {
        const x = s * place;
        for (let k = 0; k < tyres.count; k += 1) {
          const y = (k + 0.5) * tyres.widthM;
          // Wrapped in their blankets, as they wait for the car.
          b.cylinder(stack ? secondary : primary, tyres.radiusM, tyres.widthM * 0.94, [x, y, s * (at - tyres.radiusM)], tyres.segments);
          b.cylinder(dark, tyres.radiusM * 0.6, tyres.widthM * 0.98, [x, y, s * (at - tyres.radiusM)], tyres.segments);
        }
        b.cylinder(accent, tyres.radiusM * 1.01, 0.03, [x, tyres.count * tyres.widthM * 0.5, s * (at - tyres.radiusM)], tyres.segments);
      });
      for (let k = 0; k < bottles.count; k += 1) {
        const x = s * (bottles.x + k * bottles.radiusM * 2.3);
        b.cylinder(k % 2 ? secondary : accent, bottles.radiusM, bottles.heightM, [x, bottles.heightM / 2, s * (at - bottles.radiusM)]);
        b.cylinder(dark, bottles.radiusM * 0.35, 0.14, [x, bottles.heightM + 0.06, s * (at - bottles.radiusM)], 8);
      }
    }
  }

  if (Number.isFinite(plan.wallM)) {
    // The stand has its back to the pit wall, on the lane's side of it.
    const { stand } = G;
    b.lift = plan.wallY || 0;
    const z0 = -s * (plan.wallM - stand.depthM - 0.05);
    const X = plan.standX || 0;
    const mid = z0 - (s * stand.depthM) / 2;
    const back = [0, 0, s];
    const ink = [stand.widthM, stand.deskM + G.sinkM, stand.depthM * 0.55];
    b.box(primary, ink, [X, rise(-G.sinkM, ink[1]), z0 - s * (ink[2] / 2)]);
    b.box(dark, [stand.widthM + 0.06, 0.05, stand.depthM * 0.7], [X, stand.deskM, z0 - s * stand.depthM * 0.35]);
    b.print("partners", [X, stand.deskM - 0.33, z0 + s * 0.005], back, stand.widthM * 0.82, stand.widthM * 0.82 * 0.245);
    [-1, 1].forEach((e) => b.box(dark, [0.07, stand.heightM - stand.deskM, 0.07], [X + e * (stand.widthM / 2 - 0.05), (stand.heightM + stand.deskM) / 2, mid]));
    b.box(secondary, [stand.widthM + 0.3, 0.08, stand.depthM + 0.5], [X, stand.heightM, mid]);
    b.box(secondary, [stand.widthM + 0.3, stand.boardM, 0.06], [X, stand.heightM + stand.boardM / 2, z0]);
    b.print("name", [X, stand.heightM + stand.boardM / 2, z0 + s * 0.035], back, stand.widthM + 0.2, (stand.widthM + 0.2) * 0.12);
    b.print("name", [X, stand.heightM + stand.boardM / 2, z0 - s * 0.035], [0, 0, -s], stand.widthM + 0.2, (stand.widthM + 0.2) * 0.12);
    const cell = (stand.widthM - 0.3) / stand.screens;
    for (let k = 0; k < stand.screens; k += 1) {
      const x = X - stand.widthM / 2 + 0.15 + cell * (k + 0.5);
      b.box(dark, [cell * 0.92, 0.36, 0.05], [x, stand.deskM + 0.42, mid - s * 0.12]);
      b.glow([x, stand.deskM + 0.42, mid - s * 0.12 + s * 0.03], back, cell * 0.82, 0.29);
    }
  }

  const group = own(new THREE.Group(), "crew");
  group.name = "own-garage";
  const add = (list, material, shadow) => {
    if (!list.length) return;
    const flat = list.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
    const mesh = new THREE.Mesh(mergeGeometries(flat), material);
    [...list, ...flat].forEach((geometry) => geometry.dispose());
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(b.parts.painted, kitMaterial(sheet, "painted", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 })), true);
  if (sheet.texture) {
    add(b.parts.printed, kitMaterial(sheet, "printed", (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.6 })), false);
    add(b.parts.glowing, kitMaterial(sheet, "glowing", (map) => new THREE.MeshStandardMaterial({ color: "#0c1016", emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.5, roughness: 0.3 })), false);
  }
  return group;
};

const WORLD = new Set(["track", "circuit"]);
/** What the rays may hit: the circuit on show, never cars, crews or this place itself. */
const worldOf = (scene) => scene.children.filter((child) => child.visible && WORLD.has(child.userData.owner));

/**
 * The triangles of `roots` that touch `region` (world), as one mesh in world space. A circuit is a few meshes of
 * hundreds of thousands of triangles: some forty rays at all of it froze the race for seconds, one pass does not.
 */
export const trianglesIn = (roots, region) => {
  const out = [];
  const near = new THREE.Box3();
  const bounds = new THREE.Box3();
  const world = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const collect = (geometry, matrix) => {
    if (!bounds.copy(geometry.boundingBox).applyMatrix4(matrix).intersectsBox(region)) return;
    near.copy(region).applyMatrix4(world.copy(matrix).invert());
    const { position } = geometry.attributes;
    const { index } = geometry;
    // Which sides of the region each vertex is beyond: a triangle all beyond the same one is not in it.
    const beyond = new Uint8Array(position.count);
    const { min, max } = near;
    for (let k = 0; k < position.count; k += 1) {
      const x = position.getX(k);
      const y = position.getY(k);
      const z = position.getZ(k);
      beyond[k] = (x < min.x ? 1 : 0) | (x > max.x ? 2 : 0) | (y < min.y ? 4 : 0) | (y > max.y ? 8 : 0) | (z < min.z ? 16 : 0) | (z > max.z ? 32 : 0);
    }
    const count = index ? index.count : position.count;
    for (let k = 0; k + 2 < count; k += 3) {
      const a = index ? index.getX(k) : k;
      const b = index ? index.getX(k + 1) : k + 1;
      const c = index ? index.getX(k + 2) : k + 2;
      if (beyond[a] & beyond[b] & beyond[c]) continue;
      [a, b, c].forEach((i) => {
        v.fromBufferAttribute(position, i).applyMatrix4(matrix);
        out.push(v.x, v.y, v.z);
      });
    }
  };
  const instance = new THREE.Matrix4();
  roots.forEach((root) => root.traverseVisible((object) => {
    if (!object.isMesh || object.isSkinnedMesh || !object.geometry.attributes.position) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (!object.isInstancedMesh) {
      collect(object.geometry, object.matrixWorld);
      return;
    }
    for (let k = 0; k < object.count; k += 1) {
      object.getMatrixAt(k, instance);
      collect(object.geometry, instance.premultiply(object.matrixWorld));
    }
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
};

/**
 * Measure the place of the box at `at` ({ x, y, heading }) on `roots`: the ground, the garage front, how deep it is
 * open and the pit wall, metres from the box, and the ground at both. Null distances where nothing stands.
 */
export const surveyBox = (roots, at, side, near) => {
  // As far as the rays go, across the lane and along it.
  const along = Math.max(...G.stand.alongM, G.widthM / 2) + G.stand.widthM / 2;
  const cos = Math.abs(Math.cos(at.heading));
  const sin = Math.abs(Math.sin(at.heading));
  const [dx, dz] = [cos * along + sin * G.reachM, sin * along + cos * G.reachM];
  const local = trianglesIn(roots, new THREE.Box3(new THREE.Vector3(at.x - dx, near - G.levelsM, at.y - dz), new THREE.Vector3(at.x + dx, near + G.levelsM, at.y + dz)));
  const ray = new THREE.Raycaster();
  const from = new THREE.Vector3();
  const cast = (x, y, z, dx, dy, dz, far) => {
    ray.set(from.set(x, y, z), new THREE.Vector3(dx, dy, dz));
    ray.near = 0;
    ray.far = far;
    return ray.intersectObject(local, false);
  };
  // The surface closest to where the cars are: a bridge or a roof may cover the lane.
  const floorAt = (x, z, level) => {
    const floors = cast(x, level + G.levelsM, z, 0, -1, 0, 2 * G.levelsM).map((hit) => hit.point.y);
    return floors.length ? floors.reduce((best, y) => (Math.abs(y - level) < Math.abs(best - level) ? y : best)) : level;
  };
  const ground = floorAt(at.x, at.y, near);
  const right = [-Math.sin(at.heading), Math.cos(at.heading)];
  const reach = (towards, along, height) => {
    const x = at.x + Math.cos(at.heading) * along;
    const z = at.y + Math.sin(at.heading) * along;
    return cast(x, ground + height, z, right[0] * towards, 0, right[1] * towards, G.reachM)[0]?.distance ?? null;
  };
  const nearest = (values) => values.filter((v) => v !== null).reduce((a, v) => (a === null || v < a ? v : a), null);
  const across = Array.from({ length: G.frontRays }, (_, k) => ((2 * k) / (G.frontRays - 1) - 1) * (G.widthM / 2));
  const fronts = across.map((along) => nearest(G.rayHeightsM.map((h) => reach(side, along, h))));
  const middle = fronts[(G.frontRays - 1) / 2];
  // A share of the rays has to agree: a few alone found a lamp post or a column.
  const seen = nearest(fronts.map((d) => (d !== null && fronts.filter((e) => e !== null && e >= d && e - d < G.frontLevelM).length >= G.frontShare * G.frontRays ? d : null)));
  // Past maxFacadeM it is a stand or a fence across the grass, not a garage: the team puts up its own.
  const facadeM = seen !== null && seen <= G.maxFacadeM ? seen : null;
  // Where the team's own front goes when there is none: before any post or strut.
  const post = nearest(fronts);
  const freeM = post !== null && post - G.postClearM >= G.minFacadeM ? Math.min(G.fallbackFacadeM, post - G.postClearM) : G.fallbackFacadeM;
  const openM = facadeM !== null && middle !== null && middle - facadeM > G.openDepthM ? Math.min(G.maxDepthM, middle - facadeM) : 0;
  // A clear stretch of pit wall, as near the box as there is one: circuits bring stands and gates of their own.
  let wallM = null;
  let standX = 0;
  for (const along of G.stand.alongM) {
    const walls = [-0.5, 0, 0.5].flatMap((k) => G.stand.wallRaysM.map((h) => reach(-side, along + k * G.stand.widthM, h)));
    const close = nearest(walls);
    if (close !== null && walls.every((v) => v === null || v - close < G.stand.levelM)) {
      wallM = close;
      standX = along;
      break;
    }
  }
  // The highest ground along the front: a bank would bury what stands on its lowest point.
  const rise = (across, alongs) => Math.max(...alongs.map((along) => floorAt(at.x + Math.cos(at.heading) * along + right[0] * across, at.y + Math.sin(at.heading) * along + right[1] * across, ground) - ground));
  const found = {
    ground, facadeM, freeM, openM, wallM, standX,
    frontY: rise(side * ((facadeM ?? freeM) - 0.3), [-G.sideRayM, 0, G.sideRayM]),
    wallY: wallM === null ? 0 : rise(-side * (wallM - 0.4), [standX]),
  };
  local.geometry.dispose();
  local.material.dispose();
  return found;
};

/**
 * Keeps the own teams' places on `scene`. `sync` runs per own car and frame and only
 * compares a few values once the place stands; a new circuit, or the model that replaces the temporary one, builds it
 * again (RNF-02).
 */
export const createOwnGarages = (scene) => {
  const places = new Map();
  let children = -1;
  let revision = 0;
  let seen = "";
  const lookAtWorld = () => {
    if (scene.children.length === children) return;
    children = scene.children.length;
    const now = worldOf(scene).map((root) => root.uuid).join();
    if (now !== seen) {
      seen = now;
      revision += 1;
    }
  };
  const clear = (place) => {
    if (!place.group) return;
    place.group.removeFromParent();
    place.group.children.forEach((mesh) => mesh.geometry.dispose());
    place.group = null;
  };
  const build = (place, brand, car, circuit, ground) => {
    clear(place);
    const at = pitBoxPoseOf(circuit, car);
    if (!at) return;
    const side = circuit.pit.side < 0 ? -1 : 1;
    const found = surveyBox(worldOf(scene), at, side, ground);
    const front = found.facadeM ?? found.freeM;
    const session = car.teamCount >= 1;
    const cos = Math.cos(at.heading);
    const sin = Math.sin(at.heading);
    // Where this session parks the team's cars, in the place's own frame: its back walls go behind them.
    const cars = !session ? [] : Array.from({ length: Math.min(2, Math.max(1, Math.round(car.garageBays || 2))) }, (_, bay) => {
      const pose = garagePoseOf(circuit, { ...car, garageBay: bay }, at.metres);
      const dx = pose.x - at.x;
      const dy = pose.y - at.y;
      const z = -dx * sin + dy * cos;
      return { x: dx * cos + dy * sin, z: z + side * 3.2, inside: pose.kind === "inside" || (pose.kind === "legacy" && Math.abs(z) + 1 > front) };
    });
    const { stand } = G;
    const lanes = workingLaneOf(circuit);
    // Between the cars on the fast lane and the wall: no room, no stand.
    const roomFrom = lanes.fast + lanes.work + stand.laneClearM + stand.depthM;
    place.group = buildOwnGarage(brand, {
      side, session, cars,
      facadeM: front >= G.minFacadeM ? front : null,
      openM: found.openM, frontY: found.frontY, wallY: found.wallY, standX: found.standX,
      wallM: found.wallM !== null && found.wallM >= roomFrom && found.wallM <= stand.maxWallM ? found.wallM : NaN,
    }, { short: car.teamShort || car.short, name: car.teamName, year: place.year });
    place.group.position.set(at.x, found.ground, at.y);
    place.group.rotation.y = -at.heading;
    place.survey = found;
    scene.add(place.group);
    children = scene.children.length;
  };
  return {
    places,
    sync(brand, car, circuit, x, z, ground, year) {
      if (!scene || !circuit?.pit?.path) return;
      let place = places.get(car.teamId);
      if (!place) {
        place = { group: null, circuit: null, revision: -1, brand: null, box: null, survey: null, year };
        places.set(car.teamId, place);
      }
      lookAtWorld();
      if (place.circuit === circuit && place.revision === revision && place.brand === brand) return;
      if (place.circuit !== circuit) {
        clear(place);
        place.box = pitBoxPoseOf(circuit, car);
      }
      // The height of the lane is read from a car near it: the grid, or the garage.
      if (!place.box || Math.hypot(place.box.x - x, place.box.y - z) > G.nearM) return;
      place.circuit = circuit;
      place.revision = revision;
      place.brand = brand;
      build(place, brand, car, circuit, ground);
    },
    dispose() {
      places.forEach(clear);
      places.clear();
    },
  };
};
