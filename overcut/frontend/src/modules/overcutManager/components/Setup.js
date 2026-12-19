/**
 * The way in: resume, import, or a new career in four or five steps.
 *
 * Season -> how you enter and how history behaves (RF-CAR-05) -> the team, or
 * the team builder and its drivers (RF-CAR-06) -> you. The seasons offered are
 * the playable ones, those with a season pack (RF-CAR-01, SRS 3.1); a team
 * built from scratch is added to that season's real grid, next to the teams
 * that really raced it. Layout and tokens: docs/manager/DESIGN.md; styles in
 * ./styles/setup.css.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SetupModeChoice from "./SetupModeChoice";
import { NATIONALITIES } from "../../overcutTrayectoria/components/atoms";
import { eraFeaturesFor, pointsTableFor } from "../../overcutTrayectoria/engine/eras";
import { driversOf, teamsByPace } from "../engine/world";
import { AREAS, carRatingOf, fieldBestOf } from "../engine/car";
import { driverSalary, moneyScale } from "../engine/economy";
import { BACKERS, CUSTOM_COLORS, HEADQUARTERS, enginesFor, shortCode } from "../engine/identity";
import { DEFAULT_MODE, MODES, seasonWorld, startableYears } from "../engine/career";
import { ensureSeasonPack, hasSeasonPack, seasonPackYears } from "../engine/packs/seasonPacks";
import { importCareer, importFile } from "../engine/save";
import { Bar, Flag, Livery, Rating, Sheet, Tabs, TeamBadge, readableOn, seatedDrivers } from "./atoms";
import { IconCheck, IconFlag, IconPlay, IconTyre, IconSave, IconCalendar } from "./icons";
import { IconArrowLeft, IconArrowRight, IconBranch, IconLock, IconPlus, IconShuffle, IconTrash, IconUpload, IconWrench,
  IconFlagWave, IconGauge, IconTrophy, IconHelmet, IconBolt, IconFuel, IconSafetyCar, IconTimer, IconRearWing, IconWallet, IconBook, IconGearbox } from "./icons";
import { AREA, BACKER, GAME_MODE, TIER, locale, money, ordinal, raceName, shortDate, t } from "./texts";
import "./styles/setup.css";
import "./styles/wizard.css";
import { ContractPaper, Pen } from "./Contract";

const Atlas = React.lazy(() => import("./atlas/Atlas"));
const CustomSetup = React.lazy(() => import("./custom/CustomSetup"));

const newSeed = () => `M-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

const regulationIcons = [IconGearbox, IconBolt, IconFuel, IconTyre, IconTimer, IconSafetyCar, IconRearWing, IconWallet];

const Steps = ({ steps, current }) => (
  <ol className="mn-su-steps">
    {steps.map((label, index) => (
      <li key={label} className={index === current ? "is-active" : index < current ? "is-done" : ""} aria-current={index === current ? "step" : undefined}>
        <b>{index < current ? <IconCheck size={12} /> : index + 1}</b>
        <span>{label}</span>
      </li>
    ))}
  </ol>
);

/** The cars of the playable eras, each with the rule that shaped it. */
const ERAS = [
  [1976, () => t("Morro en cuña, alerón delantero a todo lo ancho y el airbox sobre la cabeza.", "Wedge nose, full-width front wing and the airbox over the driver's head.")],
  [1988, () => t("Turbos de más de 1.000 CV y fondo plano obligatorio desde 1983.", "Turbos over 1,000 hp and flat bottoms mandatory since 1983.")],
  [1992, () => t("Motores atmosféricos, ayudas electrónicas y el morro alto que cambió la aerodinámica.", "Atmospheric engines, driver aids and the raised nose that changed aerodynamics.")],
  [2004, () => t("V10 a 19.000 rpm, vía estrecha y neumáticos con surcos para frenar los coches.", "V10s at 19,000 rpm, a narrow track and grooved tyres to slow the cars.")],
  [2012, () => t("Alerón delantero de 1,8 m, trasero estrecho y alto, y el morro escalonado.", "A 1.8 m front wing, a tall narrow rear wing and the stepped nose.")],
  [2015, () => t("La era híbrida: morros largos y bajos, ERS y 1,6 litros turbo.", "The hybrid era: long low noses, ERS and 1.6-litre turbos.")],
  [2019, () => t("Coches de 2 m de ancho, neumáticos anchos y el halo desde 2018.", "Cars 2 m wide, wide tyres and the halo since 2018.")],
  [2024, () => t("Vuelve el efecto suelo: llantas de 18 pulgadas y alerones sencillos.", "Ground effect returns: 18-inch wheels and simple wings.")],
];

export default function Setup({ backTo, engine, summary, fallbackMode, onStart, onResume, onDelete, onImported }) {
  // RF-CAR-01: the playable seasons are those with a pack (SRS 3.1). The list costs nothing; the chosen
  // season's pack is fetched below. Without packs (never in a normal build) the bootstrap seasons stand in.
  const years = useMemo(() => {
    const packed = seasonPackYears();
    return packed.length ? packed : startableYears(engine);
  }, [engine]);
  const [mode, setMode] = useState("home");
  const [step, setStep] = useState(0);
  React.useLayoutEffect(() => {
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
  }, [mode, step]);
  const [year, setYear] = useState(() => years[years.length - 1]);
  const [kind, setKind] = useState("real");
  const [gameMode, setGameMode] = useState(DEFAULT_MODE);
  const [setupMode, setSetupMode] = useState("open");
  const [teamId, setTeamId] = useState(null);
  const [seed, setSeed] = useState(newSeed);
  const [name, setName] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [garage, setGarage] = useState(false);
  const cover = useRef(null);
  React.useLayoutEffect(() => {
    const node = cover.current;
    if (!node) return undefined;
    const fit = () => node.style.setProperty("--oc-site-height", Math.max(0, node.getBoundingClientRect().top + window.scrollY) + "px");
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [mode]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState(null);
  const fileRef = useRef(null);
  const [custom, setCustom] = useState({ name: "", short: "", color: CUSTOM_COLORS[0], color2: CUSTOM_COLORS[1], country: locale === "es" ? "es" : "gb", hq: "oxon", engineId: null, backer: "corporate", driverIds: [] });

  // RF-CAR-02: a season with a pack is built from it, so the wizard waits for the pack instead of showing
  // the bootstrap world first. A pack that fails to load falls back to the bootstrap world when it has that season.
  const [packState, setPackState] = useState({});
  const packPending = mode === "wizard" && hasSeasonPack(year) && !engine.packs?.[year] && packState[year] !== "failed";
  useEffect(() => {
    if (!packPending) return undefined;
    let active = true;
    ensureSeasonPack(engine, year).then((pack) => {
      if (active) setPackState((current) => ({ ...current, [year]: pack ? "ready" : "failed" }));
    });
    return () => {
      active = false;
    };
  }, [engine, year, packPending]);
  const fielded = Boolean(engine.packs?.[year]) || startableYears(engine).includes(year);
  const world = useMemo(
    () => (mode === "wizard" && !packPending && fielded ? seasonWorld(engine, year, seed) : null),
    // packState re-runs the memo once the pack has been added to engine.packs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, year, seed, mode, packPending, fielded, packState],
  );
  // Teams that did not enter every Grand Prix (Super Aguri 2008) cannot be taken over (SRS 6.1).
  const ranked = useMemo(() => (world ? teamsByPace(world).filter((team) => !team.partial) : []), [world]);
  const engines = useMemo(() => enginesFor(year), [year]);
  const engineId = custom.engineId && engines.some((entry) => entry.id === custom.engineId) ? custom.engineId : engines[Math.min(1, engines.length - 1)]?.id;

  const selectYear = (value) => {
    if (!years.includes(value)) return;
    setYear(value);
    setTeamId(null);
    setCustom((current) => ({ ...current, driverIds: [], engineId: null }));
  };

  const steps = kind === "real"
    ? [t("Temporada", "Season"), t("Partida", "Career"), t("Equipo", "Team"), t("Tú", "You")]
    : [t("Temporada", "Season"), t("Partida", "Career"), t("Tu equipo", "Your team"), t("Pilotos", "Drivers"), t("Tú", "You")];
  const last = steps.length - 1;
  const customName = custom.name.trim();
  const canNext = (() => {
    if (step === 0) return Boolean(world);
    if (step === 1) return !!seed.trim();
    if (step === 2) return kind === "real" ? Boolean(teamId && world?.teams[teamId]) : customName.length >= 3;
    if (step === 3 && kind === "custom") return custom.driverIds.length === 2;
    return name.trim().length >= 2;
  })();

  const begin = () => {
    const common = { year, managerName: name.trim(), seed, mode: gameMode, setupMode };
    if (kind === "real") onStart({ ...common, teamId });
    else onStart({ ...common, custom: { ...custom, name: customName, short: custom.short || shortCode(customName), engineId } });
  };

  const runImport = async (source) => {
    setImportError(null);
    try {
      const career = typeof source === "string" ? await importCareer(source) : await importFile(source);
      setImportOpen(false);
      onImported(career);
    } catch (failure) {
      setImportError(failure?.status === 404 ? "missing" : failure instanceof TypeError ? "offline" : "invalid");
    }
  };

  const openWizard = () => {
    setMode("wizard");
    setStep(0);
    setSeed(newSeed());
  };

  if (mode === "personalized") {
    return (
      <React.Suspense fallback={<div role="status">{t("Cargando catálogo…", "Loading catalog…")}</div>}>
        <CustomSetup engine={engine} seed={seed} summary={summary} onStart={onStart} onBack={() => setMode("home")} />
      </React.Suspense>
    );
  }
  if (mode === "atlas") {
    return (
      <React.Suspense fallback={<div role="status">{t("Cargando atlas…", "Loading atlas…")}</div>}>
        <Atlas onBack={() => setMode("home")} />
      </React.Suspense>
    );
  }
  if (mode === "home") {
    const first = years[0];
    const latest = years[years.length - 1];
    return (
      <div className="oc-cover" ref={cover}>
        <header className="oc-cover__nav">
        <Link className="mn-su-back" to={backTo}>
          <IconArrowLeft size={16} />
          {t("Modo Carrera", "Career Mode")}
        </Link>
        <button type="button" className="mn-btn oc-garage-link" onClick={() => setGarage(true)}>
          <IconTyre size={20} /> {t("Garaje histórico", "Historic garage")}
        </button>
        </header>
        <div className="oc-cover__content">
            <div className="oc-eyebrow"><IconCalendar size={17} />{first} — {latest} <i /> {years.length} {t("temporadas", "seasons")}</div>
            <h1 className="oc-wordmark">Over<span>Cut</span> <strong>{t("Mánager", "Manager")}</strong></h1>
            {!summary && <p className="oc-lead">{t("Elige tu escudería. Ficha a tus pilotos. Decide la carrera desde el muro.", "Pick your team. Sign your drivers. Call the race from the pit wall.")}</p>}

            {summary && (
              <div className="mn-su-resume" style={{ "--stripe": readableOn(summary.color) }}>
                <TeamBadge team={{ name: summary.teamName, short: summary.short, color: summary.color, color2: summary.color2, custom: summary.custom }} size={48} />
                <div className="mn-su-resume__text">
                  <small>{summary.championship || t("Partida guardada", "Saved career")}</small>
                  <strong>{summary.teamName}</strong>
                  <span>
                    {summary.manager} · {summary.year} · {t("Ronda", "Round")} {Math.min(summary.round + 1, summary.races)} {t("de", "of")} {summary.races}
                  </span>
                </div>
                <button type="button" className="mn-btn mn-btn--primary" onClick={onResume}>
                  <IconPlay size={16} />
                  {t("Continuar partida", "Continue career")}
                </button>
              </div>
            )}

            <div className="oc-cover__actions">
              <button type="button" className={`mn-btn mn-btn--xl${summary ? "" : " mn-btn--primary"}`} onClick={openWizard}>
                <IconPlus size={16} />
                {t("Nueva partida", "New career")}
              </button>
              <button type="button" className="mn-btn mn-btn--xl" onClick={() => { setSeed(newSeed()); setMode("personalized"); }}>
                <IconShuffle size={16} />
                {t("Modo personalizado", "Custom mode")}
              </button>
              <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setMode("atlas")}>
                <IconFlag size={16} />
                {t("Atlas de circuitos", "Circuit atlas")}
              </button>
              <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setImportOpen(true)}>
                <IconUpload size={16} />
                {t("Importar partida", "Import career")}
              </button>
              {summary && (
                <button type="button" className="mn-btn mn-btn--ghost mn-su-danger" onClick={() => setDeleteOpen(true)}>
                  <IconTrash size={16} />
                  {t("Borrar guardado", "Delete save")}
                </button>
              )}
            </div>

        </div>
        <footer className="oc-cover__foot">
          <span><IconSave size={16} />{t("Guardado local en este navegador", "Saved locally in this browser")}</span>
          <span>{fallbackMode ? t("Sin conexión · Datos locales", "Offline · Local data") : "f1db · CC BY 4.0"}</span>
        </footer>
        <Sheet wide open={garage} onClose={() => setGarage(false)} title={t("Garaje histórico", "Historic garage")}>
          {garage && <EraGarage summary={summary} />}
        </Sheet>

        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) runImport(file); event.target.value = ""; }} />
        <Sheet open={importOpen} onClose={() => setImportOpen(false)} title={t("Importar partida", "Import career")}>
          <form className="mn-su-form" onSubmit={(event) => { event.preventDefault(); if (importText.trim()) runImport(importText); }}>
            <p>{t("Escribe tu código corto (XXXX-XXXX-XXXX), pega un código largo (OCM…) o abre el archivo de la partida.", "Type your short code (XXXX-XXXX-XXXX), paste a long code (OCM…) or open the save file.")}</p>
            <label htmlFor="mn-import-code">{t("Código de partida", "Career code")}</label>
            <textarea id="mn-import-code" rows={3} value={importText} onChange={(event) => setImportText(event.target.value)} spellCheck={false} placeholder="ABCD-EFGH-JKMN" />
            {importError && (
              <p className="mn-error" role="alert">
                {importError === "missing" ? t("Ese código no existe.", "That code does not exist.") : importError === "offline" ? t("No hay conexión con el servidor. Prueba con el código largo o el archivo.", "The server cannot be reached. Try the long code or the file.") : t("No es una partida válida del modo mánager.", "That is not a valid manager career.")}
              </p>
            )}
            <div className="mn-su-form__actions">
              <button type="submit" className="mn-btn mn-btn--primary" disabled={!importText.trim()}>
                {t("Cargar", "Load")}
              </button>
              <button type="button" className="mn-btn" onClick={() => fileRef.current?.click()}>
                <IconUpload size={16} />
                {t("Abrir archivo", "Open file")}
              </button>
            </div>
          </form>
        </Sheet>
        <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t("Borrar la partida guardada", "Delete the saved career")}>
          <div className="mn-su-form">
            <p>
              {t(
                `Se borra ${summary?.teamName || "la partida"} de este navegador. Si guardaste el código o el archivo podrás importarla otra vez.`,
                `${summary?.teamName || "The career"} is deleted from this browser. If you kept the code or the file you can import it again.`,
              )}
            </p>
            <div className="mn-su-form__actions">
              <button type="button" className="mn-btn mn-btn--danger" onClick={() => { setDeleteOpen(false); onDelete(); }}>
                <IconTrash size={16} />
                {t("Borrar", "Delete")}
              </button>
              <button type="button" className="mn-btn mn-btn--ghost" onClick={() => setDeleteOpen(false)}>
                {t("Cancelar", "Cancel")}
              </button>
            </div>
          </div>
        </Sheet>
      </div>
    );
  }

  const chosenTeam = kind === "real" ? (teamId && world?.teams[teamId]?.name) : customName;
  const trail = [year, GAME_MODE[gameMode].name(), step > 0 && (setupMode === "fixed" ? "Fixed" : "Open"), chosenTeam].filter(Boolean).join(" · ");

  return (
    <div className="mn-su mn-su-wizard">
      <header className="mn-su-wizard__head">
        <button type="button" className="mn-icon-btn" onClick={() => (step === 0 ? setMode("home") : setStep(step - 1))} aria-label={t("Atrás", "Back")}>
          <IconArrowLeft size={18} />
        </button>
        <Steps steps={steps} current={step} />
      </header>

      <div className="mn-su-wizard__body">
        {step === 0 && <SeasonStep years={years} year={year} onYear={selectYear} world={world} engine={engine} />}
        {step === 1 && <CareerStep kind={kind} setKind={setKind} gameMode={gameMode} setGameMode={setGameMode} ranked={ranked} year={year} />}
        {step === 1 && <SetupModeChoice value={setupMode} onChange={setSetupMode} />}
        {step === 1 && <div className="oc-seed">
          <div><IconShuffle size={22} />{t("Vuelve a usar esta semilla para repetir las condiciones de partida.", "Reuse this seed to reproduce the starting conditions.")}</div>
          <label className="mn-su-field">
            <span>{t("Semilla de la partida", "Career seed")}</span>
            <input className="mn-su-input" maxLength={64} value={seed} onChange={event => {
              setSeed(event.target.value);
              setCustom(current => ({ ...current, driverIds: [] }));
            }} />
          </label>
          <button type="button" className="mn-btn" onClick={() => {
            setSeed(newSeed());
            setCustom(current => ({ ...current, driverIds: [] }));
          }}><IconShuffle size={17} />{t("Generar otra semilla", "Generate another seed")}</button>
        </div>}
        {step === 2 && kind === "real" && world && <TeamStep world={world} ranked={ranked} teamId={teamId} onTeam={setTeamId} year={year} />}
        {step === 2 && kind === "custom" && world && <BuilderStep custom={custom} setCustom={setCustom} engines={engines} engineId={engineId} year={year} ranked={ranked} />}
        {step === 3 && kind === "custom" && world && <DriversStep world={world} custom={custom} setCustom={setCustom} year={year} />}
        {step === last && world && (
          <section className="mn-su-step mn-su-you">
            <ContractCard world={world} kind={kind} teamId={teamId} custom={custom} customName={customName} year={year} name={name} setName={setName} engines={engines} engineId={engineId} gameMode={gameMode} setupMode={setupMode} />
          </section>
        )}
      </div>

      <footer className="mn-su-wizard__foot">
        <span className="mn-su-trail"><IconFlagWave size={16}/> {trail}</span>
        {step < last && <span className="oc-trail-phone"><b>{year}</b>{chosenTeam || GAME_MODE[gameMode].name()}</span>}
        {step < last ? (
          <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" disabled={!canNext} onClick={() => setStep(step + 1)}>
            {t("Siguiente", "Next")}
            <IconArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="mn-btn mn-btn--primary mn-btn--xl" disabled={!canNext} onClick={begin}>
            <Pen />
            {kind === "custom" ? t("Inscribir el equipo", "Enter the team") : t("Firmar contrato", "Sign the contract")}
          </button>
        )}
      </footer>
    </div>
  );
}

/** The season's rules that change how a weekend is run, from its pack when it has one (SRS 6.2). */
const seasonRules = (year, regulations) => {
  const features = eraFeaturesFor(year);
  const reg = regulations || {};
  const formula = reg.engineFormula && (locale === "es"
    ? reg.engineFormula.replace("hybrid", "híbrido").replace("supercharged", "sobrealimentado").replace(/\bNA\b/g, "atmosférico").replace(/(\d)\.(\d)/g, "$1,$2")
    : reg.engineFormula.replace("sin MGU-H, combustible sostenible", "no MGU-H, sustainable fuel").replace("restringido permitido", "restricted version allowed"));
  const has = (key, fallback) => (reg[key] !== undefined ? Boolean(reg[key]) : fallback);
  const yes = t("Sí", "Yes");
  const no = t("No", "No");
  const energy = {
    none: no,
    kers: "KERS",
    ers: "ERS",
    ers2026: t("ERS 2026 y modo adelantamiento", "2026 ERS and overtake mode"),
  };
  const suppliers = (reg.tyreSuppliers || []).map((id) => id.charAt(0).toUpperCase() + id.slice(1)).join(" · ");
  const QUALI = {
    TWO_SESSION: t("Dos sesiones", "Two sessions"),
    ONE_SESSION: t("Una sesión de una hora", "One one-hour session"),
    ONE_LAP: t("Vuelta única", "Single lap"),
    AGGREGATE: t("Tiempos agregados", "Aggregate times"),
    KNOCKOUT: t("Eliminatoria Q1–Q3", "Knockout Q1–Q3"),
    ELIMINATION: t("Eliminación vuelta a vuelta", "Lap-by-lap elimination"),
  };
  const formats = (reg.qualifyingFormats || []).filter((format) => QUALI[format]);
  const sprint = (reg.qualifyingFormats || []).includes("SPRINT_RACE") || reg.sprintWeekends > 0;
  const quali = formats.length
    ? `${formats.map((format) => QUALI[format]).join(" · ")}${sprint ? t(" · sprints", " · sprints") : ""}`
    : features.knockoutQualifying ? QUALI.KNOCKOUT : QUALI.TWO_SESSION;
  return [
    [t("Motor", "Engine"), formula || (features.hybrid ? t("V6 turbo híbrido", "Hybrid V6 turbo") : "—")],
    [t("Energía", "Energy"), energy[reg.energySystem] || (features.hybrid ? "ERS" : no)],
    [t("Repostaje", "Refuelling"), has("refuelling", features.refuelling) ? yes : no],
    [t("Neumáticos", "Tyres"), suppliers || "—"],
    [t("Clasificación", "Qualifying"), quali],
    [t("Coche de seguridad", "Safety car"), has("safetyCar", features.safetyCar) ? (has("vsc", features.virtualSafetyCar) ? t("Sí, y virtual", "Yes, and virtual") : yes) : no],
    [has("activeAero", features.activeAero) ? t("Aero activa", "Active aero") : "DRS", has("activeAero", features.activeAero) ? yes : has("drs", features.drs) ? yes : no],
    [t("Techo de gasto", "Cost cap"), reg.budgetCap ? money(reg.budgetCap * 1e6) : year >= 2021 ? yes : no],
  ];
};

function SeasonStep({ years, year, onYear, world, engine }) {
  const decades = [...new Set(years.map((value) => Math.floor(value / 10) * 10))];
  const champion = engine.bootstrap.championsByYear?.[String(year)];
  const constructor = engine.bootstrap.constructorChampionsByYear?.[String(year)];
  const championName = Array.isArray(champion) ? champion[0] : champion?.name || champion;
  const constructorName = Array.isArray(constructor) ? constructor[0] : constructor?.name || constructor;
  const points = world?.regulations?.pointsScheme?.race || pointsTableFor(year);
  const first = world?.races[0];
  const last = world?.races[world.races.length - 1];
  const playable = world && Object.values(world.teams).filter(team => !team.partial).length;
  const pick = (event, value) => {
    // Arrow keys move through the seasons like a radio group.
    const index = years.indexOf(value);
    const next = {
      ArrowLeft: years[index - 1], ArrowRight: years[index + 1],
      ArrowUp: years.find(y => y === value - 10) || years[0],
      ArrowDown: years.find(y => y === value + 10) || years[years.length - 1],
      Home: years[0], End: years[years.length - 1],
    }[event.key];
    if (next) {
      event.preventDefault();
      onYear(next);
      event.currentTarget.closest('[role="radiogroup"]')?.querySelector(`[data-year="${next}"]`)?.focus();
    }
  };
  return (
    <section className="mn-su-step mn-su-season">
      <div className="mn-su-season__pick">
        <header className="mn-su-step__head">
          <div className="oc-wiz-tag"><IconCalendar size={17} />{years[0]} — {years[years.length - 1]} · {years.length} {t("temporadas", "seasons")}</div>
          <h2>{t("Elige tu", "Choose your")} <em>{t("temporada", "season")}</em></h2>
          <p>{t("Cada año incluye su calendario, parrilla por GP y sistema de puntuación de f1db.", "Each year includes its calendar, race entries and points system from f1db.")}</p>
        </header>
        <div className="mn-su-years" role="radiogroup" aria-label={t("Temporada", "Season")}>
          {decades.map((decade) => (
            <div key={decade} className="mn-su-years__row">
              <span className="mn-su-years__decade">{String(decade).slice(-2)}s</span>
              <div className="mn-su-years__list">
                {years
                  .filter((value) => value >= decade && value < decade + 10)
                  .map((value) => (
                    <button
                      type="button"
                      key={value}
                      role="radio"
                      data-year={value}
                      aria-checked={value === year}
                      tabIndex={value === year ? 0 : -1}
                      className={value === year ? "is-active" : ""}
                      onClick={() => onYear(value)}
                      onKeyDown={(event) => pick(event, value)}
                    >
                      {value}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
        {first && last && <div className="oc-route">
          {[first, last].map((race, i) => <div key={i}>
            {i ? <IconFlagWave size={21}/> : <IconFlag size={21}/>}
            <small>{i ? t("Final", "Finale") : t("Inicio", "Opener")} · {shortDate(race.date)}</small>
            <strong>{raceName(race.name)}</strong>
          </div>)}
        </div>}
      </div>
      <aside className="mn-su-era" aria-live="polite">
        <div className="mn-su-era__head">
          <div className="oc-wiz-tag"><IconBook size={15}/>{t("Ficha del campeonato", "Championship profile")}</div>
          <strong className="mn-su-era__year">{year}</strong>
          {!world && <span className="mn-su-era__loading">{t("Cargando la temporada", "Loading the season")}</span>}
        </div>
        <dl className="mn-su-era__facts">
          <div>
            <dt><IconHelmet size={16}/>{t("Equipos", "Teams")}</dt>
            <dd>{world ? Object.keys(world.teams).length : "—"}</dd>
            {world && playable !== Object.keys(world.teams).length && <small>{playable} {t("disponibles", "playable")}</small>}
          </div>
          <div>
            <dt><IconFlagWave size={16}/>{t("Grandes Premios", "Grands Prix")}</dt>
            <dd>{world ? world.races.length : "—"}</dd>
          </div>
          <div className="is-wide">
            <dt><IconTrophy size={16}/>{t("Puntos por posición", "Points by position")}</dt>
            <dd className="oc-score">{points.map((value, i) => <span key={i}><small>P{i + 1}</small>{value}</span>)}</dd>
          </div>
          {championName && (
            <div className={constructorName ? "" : "is-wide"}>
              <dt>{t("Campeón real", "Real champion")}</dt>
              <dd>{championName}</dd>
            </div>
          )}
          {constructorName && (
            <div className={championName ? "" : "is-wide"}>
              <dt>{t("Constructores", "Constructors")}</dt>
              <dd>{constructorName}</dd>
            </div>
          )}
        </dl>
        <h3>{t("Reglamento", "Regulations")}</h3>
        <dl className="mn-su-era__rules">
          {seasonRules(year, world?.regulations).map(([label, value], i) => (
            <div key={label}>
              <dt>{React.createElement(regulationIcons[i], { size: 15 })}{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </section>
  );
}

const Choice = ({ active, onClick, icon: Icon, title, children }) => (
  <button type="button" className={`mn-su-choice${active ? " is-active" : ""}`} onClick={onClick} aria-pressed={active}>
    <span className="mn-su-choice__icon">
      <Icon size={18} />
    </span>
    <strong>{title}</strong>
    <span>{children}</span>
    <i className="mn-su-choice__mark" aria-hidden="true">
      {active && <IconCheck size={12} />}
    </i>
  </button>
);

/** RF-CAR-05 and RF-CAR-06: a real team or your own, and how history behaves around you. */
function CareerStep({ kind, setKind, gameMode, setGameMode, ranked, year }) {
  return (
    <section className="mn-su-step mn-su-career">
      <header className="oc-wiz-banner mn-su-step__head">
        <div className="oc-wiz-tag"><IconFlagWave size={16}/> {year} · {ranked.length} {t("equipos disponibles", "available teams")}</div>
        <h2>{t("Tu", "Your")} <em>{t("partida", "career")}</em></h2>
      </header>
      <div className="mn-su-group">
        <header className="mn-su-step__head">
          <h3><IconHelmet size={20}/>{t("Cómo entras en la Fórmula 1", "Your route into Formula 1")}</h3>
        </header>
        <div className="mn-su-choices">
          <Choice active={kind === "real"} onClick={() => setKind("real")} icon={IconFlag} title={t("Dirigir un equipo real", "Run a real team")}>
            {t(`Asume la dirección de una escudería de ${year} con sus pilotos, su coche y su presupuesto.`, `Take charge of a ${year} team with its drivers, car and budget.`)}
          </Choice>
          <Choice active={kind === "custom"} onClick={() => setKind("custom")} icon={IconWrench} title={t("Crear mi propio equipo", "Create my own team")}>
            {t("Elige colores, motor, financiación y pilotos. Empiezas con el presupuesto y el coche de un debutante.", "Choose colours, engine, funding and drivers. Start with a new entrant’s car and budget.")}
          </Choice>
        </div>
      </div>
      <div className="mn-su-group">
        <header className="mn-su-step__head">
          <h3><IconBranch size={20}/>{t("Evolución de los rivales", "How rivals evolve")}</h3>
        </header>
        <div className="mn-su-choices" role="group" aria-label={t("Modo de juego", "Game mode")}>
          <Choice active={gameMode === MODES.STRICT} onClick={() => setGameMode(MODES.STRICT)} icon={IconLock} title={GAME_MODE.strict.name()}>
            {t("Los resultados, fichajes y retiradas de tus rivales tienden a seguir el curso histórico.", "Rival results, transfers and retirements tend to follow the historical season.")}
          </Choice>
          <Choice active={gameMode === MODES.FREE} onClick={() => setGameMode(MODES.FREE)} icon={IconBranch} title={GAME_MODE.free.name()}>
            {t("Desde el primer GP, el rendimiento y los fichajes de tus rivales dependen de la simulación y de tus decisiones.", "From the first GP, the simulation and your decisions shape rival performance and transfers.")}
          </Choice>
        </div>
        <p className="mn-su-hint"><IconLock size={14}/>{GAME_MODE.fixed()}</p>
      </div>
    </section>
  );
}

function TeamStep({ world, ranked, teamId, onTeam, year }) {
  const [query, setQuery] = useState("");
  const preview = useRef(null);
  const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const match = (entry, text) => normalize([entry.name, ...(entry.chassis || []),
    ...driversOf(world, entry.id).map(d => d.name)].join(" ")).includes(normalize(text));
  const matches = ranked.filter(entry => match(entry, query));
  const team = world.teams[teamId] || matches[0] || ranked[0];
  const choose = id => {
    onTeam(id);
    if (window.matchMedia?.("(max-width:1100px)").matches) {
      preview.current?.scrollIntoView?.({ block:"start", behavior:"instant" });
    }
  };
  return (
    <section className="mn-su-step mn-su-team">
      <header className="mn-su-step__head oc-team-title">
        <div className="oc-wiz-tag"><IconHelmet size={17} />{year} · {ranked.length} {t("escuderías", "teams")}</div>
        <h2>{t("Elige tu", "Choose your")} <em>{t("equipo", "team")}</em></h2>
        <p>{t("Orden de ritmo al inicio de la temporada. La puntuación del coche se calcula sobre 100.", "Season-opening pace order. Car ratings are out of 100.")}</p>
      </header>
      <div className="mn-su-team__layout">
        <div>
          <label className="oc-find">
            <IconGauge size={18} />
            <input type="search" value={query} onChange={event => {
              const next = event.target.value;
              if (teamId && !match(team, next)) onTeam(null);
              setQuery(next);
            }}
              placeholder={t("Equipo, piloto o chasis", "Team, driver or chassis")}
              aria-label={t("Buscar equipo, piloto o chasis", "Find team, driver or chassis")} />
            <span>{matches.length} / {ranked.length}</span>
          </label>
          {!matches.length && <p role="status">{t("No hay coincidencias. Prueba otro nombre.", "No matches. Try another name.")}</p>}
          <div className="mn-su-tiles">
            {matches.map(entry => {
              const rank = ranked.indexOf(entry) + 1;
              const rating = Math.round(carRatingOf(entry.car));
              return <button type="button" key={entry.id} className={`mn-su-tile${teamId === entry.id ? " is-active" : ""}`}
                style={{ "--stripe": readableOn(entry.color) }} onClick={() => choose(entry.id)} aria-pressed={teamId === entry.id}>
                <span className="mn-su-tile__name">{entry.name}</span>
                <TeamBadge team={entry} size={38} />
                <span className="mn-su-tile__meta">
                  <b>P{rank}</b><span className="oc-strength" aria-hidden="true"><i style={{width:rating+"%"}} /></span>
                  <span>{rating}</span>
                </span>
                <span className="oc-crew">{driversOf(world, entry.id).map(d => d.name).join(" · ")}</span>
              </button>;
            })}
          </div>
        </div>
        <div ref={preview} className="oc-scout">
          {team && <TeamPreview key={team.id} world={world} team={team} rank={ranked.indexOf(team) + 1} total={ranked.length} year={year} selected={!!teamId} />}
        </div>
      </div>
    </section>
  );
}

function TeamPreview({ world, team, rank, total, year, selected }) {
  const drivers = driversOf(world, team.id);
  const best = fieldBestOf(Object.values(world.teams));
  const chassis = (team.chassis || []).join(" / ");
  const engine = (team.engines || [])[0];
  return (
    <aside className="mn-su-preview" style={{ "--stripe": readableOn(team.color) }}>
      <div className="oc-wiz-tag">{selected ? <IconCheck size={16}/> : <IconGauge size={16}/>}
        {selected ? t("Equipo elegido", "Selected team") : t("Vista previa · elige una escudería", "Preview · select a team")}
      </div>
      <header className="mn-su-preview__head">
        <TeamBadge team={team} size={48} />
        <div>
          <h3>{team.name}</h3>
          <span>
            <Flag code={team.country} width={16} />
            {[chassis, engine].filter(Boolean).join(" · ") || t(`Coche ${rank}.º de ${total}`, `Car ${rank} of ${total}`)}
          </span>
        </div>
      </header>
      <div className="mn-su-stage">
        <Livery color={team.color} color2={team.color2} width={420} height={210} year={year} name={team.name} teamRef={team.custom ? null : team.id} drivers={seatedDrivers(world, team)} />
      </div>
      <dl className="mn-su-preview__facts">
        <div>
          <dt>{t("Coche", "Car")}</dt>
          <dd>
            <Rating value={carRatingOf(team.car)} />
          </dd>
        </div>
        <div>
          <dt>{t("Ritmo", "Pace")}</dt>
          <dd>{t(`${rank}.º de ${total}`, `${rank} of ${total}`)}</dd>
        </div>
        <div>
          <dt>{t("Fábrica", "Factory")}</dt>
          <dd>{team.facility}/5</dd>
        </div>
        <div>
          <dt>{t("Puesto real", "Actual rank")}</dt>
          <dd>{team.realPosition ? ordinal(team.realPosition) : "—"}</dd>
        </div>
      </dl>
      <div className="mn-su-preview__bars">
        {AREAS.map((area) => (
          <Bar key={area} label={AREA[area]()} caption={Math.round(team.car[area] ?? 60)} value={team.car[area] ?? 60} marker={best[area]} min={40} tone="steel" />
        ))}
      </div>
      <ul className="mn-su-drivers">
        {drivers.map((driver) => (
          <li key={driver.id}>
            <Rating value={driver.rating} size="sm" />
            <Flag code={driver.nat} width={16} />
            <span>{driver.name}</span>
            <em>
              {driver.age} {t("años", "yrs")}
            </em>
          </li>
        ))}
      </ul>
    </aside>
  );
}

const Swatches = ({ value, field, label, other, set }) => (
  <div className="mn-su-swatches" role="radiogroup" aria-label={label}>
    {CUSTOM_COLORS.map((color) => (
      <button type="button" key={`${field}-${color}`} role="radio" aria-checked={value === color} className={value === color ? "is-active" : ""} style={{ "--swatch": color }} onClick={() => set({ [field]: color })} aria-label={color} />
    ))}
    <input type="color" value={value} onChange={(event) => set({ [field]: event.target.value })} aria-label={other} />
  </div>
);

function BuilderStep({ custom, setCustom, engines, engineId, year, ranked }) {
  const set = (patch) => setCustom((current) => ({ ...current, ...patch }));
  const preview = { name: custom.name || "OverCut Racing", short: custom.short || shortCode(custom.name || "OverCut Racing"), color: custom.color, color2: custom.color2, custom: true };
  const randomise = () => {
    const pickColour = () => CUSTOM_COLORS[Math.floor(Math.random() * CUSTOM_COLORS.length)];
    const a = pickColour();
    let b = pickColour();
    while (b === a) b = pickColour();
    set({ color: a, color2: b });
  };
  const slowest = ranked.length ? carRatingOf(ranked[ranked.length - 1].car) : 60;
  return (
    <section className="mn-su-step mn-su-builder">
      <header className="mn-su-step__head">
        <h2>{t("Crea tu equipo", "Build your team")}</h2>
        <p>{t(`Se inscribe en ${year} junto a los equipos que corrieron aquel año.`, `It enters ${year} next to the teams that raced that year.`)}</p>
      </header>
      <div className="mn-su-builder__layout">
        <div className="mn-su-builder__form">
          <div className="mn-su-row">
            <label className="mn-su-field">
              <span>{t("Nombre del equipo", "Team name")}</span>
              <input className="mn-su-input" value={custom.name} maxLength={28} onChange={(event) => set({ name: event.target.value })} placeholder="OverCut Racing" />
            </label>
            <label className="mn-su-field mn-su-field--short">
              <span>{t("Siglas", "Short code")}</span>
              <input className="mn-su-input" value={custom.short} maxLength={3} onChange={(event) => set({ short: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder={shortCode(custom.name || "OverCut Racing")} />
            </label>
          </div>
          <fieldset className="mn-su-field">
            <legend>{t("Colores", "Colours")}</legend>
            <Swatches value={custom.color} field="color" label={t("Color principal", "Main colour")} other={t("Otro color principal", "Other main colour")} set={set} />
            <div className="mn-su-swatches-row">
              <Swatches value={custom.color2} field="color2" label={t("Color secundario", "Second colour")} other={t("Otro color secundario", "Other second colour")} set={set} />
              <button type="button" className="mn-btn mn-btn--ghost mn-btn--sm" onClick={randomise}>
                <IconShuffle size={16} />
                {t("Al azar", "Random")}
              </button>
            </div>
          </fieldset>
          <div className="mn-su-row">
            <label className="mn-su-field">
              <span>{t("Nacionalidad", "Nationality")}</span>
              <select className="mn-su-input" value={custom.country} onChange={(event) => set({ country: event.target.value })}>
                {NATIONALITIES.map((nation) => (
                  <option key={nation.code} value={nation.code}>
                    {nation[locale] || nation.en}
                  </option>
                ))}
              </select>
            </label>
            <label className="mn-su-field">
              <span>{t("Sede", "Headquarters")}</span>
              <select className="mn-su-input" value={custom.hq} onChange={(event) => set({ hq: event.target.value })}>
                {HEADQUARTERS.map((hq) => (
                  <option key={hq.id} value={hq.id}>
                    {hq[locale] || hq.en}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="mn-su-field">
            <legend>{t("Financiación", "Funding")}</legend>
            <div className="mn-su-options mn-su-options--3">
              {Object.values(BACKERS).map((backer) => (
                <button type="button" key={backer.id} className={`mn-su-option${custom.backer === backer.id ? " is-active" : ""}`} onClick={() => set({ backer: backer.id })} aria-pressed={custom.backer === backer.id}>
                  <strong>{BACKER[backer.id].name()}</strong>
                  <span>{BACKER[backer.id].copy()}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mn-su-field">
            <legend>{t(`Motor (${year})`, `Engine (${year})`)}</legend>
            <div className="mn-su-options mn-su-options--2">
              {engines.map((entry) => (
                <button type="button" key={entry.id} className={`mn-su-option mn-su-engine${engineId === entry.id ? " is-active" : ""}`} onClick={() => set({ engineId: entry.id })} aria-pressed={engineId === entry.id}>
                  <Flag code={entry.country} width={16} />
                  <strong>{entry.name}</strong>
                  <span className={`mn-su-tier is-${entry.tier}`}>{TIER[entry.tier]()}</span>
                  <em>
                    {money(entry.price * moneyScale(year))}/{t("año", "yr")}
                  </em>
                </button>
              ))}
            </div>
            <p className="mn-su-hint">{t("El nivel de cada motor por época es una aproximación al historial, no una medición.", "Each engine's level by era is an approximation from the record books, not a measurement.")}</p>
          </fieldset>
        </div>
        <aside className="mn-su-preview mn-su-builder__preview" style={{ "--stripe": readableOn(custom.color) }}>
          <header className="mn-su-preview__head">
            <TeamBadge team={preview} size={48} />
            <div>
              <h3>{preview.name}</h3>
              <span>
                <Flag code={custom.country} width={16} />
                {preview.short} · {t("Equipo nuevo", "New team")}
              </span>
            </div>
          </header>
          <div className="mn-su-stage">
            <Livery color={custom.color} color2={custom.color2} width={420} height={210} year={year} name={custom.name} />
          </div>
          <p className="mn-su-hint">
            {custom.backer === "garagiste"
              ? t(`Tu primer coche será el más lento de la parrilla (el último real va a ${slowest.toFixed(0)}).`, `Your first car will be the slowest on the grid (the real last is at ${slowest.toFixed(0)}).`)
              : t("Un equipo nuevo empieza por detrás de los grandes. El resto depende de ti.", "A new team starts behind the big names. The rest is up to you.")}
          </p>
        </aside>
      </div>
    </section>
  );
}

function DriversStep({ world, custom, setCustom, year }) {
  const [filter, setFilter] = useState("market");
  const pool = Object.values(world.drivers)
    .filter((driver) => (filter === "market" ? driver.status === "free" || driver.status === "junior" || driver.status === "reserve" : driver.status === "grid"))
    .filter((driver) => driver.age >= 17)
    .sort((a, b) => b.rating - a.rating);
  const prestige = BACKERS[custom.backer]?.prestige ?? 0.4;
  const toggle = (id) =>
    setCustom((current) => {
      const has = current.driverIds.includes(id);
      const next = has ? current.driverIds.filter((value) => value !== id) : [...current.driverIds, id].slice(-2);
      return { ...current, driverIds: next };
    });
  const picked = custom.driverIds.map((id) => world.drivers[id]).filter(Boolean);
  return (
    <section className="mn-su-step mn-su-pick">
      <header className="mn-su-step__head">
        <h2>{t("Elige a tus dos pilotos", "Choose your two drivers")}</h2>
        <p>{t("Los libres y las promesas firman sin coste. Un piloto de otro equipo cuesta su cláusula y su equipo buscará sustituto.", "Free agents and prospects sign at no cost. A driver from another team costs his release fee and his team will find a replacement.")}</p>
      </header>
      <div className="mn-su-pick__bar">
        <Tabs
          label={t("Pilotos", "Drivers")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "market", label: t("Libres y promesas", "Free agents and prospects") },
            { value: "grid", label: t(`Parrilla de ${year}`, `${year} grid`) },
          ]}
        />
        <span className="mn-su-picked">
          <b>{picked.length}/2</b> {picked.map((driver) => driver.name).join(" · ") || t("Ninguno elegido", "None picked")}
        </span>
      </div>
      <ul className="mn-su-list">
        {pool.map((driver) => {
          const isPicked = custom.driverIds.includes(driver.id);
          const team = driver.teamId ? world.teams[driver.teamId] : null;
          return (
            <li key={driver.id}>
              <button type="button" className={`mn-su-driver${isPicked ? " is-active" : ""}`} onClick={() => toggle(driver.id)} aria-pressed={isPicked}>
                <Rating value={driver.rating} size="sm" />
                <Flag code={driver.nat} width={16} />
                <span className="mn-su-driver__name">
                  <strong>{driver.name}</strong>
                  <small>
                    {driver.status === "junior" ? t("Promesa", "Prospect") : driver.status === "reserve" ? t("Reserva", "Reserve") : team ? team.name : t("Libre", "Free agent")} · {driver.age} {t("años", "yrs")}
                  </small>
                </span>
                <span className="mn-su-driver__money">
                  {money(driverSalary(driver.rating, prestige, year))}
                  {team && <small>+{money(driver.contract.salary * 0.8)}</small>}
                </span>
                <i className="mn-su-choice__mark" aria-hidden="true">
                  {isPicked && <IconCheck size={12} />}
                </i>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ContractCard({ world, kind, teamId, custom, customName, year, name, setName, engines, engineId, gameMode, setupMode }) {
  const team = kind === "real" ? world.teams[teamId] : { name: customName, short: custom.short || shortCode(customName), color: custom.color, color2: custom.color2, custom: true };
  if (!team) return null;
  const engine = engines.find((entry) => entry.id === engineId);
  const rows = [
    [t("Temporada", "Season"), year],
    [t("Modo", "Mode"), GAME_MODE[gameMode].name()],
    [t("Reglajes", "Setups"), setupMode === "fixed" ? "Fixed" : "Open"],
    kind === "custom" && engine && [t("Motor", "Engine"), engine.name],
    kind === "custom" && [t("Financiación", "Funding"), BACKER[custom.backer].name()],
    [t("Pilotos", "Drivers"), (kind === "custom" ? custom.driverIds.map((id) => world.drivers[id]) : driversOf(world, team.id)).filter(Boolean).map((driver) => driver.name).join(" · ")],
  ].filter(Boolean);
  return (
    <div className="mn-su-contract">
      <ContractPaper team={team} year={year} kind={kind === "custom" ? "entry" : "principal"} manager={name} terms={rows}
        title={kind === "custom" ? t("Inscripción en el campeonato", "Championship entry") : t("Contrato de jefe de equipo", "Team principal contract")}
        party={kind === "custom"
          ? t(`${name.trim() || "________"} inscribe a ${team.name} y asume la dirección del equipo.`, `${name.trim() || "________"} enters ${team.name} as team principal.`)
          : t(`${team.name} confía la dirección del equipo a ${name.trim() || "________"} a partir de ${year}.`,
            `${team.name} appoints ${name.trim() || "________"} as team principal starting in ${year}.`)} />
      <div className="mn-su-contract__desk">
        <label className="mn-su-field">
          <span><Pen /> {t("Tu nombre", "Your name")}</span>
          <input className="mn-su-input mn-su-input--big" value={name} maxLength={32} onChange={(event) => setName(event.target.value)} placeholder={t("Tu nombre", "Your name")} autoFocus />
          <small>{t("Aparecerá en la firma, en la prensa y en el palmarés.", "Shown on the signature line, in the press and in the record books.")}</small>
        </label>
        <div className="mn-su-stage mn-su-contract__car">
          <Livery color={team.color} color2={team.color2} width={480} height={240} year={year} name={team.name} teamRef={team.custom ? null : team.id} drivers={seatedDrivers(world, team)} />
        </div>
      </div>
    </div>
  );
}

/** The cars of every playable era on one turntable; the player turns the pages. */
function EraGarage({ summary }) {
  const [index, setIndex] = useState(ERAS.length - 1);
  const [year, note] = ERAS[index];
  const color = summary?.color || "#10294f";
  const color2 = summary?.color2 || "#f2b705";
  return (
    <section className="mn-su-garage" aria-label={t("Los coches de cada época", "The cars of every era")}>
      <div className="mn-su-stage mn-su-garage__stage">
        <Livery color={color} color2={color2} width={600} height={300} year={year} name={summary?.teamName || "OverCut"} />
      </div>
      <div className="mn-su-garage__caption">
        <strong>{year}</strong>
        <p>{note()}</p>
      </div>
      <div className="mn-su-garage__years" role="tablist" aria-label={t("Época", "Era")}>
        {ERAS.map(([value], position) => (
          <button type="button" role="tab" key={value} aria-selected={position === index} className={position === index ? "is-active" : ""} onClick={() => setIndex(position)}>
            {value}
          </button>
        ))}
      </div>
    </section>
  );
}
