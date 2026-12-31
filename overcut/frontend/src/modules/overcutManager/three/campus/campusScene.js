/**
 * The headquarters as a place (RF-HQ-01, RF-3D-04 idea of a camera per subject): land, roads, trees, the buildings of
 * buildings.js, a sun that throws shadows and a camera that flies to the building you pick. No React here.
 *
 *   const campus = createCampus({ canvas, year, colour, colour2, name, winter });
 *   campus.setState({ factory: { level, works, condition, available } });
 *   campus.select("factory" | null); campus.hover(id | null); campus.pick(x, y); campus.project(id)
 *   campus.frame(dt) draws; campus.dispose()
 */

import * as THREE from "three";
import { createRenderer } from "../studio";
import { createSurfaces } from "./surfaces";
import { PARKS, PLOTS, ROADS, styleFor, topOf } from "./layout";
import { createBatch, createBuilding, groundUv, slab } from "./buildings";

const HOME = { target: new THREE.Vector3(-6, 0, 2), distance: 312, yaw: 0.4, pitch: 0.6 };
const FLY = 1.15;
const smooth = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const clamp = THREE.MathUtils.clamp;

let seed = 11;
const rand = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};

const SKY = {
  day: { top: "#4f86c6", low: "#d8e3ea", sun: "#ffe2b8", ground: "#8d8f74", light: 3.1, sky: 0.85, angle: [-0.55, 0.52, 0.62] },
  winter: { top: "#8ea6bf", low: "#e4e6e5", sun: "#ffe9cf", ground: "#8a8c7c", light: 2.3, sky: 1, angle: [-0.7, 0.36, 0.55] },
};

const dome = (look) => new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  uniforms: { top: { value: new THREE.Color(look.top) }, low: { value: new THREE.Color(look.low) }, sun: { value: new THREE.Vector3(...look.angle).normalize() } },
  vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform vec3 top; uniform vec3 low; uniform vec3 sun; varying vec3 d; void main(){ float h = clamp(d.y*1.5,0.0,1.0); vec3 c = mix(low, top, pow(h,0.6)); c += vec3(1.0,0.8,0.55)*pow(max(dot(normalize(d),sun),0.0),24.0)*0.28; gl_FragColor = linearToOutputTexel(vec4(c,1.0)); }",
}));

/** Where a tree may stand: off the plots, the roads and the car parks. */
const free = (x, z, gap = 4) =>
  Object.values(PLOTS).every((plot) => Math.abs(x - plot.x) > plot.w / 2 + gap || Math.abs(z - plot.z) > plot.d / 2 + gap)
  && PARKS.every(([px, pz, w, d]) => Math.abs(x - px) > w / 2 + gap || Math.abs(z - pz) > d / 2 + gap)
  && ROADS.every(([x1, z1, x2, z2, w]) => (x1 === x2 ? Math.abs(x - x1) > w / 2 + gap || z < Math.min(z1, z2) - gap || z > Math.max(z1, z2) + gap : Math.abs(z - z1) > w / 2 + gap || x < Math.min(x1, x2) - gap || x > Math.max(x1, x2) + gap));

const hill = (x, z) => {
  const far = Math.max(0, Math.hypot(x * 0.8, z) - 175);
  return Math.min(46, far * far * 0.0011) * (0.55 + 0.45 * Math.sin(x * 0.013 + 1) * Math.cos(z * 0.011)) ;
};

const landscape = (scene, surfaces, winter) => {
  const ground = groundUv(new THREE.PlaneGeometry(1300, 1300, 90, 90).rotateX(-Math.PI / 2), 14);
  const { position } = ground.attributes;
  for (let n = 0; n < position.count; n += 1) position.setY(n, hill(position.getX(n), position.getZ(n)) - 0.06);
  ground.computeVertexNormals();
  const land = new THREE.Mesh(ground, surfaces.flat.grass);
  land.receiveShadow = true;
  scene.add(land);

  const batch = createBatch(surfaces);
  ROADS.forEach(([x1, z1, x2, z2, w]) => {
    const vertical = x1 === x2;
    const length = Math.abs(vertical ? z2 - z1 : x2 - x1);
    const [x, z] = [(x1 + x2) / 2, (z1 + z2) / 2];
    batch.add("concrete", slab(x, 0, z, vertical ? w + 0.8 : length, vertical ? length : w + 0.8, 0.05, 8));
    batch.add("asphalt", slab(x, 0.02, z, vertical ? w : length + (w < 9 ? w : 0), vertical ? length + w : w, 0.06, 10));
    for (let s = 3; s < length; s += 7) batch.add("white", slab(vertical ? x : Math.min(x1, x2) + s, 0.08, vertical ? Math.min(z1, z2) + s : z, vertical ? 0.14 : 3, vertical ? 3 : 0.14, 0.02));
  });
  PARKS.forEach(([x, z, w, d, bays]) => {
    batch.add("asphalt", slab(x, 0, z, w, d, 0.07, 10));
    for (let n = 0; n <= bays; n += 1) [-1, 1].forEach((side) => batch.add("white", slab(x - w / 2 + (n * w) / bays, 0.07, z + side * (d / 2 - 2.4), 0.12, 4.6, 0.02)));
  });
  batch.build(scene, { cast: false });

  // Parked cars, all one shape in several paints.
  const spots = PARKS.flatMap(([x, z, w, d, bays]) => Array.from({ length: bays * 2 }, (_, n) => [x - w / 2 + ((n % bays) + 0.5) * (w / bays), z + (n < bays ? -1 : 1) * (d / 2 - 2.5)])).filter(() => rand() < 0.72);
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.75, 4.2).translate(0, 0.62, 0), surfaces.keep(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 })), spots.length);
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, 0.6, 2.1).translate(0, 1.25, -0.1), surfaces.flat.glass, spots.length);
  const paints = ["#e9eaeb", "#22262b", "#8f979e", "#3b4b63", "#7d2a25", "#d8d2c3", "#4d5a4c"];
  const matrix = new THREE.Matrix4();
  spots.forEach(([x, z], n) => {
    matrix.makeTranslation(x + (rand() - 0.5) * 0.3, 0.05, z + (rand() - 0.5) * 0.5);
    body.setMatrixAt(n, matrix);
    cabin.setMatrixAt(n, matrix);
    body.setColorAt(n, new THREE.Color(paints[Math.floor(rand() * paints.length)]));
  });
  [body, cabin].forEach((mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); });

  // Trees: three crowns each, in woods around the site and in rows along the roads.
  const trees = [];
  for (let z = 16; z < 76; z += 9) [-20.5, -7.5].forEach((x) => free(x, z, 0.4) && trees.push([x, z, 0.75]));
  for (let x = -112; x < 98; x += 11) [15.5, 1.2].forEach((z) => free(x, z, 0.8) && trees.push([x, z, 0.7]));
  for (let x = -180; x < 180; x += 12) trees.push([x + rand() * 3, 76.5, 0.9]);
  for (let tries = 0; tries < 5200 && trees.length < 1500; tries += 1) {
    const [x, z] = [(rand() - 0.5) * 620, (rand() - 0.55) * 560];
    const away = Math.hypot(x * 0.85, z);
    const clump = Math.sin(x * 0.045 + 2) + Math.cos(z * 0.051) + Math.sin((x + z) * 0.021);
    if (!free(x, z, 6) || (away < 150 ? clump < 1.35 : clump < 0.1) || (z > 92 && z < 170 && rand() < 0.75)) continue;
    trees.push([x, z, 0.8 + rand() * 0.75]);
  }
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), surfaces.keep(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })), trees.length * 3);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.26, 3, 6).translate(0, 1.5, 0), surfaces.flat.bark, trees.length);
  const [quaternion, scale, place, tone] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  trees.forEach(([x, z, size], n) => {
    const y = hill(x, z) - 0.1;
    trunk.setMatrixAt(n, matrix.compose(place.set(x, y, z), quaternion.identity(), scale.setScalar(size)));
    const hue = winter ? 0.09 + rand() * 0.06 : 0.22 + rand() * 0.07;
    for (let k = 0; k < 3; k += 1) {
      const r = size * (k === 0 ? 2.5 : 1.75 + rand() * 0.4);
      place.set(x + (k ? (rand() - 0.5) * 2.6 * size : 0), y + size * (k === 0 ? 4.3 : 3.6 + rand() * 1.6), z + (k ? (rand() - 0.5) * 2.6 * size : 0));
      crown.setMatrixAt(n * 3 + k, matrix.compose(place, quaternion.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, 0)), scale.set(r, r * 0.9, r)));
      crown.setColorAt(n * 3 + k, tone.setHSL(hue, winter ? 0.26 : 0.36, (winter ? 0.33 : 0.2) + rand() * 0.09));
    }
  });
  crown.castShadow = true;
  crown.receiveShadow = true;
  trunk.castShadow = true;
  scene.add(crown, trunk);
};

/** Vans and the team's transporters going about their business. */
const traffic = (scene, surfaces) => {
  const make = (truck) => {
    const group = new THREE.Group();
    const batch = createBatch(surfaces);
    const part = (tone, w, h, d, x, y) => batch.add(tone, new THREE.BoxGeometry(w, h, d).translate(x, y, 0));
    if (truck) { part("team", 10.5, 2.9, 2.5, -1.8, 2.25); part("team2", 10.52, 0.5, 2.52, -1.8, 1.5); part("team", 2.2, 2.6, 2.4, 5, 1.9); part("glass", 0.3, 0.9, 2.2, 6.05, 2.5); part("dark", 11.5, 0.5, 2, -0.5, 0.6); }
    else { part("white", 4.4, 0.8, 1.8, 0, 0.75); part("glass", 2.3, 0.65, 1.6, -0.2, 1.4); }
    batch.build(group);
    scene.add(group);
    return group;
  };
  const inside = [[190, 86.5], [-11.8, 86.5], [-11.8, 10.2], [98, 10.2], [98, -66], [-116, -66], [-116, 5.8], [-16.2, 5.8], [-16.2, 81.5], [-190, 81.5]];
  const outside = [[-190, 86.5], [190, 86.5]];
  const back = [[190, 81.5], [-190, 81.5]];
  const measure = (points) => points.reduce((list, point, n) => [...list, n ? list[n - 1] + Math.hypot(point[0] - points[n - 1][0], point[1] - points[n - 1][1]) : 0], []);
  return [[true, inside, 0.12, 7], [false, inside, 0.55, 9], [false, outside, 0.2, 15], [false, back, 0.6, 14], [false, outside, 0.75, 15]].map(([truck, points, offset, speed]) => {
    const marks = measure(points);
    return { group: make(truck), points, marks, s: offset * marks[marks.length - 1], speed };
  });
};
const drive = (car, dt) => {
  const total = car.marks[car.marks.length - 1];
  car.s = (car.s + car.speed * dt) % total;
  const n = Math.max(1, car.marks.findIndex((mark) => mark >= car.s));
  const [a, b] = [car.points[n - 1], car.points[n]];
  const k = (car.s - car.marks[n - 1]) / (car.marks[n] - car.marks[n - 1]);
  car.group.position.set(a[0] + (b[0] - a[0]) * k, 0.08, a[1] + (b[1] - a[1]) * k);
  const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const turn = Math.atan2(Math.sin(yaw - car.group.rotation.y), Math.cos(yaw - car.group.rotation.y));
  car.group.rotation.y += turn * Math.min(1, dt * 5);
};

/** What a corner of the ground says about a plot: outlined when it is pointed at, filled when it is empty land to build on. */
const outline = (plot, material) => {
  const [w, d] = [plot.w + 5, plot.d + 5];
  const shape = new THREE.Shape([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
  const [iw, id] = [w - 1.1, d - 1.1];
  shape.holes.push(new THREE.Path([[-iw / 2, -id / 2], [iw / 2, -id / 2], [iw / 2, id / 2], [-iw / 2, id / 2]].map(([x, y]) => new THREE.Vector2(x, y))));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material);
  mesh.position.set(plot.x, 0.28, plot.z);
  mesh.visible = false;
  return mesh;
};

export const createCampus = ({ canvas, year, colour, colour2, name, ink = "#1b2026", winter = false, still = false }) => {
  seed = 11;
  const look = winter ? SKY.winter : SKY.day;
  const renderer = createRenderer(canvas, { shadows: true, tone: "aces" });
  renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(look.low), 260, 760);
  scene.background = new THREE.Color(look.low);
  const sky = dome(look);
  scene.add(sky);
  // The glass reflects this sky.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.add(dome(look));
  room.add(new THREE.Mesh(new THREE.CircleGeometry(800, 24).rotateX(-Math.PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: look.ground })));
  const reflection = pmrem.fromScene(room, 0, 1, 1000);
  pmrem.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = look.sky;
  const sun = new THREE.DirectionalLight(look.sun, look.light);
  sun.position.set(...look.angle).multiplyScalar(240);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -165, right: 165, top: 130, bottom: -130, near: 20, far: 520 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  scene.add(sun);
  const style = styleFor(year);
  const surfaces = createSurfaces({ style, colour, colour2, winter });
  landscape(scene, surfaces, winter);
  const cars = traffic(scene, surfaces);
  cars.forEach((car) => { car.group.rotation.y = 0; drive(car, 0.001); });

  const gold = surfaces.keep(new THREE.MeshBasicMaterial({ color: "#F2B705", toneMapped: false }));
  const pale = surfaces.keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false }));
  const shown = new Map();
  const camera = new THREE.PerspectiveCamera(30, 2, 1, 1200);
  const view = { target: HOME.target.clone(), distance: HOME.distance, yaw: HOME.yaw, pitch: HOME.pitch };
  let flight = null;
  let selected = null;
  let hovered = null;
  let fit = 1;
  let offset = 0;
  let clock = 0;
  let live = true;

  const homeOf = (id) => {
    // On a phone held upright the site is seen along its long side.
    if (!id) return camera.aspect < 0.95 ? { target: new THREE.Vector3(-6, 0, 0), distance: 430, yaw: 1.32, pitch: 0.78 } : { ...HOME, distance: HOME.distance * fit };
    const plot = PLOTS[id];
    return { target: new THREE.Vector3(plot.x, 4, plot.z), distance: (Math.max(plot.w, plot.d * 1.3) * 1.7 + 42) * fit, yaw: plot.x > 40 ? 0.32 : plot.x < -60 ? 0.78 : 0.52, pitch: 0.44 };
  };
  const fly = (to, instant = false) => {
    if (instant || still) {
      view.target.copy(to.target);
      Object.assign(view, { distance: to.distance, yaw: to.yaw, pitch: to.pitch });
      flight = null;
    } else flight = { from: { target: view.target.clone(), distance: view.distance, yaw: view.yaw, pitch: view.pitch }, to, t: 0 };
  };
  const place = () => {
    const { target, distance, yaw, pitch } = view;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance, target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(target);
    scene.fog.near = distance + 60;
    scene.fog.far = distance + 620;
  };

  const paint = () => shown.forEach((entry, id) => {
    entry.ring.visible = id === selected || id === hovered;
    entry.ring.material = id === selected ? gold : pale;
  });

  const api = {
    scene, camera, renderer,
    setState(state) {
      let changed = false;
      Object.keys(PLOTS).forEach((id) => {
        const now = state[id];
        const key = now && now.available ? `${now.level}:${now.works?.stage || ""}:${now.works?.to || ""}` : "none";
        const old = shown.get(id);
        if (old?.key === key) return;
        changed = true;
        const ring = old?.ring || outline(PLOTS[id], gold);
        if (!old) scene.add(ring);
        if (old?.group) {
          scene.remove(old.group);
          old.group.traverse((node) => node.isMesh && node.geometry.dispose());
        }
        const group = key === "none" ? null : createBuilding({ id, level: now.level, works: now.works, style, surfaces, name, ink });
        if (group) {
          scene.add(group);
          // A level gained since last seen rises out of the ground.
          if (old?.group && now.level > (old.level || 0) && !still) group.userData.rise = 0;
        }
        shown.set(id, { key, group, ring, level: now?.level || 0, available: key !== "none", top: topOf(id, now?.level || 0, Boolean(now?.works)) });
      });
      if (changed) renderer.shadowMap.needsUpdate = true;
      paint();
    },
    select(id, { instant = false } = {}) {
      if (selected === id && !instant) return;
      selected = id;
      paint();
      fly(homeOf(id), instant);
    },
    hover(id) {
      if (hovered === id) return;
      hovered = id;
      paint();
    },
    /** The building under a point of the canvas (-1..1), by the box of its plot. */
    pick(x, y) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      let best = null;
      const [box, hit] = [new THREE.Box3(), new THREE.Vector3()];
      shown.forEach((entry, id) => {
        if (!entry.available) return;
        const plot = PLOTS[id];
        box.min.set(plot.x - plot.w / 2, 0, plot.z - plot.d / 2);
        box.max.set(plot.x + plot.w / 2, entry.top, plot.z + plot.d / 2);
        if (!ray.ray.intersectBox(box, hit)) return;
        const distance = hit.distanceTo(camera.position);
        if (!best || distance < best.distance) best = { id, distance };
      });
      return best?.id || null;
    },
    /** Where a building's label goes, 0..1 of the canvas, or null behind the camera. */
    project(id) {
      const entry = shown.get(id);
      if (!entry?.available) return null;
      const point = new THREE.Vector3(PLOTS[id].x, entry.top + 2.5, PLOTS[id].z).project(camera);
      return point.z < 1 ? { x: (point.x + 1) / 2, y: (1 - point.y) / 2 } : null;
    },
    orbit(dx, dy) {
      flight = null;
      view.yaw -= dx * 0.005;
      view.pitch = clamp(view.pitch + dy * 0.004, 0.16, 1.25);
    },
    zoom(factor) {
      flight = null;
      view.distance = clamp(view.distance * factor, 36, 480);
    },
    /** `shift`: share of the width that panels cover on the right (+) or the left (-). */
    resize(width, height, shift = 0) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      fit = clamp(1.75 / camera.aspect, 0.85, 2.1);
      offset = shift;
      if (offset) camera.setViewOffset(width, height, (offset * width) / 2, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      fly(homeOf(selected), true);
    },
    frame(dt) {
      clock += dt;
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / FLY);
        const k = smooth(flight.t);
        const { from, to } = flight;
        view.target.lerpVectors(from.target, to.target, k);
        ["distance", "yaw", "pitch"].forEach((key) => { view[key] = from[key] + (to[key] - from[key]) * k; });
        // It climbs a little on the way, so it never crosses a building.
        view.distance += Math.sin(Math.PI * k) * 26;
        if (flight.t >= 1) flight = null;
      }
      place();
      let moving = false;
      if (!still) {
        cars.forEach((car) => drive(car, dt));
        shown.forEach((entry) => {
          const data = entry.group?.userData;
          if (!data) return;
          if (data.rise !== undefined) {
            data.rise = Math.min(1, data.rise + dt / 0.9);
            entry.group.scale.y = 0.35 + 0.65 * smooth(data.rise);
            if (data.rise >= 1) delete data.rise;
            moving = true;
          }
          data.cranes.forEach((crane, n) => {
            crane.jib.rotation.y = Math.sin(clock * 0.16 + n) * 1.5 - 0.7;
            crane.trolley.position.x = crane.reach * (0.55 + 0.35 * Math.sin(clock * 0.23 + n * 2));
            moving = true;
          });
        });
      }
      // Shadows only cost when something throws a new one.
      renderer.shadowMap.autoUpdate = moving || (!still && live);
      renderer.render(scene, camera);
    },
    dispose() {
      live = false;
      scene.traverse((node) => node.isMesh && node.geometry.dispose());
      sky.material.dispose();
      surfaces.dispose();
      reflection.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  api.select(null, { instant: true });
  return api;
};
