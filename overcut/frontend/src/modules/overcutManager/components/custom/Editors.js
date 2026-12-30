import React, { useState } from "react";
import {
  assignSeat, baseCalendar, baseGrid, basePoints, byDriver, byTrack, closestYear, drivers,
  maxLaps, maxRounds, presets, tracks,
} from "../../engine/customSeason";
import { splineFor } from "../../engine/venue";
import { circuitAliases, siteByLayout } from "../../engine/atlasGrandPrix";
import { circuitAssetFor } from "../../three/assets/manifest";
import atlasModels from "../../data/atlasModels.json";
import { t } from "../texts";
import { Flag, TeamBadge } from "../atoms";
import { IconArrowUp, IconArrowDown, IconPlus, IconTrash, IconShuffle } from "../icons";

const normal = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const numeric = e => e.target.value==="" ? "" : Number(e.target.value);
const span = years => years.length===1 ? years[0] : years[0]+"–"+years[years.length-1];
const makeRound = track => ({id:track.id, laps:track.laps, sprint:false});
const kindNames = {
  road:t("Permanentes","Road"), oval:t("Óvalos","Oval"), trioval:t("Trióvalos","Tri-oval"),
  street:t("Urbanos","Street"), offroad:t("Todoterreno","Off-road"),
};
const surfaces = { asphalt:t("Asfalto","Asphalt"), dirt:t("Tierra","Dirt"), mixed:t("Mixto","Mixed") };

// RF-CAR-02, RF-3D-01/02/03. Match the exact layout used by Race3D. A
// catalogue entry describes a model, not whether its download has succeeded.
function hasModel(track) {
  if (track.disabled) return false;
  const site = track.atlasId || siteByLayout[track.id];
  if (site) return !!atlasModels.models[site]?.path;
  if (track.path) return false;
  const spline = splineFor({layoutId:track.id});
  return !!spline && !!circuitAssetFor({splineId:spline.id});
}

const modeled = new Set(tracks.filter(hasModel).map(track=>track.id));
const kindFor = track => ({ STREET:"street", RACE:"road", ROAD:"road" }[track.type] || track.type);
const displayName = track => {
  if (track.atlasId === 21) return track.name + " (Portimão)";
  if (track.venue === "yeongam") return "Korea International Circuit (Yeongam)";
  if (track.venue === "marina-bay" || [155,185,186,187].includes(track.atlasId)) return track.name + t(" (Singapur)", " (Singapore)");
  return track.name;
};

function trackYears(years) {
  // Don't imply races in 1995 or 1996 for the 1994 and 1997 Jerez layout.
  const ranges = [];
  let start = 0;
  for (let end=0; end<years.length; end++) {
    if (years[end+1]===years[end]+1) continue;
    ranges.push(start===end ? years[start] : years[start]+"–"+years[end]);
    start = end+1;
  }
  return ranges.join(", ");
}

function TrackLabel({track}) {
  const glb = modeled.has(track.id);
  const model = track.atlasId || siteByLayout[track.id] ? "GLB Atlas" : t("GLB histórico","Historical GLB");
  return <span>{displayName(track)}<small className="mc-track-meta">
    {track.disabled ? (track.disabled==="open" ? t("Subida sin retorno","Open hillclimb") : t("Sin trazado","No geometry"))
      : <>
        <span className={glb ? "mc-model" : undefined}>{glb ? model : t("Trazado generado","Generated track")}</span>
        <span>{track.years ? trackYears(track.years) : surfaces[track.surface]}</span>
        <span>{track.km.toFixed(3)} km</span>
      </>}
  </small></span>;
}

function Search({label, query, setQuery, children}) {
  return <div className="mc-filter">
    <input type="search" aria-label={label} placeholder={label} value={query} onChange={e=>setQuery(e.target.value)}/>
    {children}
  </div>;
}

function Results({items, children, query}) {
  const [limit, setLimit] = useState(40);
  return <div className="mc-list" key={query}>
    {!items.length && <p>{t("Sin coincidencias","No matches")}</p>}
    {items.slice(0,limit).map(children)}
    {limit<items.length && <button className="mn-btn" onClick={()=>setLimit(limit+40)}>{t("Ver más","Show more")} · {items.length-limit}</button>}
  </div>;
}

export function Schedule({world,calendar,setCalendar,roundLimit=maxRounds}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [target, setTarget] = useState(calendar.length);
  const [replace, setReplace] = useState(null);
  const search = normal(query);
  const shown = tracks.filter(r=>{
    if (filter==="glb" && !modeled.has(r.id)) return false;
    if (filter==="history" && r.atlasId) return false;
    if (filter==="atlas" && !r.atlasId) return false;
    if (kindNames[filter] && kindFor(r)!==filter) return false;
    return normal([displayName(r),r.place,r.country,r.id,r.gp,circuitAliases(r.atlasId,r.venue),...(r.years || [])].join(" ")).includes(search);
  });
  const update = rows => { setCalendar(rows); setTarget(rows.length); setReplace(null); };
  const change = (i,values) => setCalendar(calendar.map((r,j)=>i===j ? {...r,...values} : r));
  const move = (from,to) => {
    const rows = [...calendar];
    rows.splice(to,0,...rows.splice(from,1));
    update(rows);
  };
  function resize() {
    const chosen = new Set(calendar.map(r=>r.id));
    const pool = tracks.filter(r=>!r.disabled && !chosen.has(r.id));
    update([...calendar,...pool.map(makeRound)].slice(0,target));
  }
  return <div className="mc-split mc-schedule">
    <section>
      <h2>{t("Calendario","Calendar")} · {calendar.length}</h2>
      <div className="mc-tools">
        <label>{t("Grandes Premios","Grands Prix")}<input type="number" min="1" max={roundLimit} value={target} onChange={e=>setTarget(numeric(e))}/></label>
        <button className="mn-btn" disabled={!Number.isInteger(target) || target<1 || target>roundLimit || target===calendar.length} onClick={resize}>
          {target<calendar.length ? t("Recortar","Trim") : t("Completar","Fill")}</button>
        <button className="mn-btn" onClick={()=>update(baseCalendar(world))}>{world.year}</button>
        <button className="mn-btn" onClick={()=>update([])}>{t("Vaciar","Clear")}</button>
      </div>
      <p>{t("Elige una ronda para cambiar su circuito. Completar añade sedes por orden alfabético.",
        "Select a round to replace its track. Fill adds tracks in alphabetical order.")}</p>
      <div className="mc-list">
        {calendar.map((r,i)=>{
          const track = byTrack[r.id];
          return <div className="mc-round" key={i}>
            <button aria-pressed={replace===i} onClick={()=>setReplace(replace===i ? null : i)}>
              <b>{String(i+1).padStart(2,"0")}</b>
              <TrackLabel track={track}/>
            </button>
            <label>{t("Vueltas","Laps")}<input type="number" min="1" max={maxLaps} value={r.laps} onChange={e=>change(i,{laps:numeric(e)})}/></label>
            {world.year>=2021 && <label>Sprint<input type="checkbox" checked={r.sprint} onChange={e=>change(i,{sprint:e.target.checked})}/></label>}
            <div className="mc-controls">
              <button aria-label={t("Subir ronda ","Move up ")+(i+1)} disabled={!i} onClick={()=>move(i,i-1)}><IconArrowUp size={15}/></button>
              <button aria-label={t("Bajar ronda ","Move down ")+(i+1)} disabled={i===calendar.length-1} onClick={()=>move(i,i+1)}><IconArrowDown size={15}/></button>
              <button aria-label={t("Quitar ronda ","Remove round ")+(i+1)} onClick={()=>update(calendar.filter((_,k)=>k!==i))}><IconTrash size={15}/></button>
            </div>
          </div>;
        })}
      </div>
    </section>
    <section>
      <h2>{replace===null ? t("Añadir circuito","Add track") : t("Cambiar GP ","Replace GP ")+(replace+1)} · {shown.length}</h2>
      <Search label={t("Circuito, país ISO o año","Track, country code or year")} {...{query,setQuery}}>
        <select aria-label={t("Catálogo","Catalog")} value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">{t("Todo","All")}</option><option value="history">{t("Históricos","Historical")}</option>
          <option value="glb">{t("Con GLB","With GLB")}</option>
          <option value="atlas">Atlas</option>
          {Object.entries(kindNames).map(([type,label])=><option key={type} value={type}>{label}</option>)}
        </select>
      </Search>
      <Results items={shown} query={query+filter}>{track=>
        <button className="mc-line" key={track.id} disabled={!!track.disabled || (replace===null && calendar.length>=roundLimit)}
          onClick={()=>{const rows=[...calendar]; rows[replace ?? rows.length]=makeRound(track);update(rows);}}>
          <Flag code={track.country}/><TrackLabel track={track}/>
          {replace===null ? <IconPlus size={16}/> : <IconShuffle size={16}/>}
        </button>}
      </Results>
    </section>
  </div>;
}

const allYears = [...new Set(drivers.flatMap(d=>d.years))].sort((a,b)=>b-a);

export function Lineup({world,grid,setGrid,teamId}) {
  const [query,setQuery] = useState("");
  const [year,setYear] = useState("");
  const [team,setTeam] = useState(teamId);
  const [index,setIndex] = useState(0);
  const [versions,setVersions] = useState({});
  const assigned = new Map(grid.flatMap(g=>g.seats.map(s=>[s.id,g.id])));
  const shown = drivers.filter(d=>(!year || d.years.includes(Number(year))) && normal(d.name+" "+d.id+" "+d.nat).includes(normal(query)));
  const original = baseGrid(world);

  function toggle(entry) {
    if (grid.some(g=>g.id===entry.id)) {
      if (team===entry.id) { setTeam(teamId); setIndex(0); }
      setGrid(grid.filter(g=>g.id!==entry.id));
    } else {
      const free = original.flatMap(g=>g.seats).filter(s=>!assigned.has(s.id) && !entry.seats.some(d=>d.id===s.id));
      setGrid([...grid,{id:entry.id,seats:entry.seats.map(s=>assigned.has(s.id) ? free.shift() : s)}]);
    }
  }

  return <div className="mc-split">
    <section>
      <h2>{t("Equipos","Teams")} · {grid.length}</h2>
      <p>{t("Selecciona un asiento y elige piloto. Si ya tiene coche, los dos pilotos se intercambian.",
        "Select a seat, then a driver. Picking an assigned driver swaps seats.")}</p>
      <div className="mc-list">
        {original.map(entry=>{
          const g = grid.find(item=>item.id===entry.id);
          const info = world.teams[entry.id];
          return <div className="mc-team" key={entry.id} style={{"--stripe":info.color}}>
            <label><TeamBadge team={info} size={24}/>{info.name}
              {entry.id===teamId ? <b>{t("Tu equipo","Your team")}</b>
                : <input type="checkbox" checked={!!g} onChange={()=>toggle(entry)}/>}
            </label>
            {g && <div>{g.seats.map((s,i)=><button key={i} aria-pressed={team===entry.id && i===index} onClick={()=>{setTeam(entry.id);setIndex(i);}}>
              <small>0{i+1} · {s.year}</small>{byDriver[s.id].name}</button>)}</div>}
          </div>;
        })}
      </div>
    </section>
    <section>
      <h2>{world.teams[team].name} · {t("Asiento","Seat")} 0{index+1}</h2>
      <Search label={t("Buscar piloto","Search drivers")} {...{query,setQuery}}>
        <select aria-label={t("Temporada del piloto","Driver season")} value={year} onChange={e=>setYear(e.target.value)}>
          <option value="">{t("Todos","All")} · {drivers.length}</option>
          {allYears.map(y=><option key={y}>{y}</option>)}
        </select>
      </Search>
      <p aria-live="polite">{shown.length} {shown.length===1 ? t("piloto","driver") : t("pilotos","drivers")} · {t("Elige el año y pulsa el nombre para asignar el asiento.","Choose the year and press the name to assign the seat.")}</p>
      <Results items={shown} query={query+year}>{d=>{
        const current = assigned.get(d.id);
        const vintage = Number(year) || versions[d.id] || closestYear(d.id,world.year);
        return <div key={d.id} className="mc-driver">
          <button className="mc-line" onClick={()=>setGrid(assignSeat(grid,team,index,{id:d.id,year:vintage}))}>
            <Flag code={d.nat}/><span>{d.name}<small>{current ? world.teams[current].name+" · " : ""}{span(d.years)}</small></span>
            {current ? <IconShuffle size={16}/> : <IconPlus size={16}/>}
          </button>
          <select aria-label={d.name} value={vintage} disabled={!!year || d.years.length===1}
            onChange={e=>setVersions({...versions,[d.id]:Number(e.target.value)})}>
            {d.years.map(y=><option key={y}>{y}</option>)}
          </select>
        </div>;
      }}</Results>
    </section>
  </div>;
}

export function Scoring({world,points,setPoints,grid,calendar}) {
  const change = values => setPoints({...points,...values});
  const count = grid.length*2;
  const sprints = calendar.filter(r=>r.sprint).length;
  function scale(key) {
    return <div className="mc-points">{Array.from({length:count},(_,i)=>
      <label key={i}>P{i+1}<input type="number" min="0" max="999" value={points[key][i] ?? 0}
        aria-label={(key==="race" ? t("Carrera","Race") : "Sprint")+" P"+(i+1)}
        onChange={e=>{
          const next = [...points[key]];
          while (next.length<=i) next.push(0);
          next[i] = numeric(e);
          change({[key]:next});
        }}/></label>)}</div>;
  }
  return <div className="mc-split">
    <section>
      <h2>{t("Puntos por posición","Points by position")}</h2>
      <div className="mc-tools">
        <button className="mn-btn" onClick={()=>setPoints(basePoints(world))}>{t("Restablecer","Reset")} · {world.year}</button>
        {Object.keys(presets).reverse().map(y=><button className="mn-btn" key={y} onClick={()=>change({race:presets[y]})}>{y}</button>)}
      </div>
      {scale("race")}
      {sprints>0 && <><h2>Sprint · {sprints}</h2>{scale("sprint")}</>}
    </section>
    <section>
      <h2>{t("Bonificaciones","Bonuses")}</h2>
      <div className="mc-filter">
        <label>Pole position<input type="number" min="0" max="999" value={points.pole} onChange={e=>change({pole:numeric(e)})}/></label>
        <label>{t("Vuelta rápida","Fastest lap")}<input type="number" min="0" max="999" value={points.fastestLap} onChange={e=>change({fastestLap:numeric(e)})}/></label>
      </div>
      <label className="mc-check"><input type="checkbox" checked={points.requiresTopTen} onChange={e=>change({requiresTopTen:e.target.checked})}/>
        {t("Vuelta rápida solo para los diez primeros","Fastest lap only for top ten finishers")}</label>
      <label className="mc-check"><input type="checkbox" checked={points.doubleLastRace} onChange={e=>change({doubleLastRace:e.target.checked})}/>
        {t("Puntos dobles en la última carrera, incluidos los bonus","Double the final race points, including bonuses")}</label>
      <p>{t("Cuentan todas las rondas y ambos coches. La pole corresponde al primero de la clasificación. El sprint se suma por separado y nunca se duplica.",
        "All rounds and both cars count. Pole goes to the qualifying winner. Sprint points are added separately and never doubled.")}</p>
      <div className="mc-line"><b>{calendar.length} GP</b><strong>{grid.length} {t("equipos","teams")}</strong><small>{count} {t("pilotos","drivers")}</small></div>
    </section>
  </div>;
}
