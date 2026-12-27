/**
 * One conversation from the player's side (GESTION-VIVA §8.1; RF-INB-04, RNF-05). The engine decides first and at once; the
 * words come after. Whatever is still being written when the player leaves, reloads or gets tired is finished by a template,
 * so the transcript never waits for a model and a reload never writes anything.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { conversationOf, endConversation, legalActs, submitActs } from "../../engine/gestion/acts";
import { CLICK_ACTS } from "../../engine/gestion/dialogue/contract";
import { createTalker } from "../../engine/gestion/dialogue/talker";
import { actLine, templateLine, textLine } from "../../engine/gestion/dialogue/templates";
import { appendLine, transcriptOf } from "../../engine/gestion/dialogue/transcript";
import { useManager } from "../context";
import { locale } from "../locale";
import { reducedMotion } from "../motion";
import { voice } from "./model";
import { datedSlots, pledges, unread } from "./words";

/** The words behind the acts that were taken. What the engine turned down was not heard, whatever the model says it read. */
const quotesOf = (read, acts) => read.filter((entry) => typeof entry?.q === "string" && acts.some((one) => one.act === entry.a)).map((entry) => {
  // One question or one courtesy never stands for the sentences around it.
  if (acts.some((one) => one.act === entry.a && one.terms)) return entry.q;
  const parts = (entry.q.match(/[^.!?]+[.!?]*/g) || [entry.q]).map((part) => part.trim()).filter(Boolean);
  return parts.find((part) => part.endsWith("?")) || parts[0] || entry.q;
});

/** What is saved names the race it talks about, so it reads the same next year. */
const dated = (career, convId, line) => ({ ...line, slots: datedSlots(career, conversationOf(career, convId)?.actor, line.slots) });

const plainly = (reaction) => ({ ...reaction, facts: [], required: [], answers: [] });

/** The shortest pause before an answer, so a written line does not land on top of the question. */
const BEAT = 340;
/** Streamed words reach the screen at most this often (GESTION-VIVA §10.1). */
const FLUSH = 80;

const pause = (ms, signal) => (ms <= 0 ? Promise.resolve() : new Promise((resolve) => {
  const timer = window.setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => {
    window.clearTimeout(timer);
    resolve();
  }, { once: true });
}));

/** Does this act bind, cost or move a relation? It then needs its card or its own button. */
export const binds = (legal, act) => CLICK_ACTS.includes(act.act) || legal.some((entry) => entry.act === act.act && (entry.topic || null) === (act.topic || null) && entry.needsClick);

export default function useConversation(convId) {
  const { career, act, version } = useManager();
  const [phase, setPhase] = useState("idle"); // idle | reading | answering
  const [stream, setStream] = useState(null); // { who, text }
  const [card, setCard] = useState(null); // { acts, text, leftovers, flags } | { alternatives, … }
  const [problem, setProblem] = useState(null); // { reason, … }
  const [streamed, setStreamed] = useState(null); // number of the line that was already on screen, word by word
  const work = useRef(null);
  const owed = useRef(null); // reactions without their line yet

  const conv = conversationOf(career, convId);
  const lines = transcriptOf(career, convId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const legal = useMemo(() => legalActs(career, convId), [career, convId, version]);

  /** The templates say now what the model had not finished saying. */
  const settle = useCallback(() => {
    const reactions = owed.current;
    owed.current = null;
    work.current?.abort();
    if (!reactions) return;
    act((c) => reactions.forEach((entry) => appendLine(c, convId, dated(c, convId, templateLine(c, convId, entry, { lang: locale })))));
  }, [act, convId]);

  const last = useRef(settle);
  last.current = settle;
  useEffect(() => {
    const leave = () => last.current();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [convId]);

  const answer = useCallback(async (reactions, message) => {
    owed.current = reactions;
    const control = new AbortController();
    work.current = control;
    setPhase("answering");
    let painted = 0;
    const adapter = voice();
    const onToken = (index, piece, sofar) => {
      const now = performance.now();
      if (owed.current !== reactions || now - painted < FLUSH) return;
      painted = now;
      setStream({ who: reactions[index].speaker, text: sofar });
    };
    const [written] = await Promise.all([
      createTalker({ adapter, lang: locale }).phrase(career, convId, reactions, { signal: control.signal, onToken, message }),
      pause(reducedMotion() ? 0 : BEAT, control.signal),
    ]);
    if (owed.current !== reactions) return;
    owed.current = null;
    act((c) => written.forEach((line) => {
      const kept = appendLine(c, convId, dated(c, convId, line));
      if (painted && kept) setStreamed(kept.n);
    }));
    setStream(null);
    setPhase("idle");
  }, [act, career, convId]);

  /** Do these acts now. `mine` is the line of the player. */
  const commit = useCallback((acts, mine, message = "") => {
    if (owed.current) return { error: "busy" };
    const result = act((c) => {
      const done = submitActs(c, convId, acts);
      // What the engine did not take was never said.
      if (done.reactions.length) appendLine(c, convId, { ...mine, slots: datedSlots(c, conversationOf(c, convId).actor, mine.slots) });
      return done;
    });
    if (!result?.reactions?.length) {
      setProblem({ reason: result?.error || "closed" });
      return result;
    }
    setCard(null);
    setProblem(result.stoppedAt !== undefined ? { reason: "stopped", acts: acts.slice(result.stoppedAt) } : null);
    // A thank-you is answered with a courtesy, not with whatever fact was at hand.
    answer(result.reactions.map((entry) => (entry.reason === "greeting" || acts.length !== 1 || acts[0].act !== "thank" ? entry : plainly(entry))), message);
    return result;
  }, [act, answer, convId]);

  /** A button: one act, already explicit. */
  const say = useCallback((one) => commit([one], actLine(one, { lang: locale })), [commit]);

  /** What was typed: read first, shown before anything is done when it binds. */
  const write = useCallback(async (text) => {
    if (phase !== "idle") return false;
    const control = new AbortController();
    work.current = control;
    setProblem(null);
    setCard(null);
    setPhase("reading");
    const adapter = voice();
    let read = [];
    // Which words each act came from: whole sentences without any are shown as not understood.
    const listener = { ...adapter, understand: async (...args) => {
      const raw = await adapter.understand(...args);
      if (Array.isArray(raw?.acts)) read = raw.acts;
      return raw;
    } };
    const heard = await createTalker({ adapter: listener, lang: locale }).interpret(career, convId, text, { signal: control.signal });
    if (control.signal.aborted) {
      setPhase("idle");
      return false;
    }
    setPhase("idle");
    const quotes = quotesOf(read, heard.acts || (heard.alternatives || []).flat());
    const vow = pledges(text) && !(heard.acts || (heard.alternatives || []).flat()).some((entry) => ["promise", "propose"].includes(entry.act));
    // Nothing the player wrote is dropped in silence: if part of it will not be said, he sees it first.
    if (heard.status === "ready" && (vow || unread(text, quotes, heard.leftovers).length)) {
      setCard({ ...heard, text, quotes, vow });
      return true;
    }
    if (heard.status === "ready") {
      commit(heard.acts, textLine(text, heard.acts, { lang: locale }), text);
      return true;
    }
    if (heard.status === "confirm" || heard.status === "choose") {
      setCard({ ...heard, text, quotes, vow });
      return true;
    }
    setProblem({ reason: heard.status === "unavailable" ? "unavailable" : heard.reason, leftovers: heard.leftovers, vow });
    return false;
  }, [career, commit, convId, phase]);

  const confirm = useCallback((acts = card?.acts) => {
    if (!card || !acts) return null;
    const done = commit(acts, textLine(card.text, acts, { lang: locale }), card.text);
    // It stays in sight after the answer: his word was in the text and nothing was given.
    if (card.vow && done?.reactions?.length && done.stoppedAt === undefined) setProblem({ reason: "unpromised", vow: true });
    return done;
  }, [card, commit]);

  return {
    conv, lines, legal, phase, stream, streamed, card, problem,
    say, write, confirm,
    /** Go back to the text; nothing has been done. */
    correct: () => {
      const text = card?.text || "";
      setCard(null);
      return text;
    },
    hurry: () => {
      if (phase === "reading") {
        work.current?.abort();
        setPhase("idle");
        return;
      }
      settle();
      setStream(null);
      setPhase("idle");
    },
    dismiss: () => setProblem(null),
    end: () => act((c) => endConversation(c, convId)),
  };
}
