/**
 * The crowd of a circuit (RF-3D-01, RF-3D-02, RF-3D-04, RNF-02, SRS §6): `createCrowd(context)` returns
 * { group, setStands(stands, { geometry }), update(frame), stands, stats, dispose }.
 *
 *   context  { circuit, circuitId, year, session, teams: [{ id, color }], cars: [{ id, teamId, nat }], country,
 *              quality ("low" | "medium" | "high"), seed }
 *   stands   three/crowd/stands.js descriptors: the GLB's (assetStandsFor) or the procedural ones; with
 *            { geometry: true } the procedural stands' own steps and roofs are drawn too (a GLB without
 *            detectable stands).
 *   frame    { camera, dt (real seconds of this repaint), simDt (race seconds), tau, events, positionOf(carId),
 *              lightsOut, lastLap }
 *
 * How full the stands are comes from crowd.json density (circuit, year, session: empty in 2020), who they cheer from
 * the season's teams and the local drivers (nationality = country of the GP), and each stand's excitement from the
 * race log on the race clock (crowdModel.createExcitement): it holds in a pause and never piles up at x16.
 */

import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";
import { createExcitement, fillFor, flagsFor, homeCarsOf, paletteFor, seatLayout } from "./crowdModel";
import { createCrowdMesh, dressFigures } from "./crowdMesh";
import { flagRowsOf } from "./atlas";
import { proceduralStandGeometry } from "./stands";

export { assetStandsFor, proceduralStands, proceduralStandGeometry, standSources, standsFromEntry, loadCrowdStands } from "./stands";
export { createExcitement, fillFor, homeCarsOf, paletteFor, seatLayout, sessionKindOf } from "./crowdModel";

// Atlas supplies a view-dependent renderer. Historical circuits keep their own mesh and LODs.
export const createCrowd = ({ circuit = null, circuitId = null, year = 2020, session = "race", teams = [], cars = [], country = null, quality = "medium", seed = "crowd" } = {}, data = CROWD, makeMesh = createCrowdMesh) => {
  const group = new THREE.Group();
  group.name = "crowd-root";
  const fill = fillFor({ circuitId, year, session }, data);
  const homeCarIds = new Set(homeCarsOf(cars, country));
  const palette = paletteFor({ teams, cars, country }, data);
  const flags = flagsFor({ country, homeCars: [...homeCarIds] }, data);
  const flagRows = flagRowsOf(data.flags);
  let mesh = null;
  let extra = null;
  let excitement = null;
  let stands = [];
  let time = 0;
  const stats = { stands: 0, figures: 0, flags: 0, fill, visibleChunks: 0, visibleFigures: 0 };

  const clear = () => {
    stats.figures = 0;
    stats.flags = 0;
    stats.visibleChunks = 0;
    stats.visibleFigures = 0;
    if (mesh) {
      group.remove(mesh.group);
      mesh.dispose();
      mesh = null;
    }
    if (extra) {
      group.remove(extra);
      extra.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) node.material.dispose();
      });
      extra = null;
    }
  };

  const controller = {
    group,
    stats,
    get stands() {
      return stands;
    },
    get homeCarIds() {
      return homeCarIds;
    },
    /** The stands to fill (replacing any before); `geometry`: also draw the procedural stands themselves. */
    setStands(next = [], { geometry = false } = {}) {
      clear();
      stands = next || [];
      excitement = createExcitement(stands, data);
      stats.stands = stands.length;
      if (geometry && stands.length) {
        const built = proceduralStandGeometry(stands, data);
        extra = new THREE.Group();
        extra.name = "crowd-stands";
        const steps = new THREE.Mesh(built.stands, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
        steps.castShadow = true;
        steps.receiveShadow = true;
        const roof = new THREE.Mesh(built.roof, new THREE.MeshStandardMaterial({ color: "#3a3f47", roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }));
        roof.castShadow = true;
        extra.add(steps, roof);
        group.add(extra);
      }
      if (!stands.length || fill <= 0) {
        return controller;
      }
      const maxFigures = data.seating.maxFigures[quality] ?? data.seating.maxFigures.medium;
      const layoutSeed = `${seed}::${circuit?.splineId || circuit?.ref || circuitId || "circuit"}`;
      const layout = seatLayout(stands, { fill, maxFigures, seed: layoutSeed }, data);
      const dress = dressFigures(layout, { palette, flag: flags.flag, flagShare: flags.share, flagRows, seed: layoutSeed }, data);
      mesh = makeMesh({ stands, layout, dress, palette, fill, quality, seed: layoutSeed }, data);
      group.add(mesh.group);
      stats.figures = layout.count;
      stats.flags = mesh.stats.flags;
      return controller;
    },
    seatProbe(grid) {
      const current = mesh;
      return current?.seatProbe(grid, (removed, flags) => {
        if (mesh !== current) return;
        stats.figures -= removed;
        stats.flags -= flags;
      });
    },
    /** One repaint (see the module comment). Returns the excitement step's output (levels, leave, cheer). */
    update({ camera = null, dt = 0, simDt = null, tau = null, events = [], positionOf = null, lightsOut = false, lastLap = false } = {}) {
      if (!excitement) return null;
      const step = excitement.step({ tau, events, positionOf, homeCarIds, lightsOut, lastLap });
      // The figures move with the race clock, never faster than real time (a pause freezes them, x16 does not).
      const advance = Number.isFinite(simDt) ? Math.min(Math.max(0, simDt), dt) : dt;
      time += advance;
      if (mesh) {
        mesh.update({ camera, time, levels: step.levels, leave: step.leave });
        stats.visibleChunks = mesh.stats.visibleChunks;
        stats.visibleFigures = mesh.stats.visibleFigures;
      }
      return step;
    },
    dispose() {
      clear();
    },
  };
  return controller;
};
