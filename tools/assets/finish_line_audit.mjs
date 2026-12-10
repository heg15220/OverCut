// Auditoría de la línea de meta (QUALI-DRIVERS Q-SIM b; RF-3D-03, RF-SIM-10, criterio 7.2).
//
// Uso: node tools/assets/finish_line_audit.mjs [--md <fichero>] [--geo <f1-circuits.geojson>]
//
// La cuota 0 del motor es la línea de meta (cronometraje, vueltas, sectores, salida de sesiones y carrera). Para cada
// circuito que el juego puede cargar - las splines calibradas de data/splines.json y cada versión de los trazados
// procedurales de engine/layouts.js - construye el circuito del motor (venue.circuitFor / trackGeometry.buildCircuit)
// y mide:
//   pit        la calle de boxes que usa el motor (mesh = la de la malla, revisada o automática; procedural = paralela)
//              y su tramo en la vuelta (entrada, salida): la meta tiene que quedar dentro;
//   alongside  distancia de la línea de meta a la calle de boxes (m): una calle de la malla junto a la meta;
//   grid       la parrilla pintada (pole y línea de salida, m desde la meta; el pórtico cuelga sobre la línea de salida,
//              three/cameras.js gantryShareOf) o la de por defecto;
//   T1 / last  metros de la meta al vértice de la primera curva numerada y desde el de la última;
//   geo0       (con --geo) dónde cae el primer punto del trazado real de bacinger/f1-circuits ajustado por Procrustes,
//              en metros desde la meta: una pista, no una verdad (no siempre empieza en la meta: Mónaco, 885 m).
// La columna «meta» es el veredicto de la revisión con vista cenital (tools/assets/assets.config.json review.finishLine
// donde se movió). Nada se escribe en el motor.
import "./engine_loader.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const engine = resolve(here, "../../overcut/frontend/src/modules/overcutManager");
const imp = (p) => import(pathToFileURL(resolve(engine, p)).href);
const { circuitFor } = await imp("engine/venue.js");
const { buildCircuit } = await imp("engine/trackGeometry.js");
const { LAYOUTS } = await imp("engine/layouts.js");
const { gridOf } = await imp("engine/trackData.js");
const splines = (await imp("data/splines.json")).default.splines;
const config = JSON.parse(readFileSync(resolve(here, "assets.config.json"), "utf8"));
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const frac = (x) => x - Math.floor(x);
const signedShare = (x) => (frac(x) > 0.5 ? frac(x) - 1 : frac(x));

/** Metres from the line (share 0) to the nearest point of the pit path. */
const alongsideOf = (circuit) => {
  const p0 = circuit.points[0];
  const path = circuit.pit?.path || [];
  let best = Infinity;
  for (let k = 1; k < path.length; k += 1) {
    const a = path[k - 1];
    const b = path[k];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p0.x - a.x) * dx + (p0.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p0.x + 0 - (a.x + dx * t), p0.y - (a.y + dy * t)));
  }
  return best;
};

/** Metres to the first numbered corner's apex after the line and from the last one before it. */
const cornersOf = (circuit) => {
  const apexes = (circuit.corners || []).map((c) => c.apex).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!apexes.length) return { t1: null, last: null };
  return { t1: Math.round(apexes[0] * circuit.length), last: Math.round((1 - apexes[apexes.length - 1]) * circuit.length) };
};

// Bacinger's first point on the spline (a hint only), by the same Procrustes as align_spline.mjs geoCheck.
const geoPath = flag("geo");
const geo = geoPath ? JSON.parse(readFileSync(geoPath, "utf8")) : null;
const GEO_BY_REF = { monza: "it-1922", spa: "be-1925", silverstone: "gb-1948", shanghai: "cn-2004", hungaroring: "hu-1986", interlagos: "br-1940", villeneuve: "ca-1978", bahrain: "bh-2002", monaco: "mc-1929", suzuka: "jp-1962", nurburgring: "de-1927", catalunya: "es-1991", albert_park: "au-1953", americas: "us-2012", sepang: "my-1999", yas_marina: "ae-2009", marina_bay: "sg-2008", istanbul: "tr-2005", red_bull_ring: "at-1969", hockenheimring: "de-1932", imola: "it-1953", magny_cours: "fr-1960", jeddah: "sa-2021", indianapolis: "us-1909" };
const N = 720;
const resample = (pts) => {
  const s = [0];
  for (let i = 1; i <= pts.length; i += 1) s.push(s[i - 1] + Math.hypot(pts[i % pts.length][0] - pts[i - 1][0], pts[i % pts.length][1] - pts[i - 1][1]));
  const total = s[s.length - 1];
  const out = [];
  let j = 0;
  for (let k = 0; k < N; k += 1) {
    const t0 = (k / N) * total;
    while (s[j + 1] < t0) j += 1;
    const t = (t0 - s[j]) / (s[j + 1] - s[j] || 1);
    const a = pts[j];
    const b = pts[(j + 1) % pts.length];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const c = out.reduce((acc, p) => [acc[0] + p[0] / N, acc[1] + p[1] / N], [0, 0]);
  return out.map((p) => [p[0] - c[0], p[1] - c[1]]);
};
const procrustes = (A, B, reflect) => {
  let sxx = 0, sxy = 0, syx = 0, syy = 0, norm = 0;
  for (let i = 0; i < A.length; i += 1) {
    const ax = reflect ? -A[i][0] : A[i][0];
    const ay = A[i][1];
    sxx += ax * B[i][0]; sxy += ax * B[i][1]; syx += ay * B[i][0]; syy += ay * B[i][1];
    norm += ax * ax + ay * ay + B[i][0] ** 2 + B[i][1] ** 2;
  }
  const angle = Math.atan2(sxy - syx, sxx + syy);
  const fit = (sxx + syy) * Math.cos(angle) + (sxy - syx) * Math.sin(angle);
  return Math.sqrt(Math.max(0, norm - 2 * fit) / A.length);
};
const geoStartOf = (spline) => {
  const feature = geo?.features.find((f) => f.properties.id === GEO_BY_REF[spline.layoutRef]);
  if (!feature) return null;
  const ll = feature.geometry.coordinates;
  const lat0 = ll.reduce((s, p) => s + p[1], 0) / ll.length;
  const lon0 = ll.reduce((s, p) => s + p[0], 0) / ll.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  let g = ll.map(([lon, lat]) => [(lon - lon0) * 111320 * k, (lat - lat0) * 110540]);
  if (Math.hypot(g[0][0] - g[g.length - 1][0], g[0][1] - g[g.length - 1][1]) < 1) g = g.slice(0, -1);
  const pts = [];
  for (let i = 0; i + 1 < spline.points.length; i += 2) pts.push([spline.points[i] / 10, spline.points[i + 1] / 10]);
  const A = resample(g);
  const B0 = resample(pts);
  let best = null;
  for (const dir of [1, -1]) for (const reflect of [false, true]) for (let s = 0; s < N; s += 1) {
    const rms = procrustes(A, A.map((_, i) => B0[(((s + dir * i) % N) + N) % N]), reflect);
    if (!best || rms < best.rms) best = { rms, s };
  }
  return { metres: Math.round(signedShare(best.s / N) * spline.km * 1000), rms: Math.round(best.rms) };
};

const verdictOf = (id) => {
  const item = config.circuits.find((c) => c.splineId === id);
  return item?.review?.finishLine ? "movida (review.finishLine)" : "en la recta de boxes";
};

const rows = [];
for (const [id, spline] of Object.entries(splines)) {
  const circuit = circuitFor({ layoutId: spline.layoutId }, spline.validFrom);
  const g = gridOf(circuit);
  const pit = circuit.pit;
  const geoStart = geo ? geoStartOf(spline) : null;
  rows.push({
    id,
    kind: "GLB",
    years: `${spline.validFrom}-${spline.validTo}`,
    pit: pit.source + (pit.startAtEdge || pit.endAtEdge ? " (revisada)" : ""),
    entryM: Math.round(signedShare(pit.entry) * circuit.length),
    exitM: Math.round(signedShare(pit.exit) * circuit.length),
    alongsideM: Math.round(alongsideOf(circuit) * 10) / 10,
    poleM: g.poleM !== undefined ? Math.round(g.poleM * 10) / 10 : null,
    startLineM: Number.isFinite(g.startLineM) ? Math.round(g.startLineM * 10) / 10 : null,
    painted: Boolean(spline.grid),
    ...cornersOf(circuit),
    geo0: geoStart ? `${geoStart.metres} (rms ${geoStart.rms})` : "-",
    verdict: verdictOf(id),
  });
}
for (const [ref, versions] of Object.entries(LAYOUTS)) {
  versions.forEach((layout) => {
    const year = layout.from ?? layout.to ?? 2020;
    const circuit = buildCircuit({ ...layout, id: ref }, year);
    const pit = circuit.pit;
    rows.push({
      id: `${ref}${versions.length > 1 ? `@${layout.from ?? "…"}-${layout.to ?? "…"}` : ""}`,
      kind: "procedural",
      years: `${layout.from ?? "…"}-${layout.to ?? "…"}`,
      pit: pit.source,
      entryM: Math.round(signedShare(pit.entry) * circuit.length),
      exitM: Math.round(signedShare(pit.exit) * circuit.length),
      alongsideM: Math.round(alongsideOf(circuit) * 10) / 10,
      poleM: null,
      startLineM: null,
      painted: false,
      ...cornersOf(circuit),
      geo0: "-",
      verdict: `boceto: primer tramo = recta de meta (línea al ${Math.round((layout.start ?? 0.62) * 100)} %)`,
    });
  });
}

const header = "| Circuito | Tipo | Años | Calle | Entrada (m) | Salida (m) | Calle a la meta (m) | Pole / salida (m) | T1 (m) | Última (m) | geo0 (m) | Meta |";
const lines = [header, "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...rows.map((r) => `| ${r.id} | ${r.kind} | ${r.years} | ${r.pit} | ${r.entryM} | ${r.exitM} | ${r.alongsideM} | ${r.painted ? `${r.poleM} / ${r.startLineM ?? r.poleM}` : "defecto"} | ${r.t1 ?? "-"} | ${r.last ?? "-"} | ${r.geo0} | ${r.verdict} |`)];
console.log(lines.join("\n"));
const bad = rows.filter((r) => !(r.entryM < 0 && r.exitM > 0));
console.log(`\n${rows.length} circuitos (${rows.filter((r) => r.kind === "GLB").length} GLB); con la meta fuera del tramo de la calle: ${bad.length ? bad.map((r) => r.id).join(", ") : "ninguno"}`);
const md = flag("md");
if (md) writeFileSync(md, `${lines.join("\n")}\n`);
// --fixture: the audited line of every GLB circuit (glTF metres of share 0 and the verdict), the anchor
// engine/sessionSim/finishLine.test.js holds data/splines.json to (a regenerated spline whose line moves fails it).
const fixture = flag("fixture");
if (fixture) {
  const out = { $comment: "GENERADO por tools/assets/finish_line_audit.mjs --fixture (QUALI-DRIVERS.md Q-SIM b): la línea de meta auditada de cada circuito GLB (punto 0 de data/splines.json en metros glTF x, z) y el veredicto de la revisión con vista cenital. Si una spline regenerada mueve la meta más de lo que tolera engine/sessionSim/finishLine.test.js, hay que volver a auditarla.", lines: {} };
  rows.filter((r) => r.kind === "GLB").forEach((r) => {
    const sp = splines[r.id];
    out.lines[r.id] = { x: sp.points[0] / 10, z: sp.points[1] / 10, pit: r.pit, verdict: r.verdict };
  });
  writeFileSync(fixture, `${JSON.stringify(out, null, 1)}\n`);
}
