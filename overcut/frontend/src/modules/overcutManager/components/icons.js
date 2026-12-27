/**
 * OverCut Manager's own line icons (DESIGN.md, "Iconography").
 *
 * One grid (24 x 24), one stroke (1.6, round caps and joins), no fills except
 * where a shape is a solid signal (the save dot, the play triangle). Drawn for
 * this game - a helmet for drivers, a tyre for the car, a pit board for the
 * calendar - not copied from any icon set. Every icon takes `currentColor`, so
 * it wears the text role of the label next to it, and `size` in px (16 in
 * tables and buttons, 18 in the rail).
 */

import React from "react";

const make = (name, body) => {
  const Icon = ({ size = 18, className = "", title, ...rest }) => (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`mn-ico ${className}`.trim()}
      aria-hidden={title ? undefined : "true"}
      role={title ? "img" : undefined}
      focusable="false"
      {...rest}
    >
      {title && <title>{title}</title>}
      {body}
    </svg>
  );
  Icon.displayName = `Icon${name}`;
  return Icon;
};

/** The pit garage: a roof over a door. */
export const IconHome = make("Home", (
  <>
    <path d="M3.5 10.5 12 4l8.5 6.5" />
    <path d="M5.5 9v10.5h13V9" />
    <path d="M9.5 19.5v-5h5v5" />
  </>
));

export const IconInbox = make("Inbox", (
  <>
    <rect x="3.5" y="5.5" width="17" height="13" rx="1.5" />
    <path d="m4 7 8 6 8-6" />
  </>
));

/** A helmet in profile, visor down. */
export const IconHelmet = make("Helmet", (
  <>
    <path d="M4 15.5c0-5.2 3.6-9 8.6-9 4.3 0 7.4 3.2 7.4 7.6v3.4H8.5" />
    <path d="M4 15.5c0 1.7 1.3 3 3 3h1.5" />
    <path d="M11.5 11h8.3" />
  </>
));

/** A tyre seen from the side: the car and its development. */
export const IconTyre = make("Tyre", (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 3.5v5.3M12 15.2v5.3M3.5 12h5.3M15.2 12h5.3" />
  </>
));

export const IconTransfer = make("Transfer", (
  <>
    <path d="M4 8.5h14" />
    <path d="m14.5 5 3.5 3.5-3.5 3.5" />
    <path d="M20 15.5H6" />
    <path d="M9.5 12 6 15.5 9.5 19" />
  </>
));

/** A headset: the people on the pit wall and in the factory. */
export const IconHeadset = make("Headset", (
  <>
    <path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2" />
    <rect x="3.5" y="13" width="4" height="6" rx="1" />
    <rect x="16.5" y="13" width="4" height="6" rx="1" />
    <path d="M18.5 19c0 1.2-1.6 2-4 2h-2" />
  </>
));

export const IconTrophy = make("Trophy", (
  <>
    <path d="M7.5 4.5h9v4a4.5 4.5 0 0 1-9 0z" />
    <path d="M7.5 6.5H4.5c0 2.5 1.3 4 3.4 4.2M16.5 6.5h3c0 2.5-1.3 4-3.4 4.2" />
    <path d="M12 13v3.5M8.5 19.5h7M9.5 19.5l.7-3h3.6l.7 3" />
  </>
));

/** A pit board with the round on it. */
export const IconCalendar = make("Calendar", (
  <>
    <rect x="4" y="5.5" width="16" height="14" rx="1.5" />
    <path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5" />
    <path d="M8 14h3M8 16.5h6" />
  </>
));

export const IconBriefcase = make("Briefcase", (
  <>
    <rect x="3.5" y="7.5" width="17" height="11.5" rx="1.5" />
    <path d="M9 7.5V5.5h6v2M3.5 12.5h17" />
  </>
));

export const IconSave = make("Save", (
  <>
    <path d="M5.5 4.5h10l3 3v12h-13z" />
    <path d="M8.5 4.5v4h6v-4M8.5 19.5v-5h7v5" />
  </>
));

export const IconDownload = make("Download", (
  <>
    <path d="M12 4.5v10" />
    <path d="m8 10.5 4 4 4-4" />
    <path d="M5 19.5h14" />
  </>
));

export const IconExit = make("Exit", (
  <>
    <path d="M10 4.5H5.5v15H10" />
    <path d="M14 8l4 4-4 4M18 12H9.5" />
  </>
));

export const IconMore = make("More", (
  <>
    <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </>
));

export const IconPlay = make("Play", <path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none" />);

export const IconFastForward = make("FastForward", (
  <>
    <path d="M4.5 6.5 11 12l-6.5 5.5z" />
    <path d="M12.5 6.5 19 12l-6.5 5.5z" />
  </>
));

export const IconChevronRight = make("ChevronRight", <path d="m9.5 6 6 6-6 6" />);
export const IconChevronLeft = make("ChevronLeft", <path d="m14.5 6-6 6 6 6" />);
export const IconClose = make("Close", <path d="M6 6l12 12M18 6 6 18" />);

/** The rail's collapse handle: a panel with its edge. */
export const IconRail = make("Rail", (
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M9 4.5v15" />
  </>
));

export const IconGauge = make("Gauge", (
  <>
    <path d="M4 16.5a8 8 0 1 1 16 0" />
    <path d="m12 16.5 4-5" />
    <path d="M6.5 16.5h.01M17.5 16.5h.01" />
  </>
));

export const IconAlert = make("Alert", (
  <>
    <path d="M12 4 21 19.5H3z" />
    <path d="M12 10v4.5M12 17h.01" />
  </>
));

export const IconRain = make("Rain", (
  <>
    <path d="M7 14.5a4 4 0 0 1 .6-8 5 5 0 0 1 9.4 1.5 3.3 3.3 0 0 1 0 6.5z" />
    <path d="m8.5 17.5-1 2M12.5 17.5l-1 2M16.5 17.5l-1 2" />
  </>
));

export const IconWallet = make("Wallet", (
  <>
    <path d="M4.5 7.5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z" />
    <path d="M4.5 7.5 15 4.5v3" />
    <path d="M15.5 13.5h4" />
  </>
));

/** Chequered flag: results and the weekend. */
export const IconFlag = make("Flag", (
  <>
    <path d="M5.5 20.5v-16" />
    <path d="M5.5 4.5h13v9h-13" />
    <path d="M9.8 4.5v9M14.2 4.5v9M5.5 9h13" />
  </>
));

export const IconClock = make("Clock", (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>
));

export const IconRadio = make("Radio", (
  <>
    <circle cx="12" cy="12" r="2" />
    <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" />
  </>
));

export const IconCheck = make("Check", <path d="m5 12.5 4.5 4.5L19 7.5" />);

export const IconArrowUp = make("ArrowUp", <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />);
export const IconArrowDown = make("ArrowDown", <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />);

/** Every icon, for the DESIGN.md inventory and a quick visual check. */
export const ICONS = {
  IconHome, IconInbox, IconHelmet, IconTyre, IconTransfer, IconHeadset, IconTrophy, IconCalendar, IconBriefcase,
  IconSave, IconDownload, IconExit, IconMore, IconPlay, IconFastForward, IconChevronRight, IconChevronLeft, IconClose,
  IconRail, IconGauge, IconAlert, IconRain, IconWallet, IconFlag, IconClock, IconRadio, IconCheck, IconArrowUp, IconArrowDown,
};

/* ---- Added for the setup, inbox and moments (append-only block) ---- */

export const IconArrowRight = make("ArrowRight", <path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" />);
export const IconArrowLeft = make("ArrowLeft", <path d="M19 12H5M10.5 6.5 5 12l5.5 5.5" />);

export const IconUpload = make("Upload", (
  <>
    <path d="M12 15.5v-11" />
    <path d="m8 8.5 4-4 4 4" />
    <path d="M5 19.5h14" />
  </>
));

export const IconTrash = make("Trash", (
  <>
    <path d="M4.5 7h15M9.5 7V4.5h5V7" />
    <path d="M6.5 7l1 12.5h9l1-12.5" />
    <path d="M10.5 10.5v6M13.5 10.5v6" />
  </>
));

export const IconCopy = make("Copy", (
  <>
    <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" />
    <path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" />
  </>
));

/** Leaves the game for another site (sources). */
export const IconExternal = make("External", (
  <>
    <path d="M13.5 4.5h6v6M19.5 4.5 11 13" />
    <path d="M17.5 14v5.5h-13v-13H10" />
  </>
));

export const IconShuffle = make("Shuffle", (
  <>
    <path d="M4 7.5h3.5c4 0 5 9 9 9H20M4 16.5h3.5c1.6 0 2.7-1.4 3.6-3M13 10.5c.9-1.6 2-3 3.5-3H20" />
    <path d="m17.5 5 2.5 2.5-2.5 2.5M17.5 14l2.5 2.5-2.5 2.5" />
  </>
));

export const IconPlus = make("Plus", <path d="M12 5v14M5 12h14" />);

/** An open book: what really happened (history events). */
export const IconBook = make("Book", (
  <>
    <path d="M12 6.5c-2-1.5-4.5-2-7.5-2v13c3 0 5.5.5 7.5 2 2-1.5 4.5-2 7.5-2v-13c-3 0-5.5.5-7.5 2z" />
    <path d="M12 6.5v13" />
  </>
));

/** Two branching paths: a decision on the desk. */
export const IconFork = make("Fork", (
  <>
    <path d="M12 20.5v-6.5M12 14 6.5 8.5M12 14l5.5-5.5" />
    <path d="M4 10.5V6h4.5M20 10.5V6h-4.5" />
  </>
));

/** A padlock: history fixed (strict mode). */
export const IconLock = make("Lock", (
  <>
    <rect x="5" y="10.5" width="14" height="9.5" rx="1.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14v2.5" />
  </>
));

/** Diverging lines: history as a starting point (free mode). */
export const IconBranch = make("Branch", (
  <>
    <circle cx="6.5" cy="5.5" r="1.8" />
    <circle cx="6.5" cy="18.5" r="1.8" />
    <circle cx="17.5" cy="8.5" r="1.8" />
    <path d="M6.5 7.3v9.4M17.5 10.3c0 4-6 3.2-9.6 6.6" />
  </>
));

export const ICONS_SETUP = { IconArrowRight, IconArrowLeft, IconUpload, IconTrash, IconCopy, IconExternal, IconShuffle, IconPlus, IconBook, IconFork, IconLock, IconBranch };
/* IconWrench and IconStar come from the blocks below (other screens added them first in parallel). */

/* ---- Race weekend and live sessions (appended for Weekend.js, SessionLive.js, LiveRace.js, Broadcast.js) */

export const IconPause = make("Pause", (
  <>
    <path d="M9 6v12M15 6v12" />
  </>
));

/** Skip to the next event: a play triangle against a stop bar. */
export const IconNextEvent = make("NextEvent", (
  <>
    <path d="M6 6.5 14 12l-8 5.5z" />
    <path d="M18 6v12" />
  </>
));

/** One lap: a loop with its arrow. */
export const IconLap = make("Lap", (
  <>
    <path d="M19 12a7 7 0 1 1-2.05-4.95" />
    <path d="M17.5 3.5v3.8h-3.8" />
  </>
));

/** The broadcast camera. */
export const IconCamera = make("Camera", (
  <>
    <rect x="3.5" y="7" width="12" height="10" rx="1.5" />
    <path d="m15.5 10.5 5-3v9l-5-3" />
  </>
));

export const IconThermometer = make("Thermometer", (
  <>
    <path d="M10 14.2V5.5a2 2 0 1 1 4 0v8.7a3.5 3.5 0 1 1-4 0z" />
    <path d="M12 9v6.5" />
  </>
));

export const IconDroplet = make("Droplet", <path d="M12 4.5s5.5 6 5.5 9.5a5.5 5.5 0 0 1-11 0c0-3.5 5.5-9.5 5.5-9.5z" />);

export const IconSun = make("Sun", (
  <>
    <circle cx="12" cy="12" r="3.5" />
    <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6" />
  </>
));

/** Sun behind a small cloud: broken cover. */
export const IconSunCloud = make("SunCloud", (
  <>
    <path d="M12.2 6.2a3.6 3.6 0 0 0-6 4M9 1.8v1.7M2.4 8.4h1.7M4.3 3.7l1.2 1.2M13.7 3.7l-1.2 1.2" />
    <path d="M9.4 19.5a3.3 3.3 0 0 1-.3-6.6 4.8 4.8 0 0 1 9.2 1.1 2.8 2.8 0 0 1-.2 5.5z" />
  </>
));

export const IconCloud = make("Cloud", <path d="M7 18.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.3 3.4 3.4 0 0 1-.2 6.7z" />);

/** A stopwatch: fastest lap. */
export const IconTimer = make("Timer", (
  <>
    <circle cx="12" cy="13.5" r="7" />
    <path d="M12 10v3.5l2 1.5M10 3.5h4M12 3.5v3" />
  </>
));


/* Appended for the data screens (Market shortlist, Office facilities). */

const STAR = "M12 4.5l2.3 4.7 5.2.8-3.8 3.7.9 5.2-4.6-2.4-4.6 2.4.9-5.2-3.8-3.7 5.2-.8z";
const IconStarOutline = make("Star", <path d={STAR} />);
const IconStarFilled = make("StarFilled", <path d={STAR} fill="currentColor" />);

/** A five-point star, outline; `filled` for a shortlisted driver. */
export const IconStar = ({ filled = false, ...rest }) => (filled ? <IconStarFilled {...rest} /> : <IconStarOutline {...rest} />);

/** A wrench, for repairs. */
export const IconWrench = make("Wrench", (
  <path d="M14.5 5.2a4 4 0 0 0-4.9 5.1L4.5 15.4a1.5 1.5 0 0 0 0 2.1l2 2a1.5 1.5 0 0 0 2.1 0l5.1-5.1a4 4 0 0 0 5.1-4.9l-2.4 2.4-2.6-.6-.6-2.6z" />
));

/** Up a level: a chevron over a bar. */
export const IconLevelUp = make("LevelUp", (
  <>
    <path d="M7 11l5-5 5 5" />
    <path d="M7 17h10" />
  </>
));

/* ---- Race incidents (HUD-R, docs/manager/INCIDENTS.md §7): the tower marks, the banners, the damage map ---- */
/* Same family: grid 24, stroke 1.6, round caps; a car is always seen from above, nose up, like the damage map. */

/** A spin: the car turned across a loop with its two arrows. */
export const IconSpin = make("Spin", (
  <>
    <path d="M18.5 9a7 7 0 0 0-12.4-1.6" />
    <path d="M5.5 4.5v3.2h3.2" />
    <path d="M5.5 15a7 7 0 0 0 12.4 1.6" />
    <path d="M18.5 19.5v-3.2h-3.2" />
    <rect x="10" y="9" width="4" height="6" rx="1.2" transform="rotate(35 12 12)" />
  </>
));

/** A crash: the nose into the barrier, with the hit's lines. */
export const IconCrash = make("Crash", (
  <>
    <path d="M19.5 4v16" />
    <path d="M3.5 9.5h7l3 2.5-3 2.5h-7z" />
    <path d="m15 7 2 1.8M15.5 12h2M15 17l2-1.8" />
  </>
));

/** The front wing from above: the plane, its end plates and the nose. */
export const IconFrontWing = make("FrontWing", (
  <>
    <path d="M3.5 15.5h17" />
    <path d="M3.5 12.5v5M20.5 12.5v5" />
    <path d="M10.5 15.5 11 5.5h2l.5 10" />
  </>
));

/** The rear wing from behind: the plane on its pylon between the end plates. */
export const IconRearWing = make("RearWing", (
  <>
    <path d="M4.5 6.5h15v3.5h-15z" />
    <path d="M4.5 5v10M19.5 5v10" />
    <path d="M12 10v9.5M9 19.5h6" />
  </>
));

/** A suspension corner: the wishbones from the chassis to the upright, and the wheel. */
export const IconSuspension = make("Suspension", (
  <>
    <path d="M3.5 6.5v11" />
    <path d="m3.5 8 9 2M3.5 16l9-2" />
    <path d="M12.5 8.5v7" />
    <rect x="14.5" y="5" width="5.5" height="14" rx="2" />
  </>
));

/** A puncture: the tyre flat on the ground, the nail in it. */
export const IconPuncture = make("Puncture", (
  <>
    <path d="M4.5 17.5a7.5 7.5 0 1 1 15 0" />
    <path d="M3 19.5h18" />
    <path d="M9.5 17.5a2.5 2.5 0 0 1 5 0" />
    <path d="m15.5 6.5 2.5-2.5M16.5 9l-1.8-1.8" />
  </>
));

/** Engine smoke: the block and the oil's dense puffs over it. */
export const IconEngineSmoke = make("EngineSmoke", (
  <>
    <path d="M4.5 13.5h11v6h-11zM7.5 13.5v-2h5v2M15.5 15.5h3v2h-3" />
    <path d="M9 9.5a2.2 2.2 0 1 1 3.4-2.6 2.4 2.4 0 1 1 3.6 2.6" />
  </>
));

/** Steam: the cooling's white plumes rising. */
export const IconSteam = make("Steam", (
  <>
    <path d="M8 19.5c-1.6-1.6 1.6-3.2 0-4.8s1.6-3.2 0-4.8" />
    <path d="M12 17.5c-1.6-1.6 1.6-3.2 0-4.8s1.6-3.2 0-4.8S13.6 4.7 12 3.1" />
    <path d="M16 19.5c-1.6-1.6 1.6-3.2 0-4.8s1.6-3.2 0-4.8" />
  </>
));

/** Fire: one flame with its core. */
export const IconFire = make("Fire", (
  <>
    <path d="M12 3.5c.6 3 5.5 5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.7 1.4-4.3 2.6-5.4.2 1.8 1 2.9 2.2 3.2-.4-3 .1-5.8.7-8.3z" />
    <path d="M10.5 16.5a1.5 1.5 0 0 0 3 0c0-1.2-1.5-2.5-1.5-2.5s-1.5 1.3-1.5 2.5z" />
  </>
));

/** The gearbox: the gate of the shift. */
export const IconGearbox = make("Gearbox", (
  <>
    <path d="M6 7v10M12 7v10M18 7v5M6 12h12" />
    <circle cx="6" cy="5.5" r="1.5" />
    <circle cx="12" cy="5.5" r="1.5" />
    <circle cx="18" cy="5.5" r="1.5" />
  </>
));

/** The brakes: the disc, its bell and the caliper. */
export const IconBrakes = make("Brakes", (
  <>
    <circle cx="11" cy="13" r="7" />
    <circle cx="11" cy="13" r="2.2" />
    <path d="M15.5 4.5a8.8 8.8 0 0 1 4 4.5" />
  </>
));

/** A marshal at the post with the flag waved. */
export const IconMarshal = make("Marshal", (
  <>
    <circle cx="8" cy="5.5" r="2" />
    <path d="M8 9v6.5M8 15.5l-2.5 4.5M8 15.5l2.5 4.5M8 11 12.5 7" />
    <path d="M12.5 7V3.5M12.5 3.5h7v5h-7" />
  </>
));

/** One flag on its pole: a marshal's yellow, the red, the green. */
export const IconFlagWave = make("FlagWave", (
  <>
    <path d="M6 20.5v-16" />
    <path d="M6 4.5c3-1.5 5 1.5 8 0s4 0 4 0v8s-1-1.5-4 0-5-1.5-8 0" />
  </>
));

/** The double yellow: two flags side by side. */
export const IconDoubleYellow = make("DoubleYellow", (
  <>
    <path d="M4.5 20.5v-16M4.5 4.5h7v6h-7" />
    <path d="M13 20.5v-12M13 8.5h7v6h-7" />
  </>
));

/** Debris: carbon shards on the asphalt line. */
export const IconDebris = make("Debris", (
  <>
    <path d="m4 15 3.5-3 1.5 3.5z" />
    <path d="m11 9.5 4-1-1.5 3.5z" />
    <path d="m15.5 15.5 4 1-3 2.5z" />
    <path d="M10.5 15.5h2" />
    <path d="M3 20.5h18" />
  </>
));

/** The pit lane: the line turning off the track into the box. */
export const IconPit = make("Pit", (
  <>
    <path d="M4.5 20V9.5a5 5 0 0 1 5-5h4" />
    <path d="m11 2 2.5 2.5L11 7" />
    <path d="M13.5 12.5h6v7.5h-6z" />
  </>
));

/** A penalty: race control's board held up. */
export const IconPenalty = make("Penalty", (
  <>
    <rect x="5.5" y="3.5" width="13" height="11" rx="1.5" />
    <path d="M12 14.5v6M9 20.5h6" />
    <path d="M9 9h6M12 6v6" />
  </>
));

/** Retired: the car out, struck through. */
export const IconRetired = make("Retired", (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m6 18 12-12" />
  </>
));

/** Every incident icon, for the DESIGN.md inventory and the HUD's marks. */
export const ICONS_INCIDENT = {
  IconSpin, IconCrash, IconFrontWing, IconRearWing, IconSuspension, IconPuncture, IconEngineSmoke, IconSteam, IconFire,
  IconGearbox, IconBrakes, IconMarshal, IconFlagWave, IconDoubleYellow, IconDebris, IconPit, IconPenalty, IconRetired,
};

/* ---- The race broadcast (HUD-R2, DESIGN.md §2.5): tower states, the battle graphic, the lap board, the instruments ---- */
/* Same family: grid 24, stroke 1.6, round caps; the car seen from above, nose up. */

/** DRS: the rear wing seen from the side with its upper flap lifted open. */
export const IconFuel = make("Fuel", (
  <>
    <path d="M3 21h13M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M5 10h9M14 13h1.5a2 2 0 0 1 2 2v2a1.75 1.75 0 0 0 3.5 0V8l-4-4" />
    <path d="M19 6v3h2" />
  </>
));

export const IconDrs = make("Drs", (
  <>
    <path d="M4 17.5h16" />
    <path d="M6 17.5V13M18 17.5V13" />
    <path d="M5 13h14" />
    <path d="m7 9.5 10-3" />
  </>
));

/** The battery and its bolt: KERS and ERS (charge, deploy). */
export const IconBolt = make("Bolt", (
  <>
    <rect x="4.5" y="6.5" width="14" height="11" rx="1.5" />
    <path d="M18.5 10.5h1.5v3h-1.5" />
    <path d="M12.5 8.5 9.5 12.5h3l-1 3.5 3.5-4.5h-3z" />
  </>
));

/** A battle: two cars nose to tail, the one behind pulling out of the slipstream. */
export const IconBattle = make("Battle", (
  <>
    <rect x="13" y="3.5" width="4" height="7" rx="1.2" />
    <rect x="7" y="12.5" width="4" height="7" rx="1.2" />
    <path d="M11 12.5c0-2 1-3.5 2-4" />
  </>
));

/** The gap closing: two marks running at each other. */
export const IconGapClosing = make("GapClosing", (
  <>
    <path d="M3.5 12h6M7 9l3 3-3 3" />
    <path d="M20.5 12h-6M17 9l-3 3 3 3" />
  </>
));

/** The gap opening: two marks running apart. */
export const IconGapOpening = make("GapOpening", (
  <>
    <path d="M10 12H3.5M6.5 9l-3 3 3 3" />
    <path d="M14 12h6.5M17.5 9l3 3-3 3" />
  </>
));

/** The pit board held over the wall: the slots for position, gap and laps. */
export const IconPitBoard = make("PitBoard", (
  <>
    <rect x="5" y="3.5" width="14" height="12" rx="1" />
    <path d="M8 7h8M8 10h5M8 13h6" />
    <path d="M12 15.5v5" />
  </>
));

/** The safety car from above, its light bar across the roof. */
export const IconSafetyCar = make("SafetyCar", (
  <>
    <rect x="7.5" y="4" width="9" height="16" rx="3" />
    <path d="M7.5 11h9" />
    <path d="M9.5 8.5h5" />
  </>
));

/** Race control: the tower with its window band. */
export const IconRaceControl = make("RaceControl", (
  <>
    <path d="M8 20.5V9.5h8v11" />
    <path d="M6 9.5h12l-1.5-4h-9z" />
    <path d="M10.5 13h3M10.5 16h3M5 20.5h14" />
  </>
));

/** Every broadcast icon, for the DESIGN.md inventory. */
export const ICONS_BROADCAST = { IconDrs, IconBolt, IconBattle, IconGapClosing, IconGapOpening, IconPitBoard, IconSafetyCar, IconRaceControl };

/** Two voices: a speech mark answered by another. */
export const IconTalk = make("Talk", (
  <>
    <path d="M4 5h11v7.5H9L5.5 15.5v-3H4z" />
    <path d="M18 9.5h2.5V17H19v3l-3.5-3H11v-1.5" />
  </>
));

/** A person at the table: head and shoulders. */
export const IconPerson = make("Person", (
  <>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.5 19.5c.6-4 3.4-6 7.5-6s6.9 2 7.5 6" />
  </>
));

/** A nib over the line it signs. */
export const IconSign = make("Sign", (
  <>
    <path d="m5 15 2-5.5 8.5-6 3 4L10 14z" />
    <path d="M5 15 9.5 10.500M4 20h16" />
  </>
));

/** The sealed envelope of a rumour: heard, not read. */
export const IconWhisper = make("Whisper", (
  <>
    <path d="M4 12c0-4.5 3-7 7-7 3.5 0 6 2.3 6 5.5 0 4-3.5 4-3.5 7 0 1.5-1 2.5-2.5 2.5" />
    <path d="M8 11.500c0-2 1.2-3.2 3-3.200s2.8 1 2.8 2.500M20 7c.7 1.2 1 2.5 1 4s-.3 2.8-1 4" />
  </>
));

/** The factory: saw-tooth roof. */
export const IconFactory = make("Factory", (
  <>
    <path d="M3.5 19.500V11l5-3.500V11l5-3.500V11l5-3.500h2v12z" />
    <path d="M7.5 15.500h2M12 15.500h2M16.5 15.500h2" />
  </>
));

/** A building of the headquarters. */
export const IconBuilding = make("Building", (
  <>
    <path d="M4 19.500V7l8-3v15.500M12 9.500l8 2v8M3 19.500h18" />
    <path d="M7 10h2M7 14h2M15 14.500h2" />
  </>
));

/** The marque on the bodywork: a tag on a string of cash. */
export const IconSponsor = make("Sponsor", (
  <>
    <path d="M4 7.500h16v9H4z" />
    <path d="M7.5 14 9 10l1.5 4M13.5 12h3M4 20h16" />
  </>
));

/** The boardroom: a table seen from your chair. */
export const IconBoard = make("Board", (
  <>
    <path d="M3.5 19.5 7 11h10l3.5 8.500z" />
    <circle cx="8" cy="6.5" r="1.9" />
    <circle cx="16" cy="6.5" r="1.9" />
  </>
));

export const IconSettings = make("Settings", (
  <>
    <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h7M15 17h5" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="13" cy="17" r="2" />
  </>
));

/** The chronicle: a line with its marks. */
export const IconTimeline = make("Timeline", (
  <>
    <path d="M6 3.500v17" />
    <circle cx="6" cy="7" r="1.9" />
    <circle cx="6" cy="13" r="1.9" />
    <path d="M11 7h9M11 13h6M11 18.500h8" />
  </>
));
