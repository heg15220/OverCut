// RF-SIM-11. Derive compact road elevations without loading the GLB or any asset in a worker.
// Run after road_profile.mjs. A missing profile uses the deterministic unsurveyed fallback.
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
const data = new URL("../../overcut/frontend/src/modules/overcutManager/data/", import.meta.url);
const json = url => JSON.parse(readFileSync(url, "utf8"));
const samples = 3 * json(new URL("balance/hydrology.json", data)).grid.rowsPerSector;
const profiles = {};
for (const name of readdirSync(new URL("circuits/", data)).sort()) {
  const url = new URL(`circuits/${name}/road-profile.json`, data);
  if (!existsSync(url)) continue;
  const {splineId, baseCm, points} = json(url);
  if (!splineId || points !== baseCm.length || !baseCm.every(Number.isFinite)) throw Error(name);
  // Smooth the raw centre profile over a grid cell before decimation. Preserve the cyclic join.
  const half = Math.floor(points / (2 * samples));
  profiles[splineId] = Array.from({length: samples}, (_, i) => {
    const k = Math.round(i * points / samples);
    let sum = 0;
    for (let d = -half; d <= half; d++) sum += baseCm[(k + d + points) % points];
    return Math.round(sum / (2 * half + 1));
  });
}
writeFileSync(new URL("weather/elevations-cm.json", data), "{\n" + Object.entries(profiles).map(([k,v]) => '  "' + k + '": ' + JSON.stringify(v)).join(",\n") + "\n}\n");
console.log(Object.keys(profiles).length, "road profiles,", samples, "samples");
