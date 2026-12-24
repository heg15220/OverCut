// RF-3D-02, RNF-07. Local review sheet from one complete --apex run.
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const output = fileURLToPath(new URL("../../.cache/atlas-stage/qa/browser/", import.meta.url));
const data = fileURLToPath(new URL("../../../../overcut/frontend/src/modules/overcutManager/data/", import.meta.url));
const read = file => JSON.parse(readFileSync(file));
const manifest = read(join(data, "atlasModels.json"));
const roads = read(join(data, "atlasCatalog.json")).filter(c => c.available && c.kind === "road");
const sample = read(join(output, process.argv.includes("--all") ? "checked.json" : "sample.json"));
assert.equal(sample.hash, manifest.hash, "Repeat check_web.mjs --apex with installed models");
const runs = new Map(sample.results.map(r => [r.id, r]));
const escape = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const cards = roads.sort((a,b) => a.name.localeCompare(b.name, "es")).map(({id, name, country}) => {
  const model = manifest.models[id], run = runs.get(id);
  assert.equal(run?.sha256, model.sha256, "Missing or obsolete review " + id);
  const photo = id + "-apex.jpg";
  const stat = statSync(join(output, photo));
  assert.ok(stat.size && stat.mtimeMs >= statSync(join(data, "atlasModels.json")).mtimeMs, "Repeat --apex for " + id);
  const {kerbs, detailSamples} = model.survey.trackside;
  const palette = kerbs.colours.map(c => {
    assert.match(c, /^#[0-9a-f]{6}$/i);
    return `<i style="background:${c}" title="${c}"></i>`;
  }).join("");
  return `<article><a href="${photo}"><img loading="lazy" src="${photo}" alt="Vista de curva en ${escape(name)}" width="1440" height="810">
  <small>${escape(country)} · ATLAS ${id} · ${(model.bytes/1e6).toFixed(1).replace(".", ",")} MB</small>
  <h2>${escape(name)}</h2></a>
  <p><span>${palette}</span>${kerbs.confidence === "NV" ? "Color estimado" : "Referencia visual"}</p>
  <footer>${kerbs.entryM + kerbs.exitM} m de pianos · ${detailSamples ? "Ortofoto de detalle" : "Cartografía base"}</footer></article>`;
});
const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>OverCut · Circuitos permanentes</title><style>
*{box-sizing:border-box}body{background:#08111f;color:#f8fafc;font:16px/1.45 system-ui;margin:0 auto;padding:3vw;max-width:1800px}
header{border-top:4px solid #ffc500;padding:1rem 0}strong,small{color:#ffc500;font-weight:800;letter-spacing:.1em}h1{font-size:clamp(26px,4vw,48px);margin:.4rem 0}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(370px,100%),1fr));gap:1.2rem}
article{background:#132239;border-bottom:2px solid #243b58;padding-bottom:1rem}a{display:block;color:inherit;text-decoration:none}
a:hover,a:focus{color:#ffc500;outline:2px solid #ffc500}img{width:100%;height:auto;display:block;margin-bottom:1rem}
h2,small,p,footer{margin:.5rem 1rem}h2{font-size:1.2rem}p{display:flex;align-items:center;gap:.7rem}span{display:flex;transform:skew(-14deg)}i{width:22px;height:13px}
footer,header div{font-size:.9rem;color:#c1cfe0;max-width:82ch}</style>
<header><strong>OVERCUT / ATLAS</strong><h1>${cards.length} circuitos permanentes</h1>
<div>Pulsa una curva para ampliarla. La referencia visual se aplica al color del piano. Su longitud suma ambos lados de la pista. Los perfiles y el entorno incluyen estimaciones. Edición ${escape(manifest.hash)}.</div></header>
<main>${cards.join("\n")}</main></html>`;
writeFileSync(join(output, "permanentes.html"), html);
console.log(cards.length, "courses", join(output, "permanentes.html"));
