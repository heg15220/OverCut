/** RF-CAR-02/03 RF-SIM-11 RF-3D-03/04 RNF-05/06 SRS §7.2.
 * Run a real custom weekend across a browser Worker and check the first
 * camera shot. Each invocation has an ephemeral, blank browser profile.
 */
import React from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { packContext } from "manager/engine/sim/simTestKit";
import { createCareer, seasonWorld, weekendRaceArgs } from "manager/engine/career";
import { saveLocal, loadLocal } from "manager/engine/save";
import { baseGrid, basePoints, prepareCustomSeason } from "manager/engine/customSeason";
import { ManagerContext } from "manager/components/context";
import "manager/components/OvercutManager.css";
import LiveRace from "manager/components/LiveRace";
import CircuitCard from "manager/components/CircuitCard";

const el = document.createElement("main");
document.querySelector("canvas").replaceWith(el);
el.className = "mn-root mn-root--weekend";
document.body.style.margin = "0";
const root = createRoot(el);
const add = THREE.Scene.prototype.add;
let course = null, historicalId = null;
THREE.Scene.prototype.add = function(...children) {
  const match = children.find(node => node?.userData?.atlasId);
  if (match) course = match.userData.atlasId;
  if (historicalId && children.some(node=>node.getObjectByName?.("asset-circuit"))) course = historicalId;
  return add.apply(this, children);
};

window.runWeekend = async id => {
  const context = await packContext();
  const year = 2014, seed = "atlas-7.2";
  const world = seasonWorld(context, year, seed);
  const grid = baseGrid(world);
  const teamId = grid.find(team=>team.id === "ferrari")?.id || grid[0].id;
  historicalId = typeof id === "string" ? id : null;
  const calendar = [{id:historicalId || "atlas-" + id, laps:3}];
  const personalized = await prepareCustomSeason(context, {
    world, seed, grid, calendar, points: basePoints(world), teamId, name:"Atlas"
  });
  const career = createCareer(context, {year, seed, teamId, personalized});
  if (!saveLocal(career)) throw Error("Failed to save a custom season");
  const saved = loadLocal();
  const args = weekendRaceArgs(saved);
  if (args.entrants.length !== grid.length * 2 || grid.length < 2) throw Error("Incomplete custom grid");
  const briefing = performance.now();
  let failure;
  window.addEventListener("error", event=>{ failure = event.message; });
  // RF-3D-01/03 RNF-04 §7.2. The briefing must draw the same registered
  // model and only prime the byte cache. Require a second, live scene.
  root.render(<ManagerContext.Provider value={{career:saved, context}}>
    <CircuitCard race={args.race} year={year} preview3D />
  </ManagerContext.Provider>);
  while (course !== id || !el.querySelector(".wk-preview canvas") ||
         el.querySelector(".wk-circuit__well svg")) {
    if (failure) throw Error(failure);
    if (performance.now()-briefing>30000) throw Error("No 3D briefing for " + id);
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  course = null;
  const start = performance.now();
  root.render(<ManagerContext.Provider value={{career:saved, context}}>
    <LiveRace args={args} onFinished={()=>{}} />
  </ManagerContext.Provider>);
  const live = () => document.querySelector("[data-testid=live-race]");
  while (!course || !live() || live().hasAttribute("data-loading-3d")) {
    if (failure) throw Error(failure);
    if (performance.now() - start > 45000) throw Error("Weekend timeout: " + document.body.innerText.slice(0,200));
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  if (course !== id || !live().classList.contains("is-3d")) throw Error("Wrong 3D circuit: " + course);
  const engine = live().dataset.engine;
  if (engine !== "worker") throw Error("No Worker: "+engine);
  const loadMs = Math.round(performance.now()-start);
  await new Promise(resolve=>setTimeout(resolve,3000));
  const gantryHits = el.querySelector("[data-gantry-hits]")?.dataset.gantryHits;
  return { id, course, engine, gantryHits, cars:args.entrants.length, teams:grid.length, date:args.race.date,
    previewMs:Math.round(start-briefing), loadMs, phase:live().dataset.start };
};
window.releaseScene = () => root.unmount();
