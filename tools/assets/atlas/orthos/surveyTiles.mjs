// SRS §7.2 RF-3D-03. Public height products. The planner provides the URLs via stdin.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const directory = fileURLToPath(new URL('../../.cache/atlas-ortho-elevation/', import.meta.url));
await mkdir(directory, { recursive: true });
const agencies = new Set([
  'geo.api.vlaanderen.be', 'data.geopf.fr', 'service.pdok.nl',
  'geodatenportal.sachsen-anhalt.de', 'geobasis-rlp.de', 'geodienste.sachsen.de',
  'geocloud.landesvermessung.sachsen.de', 'gis.stmk.gv.at', 'opengeodata.lgl-bw.de',
  'srsp-open-data.s3-eu-west-2.amazonaws.com', 'srsp-open-data.s3.eu-west-2.amazonaws.com',
  'servizigis.regione.emilia-romagna.it', 'virtual-shizuoka.s3.ap-northeast-1.amazonaws.com',
  'www502.regione.toscana.it', 'www.inegi.org.mx', 'cyberjapandata.gsi.go.jp',
]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function validate(data, request) {
  if (!data.length) throw Error('Empty image');
  if (request.size && data.length !== request.size) throw Error('Unexpected file size');
  if (request.sha256 && sha(data) !== request.sha256) throw Error('SHA-256 mismatch');
  if (request.name.endsWith('.json')) JSON.parse(data);
  if (request.name.endsWith('.xml') && !/<(metalink|ListBucketResult)\b/.test(data.toString('utf8', 0, 400))) {
    throw Error('Expected the source metalink');
  }
  if (request.name.endsWith('.tif') && !['II', 'MM'].includes(data.toString('ascii', 0, 2))) {
    throw Error('Expected GeoTIFF: ' + data.toString('utf8', 0, 160));
  }
  if (request.name.endsWith('.png') && data.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw Error('Expected PNG');
  if (request.name.endsWith('.zip') && data.toString('ascii', 0, 2) !== 'PK') throw Error('Expected ZIP');
  if (request.name.endsWith('.laz') && data.toString('ascii', 0, 4) !== 'LASF') throw Error('Expected LAS');
}

async function acquire(request) {
  const { url, name } = request;
  const remote = new URL(url);
  if (remote.protocol !== 'https:' || !agencies.has(remote.hostname) || !/^[A-Za-z0-9_-]+\.(tif|json|xml|zip|laz|png)$/.test(name)) {
    throw Error('Invalid public dataset or local filename: ' + name);
  }
  const output = join(directory, name);
  try {
    validate(await readFile(output), request);
    return;
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn(name, e.message, 'downloading a fresh copy');
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await fetch(url, {
        signal: AbortSignal.timeout(request.size > 200_000_000 ? 420_000 : 120_000),
        headers: { 'User-Agent': 'OverCut-geographic-catalogue/2.0' },
      });
      if (!result.ok) {
        await result.body?.cancel();
        if (result.status === 404 && request.allowEmpty === true) return;
        throw Error('HTTP ' + result.status);
      }
      const bytes = Buffer.from(await result.arrayBuffer());
      validate(bytes, request);
      const tmp = output + '.' + process.pid + '.part';
      await writeFile(tmp, bytes);
      await rename(tmp, output);
      console.log(name, bytes.length);
      return;
    } catch (e) {
      if (attempt === 3) throw e;
      await delay(800 * (2 ** attempt));
    }
  }
}

let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;
const requests = JSON.parse(input);
const files = [...new Map(requests.map(r => [r.name, r])).values()];
async function worker() {
  while (files.length) {
    const job = files.shift();
    try {
      await acquire(job);
    } catch (e) {
      console.error(job.name, e.message);
      process.exitCode = 1;
    }
  }
}
await Promise.all([worker(), worker()]);
