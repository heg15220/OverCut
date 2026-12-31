/**
 * The car in the factory (RF-DEV-01, RF-DEV-02, RF-DEV-04, RF-3D-02): one car, three rooms. The workshop, where it is taken
 * apart; the wind tunnel, with its rolling road, its strut and smoke over the car; and the CFD room, where the same car shows
 * how the air meets it. The camera goes to the part you are working on. No React here.
 *
 *   const stage = createFactoryStage({ canvas, colour, year });
 *   stage.setCar(group); stage.setMode("workshop" | "tunnel" | "cfd"); stage.focus(part | null); stage.project(part); stage.frame(dt)
 */

import * as THREE from "three";
import { createContactShadow } from "../contactShadow";
import { createRenderer, studioEnvironmentFor } from "../studio";
import { createAirflow, outlineOf, pressureMaterial } from "./airflow";

const FLY = 0.9;
const smooth = (k) => k * k * (3 - 2 * k);
const clamp = THREE.MathUtils.clamp;

/** Where each part is, as shares of the car's box (x from the tail to the nose, y up, z to the right), and how it is looked at. */
export const SPOTS = {
  frontWing: { at: [0.965, 0.2, 0.28], look: [0.86, 0.25, 0], distance: 3.5, yaw: 0.92, pitch: 0.26 },
  rearWing: { at: [0.045, 0.94, 0.18], look: [0.14, 0.6, 0], distance: 3.5, yaw: -0.72, pitch: 0.2 },
  chassis: { at: [0.63, 0.62, 0.1], look: [0.6, 0.45, 0], distance: 4.1, yaw: 0.72, pitch: 0.46 },
  sidepods: { at: [0.44, 0.48, 0.36], look: [0.44, 0.36, 0.1], distance: 3.9, yaw: 0.38, pitch: 0.3 },
  floor: { at: [0.46, 0.1, 0.46], look: [0.42, 0.14, 0.1], distance: 4.4, yaw: 0.3, pitch: 0.07 },
  suspension: { at: [0.79, 0.34, 0.26], look: [0.78, 0.3, 0.1], distance: 3.1, yaw: 0.8, pitch: 0.36 },
  engine: { at: [0.3, 0.62, 0.02], look: [0.32, 0.42, 0], distance: 3.9, yaw: -0.35, pitch: 0.42 },
  gearbox: { at: [0.12, 0.3, 0.02], look: [0.16, 0.32, 0], distance: 3.4, yaw: -0.95, pitch: 0.28 },
  ers: { at: [0.5, 0.3, 0.3], look: [0.46, 0.3, 0], distance: 4, yaw: 0.2, pitch: 0.36 },
};
const HOME = { look: [0.5, 0.34, 0], distance: 8.2, yaw: 0.86, pitch: 0.24 };

const canvasTexture = (width, height, draw, repeat = null) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
};

const box = (w, h, d, x, y, z, material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  return mesh;
};

/** The workshop: a clean floor with the car's bay marked on it, benches and a rack against the wall. */
const workshopRoom = (colour, name, keep) => {
  const room = new THREE.Group();
  const floor = keep(new THREE.MeshStandardMaterial({ color: "#7d838a", roughness: 0.34, metalness: 0.05, map: canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(0,0,0,0.13)"; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    for (let n = 0; n < 700; n += 1) { g.fillStyle = `rgba(0,0,0,${0.012 + ((n * 7) % 5) * 0.004})`; g.fillRect((n * 97) % w, (n * 57) % h, 2, 2); }
  }, [11, 11]) }));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 34).rotateX(-Math.PI / 2), floor);
  room.add(ground);
  const line = keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5 }));
  [[7, 0.07, 0, 1.5], [7, 0.07, 0, -1.5], [0.07, 3.07, 3.5, 0], [0.07, 3.07, -3.5, 0]].forEach(([w, d, x, z]) => room.add(box(w, 0.004, d, x, 0.001, z, line)));
  const wall = keep(new THREE.MeshStandardMaterial({ color: "#c9ced4", roughness: 0.75 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: "#59626c", roughness: 0.6 }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: "#9ca3aa", roughness: 0.3, metalness: 0.8 }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: "#fffaf0", toneMapped: false }));
  // The team's name on the wall, in the headline face once the page has it.
  const signs = keep(new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, color: "#2a3037" }));
  const write = () => {
    signs.map?.dispose();
    signs.map = canvasTexture(1536, 256, (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = '400 210px "OC Anton", Anton, Impact, sans-serif';
      g.fillText(name, w / 2, h / 2 + 10, w - 20);
    });
    signs.needsUpdate = true;
  };
  write();
  document.fonts?.load?.('400 210px "OC Anton"').then(write).catch(() => {});
  for (const [x, z, turn] of [[0, -8, 0], [-10, 0, Math.PI / 2]]) {
    const side = new THREE.Group();
    side.add(box(22, 5.4, 0.2, 0, 0, 0, wall), box(22, 0.05, 0.24, 0, 1.14, 0, line), box(22, 0.14, 0.26, 0, 0, 0, dark));
    for (let n = -5; n <= 5; n += 1) side.add(box(0.02, 5.4, 0.22, n * 2, 0, 0, dark));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.8), signs);
    sign.position.set(turn ? 1.5 : -1.2, 1.72, 0.14);
    side.add(sign);
    for (let n = -3; n <= 3; n += 1) {
      side.add(box(2.5, 0.9, 0.75, n * 2.9, 0.08, 0.6, dark), box(2.56, 0.05, 0.8, n * 2.9, 0.98, 0.6, steel));
      for (let k = 0; k < 4; k += 1) side.add(box(0.57, 0.18, 0.02, n * 2.9 - 0.93 + k * 0.62, 0.3 + (k % 2) * 0.3, 0.99, k === n + 1 ? line : steel));
    }
    side.position.set(x, 0, z);
    side.rotation.y = turn;
    room.add(side);
  }
  // Tyres on their racks.
  const rubber = keep(new THREE.MeshStandardMaterial({ color: "#17191c", roughness: 0.9 }));
  for (let n = 0; n < 8; n += 1) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 28), rubber);
    tyre.position.set(-6.4 + (n % 4) * 0.02, 0.17 + (n % 4) * 0.33, -4.8 + Math.floor(n / 4) * 0.8);
    room.add(tyre);
  }
  for (let n = -2; n <= 2; n += 1) room.add(box(9, 0.05, 0.22, 0, 4.9, n * 2, glow));
  return room;
};

/** The test section: a rolling road, pale walls with their joints, the nozzle ahead and the strut that holds the car. */
const tunnelRoom = (colour, keep) => {
  const room = new THREE.Group();
  const wall = keep(new THREE.MeshStandardMaterial({ color: "#a9b3bc", roughness: 0.6, side: THREE.BackSide }));
  const joint = keep(new THREE.MeshStandardMaterial({ color: "#8b949d", roughness: 0.6 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: "#1e2329", roughness: 0.6, metalness: 0.2 }));
  const line = keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5 }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: "#f6fbff", toneMapped: false }));
  const [w, h, bevel] = [3.6, 4, 0.9];
  const section = new THREE.Shape([[-w, 0], [w, 0], [w, h - bevel], [w - bevel, h], [bevel - w, h], [-w, h - bevel]].map(([x, y]) => new THREE.Vector2(x, y)));
  const tube = new THREE.Mesh(new THREE.ExtrudeGeometry(section, { depth: 24, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-13, -0.012, 0), wall);
  room.add(tube);
  for (let n = -5; n <= 4; n += 1) room.add(box(0.05, 0.02, w * 2, n * 2.2, 0.002, 0, joint), box(0.05, h - bevel, 0.02, n * 2.2, 0, -w + 0.02, joint));
  const belt = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#3b4148"; g.fillRect(0, 0, 256, 256);
    g.fillStyle = "#454c54"; for (let n = 0; n < 8; n += 1) g.fillRect(n * 32, 0, 2, 256);
    g.fillStyle = "#5a636c"; g.fillRect(0, 0, 5, 256);
  }, [6, 1]);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 2.7).rotateX(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ map: belt, roughness: 0.7 })));
  road.position.y = 0.006;
  room.add(road);
  [-1, 1].forEach((side) => room.add(box(9.4, 0.012, 0.08, 0, 0, side * 1.4, line), box(9, 0.04, 0.34, 0, 3.1, side * (w - 0.5), glow)));
  // The nozzle upstream, a honeycomb you can see through to the fan.
  const honey = canvasTexture(256, 256, (g) => {
    g.fillStyle = "#0d1116"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#8f9aa5"; g.lineWidth = 5;
    for (let n = 0; n <= 8; n += 1) { g.beginPath(); g.moveTo(n * 32, 0); g.lineTo(n * 32, 256); g.moveTo(0, n * 32); g.lineTo(256, n * 32); g.stroke(); }
  }, [5, 3]);
  const nozzle = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h).rotateY(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ map: honey, roughness: 0.8 })));
  nozzle.position.set(10.6, h / 2, 0);
  room.add(nozzle);
  const strut = new THREE.Group();
  strut.add(box(0.5, 2.6, 0.1, -0.25, 1.42, 0, dark), box(0.16, 0.9, 0.06, 0, 0.72, 0, dark));
  room.add(strut);
  room.userData = { belt, strut };
  return room;
};

/** The CFD room: the grid of the computation and nothing else. */
const cfdRoom = (keep) => {
  const room = new THREE.Group();
  const grid = new THREE.GridHelper(40, 80, "#2d5b8c", "#1b3655");
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  keep(grid.material);
  const wall = new THREE.GridHelper(40, 80, "#1b3655", "#152a43");
  wall.rotation.x = Math.PI / 2;
  wall.position.set(0, 0, -5);
  wall.material.transparent = true;
  wall.material.opacity = 0.4;
  keep(wall.material);
  room.add(grid, wall);
  return room;
};

export const createFactoryStage = ({ canvas, colour = "#c8102e", name = "", still = false }) => {
  const renderer = createRenderer(canvas, { alpha: false, shadows: false, tone: "neutral", supersample: true });
  const scene = new THREE.Scene();
  scene.environment = studioEnvironmentFor(renderer);
  const kept = [];
  const keep = (material) => { kept.push(material); return material; };
  const rooms = { workshop: workshopRoom(colour, name, keep), tunnel: tunnelRoom(colour, keep), cfd: cfdRoom(keep) };
  Object.values(rooms).forEach((room) => scene.add(room));
  const LOOKS = { workshop: { back: "#a3abb3", env: 1.7, key: 1.6, fog: [14, 34] }, tunnel: { back: "#8a949d", env: 1.45, key: 1.1, fog: [10, 26] }, cfd: { back: "#081321", env: 0.8, key: 0.6, fog: [9, 24] } };
  scene.fog = new THREE.Fog("#5b636c", 14, 34);
  scene.background = new THREE.Color("#5b636c");
  scene.add(new THREE.HemisphereLight("#eef4ff", "#6a7077", 1.5));
  const key = new THREE.DirectionalLight("#fff6ea", 1.2);
  key.position.set(4, 7, 5);
  scene.add(key);
  const contact = createContactShadow();
  const camera = new THREE.PerspectiveCamera(30, 2, 0.1, 80);
  const holder = new THREE.Group();
  scene.add(holder);
  const paint = keep(pressureMaterial());

  let car = null;
  let outline = null;
  let air = null;
  let stamp = "";
  let shaded = false;
  let mode = "workshop";
  let part = null;
  let fit = 1;
  let clock = 0;
  let flight = null;
  const view = { target: new THREE.Vector3(0, 0.4, 0), distance: HOME.distance, yaw: HOME.yaw, pitch: HOME.pitch };
  const size = new THREE.Vector3(5.2, 1, 1.9);
  const middle = new THREE.Vector3();

  const spotIn = ([x, y, z]) => new THREE.Vector3(middle.x + (x - 0.5) * size.x, y * size.y, middle.z + z * size.z);
  const aim = () => {
    const spot = SPOTS[part] || HOME;
    return { target: spotIn(spot.look), distance: spot.distance * fit * (part ? 1 : size.x / 5.2), yaw: spot.yaw, pitch: spot.pitch };
  };
  const fly = (instant = false) => {
    const to = aim();
    if (instant || still) {
      view.target.copy(to.target);
      Object.assign(view, { distance: to.distance, yaw: to.yaw, pitch: to.pitch });
      flight = null;
      return;
    }
    // The short way round.
    const yaw = view.yaw + Math.atan2(Math.sin(to.yaw - view.yaw), Math.cos(to.yaw - view.yaw));
    flight = { from: { ...view, target: view.target.clone() }, to: { ...to, yaw }, t: 0 };
  };

  const repaint = () => {
    car?.traverse((node) => {
      if (!node.isMesh || node.name === "contact-shadow") return;
      if (mode === "cfd" && !node.userData.factoryPaint) {
        node.userData.factoryPaint = node.material;
        node.material = paint;
      } else if (mode !== "cfd" && node.userData.factoryPaint) {
        node.material = node.userData.factoryPaint;
        delete node.userData.factoryPaint;
      }
    });
  };
  const measure = () => {
    outline = outlineOf(car);
    if (!outline) return;
    outline.box.getSize(size);
    outline.box.getCenter(middle);
    car.position.set(-middle.x, -Math.min(0, outline.box.min.y), -middle.z);
    middle.set(0, 0, 0);
    if (air) {
      holder.remove(air.mesh);
      air.dispose();
    }
    air = createAirflow(outline);
    air.mesh.position.copy(car.position);
    holder.add(air.mesh);
    rooms.tunnel.userData.strut.position.set(size.x * 0.06, Math.max(0, size.y - 1.0), 0);
    if (!flight) fly(true);
  };
  const applyMode = () => {
    const look = LOOKS[mode];
    Object.entries(rooms).forEach(([id, room]) => { room.visible = id === mode; });
    scene.background.set(look.back);
    scene.fog.color.set(look.back);
    [scene.fog.near, scene.fog.far] = look.fog;
    scene.environmentIntensity = look.env;
    key.intensity = look.key;
    repaint();
  };
  applyMode();

  return {
    renderer, camera, scene,
    setCar(next) {
      if (car) {
        const was = mode;
        mode = "workshop";
        repaint();
        mode = was;
        holder.remove(car);
      }
      car = next;
      stamp = "";
      if (car) {
        holder.add(car);
        measure();
        repaint();
      }
    },
    setMode(next) {
      if (next === mode) return;
      mode = next;
      applyMode();
    },
    focus(next, { instant = false } = {}) {
      part = SPOTS[next] ? next : null;
      fly(instant);
    },
    project(id) {
      if (!SPOTS[id]) return null;
      const point = spotIn(SPOTS[id].at).project(camera);
      return point.z < 1 ? { x: (point.x + 1) / 2, y: (1 - point.y) / 2 } : null;
    },
    orbit(dx, dy) {
      flight = null;
      view.yaw -= dx * 0.007;
      view.pitch = clamp(view.pitch + dy * 0.005, 0.03, 1.2);
    },
    zoom(factor) {
      flight = null;
      view.distance = clamp(view.distance * factor, 2.4, 9.5);
    },
    resize(width, height, shift = 0) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      fit = clamp(1.7 / camera.aspect, 0.92, 2.4);
      if (shift) camera.setViewOffset(width, height, (shift * width) / 2, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      fly(true);
    },
    frame(dt) {
      clock += dt;
      // A sharper level of the model may have arrived.
      const now = car ? `${car.id}:${car.userData.loaded ?? 0}` : "";
      if (car && now !== stamp) {
        stamp = now;
        const was = mode;
        mode = "workshop";
        repaint();
        measure();
        shaded = false;
        mode = was;
        repaint();
      }
      if (car && !shaded && mode !== "cfd") shaded = contact.bake(renderer, car);
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / FLY);
        const k = smooth(flight.t);
        view.target.lerpVectors(flight.from.target, flight.to.target, k);
        ["distance", "yaw", "pitch"].forEach((name) => { view[name] = flight.from[name] + (flight.to[name] - flight.from[name]) * k; });
        if (flight.t >= 1) flight = null;
      }
      const { target, distance, yaw, pitch } = view;
      camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance, Math.max(0.12, target.y + Math.sin(pitch) * distance), target.z + Math.cos(yaw) * Math.cos(pitch) * distance);
      camera.lookAt(target);
      if (air) {
        const show = mode === "workshop" ? 0 : mode === "cfd" ? 0.95 : 0.8;
        const { share, heat, time } = air.material.uniforms;
        share.value += (show - share.value) * Math.min(1, still ? 1 : dt * 3.5);
        heat.value = mode === "cfd" ? 1 : 0;
        time.value = still ? 0.6 : clock;
        air.mesh.visible = share.value > 0.01;
      }
      if (mode === "tunnel" && !still) {
        rooms.tunnel.userData.belt.offset.x = (clock * 1.7) % 1;
        (car?.userData.wheels || []).forEach((wheel) => { if (wheel.spin) wheel.spin.rotation.z -= dt * 26; });
      }
      renderer.render(scene, camera);
    },
    dispose() {
      Object.values(rooms).forEach((room) => room.traverse((node) => node.geometry?.dispose()));
      kept.forEach((material) => { material.map?.dispose(); material.dispose(); });
      air?.dispose();
      contact.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
