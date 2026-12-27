/**
 * Canvas textures of an own team, shared by everything that wears them and kept in one small cache (RNF-02): the
 * oldest is freed when it is full. A freed texture still on screen is uploaded again by three.js, so nothing breaks.
 */
import * as THREE from "three";
import { KIT } from "./kit";
import { loadBrandLogo } from "./logo";

const T = KIT.textures;
const cache = new Map();

const dispose = (entry) => {
  entry.gone = true;
  entry.materials.forEach((material) => material.dispose());
  entry.texture?.dispose();
};

/**
 * The texture `key`, painted once by `paint(g, width, height)`; painted again when the brand's uploaded picture or the
 * page's fonts arrive. Null where there is no 2D canvas (tests, workers).
 */
export const kitTexture = (key, brand, width, height, paint, setup = null) => {
  const known = cache.get(key);
  if (known) {
    cache.delete(key);
    cache.set(key, known);
    return known;
  }
  const entry = { texture: null, materials: new Map(), gone: false };
  cache.set(key, entry);
  if (cache.size > T.cacheMax) {
    const [oldest, old] = cache.entries().next().value;
    cache.delete(oldest);
    dispose(old);
  }
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  let g = null;
  try {
    g = canvas?.getContext?.("2d") || null;
  } catch {
    g = null;
  }
  if (!g) return entry;
  canvas.width = width;
  canvas.height = height;
  paint(g, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = T.anisotropy;
  setup?.(texture);
  entry.texture = texture;
  const again = () => {
    if (entry.gone) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    paint(g, width, height);
    texture.needsUpdate = true;
  };
  loadBrandLogo(brand).then((late) => late && again());
  return entry;
};

/** A material that belongs to a cached texture: made once, freed with it. */
export const kitMaterial = (entry, key, make) => {
  if (!entry.materials.has(key)) {
    const material = make(entry.texture);
    material.userData.shared = true;
    entry.materials.set(key, material);
  }
  return entry.materials.get(key);
};

/** Free every texture and material of own teams (leaving a career, tests). */
export const disposeOwnKit = () => {
  cache.forEach(dispose);
  cache.clear();
};
export const kitCacheSize = () => cache.size;
