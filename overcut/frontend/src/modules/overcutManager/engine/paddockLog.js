import balance from "../data/balance/paddock.json";
import { clamp } from "../../overcutTrayectoria/engine/rng";
import { canPromise, intentOf, selectLine, supported } from "./paddockDialogue";

export function promiseRole(c, driverId) {
  if (!canPromise(c, c.world.drivers[driverId])) return false;
  c.promises.push({ kind: "role", driverId, year: c.year });
  logPaddock(c, { topic: "promise", driverId, teamId: c.teamId });
  return true;
}

// Facts only. Localise at render time so saved conversations can switch languages.
export function logPaddock(career, entry, evidence) {
  const p = career.paddock;
  if (!p) return;
  const intent = intentOf(entry, career.teamId);
  if (!supported(career, entry, intent, evidence)) return false;
  const id = entry.driverId;
  const memory = p.memory?.[id];
  const line = selectLine(career, entry, intent, memory);
  const own = entry.teamId === career.teamId;
  const direct = own && id && !["report", "ready", "enrolled"].includes(entry.topic);
  if (direct) {
    const b = balance.dialogue;
    const change = ["kept", "broken", "signed", "renew", "walked"].includes(intent) ? b[intent] : 0;
    const repeated = memory?.walkedYear === career.year && intent === "walked";
    const trust = clamp((memory?.trust || 0) + (repeated ? 0 : change), -b.trustLimit, b.trustLimit);
    if (!p.memory) p.memory = {};
    const next = { ...memory, count: (memory?.count || 0) + 1, trust, last: intent, year: career.year };
    if (intent === "walked") next.walkedYear = career.year;
    if (["kept", "broken", "promise"].includes(intent)) next.promise = { intent, year: career.year };
    if (["signed", "renew"].includes(intent)) next.deal = { until: entry.until, year: career.year };
    p.memory[id] = next;
  }
  p.history.unshift({ ...entry, line, intent, year: career.year, round: career.round,
    ...(direct && memory?.promise ? { previousPromise: memory.promise } : {}),
    teamName: career.world.teams[entry.teamId]?.name || "", driverName: career.world.drivers[entry.driverId]?.name || "" });
  p.history.length = Math.min(p.history.length, balance.market.history);
  return true;
}

export function recordSigning(career, driverId, seat, until, renewed = false) {
  if (!career.paddock) return;
  delete career.paddock.academy.members[driverId];
  for (const [teamId, team] of Object.entries(career.paddock.teams)) {
    if (team.prospect?.driverId === driverId) delete team.prospect;
    if (team.lead?.driverId === driverId) {
      team.lead = null;
      delete career.paddock.watching[teamId];
    }
  }
  logPaddock(career, { topic: renewed ? "renew" : "signed", driverId, seat, until, teamId: career.teamId });
}
