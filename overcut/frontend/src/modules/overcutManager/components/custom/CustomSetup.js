import React, { useEffect, useState } from "react";
import { seasonWorld } from "../../engine/career";
import { ensureSeasonPack, seasonPackYears } from "../../engine/packs/seasonPacks";
import { baseCalendar, baseGrid, basePoints, byDriver, byTrack, maxLaps, prepareCustomSeason, validPoints } from "../../engine/customSeason";
import { RACE_LENGTH, REFUELLING_NAME, t } from "../texts";
import { FULL_LENGTH } from "../../engine/raceLength";
import { REAL_REFUELLING, refuellingAhead } from "../../engine/refuelling";
import { TeamBadge } from "../atoms";
import { IconCalendar, IconHelmet, IconTrophy, IconFlag, IconArrowLeft, IconArrowRight } from "../icons";
import { ContractButton } from "../Contract";
import SetupModeChoice from "../SetupModeChoice";
import RaceLengthChoice from "../RaceLengthChoice";
import RefuellingChoice from "../RefuellingChoice";
import { Schedule, Lineup, Scoring } from "./Editors";
import "./custom.css";

const years = seasonPackYears().slice().reverse();
const tabs = [
  [IconFlag, t("Temporada", "Season")], [IconCalendar, t("Calendario", "Calendar")],
  [IconHelmet, t("Parrilla", "Grid")], [IconTrophy, t("Puntuación", "Scoring")],
];

export default function CustomSetup({engine, seed, onBack, onStart, summary}) {
  const [year, setYear] = useState(years[0]);
  const [world, setWorld] = useState(null);
  const [retry, setRetry] = useState(0);
  const [name, setName] = useState(t("Copa OverCut", "OverCut Cup"));
  const [managerName, setManager] = useState("");
  const [teamId, setTeam] = useState("");
  const [grid, setGrid] = useState([]);
  const [calendar, setCalendar] = useState([]);
  const [points, setPoints] = useState(null);
  const [step, setStep] = useState(0);
  const [setupMode, setSetupMode] = useState("open");
  const [raceLength, setRaceLength] = useState(FULL_LENGTH);
  const [refuelling, setRefuelling] = useState(REAL_REFUELLING);
  const canRefuel = refuellingAhead(Number(year), years, { single: true });
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    ensureSeasonPack(engine,year).then(pack => {
      if (!active) return;
      if (!pack) throw Error("missing-pack");
      const next = seasonWorld(engine,year,seed);
      const starters = baseGrid(next);
      setWorld(next);
      setGrid(starters);
      setTeam(starters[0].id);
      setCalendar(baseCalendar(next));
      setPoints(basePoints(next));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  },[engine,year,seed,retry]);

  const team = world?.teams[teamId];
  const roster = grid.find(entry=>entry.id===teamId);
  const calendarOK = calendar.length > 0 && calendar.every(r=>Number.isInteger(r.laps) && r.laps>=1 && r.laps<=maxLaps);
  // Inactive positions and disabled sprints must never block the start.
  const scoring = points && { ...points, race:points.race.slice(0,grid.length*2),
    sprint:calendar.some(r=>r.sprint) ? points.sprint.slice(0,grid.length*2) : [] };
  const issues = [
    !name.trim() && t("Pon nombre al campeonato.", "Name your championship."),
    !calendarOK && t("Revisa el calendario y las vueltas.", "Check the calendar and lap counts."),
    grid.length < 2 && t("Selecciona al menos dos equipos.", "Select at least two teams."),
    scoring && !validPoints(scoring) && t("Asigna puntos de carrera y revisa los valores.", "Award race points and check all values."),
  ];
  const problem = issues.findIndex(Boolean);
  const go = index => { setStep(index); setError(false); window.scrollTo(0,0); };
  async function start() {
    setBusy(true);
    setError(false);
    try {
      const personalized = await prepareCustomSeason(engine,{world,seed,teamId,grid,calendar,points:scoring,name});
      onStart({year,teamId,seed,managerName,personalized,setupMode,raceLength,...(canRefuel ? {refuelling} : {})});
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return <div className="mn-su mn-custom">
    <header>
      <button className="mn-btn mn-btn--ghost" disabled={busy} onClick={onBack}><IconArrowLeft size={16}/> {t("Menú","Menu")}</button>
      <h1>{t("Modo personalizado","Custom mode")}</h1>
      <strong className="mc-stat">{year} · {calendar.length} GP · {grid.length*2} {t("pilotos","drivers")}</strong>
    </header>
    <nav>{tabs.map(([Icon,label],i)=><button key={i} aria-current={step===i ? "step" : undefined} disabled={!world || busy}
      onClick={()=>go(i)}><Icon size={18}/>{label}</button>)}</nav>
    {!world && (error ? <button className="mn-btn" onClick={()=>setRetry(retry+1)}>{t("Reintentar carga","Retry loading")}</button>
      : <p role="status">{t("Cargando la temporada…","Loading season…")}</p>)}
    {world && <fieldset disabled={busy}>
      {step===0 && <RaceLengthChoice value={raceLength} onChange={setRaceLength} />}
      {step===0 && canRefuel && <RefuellingChoice value={refuelling} onChange={setRefuelling} />}
      {step===0 && <SetupModeChoice value={setupMode} onChange={setSetupMode} />}
      {step===0 && <div className="mc-split">
        <section>
          <h2>{t("Tu campeonato","Your championship")}</h2>
          <label>{t("Nombre del campeonato","Championship name")}<input value={name} maxLength={48} onChange={e=>setName(e.target.value)}/></label>
          <label>{t("Tu nombre","Your name")}<input placeholder="Team Principal" value={managerName} maxLength={32} onChange={e=>setManager(e.target.value)}/></label>
          <label>{t("Temporada base","Base season")}<select value={year} onChange={e=>{setWorld(null);setYear(Number(e.target.value));}}>
            {years.map(y=><option key={y}>{y}</option>)}</select></label>
          <p>{t("El año fija los coches y el reglamento técnico. Cambiarlo restablece equipos, pilotos, calendario y puntos.",
            "The year sets the cars and technical rules. Changing it resets teams, drivers, calendar and points.")}</p>
          <label>{t("Equipo que dirigirás","Team to manage")}<select value={teamId} onChange={e=>setTeam(e.target.value)}>
            {grid.map(g=><option key={g.id} value={g.id}>{world.teams[g.id].name}</option>)}</select></label>
        </section>
        <section className="mc-preview" style={{"--stripe":team.color}}>
          <span className="mc-stat">{year} / {name}</span>
          <div className="mc-line"><TeamBadge team={team} size={48}/><h2>{team.name}</h2></div>
          {roster.seats.map((s,i)=><div className="mc-line" key={s.id}><b>0{i+1}</b><strong>{byDriver[s.id].name}</strong><small>{s.year}</small></div>)}
          <div className="mc-line"><IconFlag size={17}/>{calendar.length ? byTrack[calendar[0].id].name : "—"}<small>GP 01</small></div>
          <p>{t("Una temporada independiente, sin sustituciones históricas ni despidos. Tras la última carrera podrás consultar los resultados finales.",
            "One standalone season, without historical substitutions or dismissals. Final standings remain available after the last race.")}</p>
        </section>
      </div>}
      {step===1 && <Schedule {...{world,calendar,setCalendar}}/>}
      {step===2 && <Lineup {...{world,grid,setGrid,teamId}}/>}
      {step===3 && <Scoring {...{world,points,setPoints,grid,calendar}}/>}
      {error && <p role="alert">{t("No se pudieron cargar todos los datos. Vuelve a intentarlo.","Some data could not be loaded. Please retry.")}</p>}
      <footer>
        {step>0 && <button className="mn-btn" onClick={()=>go(step-1)}><IconArrowLeft size={16}/>{t("Atrás","Back")}</button>}
        {problem>=0 ? <button className="mn-btn" onClick={()=>go(problem)}>{issues[problem]}</button>
          : step===3 && summary && <small>{t("Al empezar se reemplazará el autoguardado.","Starting will replace your autosave.")}</small>}
        {step<3 ? <button className="mn-btn mn-btn--primary" disabled={!!issues[step]} onClick={()=>go(step+1)}>
          {t("Siguiente","Next")}<IconArrowRight size={16}/></button>
          : <ContractButton className="mn-btn mn-btn--primary" kind="entry" year={year} team={team}
              manager={managerName.trim() || "Team Principal"} title={t("Inscripción en el campeonato", "Championship entry")}
              party={t(`${team.name} participará en ${name.trim()} bajo la dirección de ${managerName.trim() || "Team Principal"}.`,
                `${team.name} enters ${name.trim()} under the management of ${managerName.trim() || "Team Principal"}.`)}
              terms={[
                [t("Temporada", "Season"), year],
                [t("Grandes Premios", "Grands Prix"), calendar.length],
                [t("Carreras", "Races"), RACE_LENGTH[raceLength]()],
                ...(canRefuel ? [[t("Repostaje", "Refuelling"), REFUELLING_NAME[refuelling]()]] : []),
                [t("Pilotos", "Drivers"), roster.seats.map(s=>byDriver[s.id].name).join(" · ")],
              ]}
              onSign={start} action={t("Firmar y empezar", "Sign and start")} disabled={problem>=0 || busy}>
            {busy ? t("Preparando…","Preparing…") : t("Empezar campeonato","Start championship")}</ContractButton>}
      </footer>
    </fieldset>}
  </div>;
}
