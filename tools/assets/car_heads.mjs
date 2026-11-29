// La cabeza del piloto del coche procedural de cada temporada (three/carBody.js carSpec(year).head), en JSON:
// { "<año>": [adelante, alto] } en el marco del coche procedural (+X hacia delante desde la mitad de la batalla,
// metros). La usa build_assets.py steering (blender/find_steering.py) para buscar el volante delante de ella y
// para reproducir la cámara Visor en las imágenes de revisión (RF-3D-04, RF-3D-05; ADR-001).
// Uso: node car_heads.mjs [desde] [hasta]
import "./engine_loader.mjs";

const { carSpec } = await import("../../overcut/frontend/src/modules/overcutManager/three/carBody.js");
const from = Number(process.argv[2] || 1950);
const to = Number(process.argv[3] || 2030);
const out = {};
for (let year = from; year <= to; year += 1) out[year] = carSpec(year).head;
console.log(JSON.stringify(out));
