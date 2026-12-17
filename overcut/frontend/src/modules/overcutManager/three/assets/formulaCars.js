/**
 * Original Blender cars for 1976-2026 (RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2).
 * Keep the legacy manifest and its release tools independent. The small second index is
 * keyed by chassis, not team. Two evolutions in one year may have different rigs.
 */
import formula from "../../data/formula-assets.json";

export const formulaHash = formula.hash;
const WHEELS = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
const available = new Map();
const expanded = new Map();
const pair = (season, teamRef) => `${Number(season)}-${teamRef}`;
const labels = ["lod0", "lod1", "lod2", "hero"];

for (const [id, row] of Object.entries(formula.cars)) {
  const key = pair(id.slice(0, 4), row.team);
  if (!available.has(key)) available.set(key, []);
  const ids = available.get(key);
  if (row.primary) ids.unshift(id);
  else ids.push(id);
}

/** Restore the same contract as manager-assets.json once, on first use of a car. */
export function expandFormulaCar(id, index = formula) {
  const row = index.cars[id];
  if (!row) return null;
  const season = Number(id.slice(0, 4));
  const [front, rear] = index.profiles[row.tyres];
  const control = index.controls[row.controls];
  const { wheelbaseM, trackFrontM, trackRearM } = row.metrics;
  const wheelHubs = {};
  const wheelRadiusM = {};
  const wheels = {};
  const wheelNodes = row.tandem ? [...WHEELS, "wheel_ml", "wheel_mr"] : WHEELS;
  wheelNodes.forEach((name, i) => {
    const isFront = i < 2 || i >= 4;
    const profile = isFront ? front : rear;
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (isFront ? trackFrontM : trackRearM) * 0.5;
    wheelHubs[name] = [x, profile.radiusM, i >= 4 ? -row.tandem : isFront ? -wheelbaseM : 0];
    wheelRadiusM[name] = profile.radiusM;
    wheels[name] = profile;
  });
  const files = labels.map((suffix, i) => {
    const [bytes, sha256, triangles] = row.files[i];
    return { file: `cars/formula/${season}/${id}.${suffix}.glb`, bytes, sha256, triangles };
  });
  const steering = {
    ...control,
    ...(row.seating && { eyeM: row.seating.eyeM }),
    status: "measured",
    method: "design",
    centre: row.centre,
    screen: row.screen,
    node: {
      status: "split",
      name: "steering_wheel",
      axis: control.normal,
      pivot: row.centre,
      pivotShiftM: 0,
      up: control.up,
      rimM: control.rimM,
    },
  };
  return {
    season,
    teamRef: row.team,
    chassis: row.chassis,
    formulaId: id,
    chassisId: id.slice(5),
    primary: row.primary,
    modelNumber: row.number,
    status: "ok",
    title: `${season} · ${row.chassis}`,
    author: "OverCut",
    source: null,
    sourceFile: `${id}.blend`,
    license: "Uso privado",
    licenseText: "Reconstrucción original de OverCut. Las marcas pertenecen a sus titulares.",
    riskRipped: false,
    // These are original surfaces. Rights to the period sponsor marks are separate.
    publicCleared: false,
    modified: false,
    allowRecolor: true,
    scale: 1,
    forwardAxis: "-Z",
    origin: "rear-axle-ground",
    wheelNodes,
    lods: files.slice(0, 3),
    hero: { ...files[3], textureSize: index.edition === "preview-1" ? [2048, 2048] : [4096, 4096] },
    thumb: `thumbs/formula/${season}/${id}.png`,
    metrics: { ...row.metrics, wheelHubs, wheelRadiusM, scaleApplied: 1, wheels: "nodes" },
    tyres: { status: "split", supplier: row.supplier, wheels },
    cockpit: { status: "measured", rimM: row.cockpit, ...(row.seating && { headM: row.seating.headM }) },
    steering,
    steeringNode: steering.node.name,
    flapNodes: row.mounts?.rear ? row.mounts : null,
  };
}

const expand = (id) => {
  if (!expanded.has(id)) expanded.set(id, expandFormulaCar(id));
  return expanded.get(id);
};

export const replacesLegacy = (season, teamRef) => {
  const id = available.get(pair(season, teamRef))?.[0];
  return Boolean(id && formula.cars[id].primary && formula.cars[id].replacement);
};
export const formulaChoices = (season, teamRef) => (available.get(pair(season, teamRef)) || []).map(expand);
export const legacyLabel = (season, teamRef) => formula.legacy[pair(season, teamRef)]?.[1] || null;
export const formulaFor = (season, teamRef, id) => {
  const ids = available.get(pair(season, teamRef));
  if (!ids?.length) return null;
  if (id) return ids.includes(id) ? expand(id) : null;
  return formula.cars[ids[0]].primary ? expand(ids[0]) : null;
};

export const allFormulaCars = (season) =>
  Object.keys(formula.cars)
    .filter((id) => Number(id.slice(0, 4)) === Number(season))
    .map(expand);
