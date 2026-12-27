// Local host for the bench: a CRA build plus /manager-llm/ with the behaviour nginx must have (ranges, strong ETag).
//
//   node tools/manager-llm/bench/server.mjs --port 5191 [--build E:/OverCut-ai/build/out] [--gguf E:/OverCut-ai/gguf]
//        [--rate 0] [--cors http://localhost:3000]
//
// Model files answer at /manager-llm/<first 12 of the SHA-256>/<file>; any folder name is accepted here.
// `--rate` limits each connection to that many bytes per second. For the tests, GET /__bench?... changes the
// host while it runs: `rate`, `connections` (429 above it), `corrupt=1` (one wrong byte), `closed=1` (503).
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { Transform } from "node:stream";
import { fileURLToPath } from "node:url";

const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const build = path.resolve(option("build", "E:/OverCut-ai/build/out"));
const gguf = path.resolve(option("gguf", "E:/OverCut-ai/gguf"));
const assets = path.join(repo, "overcut/frontend/public/manager-assets");
const wllama = path.join(repo, "overcut/frontend/node_modules/@wllama/wllama/esm"); // /wllama/ and /blank, for bank.py
const cors = option("cors", "http://localhost:3000");
const state = { rate: Number(option("rate", 0)), connections: 0, corrupt: false, closed: false };
let open = 0;
let served = 0;
let peak = 0;
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".gguf": "application/octet-stream" };

const inside = (folder, name) => {
  const file = path.resolve(folder, `.${path.posix.normalize(`/${name}`)}`);
  return file.startsWith(folder) && existsSync(file) && statSync(file).isFile() ? file : null;
};

const slowed = () =>
  new Transform({
    transform(chunk, _encoding, done) {
      if (!state.rate) done(null, chunk);
      else setTimeout(() => done(null, chunk), (chunk.length / state.rate) * 1000);
    },
  });

const spoil = (start) => {
  let at = start;
  return new Transform({
    transform(chunk, _encoding, done) {
      const target = 5_000_000;
      if (state.corrupt && at <= target && target < at + chunk.length) chunk[target - at] ^= 0xff;
      at += chunk.length;
      done(null, chunk);
    },
  });
};

http
  .createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    const name = decodeURIComponent(url.pathname);
    if (name === "/__bench") {
      for (const key of ["rate", "connections"]) if (url.searchParams.has(key)) state[key] = Number(url.searchParams.get(key));
      for (const key of ["corrupt", "closed"]) if (url.searchParams.has(key)) state[key] = url.searchParams.get(key) === "1";
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ...state, open, served, peak }));
      if (url.searchParams.has("reset")) served = peak = 0;
      return;
    }
    const model = name.startsWith("/manager-llm/");
    if (/^\/(overcut|f1Hub|api)\//i.test(name) && !inside(build, name)) {
      response.writeHead(503); // No backend here: the game uses its offline data
      response.end();
      return;
    }
    if (name === "/blank") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>bench</title>");
      return;
    }
    const file = model
      ? inside(gguf, `/${path.posix.basename(name)}`)
      : name.startsWith("/wllama/")
        ? inside(wllama, name.slice("/wllama".length))
        : name.startsWith("/manager-assets/")
        ? inside(assets, name.slice("/manager-assets".length))
        : inside(build, name) || (path.extname(name) ? null : inside(build, "/index.html"));
    const headers = { "accept-ranges": "bytes" };
    if (model && cors) Object.assign(headers, { "access-control-allow-origin": cors, "access-control-allow-headers": "Range", "access-control-expose-headers": "Content-Range, ETag, Content-Length", vary: "Origin" });
    if (request.method === "OPTIONS") {
      response.writeHead(204, headers);
      response.end();
      return;
    }
    if (!file || (model && state.closed) || (model && state.connections && open >= state.connections)) {
      response.writeHead(!file ? 404 : state.closed ? 503 : 429, headers);
      response.end();
      return;
    }
    const { size, mtimeMs } = statSync(file);
    Object.assign(headers, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", etag: `"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"` });
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || "");
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (range && start >= size) {
      response.writeHead(416, { ...headers, "content-range": `bytes */${size}` });
      response.end();
      return;
    }
    response.writeHead(range ? 206 : 200, { ...headers, "content-length": end - start + 1, ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}) });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    const body = createReadStream(file, { start, end, highWaterMark: model ? 262144 : 65536 });
    if (!model) {
      body.pipe(response);
      return;
    }
    open += 1;
    peak = Math.max(peak, open);
    response.on("close", () => {
      open -= 1;
      body.destroy();
    });
    body.on("data", (chunk) => {
      served += chunk.length;
    });
    body.pipe(slowed()).pipe(spoil(start)).pipe(response);
  })
  .listen(Number(option("port", 5191)), "127.0.0.1", () => console.log(`bench host on ${option("port", 5191)}: ${build}`));
