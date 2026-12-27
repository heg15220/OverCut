/**
 * What has been said (GESTION-VIVA §8.7, §9.3). A log that only grows: lines keep their key and never move, a reader is told
 * whole sentences, and nothing is ever read as HTML.
 */

import React, { useEffect, useRef } from "react";
import { t } from "../texts";
import { ACT_TITLE } from "./texts";
import { lineText, personName } from "./words";

/** Acts of the player that leave something signed: they stay in the log as a slip of paper. */
const PAPER = new Set(["promise", "accept"]);

/** What was promised or accepted reads as a list, not as one breath: "Te doy mi palabra." and under it each thing given. */
const Slip = ({ text, lang }) => {
  const [said, ...given] = text.split(/(?<=[.?!]) /);
  const items = given.map((part) => part.replace(/^(Con|With) /, "").replace(/\.$/, ""));
  return (
    <div lang={lang}>
      <p>{said}</p>
      {items.length > 0 && <ul>{items.map((item) => <li key={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</li>)}</ul>}
    </div>
  );
};

export default function Transcript({ career, lines, stream, streamed, busy, actor, waiting, mark }) {
  const end = useRef(null);
  const first = useRef(lines.length ? lines[lines.length - 1].n : 0);
  useEffect(() => {
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lines.length, stream?.text, waiting]);
  // The card or the keyboard of a phone takes room from below: the last line stays in sight.
  useEffect(() => {
    const box = end.current?.parentElement;
    if (!box || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => {
      box.scrollTop = box.scrollHeight;
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const speaker = (who) => (who === "me" ? t("Tú", "You") : personName(career, who));
  return (
    // The scroll itself takes the focus: without it the keyboard could not read back.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="oc-log" tabIndex={0} role="group" aria-label={t("Lo que os habéis dicho", "What has been said")}>
      <div role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy} aria-label={t("Conversación", "Conversation")} className="oc-log__lines">
        {lines.map((line, index) => {
          const { text, lang } = lineText(career, line);
          const mine = line.who === "me";
          const again = index > 0 && lines[index - 1].who === line.who;
          const fresh = line.n > first.current && line.n !== streamed;
          return (
            <div key={line.n} className={`oc-line${mine ? " is-mine" : ""}${mine && PAPER.has(line.act) ? " is-paper" : ""}${fresh ? " is-new" : ""}${line.who !== "me" && line.who !== actor ? " is-other" : ""}`}>
              {!again && <b className="oc-line__who">{speaker(line.who)}</b>}
              {mine && PAPER.has(line.act) && <small className="oc-line__act">{ACT_TITLE[line.act]()}</small>}
              {mine && PAPER.has(line.act) ? <Slip text={text} lang={lang} /> : <p lang={lang}>{text}</p>}
            </div>
          );
        })}
      </div>
      {stream?.text && (
        <div className={`oc-line is-writing${stream.who !== actor ? " is-other" : ""}`} aria-hidden="true">
          <b className="oc-line__who">{speaker(stream.who)}</b>
          <p>{stream.text}</p>
        </div>
      )}
      {waiting && !stream?.text && <div className="oc-line is-waiting">{mark}<p>{waiting}</p></div>}
      <span ref={end} />
    </div>
  );
}
