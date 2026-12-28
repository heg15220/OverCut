/**
 * The sections of the desk (GESTION-VIVA §9.1): six areas, one job per section. Hub.js only reads this. Every lane brings its
 * screens from ./lanes; while one is missing the current screen opens in its place, so nothing here is ever a dead end.
 */

import React, { useEffect, useMemo } from "react";
import { ownTeamOf } from "../../engine/ownTeam";
import { mattersOf } from "../../engine/gestion/matters";
import { isPendingDecision } from "../../engine/inbox";
import { refKind } from "../../engine/gestion/dialogue/contract";
import { ManagerContext, useManager } from "../context";
import { SectionContext, Tabs } from "../atoms";
import {
  IconBoard, IconBuilding, IconCalendar, IconFactory, IconHeadset, IconHelmet, IconHome, IconInbox, IconSettings, IconSponsor, IconStar, IconTimeline, IconTransfer, IconTrophy, IconTyre, IconWallet, IconWhisper,
} from "../icons";
import { t } from "../texts";
import Agenda from "../Calendar";
import Car from "../Car";
import Championship from "../Standings";
import Drivers from "../Drivers";
import Market from "../Market";
import Messages from "../Inbox";
import MyTeam from "../ownTeam/MyTeam";
import Office from "../Office";
import Paddock from "../Paddock";
import Staff from "../Staff";
import Central from "../Central";
import Settings from "./Settings";
import miEquipo from "./lanes/miEquipo";
import mundo from "./lanes/mundo";
import negocio from "./lanes/negocio";
import personas from "./lanes/personas";
import { ALIASES, resolveSection } from "./route";

export { ALIASES, resolveSection };

export const GROUPS = [
  { id: "desk", label: () => t("Despacho", "Desk") },
  { id: "people", label: () => t("Personas", "People") },
  { id: "car", label: () => t("Coche", "Car") },
  { id: "business", label: () => t("Negocio", "Business") },
  { id: "own", label: () => t("Mi equipo", "My team") },
  { id: "season", label: () => t("Temporada", "Season") },
];

const isOwner = (career) => Boolean(career?.owner && ownTeamOf(career));

export const SECTIONS = [
  { id: "today", group: "desk", icon: IconHome, label: () => t("Central", "Home") },
  { id: "messages", group: "desk", icon: IconInbox, label: () => t("Mensajes", "Messages") },
  { id: "agenda", group: "desk", icon: IconCalendar, label: () => t("Agenda", "Agenda") },
  { id: "drivers", group: "people", icon: IconHelmet, label: () => t("Pilotos", "Drivers") },
  { id: "technicians", group: "people", icon: IconHeadset, label: () => t("Técnicos", "Engineers") },
  { id: "market", group: "people", icon: IconTransfer, label: () => t("Mercado", "Market") },
  { id: "car", group: "car", icon: IconTyre, label: () => t("Coche", "Car") },
  { id: "factory", group: "car", icon: IconFactory, label: () => t("Fábrica e I+D", "Factory & R&D") },
  { id: "facilities", group: "car", icon: IconBuilding, label: () => t("Instalaciones", "Facilities") },
  { id: "budget", group: "business", icon: IconWallet, label: () => t("Presupuesto", "Budget") },
  { id: "sponsors", group: "business", icon: IconSponsor, label: () => t("Patrocinio", "Sponsorship") },
  { id: "board", group: "business", icon: IconBoard, label: (career) => (isOwner(career) ? t("Inversores", "Investors") : t("Directiva", "Board")) },
  { id: "myteam", group: "own", icon: IconStar, own: true, label: () => t("Equipo", "Team") },
  { id: "ownership", group: "own", icon: IconWhisper, own: true, needs: true, label: () => t("Propiedad", "Ownership") },
  { id: "championship", group: "season", icon: IconTrophy, label: () => t("Mundial", "Championship") },
  { id: "chronicle", group: "season", icon: IconTimeline, needs: true, label: () => t("Crónica", "Chronicle") },
  { id: "settings", group: null, icon: IconSettings, label: () => t("Ajustes", "Settings") },
];
export const PHONE_NAV = ["today", "messages", "car", "market"];

const LANES = [personas, negocio, mundo, miEquipo];
const lazies = new Map();
/** The screen a lane brings for a section, or for one of its tabs. */
const laneBody = (key) => {
  const load = LANES.map((lane) => lane.bodies[key]).find(Boolean);
  if (load && !lazies.has(key)) lazies.set(key, React.lazy(load));
  return lazies.get(key) || null;
};
const hasBody = (id) => LANES.some((lane) => Object.keys(lane.bodies).some((key) => key.split("/")[0] === id));

/**
 * RF-CAR-06: "Equipo" and "Propiedad" are only there for the owner of the team he founded. A section with no screen of its
 * own yet (`needs`) is not listed; asked for by name it still opens its fallback.
 */
export const sectionsFor = (career) => SECTIONS.filter((entry) => (!entry.own || isOwner(career)) && (!entry.needs || hasBody(entry.id)));

/** The tabs a section is split into, in the address: `?s=market&tab=rumours`. */
const TABS = {
  market: (career) => [
    { value: "drivers", label: t("Pilotos", "Drivers") },
    laneBody("market/technicians") && { value: "technicians", label: t("Técnicos", "Engineers") },
    !career.customSeason && { value: "rumours", label: t("Rumores", "Rumours") },
    { value: "academy", label: t("Cantera", "Academy") },
  ].filter(Boolean),
};

/** The Paddock screen of today, opened on one of its views. */
const PaddockAt = ({ view }) => {
  const value = useManager();
  const inner = useMemo(() => ({ ...value, section: { id: "market", params: { tab: view } } }), [value, view]);
  return <ManagerContext.Provider value={inner}><Paddock key={view} /></ManagerContext.Provider>;
};
/** The car screen of today, from its design office down. */
const CarFactory = () => {
  useEffect(() => {
    document.querySelector(".mn-carx-new")?.closest(".mn-panel")?.scrollIntoView?.({ block: "center" });
  }, []);
  return <Car />;
};

/** What opens while a lane has not brought its screen. */
const FALLBACK = {
  today: Central, messages: Messages, agenda: Agenda, drivers: Drivers, technicians: Staff, car: Car, factory: CarFactory, championship: Championship, chronicle: Championship, myteam: MyTeam, ownership: MyTeam, settings: Settings,
  market: Market, "market/rumours": () => <PaddockAt view="transfers" />, "market/academy": () => <PaddockAt view="academy" />, "factory/engineering": () => <PaddockAt view="engineering" />,
  budget: Office, sponsors: Office, board: Office, facilities: Office,
};
export const BODIES = FALLBACK;

/** One screen of today did four jobs: what each section shows of its tabs, first the one it opens on. */
const ONLY = { "market/rumours": ["transfers"], "market/academy": ["academy"], "factory/engineering": ["engineering"], budget: ["budget", "ledger"], sponsors: ["sponsors"], board: ["board"], facilities: ["hq"] };

const PLACE = { driver: "drivers", agent: "market", staff: "technicians", sponsor: "sponsors", supplier: "factory", board: "board", investor: "board", investors: "board", team: "market", media: "messages" };
const OPENS = { talk: (entry) => PLACE[refKind(entry.from || entry.open.params?.actor)] };

/** How many things in each section need the player: what waits, not what is unread. */
export const countsOf = (career) => {
  const list = mattersOf(career);
  const counts = { today: list.length };
  const add = (id, amount) => {
    if (id && amount) counts[id] = (counts[id] || 0) + amount;
  };
  list.forEach((entry) => add(resolveSection(OPENS[entry.open.section]?.(entry) || entry.open.section, entry.open.params).id, 1));
  if (!career.gestion) add("messages", career.inbox.filter(isPendingDecision).length);
  if (!laneBody("sponsors")) add("sponsors", (career.finances?.sponsorOffers || []).length);
  LANES.forEach((lane) => Object.entries(lane.counts || {}).forEach(([id, count]) => add(id, count(career))));
  return counts;
};

export const sectionOf = (career, id) => SECTIONS.find((entry) => entry.id === id && (!entry.own || isOwner(career))) || SECTIONS[0];

/** The body of a section, with its title for the header and its tabs under it. */
export function SectionBody({ section }) {
  const { career, go } = useManager();
  const entry = sectionOf(career, section.id);
  const params = entry.id === section.id ? section.params : {};
  const tabs = useMemo(() => TABS[entry.id]?.(career) || [], [career, entry.id]);
  const tab = tabs.length ? (tabs.find((item) => item.value === params.tab) || tabs[0]).value : params.tab;
  const own = laneBody(`${entry.id}/${tab}`) || (!tabs.length || tab === tabs[0].value ? laneBody(entry.id) : null);
  const Body = own || FALLBACK[`${entry.id}/${tab}`] || FALLBACK[entry.id];
  const label = entry.label(career);
  const info = useMemo(() => ({
    title: own || entry.id === "today" || entry.id === "chronicle" ? undefined : label,
    // The paddock screen of today used its line of context to show the seed of the game.
    meta: !own && Body !== Market && entry.id === "market" ? t("Lo que se cuenta y con quién has hablado", "What people say and who you have talked to") : undefined,
    only: own ? null : ONLY[`${entry.id}/${tab}`] || (ONLY[entry.id] && (tab === "ledger" ? [...ONLY[entry.id]].reverse() : ONLY[entry.id])),
    local: tabs.length > 1 ? <Tabs label={label} value={tab} onChange={(next) => go(entry.id, { tab: next })} options={tabs} /> : null,
  }), [Body, entry.id, go, label, own, tab, tabs]);
  return (
    <SectionContext.Provider value={info}>
      <React.Suspense fallback={<p className="mn-loading" role="status">{t("Abriendo", "Opening")}</p>}>
        <Body key={`${entry.id}/${tab || ""}`} params={params} />
      </React.Suspense>
    </SectionContext.Provider>
  );
}
