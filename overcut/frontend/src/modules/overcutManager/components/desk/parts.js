/** Pieces of the desk that more than one section uses (DESIGN.md §12): a matter as a row, and somebody to talk to. */

import React from "react";
import { relationWord } from "../../engine/gestion/relations";
import { CONVERSATIONS } from "../../engine/gestion/dialogue/contract";
import { dealError } from "../../engine/gestion/deals";
import { partyOf } from "../../engine/gestion/registry";
import { activeObligations, ticksLeft } from "../../engine/gestion/obligations";
import { typeFor } from "../talk/open";
import { PersonMark, RelationMeter, jobOf } from "../talk/PersonHeader";
import { datedSlots, personName, promiseText, words } from "../talk/words";
import { useManager } from "../context";
import { IconAlert, IconBoard, IconChevronRight, IconFactory, IconInbox, IconRadio, IconSign, IconSponsor, IconWallet } from "../icons";
import { inboxTitle, t } from "../texts";
import { dueText, openLabel, stakeText } from "./texts";
import "../styles/talk.css";
import "../styles/today.css";

const ICON = { story: IconInbox, deal: IconSign, contract_expiring: IconSign, press: IconRadio, rumour: IconRadio, budget_alert: IconWallet, mandate: IconBoard, sponsor_quality: IconSponsor, part_choice: IconFactory };

/** An inbox decision has a title of its own; everything else is worded by the engine's keys. */
export const matterTitle = (career, entry) => {
  const item = entry.kind === "story" && career.inbox.find((mail) => mail.id === entry.open.params.id);
  return item && item.kind === "event" ? inboxTitle(career, item) : words(career, entry.title.key, datedSlots(career, entry.from, entry.title.slots));
};

const MatterMark = ({ career, entry, size }) => {
  if (entry.from) return <PersonMark career={career} person={entry.from} size={size} />;
  const Icon = ICON[entry.kind] || IconAlert;
  return <span className="oc-mark" style={{ "--size": `${size}px` }} aria-hidden="true"><Icon size={Math.round(size * 0.46)} /></span>;
};

export const MatterRow = ({ entry, onOpen }) => {
  const { career } = useManager();
  return (
    <li data-flip={entry.id}>
      <button type="button" className="oc-matter" onClick={() => onOpen(entry)}>
        <MatterMark career={career} entry={entry} size={44} />
        <span><strong>{matterTitle(career, entry)}</strong><small>{[dueText(entry.due), words(career, entry.why.key, entry.why.slots), stakeText(entry)].filter(Boolean).join(" · ")}</small></span>
        <em>{openLabel(entry)}<IconChevronRight size={16} /></em>
      </button>
    </li>
  );
};

/** Somebody of yours you can sit down with now. */
export const PersonButton = ({ person }) => {
  const { career, openTalk } = useManager();
  const type = typeFor(career, person);
  if (!type || partyOf(type)?.closed?.(career, { actor: person, subject: null })) return null;
  // A table that has just been left does not open again at once.
  if (CONVERSATIONS[type].deal && !["busy", null].includes(dealError(career, { type, actor: person }))) return null;
  const name = personName(career, person);
  // The word you gave him that ends first.
  const [owed] = activeObligations(career, person).sort((a, b) => ticksLeft(career, a) - ticksLeft(career, b));
  return (
    <button type="button" className="oc-face" onClick={() => openTalk({ type, actor: person })} aria-label={t(`Hablar con ${name}`, `Talk to ${name}`)}>
      <PersonMark career={career} person={person} size={72} />
      <span><strong>{name}</strong><small>{jobOf(career, person)}</small><RelationMeter word={relationWord(career, person)} />
        {owed && <small className="oc-face__owed">{t("Le debes", "Your word")}: {promiseText(career, owed)}</small>}
      </span>
    </button>
  );
};
