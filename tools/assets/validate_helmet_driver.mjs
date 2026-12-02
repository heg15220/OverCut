// Valida el bloque de un piloto (o un designs-*.json entero) con el esquema y las reglas de
// engine/packs/helmetDesigns.js (DESIGN-SCHEMA.md), contra drivers-1980.json y los calendarios de los packs.
// Uso: node tools/assets/validate_helmet_driver.mjs <fichero.json>   (fichero = { driverId, name, designs } o { drivers: [...] })
import "./engine_loader.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MANAGER = path.join(HERE, "../../overcut/frontend/src/modules/overcutManager");
const { validateHelmetDesigns } = await import(pathToFileURL(path.join(MANAGER, "engine/packs/helmetDesigns.js")));
const workList = JSON.parse(readFileSync(path.join(MANAGER, "data/helmets/drivers-1980.json"), "utf8"));
const seasons = path.join(MANAGER, "data/seasons");
const calendars = Object.fromEntries(readdirSync(seasons).filter((n) => /^\d{4}\.json$/.test(n)).map((n) => {
  const pack = JSON.parse(readFileSync(path.join(seasons, n), "utf8"));
  return [pack.year, pack.calendar.map((race) => race.grandPrixId)];
}));
const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
const file = input.drivers ? input : { $comment: "validación de un piloto", version: 1, range: [1980, 2026], drivers: [input] };
const errors = validateHelmetDesigns(file, { workList, calendars });
for (const d of file.drivers) {
  const listed = workList.drivers.find((w) => w.driverId === d.driverId);
  if (listed) console.log(`${d.driverId}: temporadas ${Object.keys(listed.seasons).join(",")}; calendarios con pack: ${Object.keys(listed.seasons).filter((y) => calendars[y]).map((y) => `${y}=[${calendars[y].join(" ")}]`).join(" ")}`);
}
console.log(errors.length ? errors.join("\n") : "OK");
process.exit(errors.length ? 1 : 0);
