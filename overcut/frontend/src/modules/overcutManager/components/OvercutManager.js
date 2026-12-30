/**
 * OverCut Mánager - run a Formula 1 team, from the pit wall to the factory.
 *
 * The counterpart of the GameLock football manager, rebuilt around what a team
 * principal actually does: develop a car, sign drivers, call the strategy on
 * Sunday and answer to a board. Pick any real season from 1950, take over one of
 * its teams, or build your own from nothing and add it to that year's grid.
 *
 * This component is only the shell: it loads the f1db bootstrap (the same one
 * Trayectoria uses, with its offline fallback) and the reference tables, holds
 * the career in a ref, saves it, and decides which screen is on. Every rule is
 * in `../engine`, plain JavaScript a test can drive without React.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { config } from "../../../config/constants";
import { prepareBootstrap } from "../../overcutTrayectoria/engine/world";
import { closeWeekend, createCareer, createContext, nextAction, openOffseason, seasonWorld, simulateWeekend, startWeekend } from "../engine/career";
import { acceptJob, openSeasonMarket, startNextSeason } from "../engine/offseason";
import { ensureSeasonPack, ensureSeasonPacks, hasSeasonPack, loadSeasonPack, seasonPackYears } from "../engine/packs/seasonPacks";
import { isPendingDecision, unreadCount } from "../engine/inbox";
import { advanceInterval, needsAdvance } from "../engine/interval";
import CalendarPassage from "./CalendarPassage";
import { HOME, resolveSection, searchOf, sectionFrom } from "./desk/route";
import { deleteLocal, loadLocal, loadLocalSummary, saveLocal } from "../engine/save";
import { ManagerContext } from "./context";
import Setup from "./Setup";
import { beginTalk } from "./talk/open";
import { restModel } from "./talk/model";
import { problemText } from "./talk/texts";
import { locale } from "./locale";
import { t } from "./texts";
import "./OvercutManager.css";
import "./styles/presentation.css";
import "./styles/desk.css";
import "./styles/honours.css";

const loadBootstrap = async () => {
  try {
    const response = await fetch(`${config.BASE_PATH}/overcutTrayectoria/bootstrap`);
    if (!response.ok) throw new Error(`bootstrap ${response.status}`);
    return prepareBootstrap(await response.json(), { fallbackMode: false });
  } catch {
    // Playable offline: one real season per decade ships with the game, in its own chunk (150 KB) that
    // only downloads when the server cannot be reached.
    const { fallbackBootstrap } = await import(/* webpackChunkName: "manager-fallback-bootstrap" */ "../../overcutTrayectoria/data/fallbackBootstrap");
    return prepareBootstrap(fallbackBootstrap, { fallbackMode: true });
  }
};

/*
 * The hub (every screen of a running career) is its own chunk: the first screen,
 * Setup, does not wait for it, and it is prefetched while the player is on Setup.
 */
const loadHub = () => import(/* webpackChunkName: "manager-hub" */ "./Hub");
const Hub = React.lazy(loadHub);
const CareerCalendar = React.lazy(() => import("./custom/CareerCalendar"));

/** Run `fn` when the browser has nothing better to do (or after `timeout` ms at the latest). */
const whenIdle = (fn, timeout = 3000) => {
  if (typeof window === "undefined") return () => {};
  if (window.requestIdleCallback) {
    const handle = window.requestIdleCallback(fn, { timeout });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(fn, 600);
  return () => window.clearTimeout(handle);
};

const loadReference = () => import("../data/reference").then((module) => module.reference || module.default);

/**
 * Season packs load on demand (SRS 6.3, RF-CAR-02): at startup only the
 * latest one, the season Setup opens on; then the season chosen in Setup
 * (Setup.js), a saved career's season and the next one on resume or import,
 * and the next season before the off-season turns the year. `ensureSeasonPack`
 * adds each validated pack to `context.packs`; a pack that fails is left out
 * and that season falls back to the bootstrap world.
 */
const careerPacks = (context, career) => ensureSeasonPacks(context, [career.year, career.year + 1]);

/** Stops from the engine -> the moments the player sees, in order. */
export const momentsFromStops = (career, stops = []) => {
  const list = [];
  stops.forEach((stop) => {
    if (stop.kind === "season-review") {
      list.push({ type: "review" });
      return;
    }
    const item = career.inbox.find((entry) => entry.id === stop.id);
    if (!item) return;
    if (isPendingDecision(item)) list.push({ type: "event", inboxId: item.id });
    else list.push({ type: "notice", inboxId: item.id });
  });
  if (career.ended) list.push({ type: "ended" });
  return list;
};

/**
 * The site's bottom advert sits fixed over the page. Measure it and publish its
 * height as --mn-ad-space, so the full-screen weekend and the sticky controls
 * end above it instead of underneath.
 */
const useAdSpace = () => {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const root = document.documentElement;
    const measure = () => {
      const bar = document.querySelector(".overcut-ad-layout__mobile-bottom");
      let space = 0;
      if (bar) {
        const style = window.getComputedStyle(bar);
        const rect = bar.getBoundingClientRect();
        if (style.display !== "none" && style.position === "fixed" && rect.height > 0) space = Math.ceil(window.innerHeight - rect.top + 6);
      }
      root.style.setProperty("--mn-ad-space", `${Math.max(0, space)}px`);
    };
    measure();
    const bar = document.querySelector(".overcut-ad-layout__mobile-bottom");
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (bar && observer) observer.observe(bar);
    window.addEventListener("resize", measure);
    const late = setTimeout(measure, 1500);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      clearTimeout(late);
      root.style.removeProperty("--mn-ad-space");
    };
  }, []);
};

export const OvercutManager = ({ backTo = "/careerMode" }) => {
  useAdSpace();
  const [ready, setReady] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const contextRef = useRef(null);
  const careerRef = useRef(null);
  const [version, setVersion] = useState(0);
  const [screen, setScreen] = useState("setup");
  React.useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen]);
  const [summary, setSummary] = useState(() => loadLocalSummary());
  // The section lives in the address (GESTION-VIVA §9.1): "back" returns to it, and to where the player was reading.
  const location = useLocation();
  const how = useNavigationType();
  const navigateTo = useNavigate();
  const navigate = useRef(navigateTo);
  navigate.current = navigateTo;
  const section = useMemo(() => sectionFrom(location.search, location.state), [location.search, location.state]);
  const scrolls = useRef(new Map());
  React.useLayoutEffect(() => {
    if (screen !== "hub") return undefined;
    const places = scrolls.current;
    const top = how === "POP" ? places.get(location.key) || 0 : 0;
    window.scrollTo({ top, behavior: "instant" });
    let y = top;
    const watch = () => { y = window.scrollY; };
    window.addEventListener("scroll", watch, { passive: true });
    return () => {
      window.removeEventListener("scroll", watch);
      places.set(location.key, y);
    };
  }, [location.key, how, screen]);
  const [sheet, setSheet] = useState(null);
  const [moments, setMoments] = useState([]);
  const [pendingSeason, setPendingSeason] = useState(null);
  const [passage, setPassage] = useState(null);
  const [weekendOpen, setWeekendOpen] = useState(false);
  const [saveState, setSaveState] = useState("idle");
  const [error, setError] = useState(null);
  const [talk, setTalk] = useState(null);
  const [note, setNote] = useState(null);
  const saveTimer = useRef(null);

  useEffect(() => {
    let active = true;
    // The wizard opens on the latest season: start downloading its pack now, alongside the bootstrap,
    // but do not hold the first screen for it. Setup waits for the pack itself when the wizard opens
    // (RF-CAR-02), and by then it is usually here.
    const latest = Math.max(...seasonPackYears());
    loadSeasonPack(latest).catch(() => null);
    Promise.all([loadBootstrap(), loadReference()]).then(([bootstrap, reference]) => {
      if (!active) return;
      const context = createContext(bootstrap, reference);
      contextRef.current = context;
      ensureSeasonPack(context, latest);
      setFallbackMode(Boolean(bootstrap.fallbackMode));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Once the first screen is up, fetch the hub's code while the player reads it.
  useEffect(() => (ready ? whenIdle(() => loadHub().catch(() => {})) : undefined), [ready]);

  const bump = useCallback(() => setVersion((value) => value + 1), []);

  const persist = useCallback(() => {
    clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = setTimeout(() => {
      if (!careerRef.current) return;
      setSaveState(saveLocal(careerRef.current) ? "saved" : "failed");
    }, 500);
  }, []);

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden" && careerRef.current) saveLocal(careerRef.current);
    };
    document.addEventListener("visibilitychange", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      clearTimeout(saveTimer.current);
      // "Back" can leave the manager within the half second a save waits.
      if (careerRef.current) saveLocal(careerRef.current);
    };
  }, []);

  /** Run a change on the career, then re-render and save. */
  const act = useCallback(
    (fn) => {
      const career = careerRef.current;
      if (!career) return undefined;
      const result = fn(career);
      career.version = (career.version || 0) + 1;
      bump();
      persist();
      return result;
    },
    [bump, persist],
  );

  /** Sit down with somebody (RF-INB-04): the one conversation of the game, over whatever section is on. */
  const openTalk = useCallback((ask) => {
    const answer = act((c) => beginTalk(c, ask, locale));
    if (answer?.ok) setTalk(answer.convId);
    else setNote(problemText(answer?.error));
    return answer;
  }, [act]);
  const closeTalk = useCallback(() => setTalk(null), []);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(null), 6000);
    return () => window.clearTimeout(timer);
  }, [note]);
  // The race and the model would share one graphics card (GESTION-VIVA §8.8).
  useEffect(() => {
    if (!weekendOpen) return;
    setTalk(null);
    restModel();
  }, [weekendOpen]);

  const here = useRef("");
  here.current = location.search;
  const go = useCallback((id, params = {}) => {
    if (id === "talk") {
      openTalk(params);
      return;
    }
    const target = resolveSection(id, params);
    const search = searchOf(target);
    setTalk(null);
    navigate.current({ search }, { state: { params: target.params }, replace: search === here.current });
  }, [openTalk]);

  const pushMoments = useCallback((list) => {
    if (list.length) setMoments((current) => [...current, ...list]);
  }, []);

  const enterCareer = useCallback(
    (career, welcome = true) => {
      if (!welcome && !career.ended) {
        const context = contextRef.current;
        // A v6 save did not store the debut year of a real junior.
        for (const driver of Object.values(career.world.drivers)) {
          if (driver.real && driver.status === "junior" && !driver.debutYear) {
            const first = context.bootstrap.driverProfiles[driver.name]?.firstYear;
            if (first) driver.debutYear = first;
          }
        }
        openSeasonMarket(context, career);
      }
      careerRef.current = career;
      setScreen("hub");
      if (welcome) navigate.current({ search: searchOf({ id: HOME, params: {} }) }, { replace: true });
      setSheet(null);
      setTalk(null);
      setWeekendOpen(false);
      setMoments(welcome ? [{ type: "welcome" }] : career.ended ? [{ type: "ended" }] : []);
      bump();
      persist();
    },
    [bump, persist],
  );

  const start = useCallback(
    (options) => {
      // Setup has already loaded the season's pack; this is a no-op then, and the safety net otherwise.
      ensureSeasonPack(contextRef.current, options.year).then(() => {
        try {
          const career = createCareer(contextRef.current, { ...options, interactive: true });
          enterCareer(career);
          ensureSeasonPack(contextRef.current, career.year + 1);
        } catch (failure) {
          setError(String(failure?.message || failure));
        }
      });
    },
    [enterCareer],
  );

  /** A saved or imported career: its season's pack and the next one before the hub opens. */
  const enterLoaded = useCallback(
    (career) => {
      const refresh = career.customSeason || career.world.customCalendar
        ? import("../engine/customSeason").then(({ refreshAtlasRounds }) => refreshAtlasRounds(career)).catch(() => undefined)
        : import("../engine/packs/packWorld").then(({ adoptAtlasRounds }) => adoptAtlasRounds(career));
      Promise.all([careerPacks(contextRef.current, career), refresh]).then(() => enterCareer(career, false));
    },
    [enterCareer],
  );

  const resume = useCallback(() => {
    const career = loadLocal();
    if (!career) {
      setError("load");
      return;
    }
    enterLoaded(career);
  }, [enterLoaded]);

  const leave = useCallback(() => {
    setPendingSeason(null);
    if (careerRef.current) saveLocal(careerRef.current);
    careerRef.current = null;
    setScreen("setup");
    navigate.current({ search: "" }, { replace: true });
    setPassage(null);
    setTalk(null);
    setMoments([]);
    setWeekendOpen(false);
    setSummary(loadLocalSummary());
  }, []);

  const removeSave = useCallback(() => {
    deleteLocal();
    setSummary(null);
  }, []);

  /**
   * Close the weekend and show whatever it left on the desk. A weekend the
   * player never opened (simulated from the desk) shows its result first, since
   * nothing else on screen told it.
   */
  const finishWeekend = useCallback(
    (options) => {
      const career = careerRef.current;
      if (!career) return;
      const { stops } = closeWeekend(career, contextRef.current, { interactive: true });
      setWeekendOpen(false);
      if (needsAdvance(career)) go("today");
      const index = career.season.results.length - 1;
      const result = options?.showResult === true && index >= 0 ? [{ type: "race", index }] : [];
      pushMoments([...result, ...momentsFromStops(career, stops)]);
      bump();
      persist();
    },
    [bump, go, persist, pushMoments],
  );

  /** Simulate the next weekend without opening it. */
  const quickWeekend = useCallback(() => {
    const career = careerRef.current;
    if (!career || career.ended || needsAdvance(career)) return;
    simulateWeekend(career);
    finishWeekend({ showResult: true });
  }, [finishWeekend]);

  const finishPassage = useCallback(() => {
    setPassage(null);
    pushMoments(passage.notices);
  }, [passage, pushMoments]);

  // RF-CAR-03. Both the winter break and a new job go through the same gate.
  // Do not close the winter, sign the job or overwrite the save on cancel.
  const requestSeason = useCallback(async (teamId) => {
    const career = careerRef.current;
    if (!career) return;
    const year = career.year + 1;
    const context = contextRef.current;
    const pack = await ensureSeasonPack(context, year);
    if (careerRef.current !== career || career.year + 1 !== year) return;
    if (!pack && hasSeasonPack(year)) {
      setNote(t("No se pudo cargar la temporada. Vuelve a intentarlo.", "Season could not be loaded. Please try again."));
      return;
    }
    const confirm = calendar => {
      setPendingSeason(null);
      if (careerRef.current !== career || career.year + 1 !== year) return;
      act(c => c.ended
        ? acceptJob(context, c, teamId, {simulateWeekend, closeWeekend}, calendar)
        : startNextSeason(context, c, {teamId, interactive:true, calendar}));
      setMoments([{ type:"new-season" }]);
      go("today");
      ensureSeasonPack(context, year + 1);
    };
    if (career.spectator || career.customSeason) return confirm(null);
    const world = pack ? seasonWorld(context, year, career.seed)
      : {year, generated:true, races:career.world.races};
    setPendingSeason({world, confirm});
  }, [act, go]);

  /** The Continue button: whatever comes next in the season. */
  const advance = useCallback((step) => {
    const career = careerRef.current;
    if (!career || passage) return;
    const action = nextAction(career);
    if (action.kind === "calendar") {
      // RF-CAR-03, RF-INB-01/02. Persist the actual stop immediately. Playback
      // only delays presentation, never the simulation or a pending decision.
      const from = career.interval.today;
      const stops = act(c => advanceInterval(c, step));
      const to = career.interval.today;
      if (section.id !== "agenda" && section.id !== "today") go("agenda");
      const notices = momentsFromStops(career, stops);
      if (from === to || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) pushMoments(notices);
      else setPassage({ from, to, notices, race: action.race });
    } else if (action.kind === "race") {
      act((c) => startWeekend(c));
      setWeekendOpen(true);
    } else if (action.kind === "review") {
      pushMoments([{ type: "review" }]);
    } else if (action.kind === "new-season") {
      requestSeason();
    } else if (action.kind === "ended") {
      pushMoments([{ type: "ended" }]);
    }
  }, [act, go, pushMoments, requestSeason, section.id, passage]);

  const toOffseason = useCallback(() => {
    const result = act((c) => openOffseason(c, { interactive: true }));
    // Warm the next season's pack while the player is in the off-season screens.
    if (careerRef.current) ensureSeasonPack(contextRef.current, careerRef.current.year + 1);
    return result;
  }, [act]);

  const takeJob = requestSeason;

  const career = careerRef.current;
  const value = useMemo(
    () => ({
      career,
      version,
      engine: contextRef.current,
      act,
      bump,
      persist,
      go,
      section,
      sheet,
      setSheet,
      moments,
      setMoments,
      pushMoments,
      weekendOpen,
      setWeekendOpen,
      finishWeekend,
      quickWeekend,
      advance,
      toOffseason,
      takeJob,
      leave,
      saveState,
      unread: career ? unreadCount(career) : 0,
      enterCareer,
      talk,
      openTalk,
      closeTalk,
      backTo,
    }),
    [backTo, career, version, act, bump, persist, go, section, sheet, moments, pushMoments, weekendOpen, finishWeekend, quickWeekend, advance, toOffseason, takeJob, leave, saveState, enterCareer, talk, openTalk, closeTalk],
  );

  if (!ready) {
    return (
      <main className="mn-root mn-root--loading">
        <div className="mn-cut" aria-hidden="true" />
        <p className="mn-loading">{t("Cargando la historia de la Fórmula 1", "Loading Formula 1 history")}</p>
      </main>
    );
  }

  const team = career?.world.teams[career.teamId];
  return (
    <ManagerContext.Provider value={value}>
      <main className={`mn-root mn-root--${screen}`} style={team ? { "--team": team.color, "--team2": team.color2 } : undefined} data-testid="manager-root">
        <div className="mn-cut" aria-hidden="true" />
        {screen === "setup" || !career ? (
          <Setup
            backTo={backTo}
            engine={contextRef.current}
            summary={summary}
            fallbackMode={fallbackMode}
            onStart={start}
            onResume={resume}
            onDelete={removeSave}
            onImported={enterLoaded}
          />
        ) : (
          <React.Suspense fallback={<p className="mn-loading">{t("Abriendo la fábrica", "Opening the factory")}</p>}>
            <Hub backTo={backTo} fallbackMode={fallbackMode} />
          </React.Suspense>
        )}
        {passage && <CalendarPassage {...passage} onFinish={finishPassage} />}
        {pendingSeason && <React.Suspense fallback={<p className="mn-toast" role="status">{t("Cargando calendario…","Loading calendar…")}</p>}>
          <CareerCalendar winter world={pendingSeason.world} onApply={pendingSeason.confirm} onClose={()=>setPendingSeason(null)}/>
        </React.Suspense>}
        {note && (
          <div className="mn-toast" role="status">
            <span>{note}</span>
            <button type="button" onClick={() => setNote(null)}>{t("Entendido", "Got it")}</button>
          </div>
        )}
        {error && (
          <div className="mn-toast mn-toast--bad" role="alert">
            <span>{error === "load" ? t("No se pudo cargar la partida guardada.", "The saved career could not be loaded.") : t("Algo ha fallado al crear la partida.", "Something went wrong creating the career.")}</span>
            <button type="button" onClick={() => setError(null)}>
              OK
            </button>
          </div>
        )}
      </main>
    </ManagerContext.Provider>
  );
};

export default OvercutManager;
