/** The living part of the home screen (GESTION-VIVA §9.2; RF-INB-01, RF-INB-04): what needs the player now and who to talk to. */

import React, { useRef, useState } from "react";
import { castable } from "../../engine/gestion/relations";
import { Panel } from "../atoms";
import { useManager } from "../context";
import { IconAlert, IconHeadset } from "../icons";
import { useFlip } from "../motion";
import { t } from "../texts";
import { MatterRow, PersonButton } from "./parts";

/** Rows before "see all". */
const ROWS = 4;

export function Matters({ matters }) {
  const { go } = useManager();
  const [all, setAll] = useState(false);
  const box = useRef(null);
  useFlip(box, matters.map((entry) => entry.id).join("|"));
  const open = (entry) => go(entry.open.section, entry.open.section === "talk" ? { ...entry.open.params, matter: entry.kind } : entry.open.params);
  if (!matters.length) return null;
  return (
    <Panel className="mn-home-matters" icon={IconAlert} title={t("Lo que te espera", "What is waiting for you")}
      meta={matters.length === 1 ? t("1 asunto", "1 matter") : t(`${matters.length} asuntos`, `${matters.length} matters`)}>
      <div className="oc-matters" id="oc-matters" ref={box} tabIndex={-1}>
        <ul>{(all ? matters : matters.slice(0, ROWS)).map((entry) => <MatterRow key={entry.id} entry={entry} onOpen={open} />)}</ul>
        {matters.length > ROWS && <button type="button" className="mn-link" onClick={() => setAll(!all)}>{all ? t("Ver menos", "See fewer") : t(`Ver los ${matters.length}`, `See all ${matters.length}`)}</button>}
      </div>
    </Panel>
  );
}

/** The people of the house, one click from a conversation. */
export function People() {
  const { career } = useManager();
  if (!career.gestion) return null;
  const team = career.world.teams[career.teamId];
  const refs = [...team.drivers.map((id) => `driver:${id}`), ...Object.values(career.staff || {}).filter((person) => person?.id).map((person) => `staff:${person.id}`)].filter((ref) => castable(career, ref));
  const faces = refs.map((ref) => <PersonButton key={ref} person={ref} />);
  if (!faces.length) return null;
  return (
    <Panel className="mn-home-people" icon={IconHeadset} title={t("Habla con tu gente", "Talk to your people")}>
      <div className="oc-people"><div>{faces}</div></div>
    </Panel>
  );
}
