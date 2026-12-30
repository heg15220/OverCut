/** RF-CAR-01/02/03/05, RF-SIM-01/02, RF-STF-02, RF-3D-03, RNF-05/06/07, SRS §7.2 */
import { packContext } from "./sim/simTestKit";
import { createCareer, closeWeekend, completeRace, createLiveWeekendRace, seasonWorld, entrantsFor, eraOf, simulateWeekend, openOffseason } from "./career";
import { assignSeat, atlasRace, baseCalendar, baseGrid, basePoints, byDriver, byTrack, prepareCareerCalendar, prepareCustomSeason, refreshAtlasRounds, tracks } from "./customSeason";
import { startNextSeason } from "./offseason";
import { counted } from "./packs/points";
import { enginesFor } from "./identity";
import { scoreRace } from "./standings";
import { circuitFor } from "./venue";
import { trackDataFor } from "./trackData";
import { saveLocal, loadLocal } from "./save";
import { loadSite } from "../components/atlas/atlasData";

const seed = "custom-test";
let context;
beforeAll(async () => { context = await packContext(); });
const draft = year => {
  const world = seasonWorld(context,year,seed);
  const grid = baseGrid(world);
  return { name:"Cup", seed, world, grid, calendar:baseCalendar(world), points:basePoints(world), teamId:grid[0].id };
};
const start = async options => createCareer(context, {
  year:options.world.year, seed, teamId:options.teamId, personalized:await prepareCustomSeason(context,options),
});

test("RF-CAR-02 all playable grids, years and layouts are represented, including non-pack drivers", () => {
  expect(Object.keys(byDriver).length).toBeGreaterThanOrEqual(921);
  expect(byDriver["juan-manuel-fangio"].years).toContain(1955);
  for (const pack of Object.values(context.packs)) {
    const { grid,calendar } = draft(pack.year);
    expect(grid.every(entry=>entry.seats.length===2)).toBe(true);
    expect(calendar.every(r=>!!byTrack[r.id])).toBe(true);
    expect(pack.drivers.every(d=>byDriver[d.id].packs.includes(pack.year))).toBe(true);
  }
  expect(tracks.filter(track=>!track.disabled && track.atlasId)).toHaveLength(277);
});

test.each([false, true])("RF-CAR-02/03/05/06 annual calendar survives save and winter, own team %s", async own => {
  const {world,teamId} = draft(2013);
  const custom = own ? {name:"Nord Racing", short:"NOR", color:"#f2b705", color2:"#10294f", country:"es",
    hq:"barcelona", engineId:enginesFor(2013)[0].id, backer:"corporate",
    driverIds:Object.values(world.drivers).filter(d=>d.status==="free").slice(0,2).map(d=>d.id)} : null;
  const calendar = await prepareCareerCalendar(world,[{id:"atlas-1",laps:2},{id:"monza-7",laps:3}]);
  const career = createCareer(context,{year:2013, seed, teamId:own ? null : teamId, custom, calendar});
  expect(career.customSeason).toBeUndefined();
  expect(career.world.regulations.pointsScheme).toEqual(world.regulations.pointsScheme);
  expect(career.world.anchors).toBeNull();
  expect(entrantsFor(career).length).toBeGreaterThan(10);
  if (own) expect(career.owner).toBe(true);
  expect(saveLocal(career)).toBe(true);
  const saved = loadLocal();
  expect(saved.world.customCalendar).toBe(true);
  expect(saved.world.races.map(r=>r.layoutId)).toEqual(["atlas-1","monza-7"]);
  const finishYear = () => {
    for (let i=0; i<saved.world.races.length; i++) {
      simulateWeekend(saved);
      closeWeekend(saved);
    }
    openOffseason(saved);
    expect(saved.phase).toBe("offseason");
  };
  finishYear();
  expect(()=>startNextSeason(context,saved,{calendar})).toThrow("invalid-calendar");
  expect(saved.year).toBe(2013);
  const next = await prepareCareerCalendar(draft(2014).world,[{id:"valencia-1",laps:2}]);
  startNextSeason(context,saved,{calendar:next});
  expect(saved.world.races).toHaveLength(1);
  expect(saved.world.races[0]).toMatchObject({layoutId:"valencia-1",date:"2014-02-01"});
  expect(saved.teamId).toBe(career.teamId);
  const rows = [{driverId:"winner",teamId:"team",position:1,status:"finished"}];
  const finale = scoreRace({year:saved.year,era:eraOf(saved),round:1,rows,finalRound:true});
  expect(finale.driverPoints.winner).toBe(50);
  expect(finale.teamPoints.team).toBe(50);
  finishYear();
  startNextSeason(context,saved);
  expect(saved.world.customCalendar).toBeUndefined();
  expect(saved.world.anchors).toBeTruthy();
  expect(baseCalendar(saved.world)).toEqual(draft(2015).calendar);
  expect(draft(2013).calendar.length).toBeGreaterThan(2);
});

test("RF-CAR-02 edited rounds respect the season's sprint rules", async () => {
  const round = {id:"monza-7",laps:3,sprint:true};
  const {world,teamId} = draft(2024);
  await expect(prepareCareerCalendar(world,[])).rejects.toThrow("invalid-calendar");
  await expect(prepareCareerCalendar(draft(2019).world,[round])).rejects.toThrow("invalid-calendar");
  const calendar = await prepareCareerCalendar(world,[round]);
  const career = createCareer(context,{year:2024,seed,teamId,calendar});
  expect(career.world.regulations.sprintWeekends).toBe(1);
  simulateWeekend(career);
  expect(career.weekend.sprint).toBeTruthy();
});

test("RF-CAR-02 extra rounds still score under split discard rules without editing the pack", async () => {
  const {world,teamId} = draft(1976);
  const calendar = await prepareCareerCalendar(world, Array.from({length:20},()=>({id:"monza-7",laps:2})));
  const career = createCareer(context,{year:1976,seed,teamId,calendar});
  const points = career.world.regulations.pointsScheme;
  expect(counted({1:9,20:6},points,20)).toBe(15);
  expect(points.bestResultsSplit[1]).toEqual({fromRound:11,toRound:20,best:7});
  expect(world.regulations.pointsScheme.bestResultsSplit[1].toRound).toBe(16);
});

test("RF-CAR-03 a generated season can repeat an edited year or pick another track", async () => {
  const {world,teamId} = draft(2026);
  const calendar = await prepareCareerCalendar(world,[{id:"monza-7",laps:2}]);
  const career = createCareer(context,{year:2026,seed,teamId,calendar});
  simulateWeekend(career);
  closeWeekend(career);
  openOffseason(career);
  startNextSeason(context,career);
  expect(career.world.customCalendar).toBe(true);
  expect(career.world.races[0].date).toBe("2027-02-01");
  simulateWeekend(career);
  closeWeekend(career);
  openOffseason(career);
  const next = await prepareCareerCalendar({year:2028,races:career.world.races},[{id:"valencia-1",laps:2}]);
  startNextSeason(context,career,{calendar:next});
  expect(career.world.races[0]).toMatchObject({layoutId:"valencia-1",date:"2028-02-01"});
});

test("RF-3D-03 Valencia uses the same port and pit lane in both catalog entries", async () => {
  const opts = draft(2012);
  opts.calendar = ["valencia-1","atlas-163"].map(id=>({id,laps:3}));
  const {world:{races:[gp,street]}} = await start(opts);
  expect(gp.atlasId).toBe(163);
  expect(gp.atlasRevision).toBe(street.atlasRevision);
  expect(gp.atlasPit).toEqual(street.atlasPit);
  expect(circuitFor(gp,2012).ref).toBe("atlas-163");
});

test("RF-CAR-03 RF-SIM-01 swap, save, drive an atlas race and finish with the same cross-era grid", async () => {
  const opts = draft(2013);
  const [a,b] = opts.grid;
  const swapped = assignSeat([a,b],a.id,0,b.seats[0]);
  expect(swapped[1].seats[0]).toEqual(a.seats[0]);
  opts.grid = assignSeat(assignSeat(swapped,b.id,1,{id:"juan-manuel-fangio",year:1955}),a.id,0,{id:"ayrton-senna",year:1988});
  opts.calendar = [{id:"atlas-1",laps:2},{id:"monza-7",laps:3}];
  const career = await start(opts);
  expect(career.world.events).toEqual([]);
  expect(entrantsFor(career)).toHaveLength(4);
  expect(career.world.drivers["ayrton-senna"].sourceYear).toBe(1988);
  expect(career.world.drivers["juan-manuel-fangio"].teamId).toBe(b.id);
  expect(saveLocal(career)).toBe(true);
  const saved = loadLocal();
  expect(saved.customSeason.name).toBe("Cup");
  const circuit = circuitFor(saved.world.races[0],saved.year);
  const site = await loadSite(1);
  expect(circuit.atlasId).toBe(1);
  expect(trackDataFor(circuit).wl[0]).toBe(site.width/2);
  expect(circuit.points.length).toBe(site.points.length);
  expect(circuit.points.every((p,i)=>Math.hypot(p.x-site.points[i][0],p.y-site.points[i][2])<0.1)).toBe(true);
  completeRace(saved,createLiveWeekendRace(saved));
  closeWeekend(saved);
  simulateWeekend(saved);
  closeWeekend(saved);
  expect(saved.season.results.map(r=>r.rows.length)).toEqual([4,4]);
  expect(saved.season.results.map(r=>r.laps)).toEqual([2,3]);
  expect(saved.review.champion).toBeTruthy();
  expect(openOffseason(saved).phase).toBe("review");
  expect(context.packs[2013].regulations.pointsScheme.personalized).toBeUndefined();
});

test("RF-3D-03 RNF-06 refreshes only future atlas rounds, preserving saved race rules and active sessions", async () => {
  const site = await loadSite(87);
  const original = { ...atlasRace(site), atlasRevision:"legacy", atlasWidth:3, laps:53, sprint:true };
  const races = [0,1,2,3].map(round => ({...original, round}));
  races[3].atlasId = 1;
  const career = { year:2014, customSeason:{}, round:1, weekend:{round:1}, world:{races} };
  const before = circuitFor(races[2],career.year);
  const get = jest.fn(async id => {
    if (id !== site.id) throw new Error("offline");
    return site;
  });
  await refreshAtlasRounds(career,get);
  expect(get).toHaveBeenCalledTimes(2);
  expect(races.map(s => s.atlasWidth)).toEqual([3,3,site.width,3]);
  expect(races[2]).toMatchObject({laps:53,sprint:true,round:2,atlasRevision:site.revision});
  expect(circuitFor(races[2],career.year)).not.toBe(before);
  expect(races[2].baseLap).toBeGreaterThan(0);
  expect(races[3].atlasRevision).toBe("legacy");
});

test("RF-CAR-02 RF-3D-03 RF-SIM-12 §7.2 | GP and Atlas picks use the same registered road and pit", async () => {
  const opts = draft(2024);
  const pairs = ["madring-1","baku-1","marina-bay-4","buddh-1","lusail-1","monaco-6","jeddah-1","las-vegas-1","melbourne-2"];
  const ids = pairs.flatMap((id,k)=>[id, "atlas-"+(153+k)]);
  opts.calendar = [...ids,"marina-bay-1","marina-bay-2","marina-bay-3","yeongam-1"].map(id=>({id,laps:1}));
  const {world:{races}} = await start(opts);
  pairs.forEach((id,k)=>{
    const a = races[2*k], b = races[2*k+1];
    expect(a.layoutId).toBe(id);
    expect(a.customPath).toBeUndefined();
    expect(b.packCircuitId).toBe(byTrack[id].venue);
    expect(a.atlasId).toBe(153+k);
    expect(b.atlasId).toBe(a.atlasId);
    expect(b.atlasPath).toBe(a.atlasPath);
    // Both calendars must use the same registered lane, including Jeddah and Las Vegas.
    expect(a.atlasPit.kind).toBe("survey");
    expect(a.atlasPit.hash).toBe(b.atlasPit.hash);
    expect(circuitFor(a,2024).ref).toBe("atlas-"+(153+k));
  });
  // Every former layout loads its own Atlas model.
  expect(races.slice(ids.length).map(r=>r.atlasId)).toEqual([185,186,187,222]);
});

test("RF-SIM-02 pole, fastest, sprint, both constructors' cars and final multiplier", async () => {
  const opts = draft(2024);
  opts.calendar = [{id:"monza-7",laps:5,sprint:true}];
  opts.points = {...opts.points,race:[19,7],pole:3,fastestLap:2,doubleLastRace:true,sprint:[5]};
  const career = await start(opts);
  const era = eraOf(career);
  const rows = [1,2,11].map(position=>({driverId:"d"+position,position,status:"finished",teamId:"t"}));
  const scores = scoreRace({rows,year:2024,era,poleDriverId:"d2",fastestLapDriverId:"d11",finalRound:true});
  expect(scores.teamPoints.t).toBe(58);
  expect(scores.driverPoints.d11).toBeUndefined();
  simulateWeekend(career);
  const race = career.season.results[0];
  expect(race.sprint.laps).toBe(2);
  expect(race.rows.reduce((sum,r)=>sum+r.sprintPoints,0)).toBe(5);
  expect(race.rows.reduce((sum,r)=>sum+r.points,0)).toBe(Object.values(race.teamPoints).reduce((a,b)=>a+b,0));
});

test("RNF-06 invalid or duplicate selections fail before creating a save", async () => {
  const opts=draft(2014);
  await expect(start({...opts,calendar:[]})).rejects.toThrow("invalid-calendar");
  await expect(start({...opts,calendar:[{id:"atlas-55",laps:1}]})).rejects.toThrow("invalid-calendar");
  await expect(start({...opts,points:{...opts.points,pole:-2}})).rejects.toThrow("invalid-points");
  opts.grid[1].seats[1]=opts.grid[0].seats[0];
  await expect(start(opts)).rejects.toThrow("invalid-grid");
});
