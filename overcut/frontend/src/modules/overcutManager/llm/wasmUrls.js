/**
 * Webpack 5 (react-scripts 5) emits both engines as hashed files of our own build, always the version installed.
 * Apart and behind a dynamic import, like engine/worker/spawnWorker.js: jest cannot parse import.meta.
 * The second one is for browsers without JSPI or relaxed SIMD (Safari); without it wllama would fetch it from a CDN.
 */
export const wasmUrls = () => ({
  main: new URL("@wllama/wllama/esm/wasm/wllama.wasm", import.meta.url).href,
  compat: new URL("@wllama/wllama-compat/wasm/wllama.wasm", import.meta.url).href,
});
