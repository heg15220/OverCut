/** RF-SIM-10, RF-3D-03/04, RNF-05/07, SRS §7.2.
 * Grid colour, slope and start view on an oval and on a full-size course.
 */
import * as THREE from "three";
import { loadSite } from "../../components/atlas/atlasData";
import { atlasRace } from "../../engine/customSeason";
import { circuitFor } from "../../engine/venue";
import { gridOf, gridSlotOf, positionAt, startLineShareOf } from "../../engine/trackData";
import raceSim from "../../data/balance/race-sim.json";
import broadcast from "../../data/balance/broadcast.json";
import { gantryLightPoints, scriptShot, setGantryShift, startEndPlacement } from "../cameras";
import { extendGridPaint } from "./road";
import { atlasSurface } from "./race";

const cam = broadcast.scriptRig.cams.find(c => c.id === "startEnd");

test("RF-3D-03 §7.2 Adelaide starts 26.81 m before timing, preserving earlier saves", async () => {
  const race = atlasRace(await loadSite(6));
  const circuit = circuitFor(race, 2014);
  expect(gridOf(circuit).startLineM).toBe(-26.81);
  expect(startLineShareOf(circuit)).toBeCloseTo(1 - 26.81 / circuit.length, 8);
  const old = circuitFor({ ...race, atlasPit:null }, 2014);
  expect(gridOf(old).startLineM).toBe(0);
  expect(gridOf(old).poleM - gridOf(circuit).poleM).toBeCloseTo(26.81, 6);
});

test.each([[87, 22, 20], [43, 20, 12], [86, 20, 18], [102, 20, 19], [25, 26, 13]])(
  "final rows at site %i use the original paint and the bank under the car",
  async (id, slots, baked) => {
    const site = await loadSite(id);
    const circuit = circuitFor(atlasRace(site), 2014);
    const surface = atlasSurface(circuit, site.points);
    const grid = gridOf(circuit);
    expect(grid).toMatchObject({source:"atlas", fromCentre:true, startLineM:0, pitchM:7.5});
    expect(startLineShareOf(circuit, 0.42)).toBe(0);
    const road = new THREE.Group();
    const paint = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({vertexColors:true}));
    paint.name = "atlas-paint";
    road.add(paint);
    expect(extendGridPaint(site, road, baked)).toBe(0);
    expect(extendGridPaint(site, road, slots)).toBe(slots - baked);
    expect(extendGridPaint(site, road, slots)).toBe(0);
    const extra = road.getObjectByName("atlas-extra-grid");
    expect(extra.material).toBe(paint.material);
    const v = extra.geometry.attributes.position;
    expect(v.count).toBe((slots - baked) * 12);
    for (let slot = baked; slot < slots; slot++) {
      const { P, lat, axis } = gridSlotOf(circuit, slot);
      expect(P * circuit.length).toBeCloseTo(-8 - 7.5 * slot - raceSim.grid.carToFrontLineM, 5);
      expect(axis).toBeCloseTo(site.width * (slot % 2 ? 0.23 : -0.23), 6);
      expect(positionAt(circuit, P, lat).axisOffset).toBeCloseTo(axis, 4);
      const k = 12 * (slot - baked);
      const front = new THREE.Vector3().fromBufferAttribute(v, k + 2)
        .lerp(new THREE.Vector3().fromBufferAttribute(v, k + 3), 0.5);
      const s = P + raceSim.grid.carToFrontLineM / circuit.length;
      const at = positionAt(circuit, s, axis - positionAt(circuit, s).lineOffset);
      expect(Math.hypot(front.x - at.x, front.z - at.y)).toBeLessThan(0.65);
      expect(Math.abs(front.y - 0.027 - surface(s, axis))).toBeLessThan(0.16);
    }
  });

test.each([55, 74])("no extra paint on an open course or dirt (%i)", async id => {
  const road = new THREE.Group();
  const paint = new THREE.Mesh();
  paint.name = "atlas-paint";
  road.add(paint);
  expect(extendGridPaint(await loadSite(id), road, 26)).toBe(0);
  expect(road.children).toHaveLength(1);
});

test("a crest occluding only low wheel rays forces a shorter lens", async () => {
  const circuit = circuitFor(atlasRace(await loadSite(14)), 2014);
  const heightAt = () => 0;
  let tested = false;
  const field = {
    topNear: () => 0,
    sight: (eye, point, { slack }) => {
      if (point.y + slack > 0.27) return true;
      tested = true;
      return Math.hypot(eye.x - point.x, eye.z - point.z) <= 165;
    },
  };
  setGantryShift(circuit, 0);
  const place = startEndPlacement(circuit, cam, { world:{ field, heightAt } });
  expect(tested).toBe(true);
  expect(place.clear).toBe(true);
  expect(place.along).toBeLessThan(165);
  expect(place.along).toBeGreaterThan(100);
});

test("on a compact indoor oval both grid columns and all five lamps stay in frame", async () => {
  const site = await loadSite(74);
  const circuit = circuitFor(atlasRace(site), 2014);
  const heightAt = atlasSurface(circuit, site.points);
  const field = { topNear: () => 0, sight: () => true };
  for (const aspect of [9 / 16, 4 / 3, 16 / 9, 21 / 9]) {
    const s = scriptShot("startEnd", { y:0 }, circuit, { world:{ field, heightAt }, gridCount:22, aspect });
    expect(s.startEnd.clear).toBe(true);
    expect(s.startEnd.alongM).toBeLessThan(cam.straight.minM);
    const lens = new THREE.PerspectiveCamera(s.fov, aspect, 0.1, 2000);
    lens.position.copy(s.pos);
    lens.lookAt(s.look);
    lens.updateMatrixWorld(true);
    const probes = gantryLightPoints(circuit, heightAt(0));
    expect(probes).toHaveLength(5);
    for (const slot of [0, 1]) {
      const { P, lat, axis } = gridSlotOf(circuit, slot);
      for (const edge of [-0.9, 0.9]) {
        const p = positionAt(circuit, P, lat + edge);
        probes.push({ x:p.x, y:heightAt(P, axis + edge) + 0.32, z:p.y });
      }
    }
    for (const p of probes) {
      const ndc = new THREE.Vector3(p.x, p.y, p.z).project(lens);
      expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z))).toBeLessThan(1);
    }
  }
});
