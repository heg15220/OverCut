/** Private tyre release, RF-SIM-03, RF-3D-01/02/05/06, SRS §7.2.
 * node tools/assets/formula/export-tyres.mjs <empty output directory>
 * Requires the installed Mi equipo GLBs, frontend dependencies and Chrome.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const front = path.resolve(here, '../../../overcut/frontend');
const manager = path.join(front, 'src/modules/overcutManager');
const assets = path.join(front, 'public/manager-assets');
const require = createRequire(path.join(front, 'package.json'));
const webpack = require('webpack');
const cache = path.resolve(here, '../.cache/tyre-release');
const dest = path.resolve(process.argv[2] || '.');
if (!process.argv[2] || (fs.existsSync(dest) && fs.readdirSync(dest).length))
  throw Error('Choose a new or empty output directory');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bundle = webpack({
  context: front, mode: 'development', devtool: false, entry: path.join(here, 'tyre-entry.mjs'),
  output: {path: cache, filename: 'tyres.js'},
  resolve: {alias: {manager}, modules: [path.join(front, 'node_modules'), 'node_modules']},
  module: {rules: [{test: /\.m?js$/, resolve: {fullySpecified: false}}]},
  plugins: [new webpack.DefinePlugin({'process.env.PUBLIC_URL': '""', 'process.env.REACT_APP_PUBLIC_BUILD': 'false'})],
});
await new Promise((ok, fail) => bundle.run((err, stats) => bundle.close(() => {
  if (err || stats.hasErrors()) fail(err || Error(stats.toString('errors-only')));
  else ok();
})));

const catalog = {sources: {}, variants: [], files: {}};
function store(type, data) {
  const bytes = Buffer.from(data, 'base64');
  const sha256 = sha(bytes);
  const file = type + '/' + sha256.slice(0, 20) + '.' + type;
  if (!catalog.files[file]) {
    fs.mkdirSync(path.join(dest, type), {recursive: true});
    fs.writeFileSync(path.join(dest, file), bytes, {flag: 'wx'});
    catalog.files[file] = {sha256, bytes: bytes.length};
  }
  if (catalog.files[file].sha256 !== sha256) throw Error('Duplicate key ' + file);
  return file;
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--disable-background-networking', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', err => console.error(err.message));
  // Intercept the whole session. No web server or access to other files.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://127.0.0.1') return route.abort();
    const key = url.pathname.slice(1);
    if (!key) return route.fulfill({contentType: 'text/html', body: '<!doctype html><script src="/tyres.js"></script>'});
    if (key === 'tyres.js') return route.fulfill({path: path.join(cache, key)});
    if (/^cars\/own\/e\d{4}\.hero\.glb$/.test(key)) return route.fulfill({path: path.join(assets, key)});
    if (/^manager-assets\/basis\/basis_transcoder\.(js|wasm)$/.test(key))
      return route.fulfill({path: path.join(front, 'public', key)});
    return route.abort();
  });
  const own = require(path.join(manager, 'data/own-car.json'));
  const seen = new Map();
  for (let year = 1976; year <= 2026; year++) {
    const [era] = Object.entries(own.cars).find(([, v]) => v.from <= year && v.to >= year);
    if (!catalog.sources[era]) {
      await page.goto('http://127.0.0.1/');
      const source = await page.evaluate(y => window.loadTyres(y), year);
      if (source.era !== era) throw Error('Era mismatch ' + year);
      catalog.sources[era] = source.sha256;
    }
    const pack = require(path.join(manager, 'data/seasons', year + '.json'));
    for (const supplier of pack.regulations.tyreSuppliers) {
      for (const compound of ['dry', 'soft', 'medium', 'hard', 'inter', 'wet']) {
        const key = [era, year, supplier, compound].join('/');
        if (seen.has(key)) throw Error('Duplicate ' + key);
        const result = await page.evaluate(v => window.exportTyres(v), {year, supplier, compound});
        const glb = store('glb', result.glb);
        const png = store('png', result.png);
        seen.set(key, glb);
        catalog.variants.push({year, era, supplier, compound, glb, png, ...result.mark});
      }
    }
    console.log(year, catalog.variants.length, Object.keys(catalog.files).length);
  }
  fs.writeFileSync(path.join(dest, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
} finally {
  await browser.close();
}
