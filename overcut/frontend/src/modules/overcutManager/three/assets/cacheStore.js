/**
 * Asset bytes: Cache Storage keyed by the manifest hash, and a download queue
 * (RF-3D-01, RNF-03, RNF-04). No three.js here, so screens can prefetch files
 * without loading the 3D engine.
 *
 *   - A file is read from Cache Storage when it is there; otherwise it is
 *     downloaded once (concurrent callers share the download) and cached.
 *     A new manifest hash opens a new cache and the old ones are deleted.
 *   - Downloads go through a small priority queue: the lightest LOD of every car
 *     first, then circuits and splines, then the heavier levels; prefetches wait
 *     behind everything a screen is asking for. A grid of 22 cars asks for 66
 *     files at once; this way every car shows its LOD2 before any LOD0 competes
 *     for the connection.
 */

import { manifestHash } from "./manifest";

const CACHE_PREFIX = "overcut-manager-assets-";

const cacheName = () => `${CACHE_PREFIX}${manifestHash()}`;

/**
 * A second family of caches for files versioned by another manifest (the helmets and driver bodies of
 * data/manager-helmets.json, three/assets/helmets.js): `{ prefix, hash }`. Each family keeps only the
 * cache of its current hash (RNF-04), so a new helmet manifest does not drop the cached cars.
 */
export const namedCache = (family) => (family ? `${family.prefix}${family.hash || "0"}` : cacheName());

/** Drop caches written for an older manifest (RNF-04): the cars' family, or `family`'s. */
export const pruneOldCaches = async (family = null) => {
  if (typeof caches === "undefined") return;
  const prefix = family ? family.prefix : CACHE_PREFIX;
  const keep = namedCache(family);
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== keep).map((name) => caches.delete(name)));
  } catch {
    // A private window or blocked storage: no cache, the network still works.
  }
};

const cachePromises = new Map();
const openCache = (family = null) => {
  if (typeof caches === "undefined") return Promise.resolve(null);
  const name = namedCache(family);
  if (!cachePromises.has(name)) {
    cachePromises.set(name, caches.open(name).catch(() => null));
    // The first time a page opens the current cache, the old manifests' caches go.
    pruneOldCaches(family);
  }
  return cachePromises.get(name);
};

/** Lower runs first: LOD2, then everything that is not a car LOD (circuits, splines), then LOD1 and LOD0. */
export const priorityOf = (url) => {
  const match = /\.lod(\d)\.glb/.exec(url);
  if (!match) return 1;
  const level = Number(match[1]);
  return level >= 2 ? 0 : 3 - level;
};

/** Prefetches always queue behind what a screen needs now. */
export const PREFETCH = 10;

const MAX_DOWNLOADS = 4;
const queue = [];
let active = 0;
let order = 0;

const pump = () => {
  while (active < MAX_DOWNLOADS && queue.length) {
    queue.sort((a, b) => a.priority - b.priority || a.order - b.order);
    const job = queue.shift();
    active += 1;
    job
      .run()
      .then(job.resolve, job.reject)
      .finally(() => {
        active -= 1;
        pump();
      });
  }
};

// RF-3D-01, RNF-03/04. For size-checked regional models observe
// inactivity only once a queued download starts. A steady 35 MB stream
// can take much longer than a cold-cache time limit on a mobile link.
async function downloadSized(url, cache, expectedBytes) {
  const controller = new AbortController();
  let deadline;
  const reset = () => {
    clearTimeout(deadline);
    deadline = setTimeout(() => controller.abort(), 25000);
  };
  reset();
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`asset ${response.status}: ${url}`);
    const reader = response.body?.getReader?.();
    let buffer;
    if (reader) {
      const result = new Uint8Array(expectedBytes);
      let offset = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.byteLength > expectedBytes) {
          controller.abort();
          throw new Error("Asset exceeds declared size");
        }
        result.set(value, offset);
        offset += value.byteLength;
        if (value.byteLength) reset();
      }
      if (offset !== expectedBytes) throw new Error("Incomplete asset");
      buffer = result.buffer;
    } else {
      buffer = await response.arrayBuffer();
      if (buffer.byteLength !== expectedBytes) throw new Error("Incomplete asset");
    }
    // A disconnected request or HTML fallback must never poison the cache.
    if (cache) cache.put(url, new Response(buffer)).catch(() => {});
    return buffer;
  } finally {
    clearTimeout(deadline);
  }
}

const download = async (url, cache) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`asset ${response.status}: ${url}`);
  if (cache) cache.put(url, response.clone()).catch(() => {});
  return response.arrayBuffer();
};

const inflight = new Map();

/**
 * The file's bytes: from Cache Storage when it has them, from the network
 * otherwise (and then cached). A screen's request raises a queued prefetch of
 * the same file to the screen's priority.
 */
export const fetchCached = async (url, { prefetch = false, family = null, expectedBytes = 0 } = {}) => {
  const priority = priorityOf(url) + (prefetch ? PREFETCH : 0);
  const cache = await openCache(family);
  const hit = cache ? await cache.match(url).catch(() => null) : null;
  if (hit) {
    const data = await hit.arrayBuffer();
    if (!expectedBytes || data.byteLength === expectedBytes) return data;
    await cache.delete(url).catch(() => {});
  }
  const current = inflight.get(url);
  if (current) {
    const waiting = queue.find((job) => job.url === url);
    if (waiting && waiting.priority > priority) waiting.priority = priority;
    return current;
  }
  let job = null;
  const pending = new Promise((resolve, reject) => {
    order += 1;
    const run = expectedBytes
      ? () => downloadSized(url, cache, expectedBytes)
      : () => download(url, cache);
    job = { url, priority, order, run, resolve, reject };
    queue.push(job);
    pump();
  });
  inflight.set(url, pending);
  pending.then(
    () => inflight.delete(url),
    () => inflight.delete(url),
  );
  return pending;
};

/** Is this URL already in Cache Storage? */
export const isCached = async (url) => {
  const cache = await openCache();
  return Boolean(cache && (await cache.match(url).catch(() => null)));
};

/**
 * Put a file in Cache Storage without parsing it (idle-time prefetch of the
 * next car or circuit). Resolves to true when the file is cached; never rejects.
 */
export const prefetchUrl = async (url) => {
  try {
    const cache = await openCache();
    if (!cache) return false;
    if (await cache.match(url).catch(() => null)) return true;
    await fetchCached(url, { prefetch: true });
    return true;
  } catch {
    return false;
  }
};
