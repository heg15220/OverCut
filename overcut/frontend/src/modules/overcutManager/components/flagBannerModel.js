/**
 * The flag banner over the live race, pure (no React): FLAG-HUD (2026-12-08; F1M24-GAMEPLAY §2.11-2.12
 * flag-header-sectors, event-banners, sc-pose-from-sim; RF-SIM-10, RF-3D-04, RNF-07, RNF-08, RNF-09, SRS §6.2).
 *
 * One broadcast graphic for race control's flags: a local yellow (by sector and corner), a double yellow,
 * the safety car (with the engine's phase), "safety car in this lap", the VSC, "VSC ending", the red flag
 * and the green flag when a neutralisation ends. The view only reads what the engine said (the neutralisation
 * windows of raceClock, snapshot.sc / snapshot.vsc, state.yellowZones and the yellow / red / restart events);
 * nothing here changes the race (RNF-05).
 *
 *   flagCandidatesOf(input)   every flag that holds at race time `tau`, each with its priority
 *   flagBannerOf(input)       the one on air (the highest priority of hud.json flagBanner.priority), or null
 *   flagStyleOf(banner)       the CSS custom properties the component sets (colours by reference, timings)
 *
 * Era rules (SRS §6.2, rules.raceControl): no safety car before 1993, no VSC before 2015; the red flag and
 * the yellows in every era. Every choice (kinds shown, priorities, colours, the green's hold) is in
 * data/balance/hud.json `flagBanner`.
 */

import HUD from "../data/balance/hud.json";
import { bt } from "./broadcastTexts";
import { scPhaseLabel } from "./hudSafetyCar";
import { yellowSectorOf } from "./tower";

export const FLAG_BANNER = HUD.flagBanner;

export const FLAG_KINDS = ["red", "scInThisLap", "sc", "vscEnding", "vsc", "doubleYellow", "yellow", "green"];

const finite = (value) => Number.isFinite(value);
const scAllowed = (rules) => Boolean(rules?.raceControl?.safetyCar);
const vscAllowed = (rules) => Boolean(rules?.raceControl?.vsc);
const on = (kind, hud) => Boolean(hud.flagBanner?.enabled) && (hud.flagBanner.kinds || []).includes(kind);
const priorityOf = (kind, hud) => hud.flagBanner.priority?.[kind] ?? 0;

/** The kind of a neutralisation window: "red", "vsc" or "sc", or null when its era has no such thing. */
const windowKind = (window, rules) => {
  if (!window) return null;
  if (window.red) return "red";
  if (window.virtual) return vscAllowed(rules) ? "vsc" : null;
  return scAllowed(rules) ? "sc" : null;
};

/** When the yellows that hold now were shown: the latest yellow event of each zone's corner, the earliest of those. */
const yellowSince = (zones, events, timeOf, tau) => {
  let since = null;
  zones.forEach((zone) => {
    let at = null;
    events.forEach((event) => {
      if (!event || event.type !== "yellow" || event.corner !== zone.corner) return;
      const time = timeOf(event);
      if (finite(time) && time <= tau && (at === null || time > at)) at = time;
    });
    if (at !== null && (since === null || at < since)) since = at;
  });
  return since;
};

/**
 * Every flag that holds at race time `tau`, highest priority first. Input:
 *   rules        rulesOf(era, year): raceControl.safetyCar / raceControl.vsc
 *   tau          race time of the pictures
 *   window       the neutralisation under way {from, to, virtual, red} (raceClock), or null
 *   windows      every neutralisation window of the race (for the green when one ends)
 *   phase        the engine's safety-car phase (hudSafetyCar.scPhaseOf), or null
 *   inThisLap    hudSafetyCar.scInThisLap
 *   vscEnding    hudSafetyCar.vscEnding
 *   red          a red flag holds (a red window, or a red event not yet restarted in the quick mode)
 *   redSince     race time of that red flag (quick mode; the window's own `from` otherwise)
 *   restartAt    race time of the last restart after a red flag (quick mode), or null
 *   yellows      the local yellows that hold now (state.yellowZones: corner, sector, double, s)
 *   events       the engine's visible events (for the time a yellow was shown)
 *   timeOf       race time of an event
 *   circuit      the circuit (sectors, corners) for a yellow's sector when the engine gives none
 *   lapAt        the leader's lap at a race time (for "since lap N"), or null
 *   finished     the leader has the chequered flag: no banner any more
 */
export const flagCandidatesOf = ({
  rules = null,
  tau = 0,
  window = null,
  windows = [],
  phase = null,
  inThisLap = false,
  vscEnding = false,
  red = false,
  redSince = null,
  restartAt = null,
  yellows = [],
  events = [],
  timeOf = (event) => event?.t ?? event?.at ?? null,
  circuit = null,
  lapAt = null,
  finished = false,
  hud = HUD,
} = {}) => {
  if (!hud.flagBanner?.enabled || finished) return [];
  const out = [];
  const lapOf = (time) => (finite(time) && typeof lapAt === "function" ? lapAt(time) ?? null : null);
  const push = (kind, since, detail = {}) => {
    if (!on(kind, hud)) return;
    out.push({ kind, since: finite(since) ? since : null, sinceLap: hud.flagBanner.sinceLap ? lapOf(since) : null, priority: priorityOf(kind, hud), detail });
  };

  const live = windowKind(window, rules);
  if (red || live === "red") push("red", live === "red" ? window.from : redSince);
  if (live === "sc") {
    if (inThisLap) push("scInThisLap", window.from, { phase: "IN_THIS_LAP" });
    push("sc", window.from, { phase });
  }
  if (live === "vsc") {
    if (vscEnding) push("vscEnding", window.from);
    push("vsc", window.from);
  }

  const zones = Array.isArray(yellows) ? yellows.filter(Boolean) : [];
  if (zones.length) {
    const sectors = [...new Set(zones.map((zone) => yellowSectorOf(circuit, zone)).filter((value) => value !== null))].sort((a, b) => a - b);
    const corners = [...new Set(zones.map((zone) => zone.corner).filter((value) => value !== undefined && value !== null))].sort((a, b) => a - b);
    const since = yellowSince(zones, events, timeOf, tau);
    push(zones.some((zone) => zone.double) ? "doubleYellow" : "yellow", since, { sectors, corners });
  }

  // The green: race control ends a neutralisation (a window closes, or the quick mode's restart after a red).
  if (!red && !live) {
    let end = null;
    let after = null;
    (windows || []).forEach((item) => {
      const kind = windowKind(item, rules);
      if (!kind || !finite(item.to) || item.to > tau || !(hud.flagBanner.greenAfter || []).includes(kind)) return;
      if (end === null || item.to > end) {
        end = item.to;
        after = kind;
      }
    });
    if (finite(restartAt) && restartAt <= tau && (hud.flagBanner.greenAfter || []).includes("red") && (end === null || restartAt > end)) {
      end = restartAt;
      after = "red";
    }
    if (end !== null && tau - end <= hud.flagBanner.greenHoldSimSec) push("green", end, { after });
  }

  return out.sort((a, b) => b.priority - a.priority);
};

const sectorWords = (sectors) => (sectors.length ? `${sectors.length === 1 ? bt("flagSector") : bt("flagSectors")} ${sectors.join(" · ")}` : "");
const cornerWords = (corners) => corners.map((corner) => `${bt("flagTurn")}${corner}`).join(" ");

/** The words of a flag: { tag, title, line, chips, code }. */
export const flagWordsOf = (candidate) => {
  const d = candidate.detail || {};
  const chips = [];
  let line = "";
  let code = "";
  switch (candidate.kind) {
    case "yellow":
    case "doubleYellow":
      if (d.sectors?.length) chips.push(sectorWords(d.sectors));
      if (d.corners?.length) chips.push(cornerWords(d.corners));
      line = candidate.kind === "doubleYellow" ? bt("flagDoubleYellowLine") : bt("flagYellowLine");
      code = candidate.kind === "doubleYellow" ? "YY" : "Y";
      break;
    case "sc":
      line = (scPhaseLabel(d.phase) || bt("flagScLine")).replace(/^./, (c) => c.toUpperCase());
      code = "SC";
      break;
    case "scInThisLap":
      line = bt("flagScInThisLapLine");
      code = "SC";
      break;
    case "vsc":
      line = bt("flagVscLine");
      code = "VSC";
      break;
    case "vscEnding":
      line = bt("flagVscEndingLine");
      code = "VSC";
      break;
    case "red":
      line = bt("flagRedLine");
      code = "R";
      break;
    case "green":
      line = d.after === "red" ? bt("flagGreenAfterRed") : d.after === "vsc" ? bt("flagGreenAfterVsc") : bt("flagGreenAfterSc");
      code = "G";
      break;
    default:
      break;
  }
  return { tag: bt("flagRaceControl"), title: bt(`flagTitle_${candidate.kind}`), line, chips, code, since: Number.isInteger(candidate.sinceLap) ? `${bt("flagSinceLap")} ${candidate.sinceLap}` : "" };
};

/**
 * The flag banner on air at `tau`, or null: the highest-priority candidate with its words and a key that
 * changes only when the flag itself changes (its kind and the moment it was shown), so the component plays its
 * entrance once per flag and not per frame.
 */
export const flagBannerOf = (input = {}) => {
  const [top] = flagCandidatesOf(input);
  if (!top) return null;
  const words = flagWordsOf(top);
  return {
    kind: top.kind,
    key: `${top.kind}:${top.since === null ? "-" : Math.round(top.since * 1000)}`,
    priority: top.priority,
    since: top.since,
    sinceLap: top.sinceLap,
    active: top.kind !== "green",
    ...words,
  };
};

/** The CSS custom properties of a banner: its flag colour (a reference to a theme variable) and hud.json motion. */
export const flagStyleOf = (banner, hud = HUD) => {
  if (!banner) return {};
  const spec = hud.flagBanner;
  const colour = spec.colorVar?.[banner.kind];
  const motion = spec.motion;
  return {
    "--fb-flag": colour ? `var(${colour})` : "var(--mn-accent)",
    "--fb-enter": `${motion.enterMs}ms`,
    "--fb-exit": `${motion.exitMs}ms`,
    // HUD-R: one attention beat after the entrance, then the plate holds still (no loops).
    "--fb-beat": `${motion.beatMs}ms`,
  };
};
