// Run from the repository root with node tools/radio/validate_paddock.cjs es|en.
// Scenario oracle uses visible text and underlying game facts, never ranker scores.
const path = require("node:path");
const fromGame = require("node:module").createRequire(path.resolve(__dirname, "../../overcut/frontend/src/modules/overcutManager/index.js"));
const language = process.argv[2];
const batchId = process.argv[3] || "";
if (!["es", "en"].includes(language)) throw Error("Choose es or en");
Object.defineProperty(global, "navigator", { value: { language }, configurable: true });
fromGame("sucrase/register");
const { createCareer, createContext } = fromGame("./engine/career");
const { askPaddock, advancePaddock, suggestedDesign } = fromGame("./engine/paddock");
const { askingTerms, makeOffer, setRole, signDriver } = fromGame("./engine/market");
const { settlePromises } = fromGame("./engine/events");
const { aeroResourcesOf, startDesign } = fromGame("./engine/development");
const { assignScout, trainJunior, ACADEMY } = fromGame("./engine/academy");
const { conversation, programmes } = fromGame("./components/paddockTexts");
const { money, ROLE, AREA, PART, locale } = fromGame("./components/texts");
const { reference } = fromGame("./data/reference");
const { fallbackBootstrap } = fromGame("../overcutTrayectoria/data/fallbackBootstrap");
const years = Array.from({length:51}, (_,i) => 1976+i);
const packs = Object.fromEntries(years.map(year => [year, fromGame("./data/seasons/"+year+".json")]));
const ctx = createContext(fallbackBootstrap, reference, packs);
if (language !== locale) throw Error(locale);
const groups = {}, variants = {}, failures = [];
let careers = 0, repeated = 0, consecutive = 0;
const contains = (str, ...parts) => parts.every(x => str.includes(String(x)));
const invalid = /\b(?:undefined|NaN)\b|\{.*\}|sin verificar|unverified information/i;
const signed = /ha firmado|contrato cerrado|ya es oficial|la firma está hecha|has signed|deal done|it's official|the contract is signed/i;
const offerAgreed = /firma|formalizarlo|signature|official|signed/i;

function check(c, group, e, test) {
  const count = groups[group] ||= { cases:0, failed:0 };
  count.cases++;
  const [q,a,text] = e ? conversation(c,e) : [];
  if (!a || !text || invalid.test(text) || !test(text, q || "", a)) {
    count.failed++;
    if (!failures.some(x=>x.group===group)) failures.push({ seed:c.seed, group, q,a,text, e, current:c.world.drivers[e?.driverId]?.rating });
  }
  if (e) (variants[e.intent] ||= new Set()).add(e.line);
}

function ask(c, team, topic, id) {
  return askPaddock(c,team,topic,id).ok ? c.paddock.history[0] : null;
}

const teams = new Set();
function scenario(year, mode, i, team, batch) {
  const c = createCareer(ctx, {year, mode, seed:[batchId,batch,year,mode,i].filter(x=>x!=="").join("-"), teamId:team});
  teams.add(c.teamId);
  if (c.teamId !== team) throw Error(c.seed+" unexpected team "+team);
  careers++;
  const p = c.paddock, drivers = Object.values(c.world.drivers), own = c.world.teams[team];
  const driver = c.world.drivers[own.drivers[0]];
  const rival = Object.keys(p.teams).find(t => t !== team && p.teams[t].lead);
  const target = rival || Object.keys(p.teams).find(t => t !== team);
  for (const id of [team, target]) {
    const focus = p.teams[id].focus;
    const gap = Math.round((Math.max(...Object.values(c.world.teams).map(t=>t.car[focus]))-c.world.teams[id].car[focus])*10)/10;
    const name = c.world.teams[id].name;
    const e = ask(c,id,"factory");
    check(c,id === team ? "development" : "rival",e,(s,q)=>q.includes(name) && s.includes(AREA[focus]().toLowerCase())
      && (id===team || s.includes(name)) && (gap ? s.includes(String(gap)) : /referencia|benchmark/.test(s)));
    const second = ask(c,id,"factory");
    consecutive++;
    if (!second || !e || conversation(c,second)[2] === conversation(c,e)[2]) repeated++;
  }
  const aero = aeroResourcesOf(c);
  check(c,"resources",ask(c,team,"resources"),(s,q)=> q.includes(own.name) && (aero.left
    ? contains(s, aero.left.windTunnelRuns, aero.left.cfdItems+" ", aero.percent+"%", "CFD")
    : /posición|clasificación|puesto en el campeonato|position|standings/i.test(s) && !/geometr/.test(s)));
  const design = suggestedDesign(c, p.teams[team].focus);
  if (design && !design.blocked.length && startDesign(c,{part:design.part}).ok) {
    const job = c.rd.designs.at(-1);
    check(c,"design",p.history[0],s=>contains(s,PART[job.part](),money(job.cost),job.rounds+" GP"));
  }
  if (rival) {
    const lead = p.teams[rival].lead;
    // Controlled market stages, keeping the seed's own pair and ending date.
    const stage = lead.stage = ["rumour","approach","talks"][i];
    const d = c.world.drivers[lead.driverId];
    check(c,stage,ask(c,rival,"verify"),(s,q,a)=>contains(s,d.name,c.world.teams[rival].name) &&
      !signed.test(s) && (!d.contract?.until || s.includes(String(d.contract.until))) &&
      [ /sin confirmar|unconfirmed/, /contacto confirmado|contact confirmed/, /negociación abierta|active talks/ ][i].test(a) &&
      (i!==2 || s.includes(String(year+1))));
  }
  // Controlled role, last weekend and outcome. Settlement uses the actual events engine.
  setRole(c, driver.id, "second");
  check(c,"promise",ask(c,team,"promise",driver.id),(s,q,a)=>a===driver.name && /igualdad|equal status/.test(q) &&
    c.promises.some(x => x.driverId === driver.id && x.year === year));
  if (i!==0) setRole(c,driver.id,"equal");
  const row = {driverId:driver.id,teamId:team,position:[8,1,6][i],status:i===2?"mechanical":"finished",points:i===1?10:0};
  c.season.results.push({rows:[row]});
  c.round++;
  advancePaddock(c,{rows:[row]});
  check(c,"debrief",ask(c,team,"debrief",driver.id),(s,q,a)=>a===driver.name &&
    [/P8\. .*sin puntos|P8\. .*No points/,/P1\. .*victoria|P1\. .*win/,/fiabilidad|reliability/][i].test(s));
  const d = drivers.find(x => x.status==="junior" && x.age>=17 && x.age<=25 && !x.teamId);
  if (!d) throw Error("Missing junior "+c.seed);
  const scout = p.academy.scouts[0];
  if (!assignScout(c,d.id,0).ok) throw Error("Cannot scout "+c.seed);
  const advance = n => { for (let j=0;j<n;j++) { c.round++; advancePaddock(c,{rows:[]}); } };
  advance(ACADEMY.observations-1);
  // Rival coaching takes place AFTER the report within advanceAcademy.
  const ratingAtVisit = d.rating;
  advance(1);
  check(c,"report",p.history.find(x=>x.topic==="report" && x.driverId===d.id),
    (s,q,a)=>a===scout.name && contains(s,d.name,ratingAtVisit,Math.round(d.talent)));
  const focus = ["wet","pace","racecraft"][i];
  const enrolled = trainJunior(c,d.id,focus);
  check(c,"academy",enrolled.ok && p.history[0],s=>contains(s,d.name,programmes()[focus].toLowerCase()));
  advance(ACADEMY.readiness);
  check(c,"review",p.history.find(x=>x.topic==="ready" && x.driverId===d.id),s=>contains(s,d.name,programmes()[focus].toLowerCase()));
  const entry = ask(c,team,"agent",d.id);
  const terms = askingTerms(c,d);
  check(c,"agent",entry,(s,q)=>q.includes(d.name) && contains(s,money(terms.salary),ROLE[terms.role]().toLowerCase()) && !signed.test(s));
  const alternative = ask(c,team,"role",d.id);
  check(c,"role",alternative,(s,q)=>q.includes(d.name) && q.includes(ROLE[terms.role==="equal"?"second":"equal"]().toLowerCase()) && !signed.test(s));
  const result = makeOffer(c,d.id,{salary:Math.round(terms.salary*[0.45,1.35,0.01][i]),years:terms.years,role:i===2?"second":terms.role,start:"next"});
  const talk = c.market.talks[d.id];
  const status = talk.agreed ? "accepted" : talk.counter ? "counter" : talk.walked ? "walked" : "rejected";
  check(c,status,p.history[0],(s,q)=>q.includes(d.name) && result.status===status && !signed.test(s) &&
    (talk.agreed ? offerAgreed.test(s) && s.includes(money(talk.agreed.salary)) :
      talk.counter ? contains(s,money(talk.counter.salary), ROLE[talk.counter.role]().toLowerCase()) : !offerAgreed.test(s)));
  if (talk.agreed && signDriver(c,d.id,{seat:"reserve"}).ok) {
    const deal = c.market.signed[d.id];
    check(c,"signed",p.history[0],s=>deal && signed.test(s) && contains(s,own.name,d.name,year+deal.years) && /reserva|reserve/.test(s));
  }
  if (!talk.agreed) {
    while (!talk.walked && talk.rounds < talk.ask.patience) {
      makeOffer(c,d.id,{salary:1,years:1,role:"second",start:"next"});
    }
    check(c,"walked",p.history[0],(s,q)=>talk.walked && q.includes(d.name) && !signed.test(s) &&
      /terminado|cerrada|lo dejamos|cerramos las conversaciones|we're done|closed|leave it|ending the talks/i.test(s));
  }
  settlePromises(c);
  check(c,i ? "kept" : "broken",p.history[0],(s,q,a)=>a===driver.name &&
    (i ? /cumplido|respetado|fieles|kept|honoured|delivered|true to your word/i : /no llegó|decepcionado|en nada|cuesta confiar|never came|let me down|nothing|hard to trust/i).test(s));

  // Isolate contract states that cannot coexist in one market window.
  const renewal = askingTerms(c, driver);
  makeOffer(c,driver.id,{salary:Math.ceil(renewal.salary*1.35),years:renewal.years,role:renewal.role,start:"next"});
  const renewed = signDriver(c,driver.id);
  check(c,"renewal",renewed.renewed && p.history[0],s=>contains(s,driver.name,own.name,driver.contract.until)
    && /seguirá|renov|staying|extension|extended|renewed/i.test(s));
  const other = drivers.find(x => x.teamId===target && x.status==="grid");
  if (!other) throw Error("Missing rival driver "+c.seed);
  const termsOther = askingTerms(c,other);
  // A prior negotiation on record with a protected lead driver, an unwilling
  // agent or a driver who will only discuss a number one seat.
  const reason = ["protected","interest",null][i];
  p.contacts = [];
  c.market.talks[other.id] = { rounds:0, walked:false, ask:{...termsOther,role:"first",protected:i!==1,willing:!reason,reason} };
  if (i===2) p.rapport[other.id] = true;
  const refusal = ask(c,team,i===2?"role":"agent",other.id);
  check(c,["protected","unwilling","fixed"][i],refusal,(s,q)=>q.includes(other.name) && !signed.test(s) &&
    !s.includes(money(termsOther.salary)) && (i!==2 || /papel|estatus|rol|puesto|role|status|position/i.test(s)));
  if (i===2) {
    const r = makeOffer(c,other.id,{salary:termsOther.salary*1.35,years:termsOther.years,role:"equal",start:"next"});
    if (r.status==="accepted") throw Error("Protected role conceded");
  }
  // Inject the design pipeline's completion record at this round boundary.
  const part = c.rd.designs[0]?.part || own.parts.list[0];
  const failed = i===0;
  c.rd.done.push({year,round:c.round+1,part,failed});
  const lost = drivers.find(x => x.status==="grid" && x.teamId!==team && x.teamId!==target);
  lost.contract.until = year+1;
  p.watching[target] = {driverId:lost.id,stage:"approach"};
  p.teams[target].lead = null;
  advance(1);
  check(c,failed ? "failed":"completed",p.history[0],s=>s.includes(PART[part]()) &&
    (failed ? /no ha|problemas|fallado|failed|problems/i : /superado|validado|pasado|por bueno|cleared|validated|passed|sign off/i).test(s));
  check(c,"dropped",p.history.find(x=>x.topic==="dropped" && x.driverId===lost.id && x.teamId===target),
    s=>contains(s,lost.name,c.world.teams[target].name) && !signed.test(s)
      && /enfriado|no sigue|tachar|descarto|gone cold|no longer|rule out/i.test(s));
}
for (const year of years) {
  const grid = createCareer(ctx, { year, seed:"grid", mode:"strict", teamId:"ferrari" });
  const pool = Object.values(grid.world.teams).filter(t=>t.id!=="ferrari" && !t.partial && t.drivers.length===2)
    .sort((a,b)=>a.prestige-b.prestige);
  for (const mode of ["strict","free"]) for (let i=0;i<3;i++) {
    scenario(year,mode,i,"ferrari","context");
    const index = (i+year)%3;
    scenario(year,mode,i,pool[Math.floor(index*(pool.length-1)/2)].id,"grid-test");
  }
}
const counts = Object.values(groups);
const cases = counts.reduce((n,x)=>n+x.cases,0), failed = counts.reduce((n,x)=>n+x.failed,0);
console.log(JSON.stringify({batchId,language,careers,teams:teams.size,cases,failed,groups,consecutive,repeated,variants:Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,v.size])),failures},null,2));
if (Object.keys(variants).length!==30 || counts.some(x=>x.failed/x.cases>=0.05) || repeated) process.exitCode = 1;
