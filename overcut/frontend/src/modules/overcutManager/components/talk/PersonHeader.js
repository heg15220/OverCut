/** Who is on the other side (GESTION-VIVA §9.2): his helmet or his initials, what he does, and how things stand between you. */

import React from "react";
import { canRender3D } from "../../three/support";
import { refId, refKind } from "../../engine/gestion/dialogue/contract";
import { staffPerson } from "../../engine/gestion/staffMarket";
import { relationReasons, relationWord } from "../../engine/gestion/relations";
import { inkOn } from "../../engine/identity";
import { readableOn, TeamBadge } from "../atoms";
import { t } from "../texts";
import { JOB, MEMORY, POST, RELATION, RELATION_ORDER } from "./texts";
import { nameOf, personName } from "./words";

// The helmet painter comes with the catalogue of designs, so it loads apart.
const HelmetProfile = React.lazy(() => import(/* webpackChunkName: "manager-helmet-mark" */ "../replay/HelmetProfile"));

const initials = (name) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).filter((letter, index, all) => index === 0 || index === all.length - 1).join("").toUpperCase();

/** A driver's helmet, a team's badge, or a monogram. Never a photograph (GESTION-VIVA §9.2, 6). */
export const PersonMark = ({ career, person, size = 56 }) => {
  const kind = refKind(person);
  const id = refId(person);
  if (kind === "team") return <span className="oc-mark" style={{ "--size": `${size}px` }}><TeamBadge team={career.world.teams[id]} size={Math.round(size * 0.7)} /></span>;
  const driver = kind === "driver" ? career.world.drivers[id] : null;
  const team = driver ? career.world.teams[driver.teamId || driver.contract?.teamId] || career.world.teams[career.teamId] : career.world.teams[career.teamId];
  const letters = <span className="oc-mark__letters" style={{ background: team.color, color: inkOn(team.color), fontSize: size * 0.34 }}>{initials(personName(career, person))}</span>;
  const shown = driver && career.gestion?.prefs?.realNames !== false && canRender3D();
  return (
    <span className={`oc-mark${shown ? " is-helmet" : ""}`} style={{ "--size": `${size}px` }} aria-hidden="true">
      {shown ? (
        <React.Suspense fallback={null}>
          <HelmetProfile id={id} driver={{ driverId: id, teamId: team.id, color: team.color, color2: team.color2, brand: team.brand, teamShort: team.short }} year={career.year} />
        </React.Suspense>
      ) : letters}
    </span>
  );
};

/** What this person is, in a few words. */
export const jobOf = (career, ref) => {
  const kind = refKind(ref);
  if (kind === "driver") {
    const driver = career.world.drivers[refId(ref)];
    const own = driver?.contract?.teamId === career.teamId;
    const team = career.world.teams[driver?.contract?.teamId];
    if (own) return ({ first: t("Tu primer piloto", "Your lead driver"), equal: t("Tu piloto, con el mismo trato que su compañero", "Your driver, on equal terms with his team mate"), second: t("Tu segundo piloto", "Your second driver") })[driver.contract.role] || JOB.driver();
    return team ? `${JOB.driver()} · ${team.name}` : JOB.driver();
  }
  if (kind === "agent") return t(`Representante de ${nameOf(career)(`driver:${refId(ref)}`, career.world.drivers[refId(ref)]?.name)}`, `Agent of ${nameOf(career)(`driver:${refId(ref)}`, career.world.drivers[refId(ref)]?.name)}`);
  if (kind === "staff") {
    const person = staffPerson(career, refId(ref));
    const from = person?.from && career.world.teams[person.from]?.name;
    return [POST[person?.post]?.() || JOB.staff(), from].filter(Boolean).join(" · ");
  }
  // Two voices in one meeting: results and money.
  if (/^(board|investor):[12]$/.test(ref)) return ref.endsWith("1") ? t("Área deportiva", "Sporting side") : t("Área financiera", "Financial side");
  if (kind === "team") return `${JOB.team()} · ${career.world.teams[refId(ref)]?.name || ""}`;
  return JOB[kind]?.() || "";
};

/** Five steps and a word: the state of a relation, never a number. */
export const RelationMeter = ({ word }) => (
  <span className={`oc-rel is-${word}`}>
    <span className="oc-rel__steps" aria-hidden="true">
      {RELATION_ORDER.map((entry, index) => <i key={entry} className={index <= RELATION_ORDER.indexOf(word) ? "is-on" : ""} />)}
    </span>
    {t("Relación", "Relationship")} {RELATION[word]()}
  </span>
);

export default function PersonHeader({ career, person, titleId, as: Title = "h2", children }) {
  const word = relationWord(career, person);
  const [reason] = relationReasons(career, person);
  const team = career.world.teams[career.teamId];
  return (
    <header className="oc-person" style={{ "--edge": readableOn(team.color), "--wash": team.color }}>
      <PersonMark career={career} person={person} size={112} />
      <div className="oc-person__text">
        <Title id={titleId} tabIndex={-1}>{personName(career, person)}</Title>
        <p>{jobOf(career, person)}</p>
        <p className="oc-person__rel">
          <RelationMeter word={word} />
          {reason && MEMORY[reason.kind] && <span className="oc-person__why">{MEMORY[reason.kind](reason.year)}</span>}
        </p>
      </div>
      {children}
    </header>
  );
}
