/** Mi equipo: the own-team cars in the game's own loader and paint, in Chrome (RF-CAR-06, RF-3D-01/05/06).
 *
 *   node own_car_view.mjs e2022 [...|all] [--pick abcabcab] [--level race] [--views hero,back,eye]
 *
 * Serves public/manager-assets and calls three/ownCar/ownCar.js createOwnCar with a test livery. Checks that the GLB
 * arrived with its pivots, that one variant of each part shows and that the flaps are calibrated. Pictures go to
 * .cache/formula/own2/<era>/webgl-*.png. --level race draws it as on track (lod0 first) instead of the hero file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { cache } from './formula/pack.mjs';
import { catalog, work } from './own_car_pack.mjs';

const front = path.resolve(cache, '../../../../overcut/frontend');
const args = process.argv.slice(2);
const option = (flag, otherwise) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : otherwise);
const ids = args.includes('all') ? catalog.eras.map((e) => e.id) : args.filter((a) => /^e\d{4}$/.test(a));
const pick = option('--pick', 'aaaaaaaa');
const views = option('--views', 'hero,back').split(',');
const level = option('--level', 'hero');
const folder = path.join(cache, 'own', 'view');
fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(path.join(folder, 'entry.mjs'), `
import * as THREE from 'three';
import { createRenderer, studioEnvironmentFor } from 'manager/three/studio.js';
import { createOwnCar } from 'manager/three/ownCar/ownCar.js';
import { ownCarAssetFor } from 'manager/three/ownCar/ownCarAsset.js';
import { normalizeBrand } from 'manager/engine/ownTeam/brand.js';
const renderer = createRenderer(document.querySelector('canvas'), { shadows: false, tone: 'neutral', alpha: true });
renderer.setClearColor(0x6f747c, 1); renderer.setPixelRatio(1); renderer.setSize(1240, 670);
window.show = async ({ year, parts, views, level }) => {
  const scene = new THREE.Scene();
  scene.environment = studioEnvironmentFor(renderer);
  scene.add(new THREE.HemisphereLight('#c9d8f2', '#14181f', 0.6));
  const sun = new THREE.DirectionalLight('#fff6ea', 1.6); sun.position.set(4, 7, 5); scene.add(sun);
  const brand = normalizeBrand({ parts, colors: { primary: '#0f6b5c', secondary: '#f2efe6', accent: '#e2572b' }, livery: { rim: '#d9b44a' } });
  const car = createOwnCar({ brand, year, number: 47, name: 'Prueba', short: 'PRU', compound: 'soft', renderer, closeUp: level === 'hero' });
  scene.add(car);
  const asset = ownCarAssetFor(year);
  const camera = new THREE.PerspectiveCamera(30, 1240 / 670, 0.05, 60);
  const render = () => { car.updateMatrixWorld(true); renderer.render(scene, camera); };
  const at = { hero: [[5.2, 2.4, 4.6], [0.1, 0.35, 0]], back: [[-5.4, 2.6, 4.2], [-0.2, 0.4, 0]], side: [[0.2, 0.9, 8], [0.2, 0.45, 0]], far: [[16, 5, 14], [0, 0.4, 0]] };
  camera.position.set(...at[level === 'hero' ? 'hero' : 'far'][0]); camera.lookAt(0, 0.4, 0);
  const has = (name) => { let n = 0; car.traverse((o) => { if (o.name === name) { let shown = true; for (let p = o; p; p = p.parent) shown = shown && p.visible; n += shown ? 1 : 0; } }); return n; };
  const began = performance.now();
  while (!has('p_tub') && performance.now() - began < 30000) { render(); await new Promise((r) => setTimeout(r, 120)); }
  for (let i = 0; i < 12; i += 1) { render(); await new Promise((r) => setTimeout(r, 120)); }
  const shown = {};
  for (const zone of Object.keys(parts)) shown[zone] = ['a', 'b', 'c'].filter((v) => has('p_' + zone + '_' + v));
  const shots = {};
  for (const view of views) {
    camera.position.set(...at[view][0]); camera.lookAt(...at[view][1]);
    render(); render();
    shots[view] = renderer.domElement.toDataURL('image/png').split(',')[1];
  }
  let level0 = null; car.traverse((o) => { if (o.userData?.wheelNodes && o.userData.damageNodes) level0 = level0 || o; });
  const stat = { year, file: asset?.lods[0].file, tub: has('p_tub'), halo: has('p_halo'), shown, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    wheels: Object.keys(level0?.userData.wheelNodes || {}).length, wing: Boolean(level0?.userData.damageNodes?.wing), flaps: (level0?.userData.flapNodes || []).length, steering: Boolean(level0?.userData.steeringNode) };
  car.userData.own.dispose();
  return { stat, shots };
};
`);
const require = createRequire(`${front}/package.json`);
const webpack = require('webpack');
const compiler = webpack({
  context: front, mode: 'development', devtool: false, entry: path.join(folder, 'entry.mjs'), output: { path: folder, filename: 'bundle.js' },
  resolve: { alias: { manager: path.join(front, 'src/modules/overcutManager') }, extensions: ['.js', '.mjs', '.json'], modules: [path.join(front, 'node_modules'), 'node_modules'] },
  module: { rules: [{ test: /\.m?js$/, resolve: { fullySpecified: false } }] },
  plugins: [new webpack.DefinePlugin({ 'process.env.PUBLIC_URL': JSON.stringify(''), 'process.env.REACT_APP_PUBLIC_BUILD': JSON.stringify('false') })],
});
await new Promise((ok, fail) => compiler.run((e, r) => compiler.close(() => (e || r.hasErrors() ? fail(e || Error(r.toString('errors-only').slice(0, 2500))) : ok()))));
const types = { '.wasm': 'application/wasm', '.js': 'application/javascript', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') {
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><meta charset="utf-8"><canvas></canvas><script src="/bundle.js"></script>');
    return;
  }
  const base = url === '/bundle.js' ? folder : path.join(front, 'public');
  const file = path.join(base, url);
  if (!file.startsWith(base) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-background-networking', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1240, height: 670 } });
  page.on('pageerror', (e) => { console.error('PAGE', e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) { console.error('PAGE', m.text().slice(0, 400)); process.exitCode = 1; } });
  for (const id of ids) {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.show !== undefined, undefined, { timeout: 15000 });
    const era = catalog.eras.find((e) => e.id === id);
    const years = era.from < 2018 && era.to >= 2018 ? [era.from, era.to] : [era.to];
    for (const year of years) {
      const parts = Object.fromEntries(Object.keys(catalog.parts).map((z, i) => [z, pick[i]]));
      const { stat, shots } = await page.evaluate((o) => window.show(o), { year, parts, views, level });
      for (const [view, data] of Object.entries(shots)) fs.writeFileSync(path.join(work(id), `webgl-${year}-${view}-${pick}.png`), Buffer.from(data, 'base64'));
      const flaps = year >= 2026 ? 3 : year >= 2011 ? 1 : 0;
      const ok = stat.tub > 0 && (stat.halo > 0) === (year >= 2018) && Object.entries(parts).every(([z, v]) => stat.shown[z].join() === v) && stat.wheels === 4 && stat.wing && stat.steering && stat.flaps === flaps;
      if (!ok) process.exitCode = 1;
      console.log(ok ? 'OK ' : 'BAD', id, JSON.stringify(stat));
    }
  }
} finally {
  await browser?.close();
  server.close();
}
