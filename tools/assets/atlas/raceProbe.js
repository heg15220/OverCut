/** RF-3D-01/02/03/04/05, RNF-02/03/04, SRS §7.2.
 * Chrome test harness for the production Race3D component. The positions
 * are synthetic and deterministic. No network service or live save.
 */
import React from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import Race3D from "manager/three/Race3D";
import { loadSite } from "manager/components/atlas/atlasData";
import { circuitFor } from "manager/engine/venue";
import { atlasRace } from "manager/engine/customSeason";
import { poseAt } from "manager/engine/trackGeometry";
import assets from "manager/data/manager-assets.json";

const year = 2014;
const teams = assets.cars.filter(c => c.season === year && c.status === "ok").map(({ teamRef }) =>
  ({ id: teamRef, name: teamRef, color:"#c20c2a", color2:"#26272c" }));
const clock = { current: 0 };
const wait = () => new Promise(resolve => requestAnimationFrame(resolve));
const el = document.createElement("main");
document.querySelector("canvas").replaceWith(el);
const root = createRoot(el);
let activeSite = null;
const add = THREE.Scene.prototype.add;
THREE.Scene.prototype.add = function(...children) {
  const match = children.find(node => node?.userData?.atlasId);
  if (match) activeSite = match.userData.atlasId;
  return add.apply(this, children);
};

// Hold puddles outside a partly dry racing line, with local showers.
function waterField(site) {
  const n = 144, width = 9;
  const rain = Array.from({length:n}, (_,i)=>2.8+1.9*Math.cos(i*2*Math.PI/n));
  const mm = Array.from({length:n*width}, (_,i)=>0.07+0.07*rain[Math.floor(i/width)]*(i%width-4)**2);
  return { waterMm:{line:0.07,off:1.9}, rainRate:2.8, state:4, humidity:92,
    surface:{n,width,halfM:site.width/2,rain,mm} };
}

window.runRace = async (id, mode, start, wet, startLocal = "14:00", sky) => {
  const site = await loadSite(id);
  const circuit = circuitFor(atlasRace(site), year);
  const session = { circuitId: circuit.ref, date: site.lat < 0 ? "2014-12-14" : "2014-06-15", startLocal };
  const stamps = [];
  let phase, failure;
  const speed = 49;
  function sample(car, tau) {
    if (car.slot === 0 && phase === "ready") stamps.push(performance.now());
    const progress = (start + (speed * tau - (car.slot - 12) * 9.5) / circuit.length + 2) % 1;
    return { ...poseAt(circuit, progress), progress, speed, v:speed };
  }
  const cars = Array.from({ length: 22 }, (_,slot) => {
    const team = teams[slot % teams.length];
    const car = { id:"qa"+slot, driverId:"qa"+slot, slot, teamId:team.id, teamName:team.name, name:"QA "+slot,
      compound:"soft", color:team.color, color2:team.color2, position:slot+1 };
    return { car, pose:sample(car,0), code:"Q"+slot };
  });
  const began = performance.now();
  root.render(<>
    <style>{"body{margin:0;overflow:hidden}.mn-race3d{width:1920px;height:1080px;position:relative}"}</style>
    <Race3D year={year} circuit={circuit} cars={cars} focusId="qa12" teams={teams}
      weather={wet && id !== 74 ? waterField(site) : sky === undefined ? null : { waterMm:{line:0,off:0}, rainRate:0, state:sky }}
      quality="medium" mode={mode} sample={sample} clock={clock} seed="atlas-qa" session={session}
      onFailure={() => { failure = "Race3D failure"; }}
      onPhase={state => { phase = state; }} />
  </>);
  while (phase !== "ready") {
    if (failure || performance.now() - began > 60000) throw Error(failure || "Race load timeout: "+phase);
    await wait();
  }
  const loaded = performance.now();
  if (activeSite !== id) throw Error("Race fell back to the procedural track");
  const canvas = el.querySelector("canvas");
  const gl = canvas.getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  while (performance.now() - loaded < 4000) await wait();
  stamps.length = 0;
  const run = performance.now();
  while (performance.now() - run < 10000) {
    clock.current = (performance.now() - run) / 1000;
    await wait();
    if (failure || gl.isContextLost()) throw Error(failure || "Context lost");
  }
  if (gl.getError() !== gl.NO_ERROR || stamps.length < 2) throw Error("Invalid race frames");
  const times = stamps.slice(1).map((t,i) => t-stamps[i]).sort((a,b)=>a-b);
  const round = n => Math.round(n*10)/10;
  return { id, mode, wet:!!wet && id !== 74, gpu, cars:cars.length, quality:"medium", width:gl.drawingBufferWidth,
    height:gl.drawingBufferHeight, frames:stamps.length, loadMs:round(loaded-began),
    viewFps:round(1000 * times.length / (stamps.at(-1)-stamps[0])), p95Ms:round(times[Math.floor(times.length*.95)]) };
};
window.releaseScene = () => root.unmount();
