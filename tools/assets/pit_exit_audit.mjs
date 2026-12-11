// Auditoría de la salida y la entrada de boxes (PISTA-FLUIDA PF-1 a; RF-SIM-12, RF-3D-03, RF-3D-05, RF-WKD-02, criterio 7.2).
//
// Uso: node tools/assets/pit_exit_audit.mjs [--dump <caminos.json>] [--mesh <muros.json>] [--md <tabla.md>]
//                                           [--fixture <fichero>] [--only <regex>]
//
// Para cada circuito que el juego puede cargar (las splines de data/splines.json y cada versión de los trazados
// procedurales de engine/layouts.js) dibuja, fotograma a fotograma (three/pitPathAudit.js), el camino que la vista da a
// un coche en el primer, el central y el último box: salida de sesión (garaje → box → calle → línea blanca → pista),
// salida de carrera (box → calle → lado del pit → trazada) y las dos entradas. Mide:
//   corredor   puntos con el centro del coche fuera de la pista (anchura medida wl/wr) y de la calle (su polilínea con
//              la anchura medida) más de pitAudit.toleranceM: cruces (tramos seguidos), peor exceso y metros;
//   malla      con --mesh, el resultado de tools/assets/blender/audit_pit_paths.py sobre los mismos puntos (--dump):
//              rayos horizontales entre puntos seguidos a 0,35 y 0,8 m sobre el suelo de la malla, en el centro y a
//              ±0,85 m: tramos que tocan un muro, una barrera, un edificio o un poste.
// Nada se escribe en el motor.
import "./engine_loader.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const engine = resolve(here, "../../overcut/frontend/src/modules/overcutManager");
const imp = (p) => import(pathToFileURL(resolve(engine, p)).href);
const { circuitFor } = await imp("engine/venue.js");
const { buildCircuit } = await imp("engine/trackGeometry.js");
const { LAYOUTS } = await imp("engine/layouts.js");
const { lineGeometryFor } = await imp("engine/trackData.js");
const { auditPathsOf, corridorCheck, meshSamplesOf } = await imp("three/pitPathAudit.js");
const splines = (await imp("data/splines.json")).default.splines;
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};
const only = flag("only") ? new RegExp(flag("only")) : null;
const cache = process.env.OVERCUT_ASSETS_CACHE || resolve(here, ".cache");

const circuits = [];
for (const [id, spline] of Object.entries(splines)) {
  if (only && !only.test(id)) continue;
  circuits.push({ id, kind: "GLB", years: `${spline.validFrom}-${spline.validTo}`, year: spline.validFrom, circuit: circuitFor({ layoutId: spline.layoutId }, spline.validFrom), glb: resolve(cache, "out/circuits", `${id}.glb`) });
}
for (const [ref, versions] of Object.entries(LAYOUTS)) {
  versions.forEach((layout) => {
    const id = `${ref}${versions.length > 1 ? `@${layout.from ?? "…"}-${layout.to ?? "…"}` : ""}`;
    if (only && !only.test(id)) return;
    const year = layout.from ?? layout.to ?? 2020;
    circuits.push({ id, kind: "procedural", years: `${layout.from ?? "…"}-${layout.to ?? "…"}`, year, circuit: buildCircuit({ ...layout, id: ref }, year), glb: null });
  });
}

/** The track's measured edges (wl / wr from the centreline), for the previews. */
const edgesOf = (circuit) => {
  const geo = lineGeometryFor(circuit);
  const n = circuit.points.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i += 1) {
    const p = circuit.points[i];
    const q = circuit.points[(i + 1) % n];
    const h = Math.atan2(q.y - p.y, q.x - p.x);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const wr = geo.wr ? geo.wr[i] : 6;
    const wl = geo.wl ? geo.wl[i] : 6;
    right.push([p.x + nx * wr, p.y + ny * wr]);
    left.push([p.x - nx * wl, p.y - ny * wl]);
  }
  return { left, right };
};

const mesh = flag("mesh") && existsSync(flag("mesh")) ? JSON.parse(readFileSync(flag("mesh"), "utf8")) : null;
const dump = {};
const rows = [];
for (const item of circuits) {
  const pit = item.circuit.pit;
  const paths = auditPathsOf(item.circuit, item.year);
  const lane = !pit ? "sin calle" : `${pit.source}${pit.startAtEdge || pit.endAtEdge ? " (revisada)" : ""}`;
  const byKind = {};
  paths.forEach(({ name, points }) => {
    const kind = name.split("@")[0];
    const check = corridorCheck(item.circuit, points);
    const k = (byKind[kind] ||= { crossings: 0, worstM: 0, metres: 0, where: [] });
    k.crossings += check.crossings;
    k.worstM = Math.max(k.worstM, check.worstM);
    k.metres += check.metres;
    check.at.forEach((r) => k.where.push(`${name.split("@")[1]}:${r.phase}`));
    if (item.glb) {
      // Every ~0.5 m (the mesh check casts between consecutive points).
      const pts = meshSamplesOf(points);
      (dump[item.id] ||= { glb: item.glb, paths: {}, lane: (pit.path || []).map((q) => [q.x, q.y]), edges: edgesOf(item.circuit) }).paths[name] = pts;
    }
  });
  // Diagnostic: the engine's own lane polyline (circuit.pit.path) every 0.5 m, to tell a lane drawn badly by the
  // view from a lane extracted badly from the mesh (kind lane-raw, not in the totals).
  if (item.glb && dump[item.id] && flag("raw") !== "no") {
    const raw = [];
    const path = pit.path || [];
    for (let k = 1; k < path.length; k += 1) {
      const a = path[k - 1];
      const b = path[k];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5));
      for (let j = k === 1 ? 0 : 1; j <= steps; j += 1) raw.push([Math.round((a.x + ((b.x - a.x) * j) / steps) * 100) / 100, Math.round((a.y + ((b.y - a.y) * j) / steps) * 100) / 100, "lane"]);
    }
    dump[item.id].paths["lane-raw@-"] = raw;
  }
  const wall = mesh && mesh[item.id] ? mesh[item.id] : null;
  rows.push({ ...item, lane, byKind, wall });
}

if (flag("dump")) writeFileSync(flag("dump"), JSON.stringify(dump));

const KINDS = ["session-exit", "race-exit", "race-entry", "session-entry"];
const cell = (k) => (!k ? "-" : k.crossings ? `**${k.crossings}** (${k.worstM.toFixed(1)} m; ${[...new Set(k.where)].slice(0, 3).join(", ")})` : "0");
const wallCell = (w, kind) => {
  if (!w) return "-";
  const k = w[kind];
  if (!k) return "-";
  const brush = k.brushes ? ` · ${k.brushes} roces` : "";
  return k.crossings ? `**${k.crossings}** (${k.metres.toFixed(0)} m; ${[...new Set(k.where)].slice(0, 3).join(", ")})${brush}` : `0${brush}`;
};
const header = `| Circuito | Tipo | Años | Calle | ${KINDS.map((k) => `${k} corredor`).join(" | ")} | ${KINDS.map((k) => `${k} malla`).join(" | ")} | calle del motor malla |`;
const lines = [header, `| ${Array(5 + KINDS.length * 2).fill("---").join(" | ")} |`];
rows.forEach((r) => lines.push(`| ${r.id} | ${r.kind} | ${r.years} | ${r.lane} | ${KINDS.map((k) => cell(r.byKind[k])).join(" | ")} | ${KINDS.map((k) => wallCell(r.wall, k)).join(" | ")} | ${wallCell(r.wall, "lane-raw")} |`));
console.log(lines.join("\n"));
const bad = rows.filter((r) => KINDS.some((k) => r.byKind[k]?.crossings) || (r.wall && KINDS.some((k) => r.wall[k]?.crossings)));
console.log(`\n${rows.length} circuitos; con cruces: ${bad.length ? bad.map((r) => r.id).join(", ") : "ninguno"}`);
if (flag("md")) writeFileSync(flag("md"), `${lines.join("\n")}\n`);
// --fixture: the mesh result of every GLB circuit, the anchor three/pitPathAudit.test.js holds the drawn paths to.
if (flag("fixture") && mesh) {
  const out = { $comment: "GENERADO por tools/assets/pit_exit_audit.mjs --mesh … --fixture (PISTA-FLUIDA PF-1): cruces con la malla del GLB (tools/assets/blender/audit_pit_paths.py) de los caminos dibujados de salida y entrada de boxes, por circuito y tipo de camino, y la huella de esos caminos (suma de coordenadas) con la que se midieron. Si el test three/pitPathAudit.test.js ve otra huella, hay que volver a pasar la auditoría de malla.", circuits: {} };
  rows.filter((r) => r.wall).forEach((r) => {
    // Per kind of path: its crossings by phase (rollout, lane, exitLine, merge, approach) from the "box:phase@index" marks.
    // The phase of each crossing read again from the points drawn now (same points, same index: the print matches).
    const phaseOf = (k, w) => {
      const [box, rest] = w.split(":");
      const [phase, index] = rest.split("@");
      const pts = dump[r.id] && dump[r.id].paths[`${k}@${box}`];
      return pts && pts[Number(index)] ? pts[Number(index)][2] : phase;
    };
    const byPhase = (k) => (r.wall[k] ? r.wall[k].where.reduce((acc, w) => ({ ...acc, [phaseOf(k, w)]: (acc[phaseOf(k, w)] || 0) + 1 }), {}) : {});
    out.circuits[r.id] = { print: r.wall.print, ...Object.fromEntries([...KINDS, "lane-raw"].map((k) => [k, { crossings: r.wall[k] ? r.wall[k].crossings : 0, brushes: r.wall[k] ? r.wall[k].brushes || 0 : 0, byPhase: byPhase(k) }])) };
  });
  writeFileSync(flag("fixture"), `${JSON.stringify(out, null, 1)}\n`);
}
