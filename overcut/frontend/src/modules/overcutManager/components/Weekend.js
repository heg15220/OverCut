/**
 * A race weekend, from the pit wall (DESIGN.md §6.5, RF-WKD-01..07): the era's
 * session plan across the top, Friday's briefing and setup work, Saturday's
 * risk, Sunday's strategy and then the race itself, live or simulated, and the
 * post-race screens (classification, lap chart, pit stops, standings moves).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  GATED_STAGES, PRACTICE_PROGRAMS, PRACTICE_RUNS, QUALI_STYLES, closeSessionReview, commitPracticeSession, commitQualifyingSession, commitShootout, completeRace, completeSprint, createSprintRace,
  createWeekendRace, currentRace, defaultPlan, entrantsFor, eraOf, gateSessionOf, isSprintWeekend, openWeekendSession, parcFermeOf, planDelta, plannedStopsForCareer, runPractice, runQualifyingSession, runSetupLap, runShootout,
  sessionOptions, sessionsBeforeRace, setPlan, setSetup, setupStateOf, simulateGateSession, simulateToRace, sprintHasShootout, sprintRaceArgs, sundayGrid, weekendForecast, weekendRaceArgs, weekendSessionFormat, weekendStepOf,
} from "../engine/career";
import { sessionScheduleOf } from "../engine/sessionSim/session";
import { sprintLaps } from "../engine/sessionSim";
import SessionGate, { clockText } from "./SessionGate";
import SessionResults, { Move, SessionTable, practiceSummaryOf, sessionResultTable } from "./SessionResults";
import Transition from "./Transition";
import { FEELINGS, SLIDERS } from "../engine/setup";
import CircuitCard from "./CircuitCard";
import SessionLive from "./SessionLive";
import { circuitFor } from "../engine/venue";
import { raceRainChance } from "../engine/weather";
import LapChart from "./LapChart";
import { rulesFor, runToFinish, stintLengths } from "../engine/race";
import { constructorStandings, driverStandings } from "../engine/standings";
import { driversOf } from "../engine/world";
import { useManager } from "./context";
import { Badge, DataTable, Flag, Meter, Panel, Segmented, StatTile, Tabs, TeamBadge, TeamStripe, Tyre, readableOn } from "./atoms";
import { IconCheck, IconClose, IconFastForward, IconFlag, IconLock, IconPlay, IconRadio, IconFlagWave, IconTrophy, IconPit, IconLap, IconTimer } from "./icons";
import { COMPOUND, PROGRAM, PROGRAM_HINT, QUALI_STYLE, lapTime, ordinal, raceName, shortDate, t } from "./texts";
import LiveRace from "./LiveRace";
import { RacePoster } from "./Honours";
import TiaDecisions from "./TiaDecisions";
import { canRender3D, textureSupport } from "../three/support";
import { gridModels, worthIt } from "../three/assets/prefetch";
import { circuitAssetFor } from "../three/assets/manifest";
import "./styles/weekend.css";

// The 3D podium brings three.js with it; fetched only when a result is shown in a browser that can draw it.
const Podium = React.lazy(() => import("../three/Podium"));

const STAGES = ["practice", "qualifying", "strategy", "race", "result"];
const SPRINT_STAGES = ["practice", "qualifying", "sprint", "strategy", "race", "result"];

/** This Grand Prix's qualifying format, in words (SRS 6.2; the calendar's, else the era's). */
const qualifyingFormat = (career) => {
  const format = weekendSessionFormat(career, "qualifying");
  if (format.format === "KNOCKOUT") return format.segments.map((segment) => segment.name).join(" · ");
  if (format.format === "AGGREGATE") return t("Agregada", "Aggregate");
  if (format.format === "ONE_LAP") return t("Vuelta única", "Single lap");
  if (format.format === "ONE_SESSION") return t("Una hora, 12 vueltas", "One hour, 12 laps");
  return t("Dos sesiones", "Two sessions");
};

/** RF-WKD-01: the weekend as this era runs it. */
const sessionPlan = (rules, race, career) => ({
  practice: [t("Libres", "Practice"), t("Tandas y puesta a punto", "Runs and setup")],
  qualifying: [t("Clasificación", "Qualifying"), qualifyingFormat(career)],
  sprint: [t("Sprint", "Sprint"), sprintHasShootout(career) ? t("Shootout y sprint", "Shootout and sprint") : t("Decide la parrilla", "Sets the grid")],
  strategy: [t("Estrategia", "Strategy"), rules.refuelling ? t("Con repostaje", "Refuelling") : rules.tyres.mandatoryDryCompounds >= 2 ? t("Dos compuestos", "Two compounds") : t("Paradas", "Pit stops")],
  race: [t("Carrera", "Race"), t(`${race.laps} vueltas`, `${race.laps} laps`)],
  result: [t("Resultado", "Result"), t("Puntos y Mundial", "Points and standings")],
});

/** A session for the weekend's circuit, built once (the career object is the same between renders). */
const useSessionSetup = (career, kind) => {
  const ref = useRef(null);
  if (!ref.current) {
    const race = currentRace(career);
    const options = sessionOptions(career, kind);
    ref.current = {
      options,
      entrants: sessionEntrants(career),
      circuit: circuitFor(race, career.year),
      baseLap: race.baseLap,
      // RF-SIM-11: the circuit's own climate that month (ERA5), not a fixed profile value.
      rainChance: Math.round(raceRainChance(race) * 100),
    };
  }
  return ref.current;
};

export default function Weekend() {
  const { career, act, setWeekendOpen, finishWeekend } = useManager();
  const weekend = career.weekend;
  const race = currentRace(career);
  const [live, setLive] = useState(null);
  const [liveSession, setLiveSession] = useState(null);
  // session-options-transition: a wipe each time the loop moves (gate -> session -> results), whoever moved it.
  const [transition, setTransition] = useState(null);
  const step = weekendStepOf(career);
  const loopKey = weekend ? `${weekend.round}:${weekend.stage}:${step}:${weekend.review || ""}` : "";
  const lastLoop = useRef(loopKey);
  useEffect(() => {
    if (lastLoop.current && loopKey && lastLoop.current !== loopKey) setTransition(transitionLabel(career));
    lastLoop.current = loopKey;
    // The label is read from the career at the moment the loop moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loopKey]);
  if (!weekend || !race) return null;
  const stage = live ? live.stage : weekend.stage;
  const rules = rulesFor(eraOf(career));
  const plan = sessionPlan(rules, race, career);
  const team = career.world.teams[career.teamId];
  const isLive = Boolean(live) || Boolean(liveSession);
  const stages = isSprintWeekend(career) ? SPRINT_STAGES : STAGES;
  // RF-WKD-07: a finished session's results come before the next gate (the race keeps its own screen).
  const reviewing = !isLive && step === "results" && Boolean(weekend.review) && weekend.review !== "race" && weekend.stage !== "result";
  const gated = !isLive && !reviewing && step === "gate" && GATED_STAGES.includes(weekend.stage);
  const playing = !reviewing && !gated;
  const choose = (choice) => {
    if (choice === "manage") act((c) => openWeekendSession(c));
    else if (choice === "simulate") act((c) => simulateGateSession(c));
    else if (choice === "toRace") act((c) => simulateToRace(c));
  };

  // RF-WKD-02: live, the step race runs in the race worker from the weekend's arguments
  // (SRS 4); instant, the quick mode runs to the flag here and now (RNF-01).
  const startRace = (watch) => {
    if (watch) {
      const args = act((c) => weekendRaceArgs(c));
      if (args) setLive({ args, stage: "race" });
      return;
    }
    const state = act((c) => createWeekendRace(c));
    if (!state) return;
    runToFinish(state);
    act((c) => completeRace(c, state));
  };

  // RF-WKD-01/02: the sprint (2021-), live in the race worker or simulated.
  const startSprint = (watch) => {
    if (watch) {
      const args = act((c) => sprintRaceArgs(c));
      if (args) setLive({ args, stage: "sprint", sprint: true });
      return;
    }
    const state = act((c) => createSprintRace(c));
    if (!state) return;
    runToFinish(state);
    act((c) => completeSprint(c, state));
  };

  const onFinished = (state) => {
    if (live?.sprint) act((c) => completeSprint(c, state));
    else act((c) => completeRace(c, state));
    setLive(null);
  };

  return (
    <div className="wk" data-desk={isLive ? undefined : stage} role="dialog" aria-modal="true" aria-label={raceName(race.name)} style={{ "--team-line": readableOn(team?.color, "#0e1520") }}>
      <header className="wk-head">
        <div className="wk-head__id">
          <Flag code={race.country} width={28} />
          <div className="wk-head__text">
            <strong>{raceName(race.name)}</strong>
            <small>
              {t("Ronda", "Round")} {race.round}/{career.world.races.length} · {shortDate(race.date)} · {race.laps} {t("vueltas", "laps")}
            </small>
          </div>
        </div>
        <ol className="wk-steps" aria-label={t("Programa del fin de semana", "Weekend programme")}>
          {stages.map((entry, index) => {
            const state = entry === stage ? "is-active" : stages.indexOf(stage) > index ? "is-done" : "";
            return (
              <li key={entry} className={state} aria-current={entry === stage ? "step" : undefined}>
                <span className="wk-steps__n" aria-hidden="true">
                  {state === "is-done" ? <IconCheck size={14} /> : index + 1}
                </span>
                <span className="wk-steps__label">
                  <b>{plan[entry][0]}</b>
                  <small>{plan[entry][1]}</small>
                </span>
              </li>
            );
          })}
        </ol>
        {isLive ? (
          <span className="wk-head__live">
            <IconRadio size={16} />
            {t("En directo", "Live")}
          </span>
        ) : (
          weekend.stage !== "result" && (
            <button type="button" className="mn-icon-btn" onClick={() => setWeekendOpen(false)} aria-label={t("Volver a la central", "Back to headquarters")} title={t("Volver a la central", "Back to headquarters")}>
              <IconClose size={18} />
            </button>
          )
        )}
      </header>
      <div className={`wk-body${isLive ? " is-live" : ""}`} key={`${stage}-${isLive}-${reviewing ? "results" : gated ? "gate" : "live"}`}>
        {reviewing && <WeekendResults kind={weekend.review} onContinue={() => act((c) => closeSessionReview(c))} />}
        {gated && <WeekendGate onChoose={choose} />}
        {liveSession && <WeekendSessionLive kind={liveSession} onDone={() => setLiveSession(null)} />}
        {playing && !liveSession && stage === "practice" && <Practice rules={rules} />}
        {playing && !liveSession && stage === "qualifying" && <Qualifying rules={rules} onLive={() => setLiveSession("qualifying")} />}
        {playing && !liveSession && stage === "sprint" && !live && <Sprint onShootout={() => setLiveSession("shootout")} onStart={startSprint} />}
        {playing && !liveSession && stage === "strategy" && <Strategy rules={rules} onStart={startRace} />}
        {live && <LiveRace args={live.args} onFinished={onFinished} title={live.sprint ? t("Sprint", "Sprint") : undefined} />}
        {playing && !liveSession && stage === "result" && <Result onContinue={finishWeekend} />}
      </div>
      {transition && <Transition label={transition[0]} sublabel={transition[1]} onDone={() => setTransition(null)} />}
    </div>
  );
}

/** A session of the weekend, by name (gate, transition and results share it). */
const SESSION_NAME = {
  practice: () => t("Libres", "Practice"),
  qualifying: () => t("Clasificación", "Qualifying"),
  shootout: () => t("Shootout", "Shootout"),
  sprint: () => t("Sprint", "Sprint"),
  race: () => t("Carrera", "Race"),
};

/** What the wipe says when the loop moves: the session about to open, or the results about to show. */
const transitionLabel = (career) => {
  const weekend = career.weekend;
  const race = currentRace(career);
  const where = race ? raceName(race.name) : "";
  if (!weekend) return [where, ""];
  const step = weekendStepOf(career);
  if (step === "results" && weekend.review) return [SESSION_NAME[weekend.review]?.() || "", t("Resultados", "Results")];
  if (weekend.stage === "strategy") return [t("Estrategia", "Strategy"), where];
  const kind = gateSessionOf(career);
  return [kind ? SESSION_NAME[kind]() : where, where];
};

/** The session's local start (RF-WKD-01: the pack's calendar, else the era's clock), "Sat 15:00"-style. */
const scheduleText = (career, kind) => {
  try {
    const schedule = sessionScheduleOf({ kind, race: currentRace(career), era: eraOf(career) });
    const clock = clockText(schedule?.startSec);
    if (!clock) return null;
    const day = schedule.day === 0 ? t("domingo", "Sunday") : schedule.day === -1 ? t("sábado", "Saturday") : schedule.day === -2 ? t("viernes", "Friday") : null;
    return day ? `${day} ${clock}` : clock;
  } catch (error) {
    return null;
  }
};

/** What the gate says about the session: when, how long or how it works. */
const gateDetails = (career, kind) => {
  const details = [];
  const start = scheduleText(career, kind);
  if (start) details.push([t("Hora local", "Local time"), start]);
  if (kind === "qualifying") details.push([t("Formato", "Format"), qualifyingFormat(career)]);
  if (kind === "practice" || kind === "shootout") {
    const format = weekendSessionFormat(career, kind);
    const minutes = format.segments.map((segment) => Math.round(segment.duration / 60));
    details.push([t("Duración", "Length"), `${format.segments.length > 1 ? format.segments.map((segment, index) => `${segment.name} ${minutes[index]}`).join(" · ") : minutes[0]} min`]);
  }
  if (kind === "sprint") details.push([t("Vueltas", "Laps"), sprintLaps(currentRace(career))]);
  return details;
};

/** session-options-transition: the gate of the session the weekend has reached. */
function WeekendGate({ onChoose }) {
  const { career } = useManager();
  const kind = gateSessionOf(career);
  if (!kind) return null;
  return <SessionGate key={kind} title={SESSION_NAME[kind]()} subtitle={raceName(currentRace(career).name)} details={gateDetails(career, kind)} toRace={sessionsBeforeRace(career) > 1} onChoose={onChoose} />;
}

/** session-results-unified: the results of the session just finished, then on to the next gate. */
function WeekendResults({ kind, onContinue }) {
  const { career } = useManager();
  const segments = kind === "qualifying" || kind === "shootout" ? weekendSessionFormat(career, kind).segments.map((segment) => segment.name) : [];
  const table = sessionResultTable({ kind, weekend: career.weekend, entrants: entrantsFor(career), teamId: career.teamId, segmentNames: segments });
  // practice-goals-summary (WKD-2, RF-WKD-03): what practice left the player's drivers.
  const summary = kind === "practice" ? practiceSummaryOf({ weekend: career.weekend, drivers: driversOf(career.world, career.teamId) }) : undefined;
  return <SessionResults table={table} teams={career.world.teams} meta={raceName(currentRace(career).name)} summary={summary} onContinue={onContinue}>
    {table.decisions?.length > 0 && <TiaDecisions summary={table} />}
  </SessionResults>;
}

const SLIDER_TEXT = {
  frontWing: () => [t("Alerón delantero", "Front wing"), t("Más: morro más incisivo en curva", "More: a sharper front in corners")],
  rearWing: () => [t("Alerón trasero", "Rear wing"), t("Más: trasera estable y tracción, menos punta", "More: a planted rear and traction, less top speed")],
  antiRoll: () => [t("Barras estabilizadoras", "Anti-roll distribution"), t("Más rígido delante: menos tracción, más giro", "Stiffer front: less traction, more rotation")],
  camber: () => [t("Caída", "Camber"), t("Más: agarre en apoyo, peor frenada en recta", "More: grip in long corners, less in braking")],
  toe: () => [t("Convergencia", "Toe-out"), t("Más: respuesta en la entrada, estabilidad en frenada", "More: turn-in response, braking stability")],
};

const FEELING_TEXT = {
  oversteer: () => t("Sobreviraje", "Oversteer"),
  braking: () => t("Frenada", "Braking"),
  cornering: () => t("Paso por curva", "Cornering"),
  traction: () => t("Tracción", "Traction"),
  straights: () => t("Rectas", "Straights"),
};

/** A driver's name with the team stripe, as every list on these screens shows it. */
const DriverName = ({ name, color }) => (
  <span className="wk-driver">
    <TeamStripe color={color} />
    <span>{name}</span>
  </span>
);

/**
 * One driver's setup work: the five settings, and the driver's last report on the five
 * feelings - where each is now (the tick) and where the engineers now think the driver
 * wants it (the band). Each run in the session narrows the band (RF-WKD-03); the sliders
 * only move while the car is in the garage.
 */
function SetupBench({ driver, color, phase }) {
  const { career, act } = useManager();
  const { setup, runs } = setupStateOf(career, driver.id);
  const maxRuns = PRACTICE_RUNS + 1;
  const report = runs.report;
  const inGarage = !phase || phase === "garage";
  const sessionRuns = career.weekend.practiceRuns?.[driver.id];
  return (
    <section className="wk-bench" aria-label={driver.name}>
      <header className="wk-bench__head">
        <strong>
          <TeamStripe color={color} height={18} />
          {driver.name}
        </strong>
        <span className="wk-bench__meta">
          {inGarage ? (
            <Badge tone="neutral">{t("En el garaje", "In the garage")}</Badge>
          ) : (
            <Badge tone="warn" dot>
              {t("En pista: ajustes bloqueados", "On track: setup locked")}
            </Badge>
          )}
          <span>
            {t("Informes", "Reports")} {Math.min(runs.count, maxRuns)}/{maxRuns}
            {runs.history?.length ? ` · ${t("satisfacción", "satisfaction")} ${runs.history.join(" → ")}%` : ""}
          </span>
        </span>
      </header>
      <div className="wk-bench__grid">
        <div className="wk-bench__col">
          <h4>{t("Ajustes", "Settings")}</h4>
          {SLIDERS.map((slider) => {
            const [label, hint] = SLIDER_TEXT[slider]();
            return (
              <label key={slider} className={`wk-slider${inGarage ? "" : " is-locked"}`} title={hint}>
                <span>
                  {label} <b>{setup[slider]}</b>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={setup[slider]}
                  disabled={!inGarage}
                  aria-label={`${label} ${driver.name}`}
                  onChange={(event) => act((c) => setSetup(c, driver.id, { ...setup, [slider]: Number(event.target.value) }))}
                />
              </label>
            );
          })}
        </div>
        <div className="wk-bench__col">
          <h4>{t("Lo que cuenta el piloto", "What the driver reports")}</h4>
          {FEELINGS.map((feeling) => {
            const entry = report?.[feeling];
            const good = entry && entry.now >= entry.lo && entry.now <= entry.hi;
            return (
              <div key={feeling} className={`wk-feel${entry ? (good ? " is-good" : " is-off") : ""}`}>
                <span>{FEELING_TEXT[feeling]()}</span>
                <div className="wk-feel__track">
                  {entry && <em style={{ left: `${entry.lo * 100}%`, width: `${Math.max(2, (entry.hi - entry.lo) * 100)}%` }} />}
                  {entry && <i style={{ left: `${entry.now * 100}%` }} />}
                </div>
              </div>
            );
          })}
          {!report && <p className="wk-note">{t("Saca al piloto a pista: al volver al box cuenta cómo va el coche.", "Send the driver out: back in the garage he reports how the car feels.")}</p>}
          {runs.count >= maxRuns && <p className="wk-note">{t("Los ingenieros ya no sacan más de las tandas: el resto es ritmo y neumáticos.", "The engineers learn nothing more from runs: the rest is pace and tyres.")}</p>}
          {sessionRuns?.length ? <p className="wk-note">{t(`${sessionRuns.length} tandas en libres`, `${sessionRuns.length} practice runs`)}</p> : null}
        </div>
      </div>
    </section>
  );
}

/** The weekend's entrants as the session view wants them. */
const sessionEntrants = (career) =>
  entrantsFor(career).map((entrant) => ({
    id: entrant.id,
    name: entrant.driverName,
    nat: entrant.nat,
    teamId: entrant.teamId,
    teamName: entrant.teamName,
    color: entrant.color,
    color2: entrant.color2,
    isUser: entrant.isUser,
    carRating: entrant.carRating,
    driverRating: entrant.driverRating,
  }));

/** The programme a driver ran most laps of (what Friday counts for Sunday). */
const mostRun = (runs = []) => {
  const laps = {};
  runs.forEach((run) => {
    laps[run.programme] = (laps[run.programme] || 0) + Math.max(1, run.laps);
  });
  const best = Object.entries(laps).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : "setup";
};

/** Qualifying or the sprint shootout, played full screen (RF-WKD-02): Q1 to Q3, the hour or the single laps, then the grid. */
function WeekendSessionLive({ kind, onDone }) {
  const { career, act } = useManager();
  const setup = useSessionSetup(career, kind);
  const done = (result) => {
    act((c) => (kind === "shootout" ? commitShootout(c, result) : commitQualifyingSession(c, result)));
    onDone();
  };
  return (
    <SessionLive
      kind={kind}
      options={setup.options}
      entrants={setup.entrants}
      circuit={setup.circuit}
      year={career.year}
      baseLap={setup.baseLap}
      trackTemp={34}
      rainChance={setup.rainChance}
      onDone={done}
      doneLabel={kind === "shootout" ? t("Ver la parrilla del sprint", "See the sprint grid") : undefined}
    />
  );
}

/**
 * Friday: the session itself - your drivers go out on the plan you give them (RF-WKD-03) -
 * with the setup bench underneath (each run back in the garage brings a report), the
 * circuit and the forecast.
 */
function Practice({ rules }) {
  const { career, act } = useManager();
  const race = currentRace(career);
  const drivers = driversOf(career.world, career.teamId);
  const color = career.world.teams[career.teamId]?.color;
  const setup = useSessionSetup(career, "practice");
  const [phases, setPhases] = useState({});
  const forecast = weekendForecast(career);
  const overtaking = race.profile.overtaking >= 0.7 ? t("Fácil", "Easy") : race.profile.overtaking >= 0.4 ? t("Posible", "Possible") : t("Casi imposible", "Nearly impossible");
  const onRun = (event) => {
    if (event.laps > 0) act((c) => runSetupLap(c, event.carId, event.programme));
  };
  const onDone = (result) => {
    const programmes = Object.fromEntries(drivers.map((driver) => [driver.id, mostRun(result.runs[driver.id])]));
    act((c) => commitPracticeSession(c, result, programmes));
  };
  return (
    <>
      <div className="wk-live-slot">
        <SessionLive
          kind="practice"
          compact
          options={setup.options}
          entrants={setup.entrants}
          circuit={setup.circuit}
          year={career.year}
          baseLap={setup.baseLap}
          trackTemp={30}
          rainChance={setup.rainChance}
          onRun={onRun}
          onPhase={(id, phase) => setPhases((current) => ({ ...current, [id]: phase }))}
          onDone={onDone}
        />
      </div>
      <div className="wk-page">
        <div className="wk-c7">
          <Panel title={t("Puesta a punto", "Setup")} meta={t("Solo con el coche en el garaje", "Only with the car in the garage")}>
            {drivers.map((driver) => (
              <SetupBench key={driver.id} driver={driver} color={color} phase={phases[driver.id]} />
            ))}
            <div className="wk-actions">
              <p className="mn-hint">{t("Sin salir a pista, los ingenieros montan su propia puesta a punto.", "Skip the running and the engineers fit their own setup.")}</p>
              <button type="button" className="mn-btn" onClick={() => act((c) => runPractice(c, Object.fromEntries(drivers.map((driver) => [driver.id, "setup"]))))}>
                <IconFastForward size={16} />
                {t("Saltar los libres", "Skip practice")}
              </button>
            </div>
          </Panel>
        </div>
        <div className="wk-c5 wk-stack">
          <Panel title={t("Previsión y carácter", "Forecast and character")}>
            <div className="wk-tiles">
              <StatTile label={t("Lluvia el domingo", "Rain on Sunday")} value={forecast ?? "—"} unit="%" hint={t("previsión del equipo", "team forecast")} />
              <StatTile label={t("Vuelta de referencia", "Reference lap")} value={lapTime(race.baseLap)} hint={t("en seco, coche medio", "dry, average car")} />
              <StatTile label={t("Adelantar", "Overtaking")} value={overtaking} hint={race.profile.overtaking < 0.4 ? t("la clasificación decide", "qualifying decides") : t("la estrategia remonta", "strategy makes up places")} />
              <StatTile label={t("Premia", "Rewards")} value={race.profile.power > race.profile.aero ? t("Motor", "Power") : t("Aerodinámica", "Downforce")} hint={t("perfil del circuito", "circuit profile")} />
            </div>
          </Panel>
          <Panel title={t("Programas", "Programmes")}>
            {PRACTICE_PROGRAMS.map((program) => (
              <p key={program} className="wk-note">
                <b>{PROGRAM[program]()}</b> · {PROGRAM_HINT[program]()}
              </p>
            ))}
            <p className="wk-note">{rules.drs.enabled ? t("Zonas de DRS abiertas en libres.", "DRS zones open in practice.") : t("Sin DRS en esta época.", "No DRS in this era.")}</p>
          </Panel>
        </div>
      </div>
    </>
  );
}

const feelTone = (value) => (value >= 70 ? "is-good" : value >= 40 ? "" : "is-warn");

/** Saturday: what practice says, then qualifying - played live on the pit wall, or simulated with a risk per driver. */
function Qualifying({ rules, onLive }) {
  const { career, act } = useManager();
  const drivers = driversOf(career.world, career.teamId);
  const color = career.world.teams[career.teamId]?.color;
  const feedback = career.weekend.feedback || {};
  const [risk, setRisk] = useState(() => Object.fromEntries(drivers.map((driver) => [driver.id, "normal"])));
  const BALANCE = { good: t("Coche equilibrado", "Well balanced"), understeer: t("Subviraje en curva lenta", "Understeer in slow corners"), oversteer: t("Sobreviraje a la salida", "Oversteer on exit") };
  const format = weekendSessionFormat(career, "qualifying");
  const segments = format.segments;
  const describe = segments[0].singleLap
    ? t("Cada piloto sale solo, en su turno, a dar una vuelta lanzada.", "Each driver goes out alone, in turn, for one flying lap.")
    : format.combine === "knockout"
      ? t(`${segments.map((segment) => `${segment.name} ${Math.round(segment.duration / 60)} min`).join(" · ")}. Los más lentos quedan fuera al final de cada tanda.`, `${segments.map((segment) => `${segment.name} ${Math.round(segment.duration / 60)} min`).join(" · ")}. The slowest drop out at the end of each part.`)
      : t(`${segments.length > 1 ? "Dos sesiones de" : "Una sesión de"} ${Math.round(segments[0].duration / 60)} min${segments[0].lapLimit ? `, ${segments[0].lapLimit} vueltas por piloto` : ""}.`, `${segments.length > 1 ? "Two sessions of" : "One session of"} ${Math.round(segments[0].duration / 60)} min${segments[0].lapLimit ? `, ${segments[0].lapLimit} laps per driver` : ""}.`);
  const fuelNote = rules.qualifying.raceFuel
    ? t("Época de combustible de carrera: lo que cargues en la última tanda es con lo que sales el domingo (parque cerrado).", "Race-fuel era: what you carry in the last part is what you start the race with (parc fermé).")
    : null;
  return (
    <div className="wk-page">
      <div className="wk-c7">
        <Panel title={t("Lo que dicen los libres", "What practice says")}>
          {drivers.map((driver) => {
            const entry = feedback[driver.id];
            return (
              <section key={driver.id} className="wk-report" aria-label={driver.name}>
                <header className="wk-report__head">
                  <strong>
                    <TeamStripe color={color} height={18} />
                    {driver.name}
                  </strong>
                  {entry && <Badge tone={entry.balance === "good" ? "pos" : "warn"} dot>{BALANCE[entry.balance]}</Badge>}
                  {entry && (
                    <span className="wk-report__score">
                      <span className="mn-muted">{PROGRAM[entry.program]()}</span>
                      <b>{entry.score}%</b>
                      <Meter value={entry.score} width={72} label={t("Puesta a punto", "Setup")} />
                    </span>
                  )}
                </header>
                {entry?.feelings ? (
                  <div className="wk-report__feel">
                    {FEELINGS.map((feeling) => (
                      <div key={feeling}>
                        {FEELING_TEXT[feeling]()}
                        <b className={feelTone(entry.feelings[feeling])}>{entry.feelings[feeling]}%</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  !entry && <p className="wk-note">{t("Sin datos de libres.", "No practice data.")}</p>
                )}
              </section>
            );
          })}
        </Panel>
      </div>
      <div className="wk-c5 wk-stack">
        <Panel title={t("Clasificación", "Qualifying")} meta={qualifyingFormat(career)}>
          <p className="wk-note">{describe}</p>
          {fuelNote && <p className="wk-note">{fuelNote}</p>}
          {rules.parcFerme && <p className="wk-note">{t("Parque cerrado: la puesta a punto queda fijada hasta la carrera.", "Parc fermé: the setup is fixed until the race.")}</p>}
          <div className="wk-actions">
            <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={onLive}>
              <IconFlag size={16} />
              {t("Clasificación en directo", "Qualifying live")}
            </button>
          </div>
          <details className="wk-quick">
            <summary>{t("O simularla de una vez", "Or simulate it in one go")}</summary>
            {drivers.map((driver) => (
              <div key={driver.id} className="wk-choice">
                <strong>
                  <TeamStripe color={color} height={18} />
                  {driver.name}
                </strong>
                <Segmented label={driver.name} value={risk[driver.id]} onChange={(value) => setRisk((current) => ({ ...current, [driver.id]: value }))} options={QUALI_STYLES.map((value) => ({ value, label: QUALI_STYLE[value]() }))} />
              </div>
            ))}
            <div className="wk-actions">
              <p className="mn-hint">{t("Al límite se gana una décima y se arriesga una vuelta perdida.", "On the limit you gain a tenth and risk a ruined lap.")}</p>
              <button type="button" className="mn-btn" onClick={() => act((c) => runQualifyingSession(c, risk))}>
                <IconFastForward size={16} />
                {t("Simular la clasificación", "Simulate qualifying")}
              </button>
            </div>
          </details>
        </Panel>
        <Panel title={t("El circuito", "The circuit")}>
          <CircuitCard race={currentRace(career)} year={career.year} era={eraOf(career)} crew={career.staff?.operations?.rating} preview3D drs={rules.drs.enabled} />
        </Panel>
      </div>
    </div>
  );
}

/**
 * A sprint weekend (2021-, RF-WKD-01): the shootout where the era has it (2023-), then the
 * sprint itself, live or simulated; its points count for the round and in 2021-2022 its
 * result is Sunday's grid.
 */
function Sprint({ onShootout, onStart }) {
  const { career, act } = useManager();
  const weekend = career.weekend;
  const race = currentRace(career);
  const needsShootout = sprintHasShootout(career) && !weekend.shootout;
  const shootout = weekendSessionFormat(career, "shootout");
  const grid = (sprintHasShootout(career) ? weekend.shootout?.order : weekend.qualifying?.order) || [];
  const drivers = career.world.drivers;
  const teamOf = weekend.qualifying?.teams || {};
  const scheme = eraOf(career).sprintPoints || [];
  return (
    <div className="wk-page">
      <div className="wk-c7">
        <Panel title={t("Sprint", "Sprint")} meta={t(`${race.name} · unos 100 km`, `${race.name} · about 100 km`)}>
          {needsShootout ? (
            <>
              <p className="wk-note">
                {t(
                  `El shootout decide la parrilla del sprint: ${shootout.segments.map((segment) => `${segment.name} ${Math.round(segment.duration / 60)} min con ${COMPOUND[segment.tyre]().toLowerCase()} nuevo`).join(" · ")}.`,
                  `The shootout sets the sprint grid: ${shootout.segments.map((segment) => `${segment.name} ${Math.round(segment.duration / 60)} min on new ${COMPOUND[segment.tyre]().toLowerCase()}`).join(" · ")}.`,
                )}
              </p>
              <div className="wk-actions">
                <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={onShootout}>
                  <IconFlag size={16} />
                  {t("Shootout en directo", "Shootout live")}
                </button>
                <button type="button" className="mn-btn" onClick={() => act((c) => runShootout(c))}>
                  <IconFastForward size={16} />
                  {t("Simular el shootout", "Simulate the shootout")}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="wk-note">
                {sprintHasShootout(career)
                  ? t("Sin parada obligatoria. Puntúan los ocho primeros; la parrilla del domingo es la de la clasificación.", "No compulsory stop. The top eight score; Sunday's grid is qualifying's.")
                  : t("Sin parada obligatoria. Su resultado es la parrilla del domingo.", "No compulsory stop. Its result is Sunday's grid.")}
                {scheme.length ? ` ${t("Puntos", "Points")}: ${scheme.join("-")}.` : ""}
              </p>
              <div className="wk-actions">
                <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={() => onStart(true)}>
                  <IconPlay size={16} />
                  {t("Dirigir el sprint", "Run the sprint")}
                </button>
                <button type="button" className="mn-btn" onClick={() => onStart(false)}>
                  <IconFastForward size={16} />
                  {t("Simular el sprint", "Simulate the sprint")}
                </button>
              </div>
            </>
          )}
        </Panel>
      </div>
      <div className="wk-c5">
        <Panel flush title={t("Parrilla del sprint", "Sprint grid")} meta={needsShootout ? t("tras el shootout", "after the shootout") : undefined}>
          {needsShootout ? (
            <p className="wk-note wk-pad">{t("La decide el shootout.", "The shootout decides it.")}</p>
          ) : (
            <DataTable
              dense
              caption={t("Parrilla del sprint", "Sprint grid")}
              rows={grid.map((id, index) => ({ id, index, team: career.world.teams[teamOf[id]] }))}
              highlight={(row) => teamOf[row.id] === career.teamId}
              columns={[
                { key: "pos", label: t("Pos", "Pos"), width: 44, mono: true, render: (row) => row.index + 1 },
                { key: "driver", label: t("Piloto", "Driver"), render: (row) => <DriverName name={drivers[row.id]?.name} color={row.team?.color} /> },
                { key: "team", label: t("Equipo", "Team"), className: "wk-hide-sm", render: (row) => <span className="mn-muted">{row.team?.name}</span> },
              ]}
            />
          )}
        </Panel>
      </div>
    </div>
  );
}

/** The starting grid as a timing table. */
function Grid() {
  const { career } = useManager();
  const quali = career.weekend.qualifying;
  const sprint = career.weekend.sprint;
  // 2021-2022: the sprint's result is the grid.
  const order = sundayGrid(career);
  const pole = quali.times[quali.order[0]];
  const rows = order.map((id, index) => ({ id, index, driver: career.world.drivers[id], team: career.world.teams[quali.teams[id]], own: quali.teams[id] === career.teamId }));
  return (
    <DataTable
      dense
      caption={t("Parrilla de salida", "Starting grid")}
      rows={rows}
      highlight={(row) => row.own}
      columns={[
        { key: "pos", label: t("Pos", "Pos"), width: 44, mono: true, render: (row) => row.index + 1 },
        { key: "driver", label: t("Piloto", "Driver"), render: (row) => <DriverName name={row.driver?.name} color={row.team?.color} /> },
        { key: "team", label: t("Equipo", "Team"), className: "wk-hide-sm", render: (row) => <span className="mn-muted">{row.team?.name}</span> },
        sprint?.setsGrid
          ? { key: "sprint", label: t("Sprint", "Sprint"), align: "right", mono: true, render: (row) => { const entry = sprint.rows.find((item) => item.driverId === row.id); return entry?.status === "finished" ? `P${entry.position}${entry.points ? ` · ${entry.points} pts` : ""}` : entry?.status === "disqualified" ? "DSQ" : t("Ab.", "DNF"); } }
          : { key: "time", label: t("Tiempo", "Time"), align: "right", mono: true, render: (row) => (row.id === quali.order[0] ? lapTime(pole) : Number.isFinite(quali.times[row.id]) ? `+${(quali.times[row.id] - pole).toFixed(3)}` : "—") },
      ]}
    />
  );
}

function PlanEditor({ driver, color }) {
  const { career, act } = useManager();
  const race = currentRace(career);
  const plan = career.weekend.plans[driver.id] || defaultPlan(career);
  // The era's rules (pack or era-defaults, engine/rules.js): compounds, refuelling, stops (SRS 6.2).
  const rules = rulesFor(eraOf(career));
  const compounds = rules.tyres.compounds;
  const minStops = rules.strategy.minStops;
  const maxStops = Math.max(1, rules.strategy.maxStops);
  const delta = useMemo(() => planDelta(career, plan), [career, plan]);
  const update = (next) => act((c) => setPlan(c, driver.id, next));
  // SRS 6.2: what Saturday fixed - the race fuel (first stop) and the top ten's start tyre.
  const locked = parcFermeOf(career, driver.id);
  const fuelLocked = Number.isFinite(locked.fuel) && rules.refuelling;

  // RF-SIM-13 (08/12/2026): a new count or a new compound lays the stops where the strategist would (the same costs and
  // tyre-life cap as the race's plans: never out of tyres before the planned lap); the player can still move each lap.
  const setStops = (count) => {
    const sequence = Array.from({ length: count + 1 }, (_, index) => plan.compounds[index] || plan.compounds[plan.compounds.length - 1] || compounds[0]);
    update({ stops: plannedStopsForCareer(career, sequence, count), compounds: sequence });
  };
  const setCompound = (index, compound) => {
    const sequence = plan.compounds.map((value, position) => (position === index ? compound : value));
    update({ stops: plannedStopsForCareer(career, sequence, plan.stops.length), compounds: sequence });
  };
  const setStopLap = (index, lap) => {
    const stops = [...plan.stops];
    stops[index] = lap;
    update({ ...plan, stops: stops.sort((a, b) => a - b) });
  };
  const stints = stintLengths(plan, race.laps);
  const TYRE_VAR = { soft: "var(--mn-tyre-soft)", medium: "var(--mn-tyre-medium)", hard: "var(--mn-tyre-hard)", inter: "var(--mn-tyre-inter)", wet: "var(--mn-tyre-wet)" };

  return (
    <section className="wk-plan" aria-label={driver.name}>
      <header className="wk-plan__head">
        <strong>
          <TeamStripe color={color} height={18} />
          {driver.name}
        </strong>
        <Badge tone={delta < 0.5 ? "pos" : delta < 8 ? "neutral" : "warn"} dot>
          {delta < 0.5 ? t("Plan óptimo", "Optimal plan") : t(`+${delta.toFixed(1)} s frente al óptimo`, `+${delta.toFixed(1)} s vs the best`)}
        </Badge>
      </header>
      <Segmented label={t("Paradas", "Stops")} value={plan.stops.length} onChange={setStops} options={Array.from({ length: maxStops - minStops + 1 }, (_, index) => ({ value: minStops + index, label: `${minStops + index} ${minStops + index === 1 ? t("parada", "stop") : t("paradas", "stops")}` }))} />
      <div className="wk-stints">
        {plan.compounds.map((compound, index) => (
          <div key={`${index}-${compound}`} className="wk-stint" style={{ flex: stints[index] || 1, "--tyre": TYRE_VAR[compound] }}>
            <div className="wk-stint__tyres">
              {compounds.map((option) => (
                <button type="button" key={option} className={option === compound ? "is-active" : ""} onClick={() => setCompound(index, option)} disabled={index === 0 && Boolean(locked.tyre) && option !== locked.tyre} aria-label={COMPOUND[option]()} aria-pressed={option === compound} title={COMPOUND[option]()}>
                  <Tyre compound={option} size={20} />
                </button>
              ))}
            </div>
            <small>
              {stints[index]} {t("v", "laps")}
            </small>
          </div>
        ))}
      </div>
      {plan.stops.length > 0 && (
        <div className="wk-stops">
          {plan.stops.map((lap, index) => (
            <label key={`stop-${index}`} className={`wk-slider${index === 0 && fuelLocked ? " is-locked" : ""}`}>
              <span>
                {t(`Parada ${index + 1}`, `Stop ${index + 1}`)} <b>{t(`V${lap}`, `L${lap}`)}</b>
                {index === 0 && fuelLocked && <small> · {t("combustible de clasificación", "qualifying fuel")}</small>}
              </span>
              <input type="range" min={2} max={race.laps - 2} value={lap} disabled={index === 0 && fuelLocked} aria-label={t(`Vuelta de la parada ${index + 1} de ${driver.name}`, `${driver.name} stop ${index + 1} lap`)} onChange={(event) => setStopLap(index, Number(event.target.value))} />
            </label>
          ))}
        </div>
      )}
      {(fuelLocked || locked.tyre) && (
        <p className="wk-note">
          <IconLock size={14} /> {t("Parque cerrado", "Parc fermé")}:{" "}
          {[fuelLocked && t(`sale con ${locked.fuel} v de combustible`, `starts with ${locked.fuel} laps of fuel`), locked.tyre && t(`sale con el ${COMPOUND[locked.tyre]().toLowerCase()} de la clasificación`, `starts on the ${COMPOUND[locked.tyre]().toLowerCase()} he qualified on`)].filter(Boolean).join(" · ")}
        </p>
      )}
    </section>
  );
}

/** Sunday morning: the grid, the plan for each car, and the call - run it live or simulate it. */
// RF-3D-01/02, RNF-02/04. Start decoding as soon as the grid is known.
function Strategy({ rules, onStart }) {
  const { career } = useManager();
  const race = currentRace(career);
  const drivers = driversOf(career.world, career.teamId);
  const color = career.world.teams[career.teamId]?.color;
  const quali = career.weekend.qualifying;
  const sprint = career.weekend.sprint;
  const year = career.year;
  const teams = quali.teams;
  useEffect(() => {
    if (!worthIt() || !canRender3D() || !textureSupport()) return undefined;
    let cancelled = false;
    const warm = () => {
      if (cancelled) return;
      const splineId = circuitFor(race, year)?.splineId;
      const files = gridModels({ year, splineId, teams: Object.values(teams) });
      // Fetch the same lazy chunk as CircuitScene while the player picks a strategy.
      import("../three/Race3D").catch(() => {});
      const track = splineId && circuitAssetFor({ splineId });
      if (track) import("../three/assets/assetCircuit")
        .then(({ circuitMetadata }) => !cancelled && circuitMetadata(track, true))
        .catch(() => {});
      if (!files.length) return;
      import("../three/assets/loader")
        .then(({ prepareGrid }) => !cancelled && prepareGrid(files, textureSupport(), () => cancelled))
        .catch(() => {});
    };
    const idle = window.requestIdleCallback ? window.requestIdleCallback(warm) : setTimeout(warm, 0);
    return () => {
      cancelled = true;
      if (window.requestIdleCallback) window.cancelIdleCallback?.(idle);
      else clearTimeout(idle);
    };
  }, [year, race, teams]);
  const grid = sundayGrid(career);
  const own = grid.map((id, index) => ({ id, index })).filter((entry) => quali.teams[entry.id] === career.teamId);
  const missed = sprint?.setsGrid ? [] : drivers.filter((driver) => quali.order.includes(driver.id) && !grid.includes(driver.id));
  const best = own[0];
  const forecast = weekendForecast(career);
  const eraHint = rules.refuelling && !rules.tyres.changesInRace
    ? t("Época de repostajes sin cambio de neumáticos: cada parada es solo combustible y un juego debe durar toda la carrera.", "Refuelling without tyre changes: every stop is fuel only and one set must last the race.")
    : rules.refuelling
      ? t("Época de repostajes: cada parada llena el depósito para el siguiente tramo; ir ligero es ir rápido.", "Refuelling era: every stop fills the tank for the next stint; light is fast.")
      : rules.tyres.mandatoryDryCompounds >= 2
        ? t("En seco es obligatorio usar dos compuestos distintos.", "In the dry two different compounds are mandatory.")
        : t("Elige cuándo cambiar neumáticos, si es que hace falta.", "Choose when to change tyres, if at all.");
  return (
    <div className="wk-page">
      <div className="wk-c12 wk-tiles wk-tiles--4">
        <StatTile label={t("Mejor salida", "Best grid slot")} value={best ? ordinal(best.index + 1) : "—"} hint={best ? career.world.drivers[best.id]?.name : ""} accent />
        <StatTile label={t("Lluvia el domingo", "Rain on Sunday")} value={forecast ?? "—"} unit="%" hint={quali.wetness > 0.2 ? t("clasificación en mojado", "wet qualifying") : t("previsión del equipo", "team forecast")} />
        <StatTile label={t("Carrera", "Race")} value={race.laps} unit={t("vueltas", "laps")} hint={lapTime(race.baseLap)} />
        <StatTile label={t("Paradas", "Stops")} value={`${rules.strategy.minStops}–${Math.max(1, rules.strategy.maxStops)}`} hint={rules.refuelling ? t("con repostaje", "with refuelling") : t("sin repostaje", "no refuelling")} />
      </div>
      <div className="wk-c5">
        <Panel flush title={t("Parrilla de salida", "Starting grid")} meta={own.map((entry) => `${career.world.drivers[entry.id]?.name?.split(" ").pop()} ${ordinal(entry.index + 1)}`).join(" · ")}>
          <Grid />
        </Panel>
      </div>
      <div className="wk-c7">
        <Panel title={t("Estrategia", "Strategy")}>
          {sprint && (
            <p className="wk-note">
              {t("Sprint", "Sprint")}: {sprint.rows.filter((row) => row.teamId === career.teamId).map((row) => `${row.name} ${row.status === "finished" ? `P${row.position}` : row.status === "disqualified" ? "DSQ" : t("Ab.", "DNF")}${row.points ? ` (${row.points} pts)` : ""}`).join(" · ")}
            </p>
          )}
          <p className="wk-note">{eraHint}</p>
          {missed.map((driver) => (
            <p className="wk-note" key={driver.id}>{driver.name} · {t("Fuera de la parrilla", "Did not qualify")} (P{quali.order.indexOf(driver.id) + 1})</p>
          ))}
          {drivers.filter((driver) => !missed.includes(driver)).map((driver) => (
            <PlanEditor key={driver.id} driver={driver} color={color} />
          ))}
          <div className="wk-actions">
            <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={() => onStart(true)}>
              <IconPlay size={16} />
              {t("Dirigir la carrera", "Run the race")}
            </button>
            <button type="button" className="mn-btn" onClick={() => onStart(false)}>
              <IconFastForward size={16} />
              {t("Simular la carrera", "Simulate the race")}
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** Standings with how many places each moved in this race (none on round one: nobody had points before). */
const withMoves = (rows, gained, idOf, firstRound) => {
  const before = rows.map((row) => ({ id: idOf(row), points: row.total - (gained(row) || 0) })).sort((a, b) => b.points - a.points);
  const previous = Object.fromEntries(before.map((row, index) => [row.id, index + 1]));
  return rows.map((row) => ({ ...row, gained: gained(row) || 0, move: firstRound ? 0 : previous[idOf(row)] - row.position }));
};

/** Top ten, plus the player's rows when they sit lower (DESIGN.md §5.6). */
const topWithOwn = (rows, own, size = 10) => [...rows.slice(0, size), ...rows.slice(size).filter(own)];

/** RF-WKD-07: the flag, the classification, the standings moves, the lap chart and the stops. */
function Result({ onContinue }) {
  const { career } = useManager();
  const [view, setView] = useState("teams");
  const summary = career.weekend.result;
  const teams = career.world.teams;
  const own = summary.rows.filter((row) => row.teamId === career.teamId);
  const points = summary.teamPoints?.[career.teamId] ?? own.reduce((sum, row) => sum + (row.points || 0), 0);
  const podium = summary.rows.filter(row => row.status === "finished" && row.position <= 3).slice(0, 3);
  const firstRound = (summary.round ?? 1) <= 1;
  const driverPoints = Object.fromEntries(summary.rows.map((row) => [row.driverId, row.points || 0]));
  const constructors = withMoves(constructorStandings(career), (row) => summary.teamPoints?.[row.teamId], (row) => row.teamId, firstRound);
  const drivers = withMoves(driverStandings(career), (row) => driverPoints[row.driverId], (row) => row.driverId, firstRound);
  const ownTeam = constructors.find((row) => row.teamId === career.teamId);
  const bestDriver = drivers.find((row) => row.teamId === career.teamId);
  const fastest = summary.rows.find((row) => row.driverId === summary.fastestLap);
  const chartCars = Object.fromEntries((summary.chart?.cars || []).map((car) => [car.id, car]));
  const stopRows = summary.rows
    .map((row) => {
      const car = Object.values(chartCars).find((entry) => entry.name === row.name);
      return { ...row, laps: car?.stops || [] };
    })
    .filter((row) => row.stops > 0 || row.laps.length > 0);

  return (
    <div className="wk-page oc-race-results">
      <header className="wk-c12 oc-race-hero">
        <RacePoster summary={summary} teams={teams} />
        <ol className="oc-podium" aria-label={t("Podio", "Podium")}>
          {podium.map(row => <li key={row.driverId}>
            <b>0{row.position}</b><TeamBadge team={teams[row.teamId]} size={32} />
            <div><strong>{row.name}</strong><small>{teams[row.teamId]?.name}</small></div>
            <span>{row.points ?? 0} pts</span>
          </li>)}
        </ol>
      </header>
      <div className="wk-c12"><TiaDecisions summary={summary} /></div>
      <div className="wk-c7">
        <Panel icon={IconFlagWave} title={t("Bandera a cuadros", "Chequered flag")} meta={teams[career.teamId].name} className="wk-podium">
          {podium.length === 3 && canRender3D() && (
            <div className="wk-podium__stage">
              <React.Suspense fallback={<div className="oc-podium-loading"><IconTrophy size={30} />{t("Podio", "Podium")}</div>}>
                <Podium
                  year={career.year}
                  height={240}
                  label={t("Podio", "Podium")}
                  cars={podium.map((row) => ({ color: teams[row.teamId]?.color, color2: teams[row.teamId]?.color2, name: teams[row.teamId]?.name, teamRef: teams[row.teamId]?.custom ? null : row.teamId }))}
                />
              </React.Suspense>
            </div>
          )}
          <ul className="wk-own" aria-label={t("Tus pilotos", "Your drivers")}>
            {own.map((row) => (
              <li key={row.driverId} className={row.points > 0 ? "is-points" : ""}>
                <b>{row.status === "finished" ? ordinal(row.position) : row.status === "disqualified" ? "DSQ" : t("Ab.", "DNF")}</b>
                <span>{row.name}</span>
                <small>
                  {t("Salía", "Started")} {ordinal(row.grid)} · {row.points} {t("pts", "pts")}
                </small>
              </li>
            ))}
          </ul>
          <div className="wk-actions">
            <p className="mn-hint">{t(`Tu equipo suma ${points} puntos este domingo.`, `Your team scores ${points} points this Sunday.`)}</p>
            <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" onClick={onContinue}>
              {t("Continuar", "Continue")}
            </button>
          </div>
        </Panel>
      </div>
      <div className="wk-c5 wk-stack">
        <div className="wk-tiles">
          <StatTile label={t("Puntos del equipo", "Team points")} value={points} hint={t("en esta carrera", "this race")} accent />
          <StatTile
            label={t("Constructores", "Constructors")}
            value={ownTeam ? ordinal(ownTeam.position) : "—"}
            delta={!firstRound && ownTeam?.move ? `${ownTeam.move > 0 ? "+" : "−"}${Math.abs(ownTeam.move)}` : undefined}
            trend={ownTeam?.move > 0 ? "up" : ownTeam?.move < 0 ? "down" : undefined}
            hint={ownTeam ? t(`${ownTeam.total} pts`, `${ownTeam.total} pts`) : ""}
          />
          <StatTile
            label={t("Mejor piloto", "Best driver")}
            value={bestDriver ? ordinal(bestDriver.position) : "—"}
            delta={!firstRound && bestDriver?.move ? `${bestDriver.move > 0 ? "+" : "−"}${Math.abs(bestDriver.move)}` : undefined}
            trend={bestDriver?.move > 0 ? "up" : bestDriver?.move < 0 ? "down" : undefined}
            hint={bestDriver?.name}
          />
          <StatTile label={t("Vuelta rápida", "Fastest lap")} value={fastest ? fastest.name.split(" ").pop() : "—"} hint={fastest ? teams[fastest.teamId]?.name : ""} />
        </div>
        <Panel
          flush
          icon={IconTrophy} title={t("Mundial", "Standings")}
          action={<Tabs label={t("Mundial", "Standings")} value={view} onChange={setView} options={[{ value: "teams", label: t("Constructores", "Constructors") }, { value: "drivers", label: t("Pilotos", "Drivers") }]} />}
        >
          {view === "teams" ? (
            <DataTable
              dense
              caption={t("Constructores", "Constructors")}
              rows={topWithOwn(constructors, (row) => row.teamId === career.teamId)}
              rowKey={(row) => row.teamId}
              highlight={(row) => row.teamId === career.teamId}
              columns={[
                { key: "pos", label: t("Pos", "Pos"), width: 44, mono: true, render: (row) => row.position },
                { key: "team", label: t("Equipo", "Team"), render: (row) => <DriverName name={teams[row.teamId]?.name} color={teams[row.teamId]?.color} /> },
                { key: "move", label: "±", align: "right", width: 48, render: (row) => <Move value={row.move} /> },
                { key: "gained", label: t("Hoy", "Today"), align: "right", mono: true, width: 56, render: (row) => (row.gained ? `+${row.gained}` : "") },
                { key: "total", label: t("Pts", "Pts"), align: "right", width: 56, render: (row) => <b>{row.total}</b> },
              ]}
            />
          ) : (
            <DataTable
              dense
              caption={t("Pilotos", "Drivers")}
              rows={topWithOwn(drivers, (row) => row.teamId === career.teamId)}
              rowKey={(row) => row.driverId}
              highlight={(row) => row.teamId === career.teamId}
              columns={[
                { key: "pos", label: t("Pos", "Pos"), width: 44, mono: true, render: (row) => row.position },
                { key: "driver", label: t("Piloto", "Driver"), render: (row) => <DriverName name={row.name} color={teams[row.teamId]?.color} /> },
                { key: "move", label: "±", align: "right", width: 48, render: (row) => <Move value={row.move} /> },
                { key: "gained", label: t("Hoy", "Today"), align: "right", mono: true, width: 56, render: (row) => (row.gained ? `+${row.gained}` : "") },
                { key: "total", label: t("Pts", "Pts"), align: "right", width: 56, render: (row) => <b>{row.total}</b> },
              ]}
            />
          )}
        </Panel>
      </div>
      <div className="wk-c7">
        <Panel icon={IconTimer} flush title={t("Clasificación", "Classification")} meta={t(`${summary.laps} vueltas${summary.safetyCars ? ` · ${summary.safetyCars} coche de seguridad` : ""}`, `${summary.laps} laps${summary.safetyCars ? ` · ${summary.safetyCars} safety car` : ""}`)}>
          <SessionTable table={sessionResultTable({ kind: "race", weekend: career.weekend, entrants: entrantsFor(career), teamId: career.teamId })} teams={teams} caption={t("Clasificación", "Classification")} />
        </Panel>
      </div>
      <div className="wk-c5">
        <Panel icon={IconPit} flush title={t("Paradas", "Pit stops")} meta={t(`${stopRows.reduce((sum, row) => sum + (row.stops || 0), 0)} en total`, `${stopRows.reduce((sum, row) => sum + (row.stops || 0), 0)} in total`)}>
          <DataTable
            dense
            caption={t("Paradas", "Pit stops")}
            rows={stopRows}
            rowKey={(row) => row.driverId}
            highlight={(row) => row.teamId === career.teamId}
            empty={t("Nadie paró en boxes", "Nobody pitted")}
            columns={[
              { key: "driver", label: t("Piloto", "Driver"), render: (row) => <DriverName name={row.name} color={teams[row.teamId]?.color} /> },
              { key: "laps", label: t("Vueltas", "Laps"), render: (row) => <span className="wk-stoplaps">{row.laps.map((lap) => `${t("V", "L")}${lap}`).join(" · ") || "—"}</span> },
              { key: "stops", label: t("Par.", "Stops"), align: "right", mono: true, width: 52, render: (row) => row.stops },
            ]}
          />
        </Panel>
      </div>
      {summary.chart && (
        <div className="wk-c12">
          <Panel icon={IconLap} title={t("La carrera, vuelta a vuelta", "The race, lap by lap")}>
            <LapChart chart={summary.chart} />
          </Panel>
        </div>
      )}
    </div>
  );
}
