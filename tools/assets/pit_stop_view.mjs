/** Banco visual de la parada en boxes: el rig del juego (three/pitCrewRig.js) sobre un coche real, en Chrome.
 *  RF-SIM-12, RF-STF-07, RF-3D-01/02/04, RNF-02, RNF-05.
 *
 *   node tools/assets/pit_stop_view.mjs 2024:ferrari 2005:ferrari [--wing change|adjust] [--fuel 20] [--at -1,0.3,1.1]
 *        [--views tv,top,low,wheel] [--size 1600x900] [--out <carpeta>] [--stat]
 *
 *  `--at`: segundos de reloj de la parada; con `%` es la parte de la parada (50%). El plan sale de planStop y stopPlanOf, como
 *  en carrera. Las imágenes van a tools/assets/.cache/crew/view/ (fuera de git) y sirven para revisar, no para el juego.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const front = path.resolve(here, "../../overcut/frontend");
const args = process.argv.slice(2);
const option = (flag, otherwise) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : otherwise);
const jobs = args.filter((a) => /^\d{4}:[\w-]+$/.test(a)).map((a) => a.split(":"));
const [W, H] = option("--size", "1600x900").split("x").map(Number);
const out = path.resolve(option("--out", path.join(here, ".cache/crew/view")));
const work = path.join(here, ".cache/crew/bench");
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(work, { recursive: true });
fs.writeFileSync(path.join(work, "entry.mjs"), `
import * as THREE from 'three';
import { createRenderer, environmentFor } from 'manager/three/studio.js';
import { buildCar } from 'manager/three/carModel.js';
import { createAssetCar } from 'manager/three/assets/assetCar.js';
import { carAssetFor } from 'manager/three/assets/manifest.js';
import { dressDriver } from 'manager/three/assets/helmets.js';
import { createPitCrewRig } from 'manager/three/pitCrewRig.js';
import { rulesFor } from 'manager/engine/rules.js';
import { planStop } from 'manager/engine/sim/pitStop.js';


import { createStream } from 'overcutTrayectoria/engine/rng.js';
import teams from './teams.json';
const renderer = createRenderer(document.querySelector('canvas'), { shadows: true });
renderer.setPixelRatio(1); renderer.setSize(${W}, ${H});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.open3d = async ({ year, team, wing, fuel }) => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9bfd4');
  scene.environment = environmentFor(renderer); scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight('#cfe0f5', '#4b4a48', 0.9));
  const sun = new THREE.DirectionalLight('#fff1dc', 3.1);
  sun.position.set(6, 12, 7); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: '#66676a', roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const look = teams[year + ':' + team] || { color: '#c8102e', color2: '#f3f1e9' };
  const asset = carAssetFor(year, team);
  const compound = year >= 2007 ? 'medium' : 'dry';
  const procedural = buildCar({ year, color: look.color, color2: look.color2, name: team, number: 1, compound });
  const object = asset ? createAssetCar({ asset, placeholder: procedural, renderer, year }) : procedural;
  dressDriver(object, { driverId: look.driver || null, year, team: { id: team, color: look.color, color2: look.color2 }, renderer });
  scene.add(object);
  const rules = rulesFor(year);
  const drawn = planStop({ rules, crew: 70, tyres: true, refuelLaps: fuel, wing, stream: createStream('bench') });
  const plan = { ...drawn, wheels: drawn.stages.find((s) => s.stage === 'wheels')?.wheels || [], tyres: true, wing, compound: year >= 2007 ? 'hard' : 'dry' };
  plan.stages = drawn.stages; plan.wing = wing; plan.tyres = true;
  const rig = createPitCrewRig(scene, { renderer });
  await rig.ready;
  const camera = new THREE.PerspectiveCamera(36, ${W / H}, 0.05, 300);
  const car = { id: 'c1', teamId: team, teamRef: team, color: look.color, color2: look.color2, compound, teamName: look.name || team, short: look.short || team, number: 1 };
  const entry = { object, compound };
  const pathOf = [{ x: -150, y: 0 }, { x: 150, y: 0 }];
  const step = (t) => {
    const waiting = t < 0;
    const x = waiting ? -Math.max(0, 0.5 * 9 * t * t) : 0;
    car.stopPlan = plan;
    if (t >= 0) car.compound = plan.compound;
    object.position.set(x, 0, 0);
    const pose = { inPit: true, stopped: !waiting, x, y: 0, heading: 0, pitPhase: waiting ? 'BOX_APPROACH' : 'STATIONARY', v: waiting ? 9 * -t : 0, stopT: waiting ? null : t, laneS: 100 + x };
    rig.update(entry, pose, plan, { car, x, z: 0, ground: 0, circuit: null });
    object.userData.sync?.();
  };
  const views = {
    tv: [[6.6, 2.3, 5.6], [0.2, 0.7, 0], 40], top: [[0, 11, 0.01], [0, 0, 0], 48], low: [[4.6, 0.85, 2.7], [0.3, 0.75, 0], 46], wheel: [[3.6, 1.15, 3.4], [1.5, 0.65, 0.95], 32],
    rear: [[-6.2, 1.9, 4.2], [-0.4, 0.7, 0], 40], side: [[0.2, 1.7, 8.6], [0.2, 0.8, 0], 44], nose: [[7, 1.3, 1.6], [2.2, 0.6, 0], 32], fuel: [[-1.2, 1.7, 5], [-0.6, 0.8, 0.8], 40], far: [[22, 9, 24], [0, 0.6, 0], 40], face: [[2.6, 1.6, 2.6], [1.5, 1.0, 1.4], 30], garage: [[5.5, 3.2, -9], [0, 1.4, 3], 52],
  };
  const render = (view) => {
    const [p, at, fov] = views[view]; camera.position.set(...p); camera.up.set(0, 1, 0);
    if (view === 'top') camera.up.set(0, 0, -1);
    camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...at);
    scene.updateMatrixWorld(true); renderer.render(scene, camera);
  };
  const began = performance.now();
  while (performance.now() - began < 25000) { step(1); render('tv'); await wait(100); if ((!asset || object.userData.loaded >= 3) && performance.now() - began > 3500) break; }
  window.shoot = async (t, view) => { for (let k = 0; k < 4; k += 1) { step(t); render(view); await wait(40); } step(t); render(view);
    return { png: renderer.domElement.toDataURL('image/jpeg', 0.93).split(',')[1], calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
  window.timing = (t0, t1, n) => { const cpu = []; for (let k = 0; k < n; k += 1) { const a = performance.now(); step(t0 + ((t1 - t0) * k) / n); cpu.push(performance.now() - a); } cpu.sort((a, b) => a - b); return { p50: cpu[n >> 1], p95: cpu[Math.floor(n * 0.95)] }; };
  window.bench = { scene, rig, object, plan, THREE };
  return { stationary: plan.stationary, stages: plan.stages.map((s) => [s.stage, +s.start.toFixed(2), +s.duration.toFixed(2)]), loaded: object.userData.loaded, asset: asset?.chassis || null };
};
`);
// Los colores de cada equipo, de su pack de temporada.
const packs = path.join(front, "src/modules/overcutManager/data/seasons");
const teams = {};
for (const [year, team] of jobs) {
  const file = [`${year}.json`, `season-${year}.json`].map((n) => path.join(packs, n)).find((f) => fs.existsSync(f));
  const pack = file ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const list = Array.isArray(pack.teams) ? pack.teams : Object.values(pack.teams || {});
  const row = list.find((t) => [t.id, t.teamRef, t.ref, t.constructorRef].includes(team));
  const colours = row && (row.colors || row.colours || [row.color, row.color2]);
  teams[`${year}:${team}`] = { color: (Array.isArray(colours) ? colours[0] : colours?.primary) || option("--color", "#c8102e"), color2: (Array.isArray(colours) ? colours[1] : colours?.secondary) || option("--color2", "#f3f1e9"), name: row?.name, short: row?.short };
}
fs.writeFileSync(path.join(work, "teams.json"), JSON.stringify(teams));
const require = createRequire(`${front}/package.json`);
const webpack = require("webpack");
const compiler = webpack({
  context: front, mode: "development", devtool: false, entry: path.join(work, "entry.mjs"), output: { path: work, filename: "bundle.js" }, ignoreWarnings: [() => true],
  cache: { type: "filesystem", cacheDirectory: path.join(work, "webpack") },
  resolve: { alias: { manager: path.join(front, "src/modules/overcutManager"), overcutTrayectoria: path.join(front, "src/modules/overcutTrayectoria") }, extensions: [".js", ".mjs", ".json"], modules: [path.join(front, "node_modules"), "node_modules"] },
  module: { rules: [{ test: /\.m?js$/, resolve: { fullySpecified: false } }] },
  plugins: [new webpack.DefinePlugin({ "process.env.PUBLIC_URL": '""', "process.env.REACT_APP_PUBLIC_BUILD": '"false"' }), new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
});
await new Promise((ok, fail) => compiler.run((e, r) => compiler.close(() => (e || r.hasErrors() ? fail(e || Error(r.toString("errors-only").slice(0, 3000))) : ok()))));
const types = { ".wasm": "application/wasm", ".js": "application/javascript", ".glb": "model/gltf-binary", ".json": "application/json", ".webp": "image/webp" };
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/") return void res.setHeader("content-type", "text/html").end('<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas></canvas><script src="/bundle.js"></script>');
  const base = url === "/bundle.js" ? work : path.join(front, "public");
  const file = path.join(base, url);
  if (!file.startsWith(base) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void res.writeHead(404).end();
  res.setHeader("content-type", types[path.extname(file)] || "application/octet-stream");
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=default", "--enable-webgl", "--ignore-gpu-blocklist"] });
  for (const [year, team] of jobs) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on("pageerror", (e) => { console.error("PAGE", e.message, (e.stack || "").split("\n").slice(0, 4).join(" | ")); process.exitCode = 1; });
    page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404")) console.error("PAGE", m.text().slice(0, 500)); });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.open3d, undefined, { timeout: 20000 });
    const info = await page.evaluate((o) => window.open3d(o), { year: Number(year), team, wing: option("--wing", null), fuel: Number(option("--fuel", "20")) });
    console.log(year, team, JSON.stringify(info));
    for (const at of option("--at", "50%").split(",")) {
      const t = at.endsWith("%") ? (parseFloat(at) / 100) * info.stationary : Number(at);
      for (const view of option("--views", "tv").split(",")) {
        const shot = await page.evaluate(([a, b]) => window.shoot(a, b), [t, view]);
        const file = path.join(out, `${option("--tag", "")}${year}-${team}-${at.replace("%", "pc")}-${view}.jpg`);
        fs.writeFileSync(file, Buffer.from(shot.png, "base64"));
        console.log(path.basename(file), "calls", shot.calls, "tris", shot.tris);
      }
    }
    if (args.includes("--stat")) console.log("cpu por coche y cuadro (ms)", JSON.stringify(await page.evaluate((T) => window.timing(-1, T, 600), info.stationary)));
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
