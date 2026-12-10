/**
 * HUD-R (docs/manager/INCIDENTS.md §7; RNF-09): which icon of components/icons.js stands for each tower mark and
 * each event banner. One family (grid 24, stroke 1.6); the words always go with the icon (title or text).
 */

import {
  IconAlert, IconArrowUp, IconBrakes, IconCrash, IconDebris, IconEngineSmoke, IconFire, IconFlag, IconFlagWave, IconFrontWing, IconGauge, IconGearbox, IconLap,
  IconPenalty, IconPit, IconPuncture, IconRadio, IconRearWing, IconRetired, IconSpin, IconSteam, IconSuspension, IconTimer, IconWrench,
} from "./icons";
import { SMOKE } from "./incidentModel";

/** The tower's marks (incidentModel.rowMarkOf kinds). */
export const MARK_ICON = {
  retired: IconRetired,
  crash: IconCrash,
  failure: IconEngineSmoke,
  spin: IconSpin,
  off: IconDebris,
  limp: IconSuspension,
  contact: IconCrash,
  damage: IconFrontWing,
  penalty: IconPenalty,
  investigation: IconAlert,
  pit: IconPit,
  fastest: IconTimer,
};

/** A failing component's icon: the engine's smoke, the gearbox's gate, the brake disc, the electrics' gauge. */
const COMPONENT_ICON = {
  engine: IconEngineSmoke,
  ice: IconEngineSmoke,
  tc: IconEngineSmoke,
  mguh: IconEngineSmoke,
  cooling: IconSteam,
  mguk: IconGauge,
  es: IconGauge,
  ce: IconGauge,
  electrics: IconGauge,
  gearbox: IconGearbox,
  hydraulics: IconWrench,
  brakes: IconBrakes,
  suspension: IconSuspension,
  fuel: IconGauge,
};

/** The smoke the engine says (§3.1 kinds) wins over the component: steam, oil, fire, brake smoke. */
const SMOKE_ICON = { [SMOKE.steam]: IconSteam, [SMOKE.oil]: IconEngineSmoke, [SMOKE.fire]: IconFire, [SMOKE.brakes]: IconBrakes };

/** A lost part's icon. */
const PART_ICON = { frontWing: IconFrontWing, rearWing: IconRearWing, floor: IconDebris };

export const failureIconOf = ({ component, smoke } = {}) => SMOKE_ICON[smoke] || COMPONENT_ICON[component] || IconWrench;

/** The icon of an event banner (hudBanners kinds), from what it says. */
export const bannerIconOf = (banner) => {
  if (!banner) return null;
  const d = banner.detail || {};
  switch (banner.kind) {
    case "pass":
      return IconArrowUp;
    case "mistake":
      return d.mistake === "spin" ? IconSpin : d.mistake === "wide" ? IconDebris : IconBrakes;
    case "contact":
    case "crash":
      return IconCrash;
    case "investigation":
      return IconAlert;
    case "penalty":
      return IconPenalty;
    case "fastest":
      return IconTimer;
    case "drs":
      return IconRearWing;
    case "lapsToGo":
      return IconLap;
    case "lastLap":
      return IconFlag;
    case "raceControl":
      return IconFlagWave;
    case "damage":
      return (d.part && (PART_ICON[d.part] || (/^wheel_/.test(d.part) ? IconPuncture : null))) || IconFrontWing;
    case "failure":
      return failureIconOf(d);
    case "dnf":
      return d.reason === "mechanical" ? failureIconOf(d) : d.reason === "accident" || d.reason === "collision" ? IconCrash : IconRetired;
    default:
      return IconRadio;
  }
};

/** The tone of a banner: the colour family of its icon and its rule (the title stays in bone). */
export const bannerToneOf = (banner) =>
  ({ crash: "neg", contact: "neg", penalty: "neg", dnf: "neg", failure: "neg", damage: "warn", mistake: "warn", investigation: "warn", fastest: "best", drs: "pos" })[banner?.kind] || "accent";
