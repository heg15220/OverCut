// RF-CMD-03, RF-SIM-09..15. View-only channel. Never modify a car, the worker or the race RNG.
import cfg from "../data/balance/driver-radio.json";
import { chooseReaction, chooseTurn } from "./driverRadioNet";
import { engineerAnswer, nearYellow, radioFacts } from "./radioContext";

const orders = {
  requestPit: "pit", cancelPit: "cancel", delayStop: "extend", skipStop: "strategy",
  setMode: "strategy", setMix: "strategy", setErs: "strategy", setBoost: "strategy",
  setTactics: "strategy", setDefence: "strategy", setOvertakeRisk: "strategy", setAuto: "strategy",
};
const specific = {
  setMode: { attack: "attack", push: "attack", conserve: "save", save: "save" },
  setDefence: { holdCarBehind: "defendOrder", block: "defendOrder" },
  setMix: { lean: "fuelSave" },
};
const calls = { "box-wet": "advice", "box-dry": "advice", "sc-box": "advice", "box-plan": "advice",
  cliff: "cliff", hot: "hot", fuel: "fuel", battery: "battery" };
const affectTopic = { hot: "cliff", battery: "strategy", fuel: "fuelSave", failed: "lost" };
const globalTopics = { sc: "sc", vsc: "vsc", yellow: "yellow", red: "red", "sc-in": "green", green: "green", rain: "rain", drying: "drying" };
const priorities = [
  ["out"], ["red", "impact", "puncture"], ["penalty", "sc", "vsc", "green", "rolling"],
  ["pit", "cancel", "strategy", "extend", "attack", "save", "defendOrder", "fuelSave"],
  ["pass", "defence", "lost", "rain", "drying", "damage"],
  ["yellow", "stop", "slower", "advice", "cliff", "failed", "hot", "fuel", "battery"],
];
const priority = (topic) => priorities.findIndex((group) => group.includes(topic));
const podium = new Set(["win", "podium", "shockWin", "shockPodium", "surprise"]);

// The duel log and the pit wall can announce the same move a few ticks apart.
const echoes = {
  "battle-defended": ["defence", "wornDefence", "sustained"], "battle-attack-failed": ["failed"],
  "battle-lost": ["lost"], "battle-passed": ["pass", "wetPass", "fightBack"],
};
export const teamCalls = (messages, responses, time) => (messages || []).filter((msg) => {
  const topics = echoes[msg.kind];
  if (!topics) return true;
  const at = time(msg);
  return !responses.some((r) => r.carId === msg.carId && msg.otherId === r.rivalId &&
    topics.includes(r.topic) && Math.abs(r.at - at) <= cfg.staleSec);
});

export const resultTopic = (car, cars) => {
  if (car.status !== "finished" || !(car.position > 0)) return null;
  // Same dry pace rating (higher is faster) as the simulation, not qualifying position.
  const expected = 1 + cars.filter((c) => c.pace?.dry > car.pace?.dry).length;
  const upset = expected - car.position >= cfg.surprisePlaces;
  if (car.position === 1) return upset ? "shockWin" : "win";
  if (car.position <= 3) return upset ? "shockPodium" : "podium";
  return upset ? "surprise" : null;
};

const freshState = () => ({
  lastAt: -Infinity, messages: [], previous: new Map(), recent: new Map(), seen: new Set(),
  orders: new Map(), stopped: new Set(), finished: false, lastTopic: null,
  turns: new Map(), questions: new Map(), pit: new Map(), defended: new Map(), yellow: null,
});
export const createDriverChannel = () => {
  let state = freshState();
  const order = (name, id, at, lap, value) => {
    if (orders[name]) state.orders.set(id, { topic: specific[name]?.[value] || orders[name], id, at, lap, ordered: true, action: name, value });
  };

  const update = ({ race, rows, events, now, lap, wetness, life, eventTime, radioTime, final, minImpact, neutral, focusId, relatives }) => {
    if (now < state.lastAt) state = freshState();
    state.lastAt = now;
    if (state.finished) return state.messages;
    const users = rows.filter((row) => row.car.isUser);
    if (!users.length) return state.messages;
    const byId = new Map(users.map((row) => [row.car.id, row]));
    const running = users.filter(({ out, pose, car }) => !out && !pose.finished && !pose.parked && !state.stopped.has(car.id));
    const active = running.find((r) => r.car.id === focusId) || running[0];
    const pending = [];
    const offer = (topic, id, at, event, key) => {
      if (!topic || !byId.has(id) || !Number.isFinite(at) || at > now || now - at > cfg.staleSec || state.seen.has(key)) return;
      state.seen.add(key);
      const rivalId = id === event.carId ? event.otherId ?? event.other : event.carId;
      pending.push({ topic, id, at, event, rivalId, lap: event.lap || lap, severity: event.severity,
        switchback: event.switchback, penalty: event.penalty });
    };

    if (final) {
      // Only after every crossing and outstanding time penalties have been applied.
      state.finished = true;
      final.cars.filter((car) => car.isUser).sort((a, b) => b.position - a.position).forEach((car) => {
        const topic = resultTopic(car, final.cars);
        if (topic) pending.push({ topic, id: car.id, at: now, lap: final.laps, position: car.position });
      });
    } else {
      for (const e of events) {
        if (e.preview) continue;
        const id = e.carId;
        const other = e.otherId ?? e.other;
        const global = e.type === "restart" ? (e.procedure === "rolling" ? "rolling" : "green") : globalTopics[e.type];
        if (!global && !byId.has(id) && !byId.has(other)) continue;
        const start = eventTime(e);
        if (e.type === "yellow" && e.until <= now) continue;
        if (!(start <= now)) continue;
        // A driver may reach a local caution long after it came out.
        const at = e.type === "yellow" && e.until > now ? now : start;
        if (now - at > cfg.staleSec) continue;
        const key = [e.type, id, other, start, e.lap, e.corner].join("/");
        if (state.seen.has(key)) continue;
        const send = (topic, who = id) => offer(topic, who, at, e, key);
        if (global) {
          if (global === "yellow") {
            if (!neutral && active) {
              const near = nearYellow(active, e) ? active : running.find((r) => nearYellow(r, e));
              if (near) send(global, near.car.id);
            }
          } else if (active && !(neutral && global === "green")) send(global, active.car.id);
          continue;
        }
        switch (e.type) {
          case "impact":
            if (e.severity >= minImpact) send("impact", byId.has(id) ? id : other);
            break;
          case "contact": send("impact", byId.has(id) ? id : other); break;
          case "dnf":
            if (byId.has(id)) state.stopped.add(id);
            if (["accident", "collision"].includes(e.reason)) send("out");
            break;
          case "finished": if (byId.has(id)) state.stopped.add(id); break;
          case "pass": send(byId.has(id) ? "pass" : "lost", byId.has(id) ? id : other); break;
          case "defended":
            if (byId.has(other)) send("defence", other);
            else send("failed");
            break;
          case "penalty": case "puncture": case "damage": send(e.type); break;
          case "pit": state.pit.delete(id); send(e.slow || e.stacked ? "slower" : "stop"); break;
          default: break;
        }
      }
      if (neutral) state.yellow = null;
      if (state.yellow && now >= state.yellow.until) {
        const { id, until, event } = state.yellow;
        const still = events.find((e) => e.type === "yellow" && !e.preview && e.until > now && eventTime(e) <= now &&
          byId.has(id) && nearYellow(byId.get(id), e));
        if (still) state.yellow = { id, until: still.until, event: still };
        else {
          offer("green", id, until, { ...event, lap }, "clear/" + until);
          state.yellow = null;
        }
      }
      for (const msg of race.radio || []) {
        if (!calls[msg.kind]) continue;
        const at = radioTime(msg) + cfg.replySec;
        if (at > now || now - at > cfg.staleSec || state.pit.has(msg.carId) || state.orders.has(msg.carId) ||
          byId.get(msg.carId)?.pose.inPit || state.messages.some((m) => m.carId === msg.carId && m.at > at - cfg.replySec)) continue;
        if (msg.kind === "sc-box" && !neutral) continue;
        offer(calls[msg.kind], msg.carId, at, msg, [msg.kind, msg.carId, at].join("/"));
      }
      state.orders.forEach((request, id) => {
        if (request.at > now) return;
        state.orders.delete(id);
        if (now - request.at <= cfg.staleSec && byId.has(id) && !(request.topic === "pit" && byId.get(id).pose.inPit)) pending.push(request);
      });
      pending.sort((a, b) => priority(a.topic) - priority(b.topic) || b.at - a.at);
    }

    let acknowledged = false;
    for (const item of pending) {
      if (acknowledged && !item.ordered) break;
      const { id, at, severity } = item;
      let { topic } = item;
      const row = byId.get(id);
      const result = podium.has(topic);
      if (!row || (!result && topic !== "out" && (state.stopped.has(id) || row.out || row.pose.finished))) continue;
      const last = state.messages[state.messages.length - 1];
      const key = topic + "/" + id;
      const battle = ["pass", "lost", "defence", "failed"].includes(topic);
      if (battle && (neutral || row.pose.inPit)) continue;
      if (!result && !item.ordered) {
        const repeat = battle ? key + "/" + item.rivalId : key;
        if (at - (state.recent.get(repeat) ?? -Infinity) < cfg.repeatSec && !["green", "sc", "vsc", "red", "penalty", "out", "impact"].includes(topic)) continue;
        if (last && at - last.at < cfg.cooldownSec && priority(topic) >= priority(state.lastTopic) && priority(topic) > 2) continue;
      }
      const cues = [];
      const wet = wetness >= cfg.wet;
      const worn = !result && life(row) <= cfg.worn;
      if (wet) cues.push("wet");
      if (worn) cues.push("worn");
      if (item.lap > race.laps - cfg.lastLaps) cues.push("late");
      if ((item.position ?? row.position) <= 3) cues.push("front");
      if (["shockWin", "shockPodium", "surprise"].includes(topic)) cues.push("unexpected");
      if (severity >= cfg.severe) cues.push("severe");
      if (battle) cues.push("tense");
      if (!cues.length) cues.push("calm");
      const history = state.recent;
      const recent = (type, since) => {
        const when = history.get(type + "/" + id) ?? -Infinity;
        return at - when < cfg.memorySec && (!since || when > (history.get(since + "/" + id) ?? -Infinity));
      };
      const tense = recent("impact") || recent("lost") || recent("penalty");
      if (!result && tense && !cues.includes("tense")) cues.push("tense");
      const sustained = topic === "defence" && recent("defence") && state.defended.get(id) === item.rivalId;
      const oldCompound = state.pit.get(id);
      const changed = topic === "pit" && !!oldCompound && oldCompound !== item.value;
      const { slots, facts } = radioFacts({ item, rows, row, race, cues, recent, relatives, changed });
      if (topic === "yellow" && item.event.until) state.yellow = { id, until: item.event.until, event: item.event };
      if (topic === "pit") state.pit.set(id, item.value);
      if (topic === "cancel") state.pit.delete(id);
      if (topic === "defence") state.defended.set(id, item.rivalId);
      if (battle) state.recent.set(key + "/" + item.rivalId, at);
      state.lastTopic = topic;
      state.recent.set(key, at);
      if (item.switchback && topic === "pass") topic = "fightBack";
      if (wet && topic === "pass") topic = "wetPass";
      if (worn && topic === "defence") topic = "wornDefence";
      if (sustained && topic === "defence") topic = "sustained";
      const token = [race.seed, race.year, id, item.lap, topic, at, item.action, item.value, item.rivalId].join("/");
      const choice = chooseReaction(affectTopic[topic] || topic, cues, token, state.previous.get(topic));
      const turn = chooseTurn(topic, facts, token, state.turns);
      state.questions.delete(id);
      if (turn?.answer && !result) state.questions.set(id, {
        token, topic, answer: turn.answer, stationary: item.event?.stationary, due: at + cfg.answerSec,
      });
      state.previous.set(topic, choice.index);
      state.messages.push({ kind: "driver-ai", carId: id, lap: item.lap, at, topic, token, ...choice, ...turn, slots, rivalId: item.rivalId,
        position: item.position, penalty: item.penalty, early: race.year <= cfg.earlyEraThrough, result });
      if (state.messages.length > cfg.history) state.messages.shift();
      if (item.ordered) acknowledged = true;
      else if (!result) break;
    }
    if (!final) state.questions.forEach((question, id) => {
      if (now < question.due) return;
      state.questions.delete(id);
      const row = running.find((r) => r.car.id === id);
      if (!row || now - question.due > cfg.staleSec || state.stopped.has(id) ||
          state.messages[state.messages.length - 1]?.token !== question.token) return;
      const text = engineerAnswer(question, rows, row, relatives, race, lap);
      if (!text) return;
      state.messages.push({ kind: "engineer-answer", carId: id, at: now, lap, topic: question.topic,
        token: question.token + "/answer", text });
      if (state.messages.length > cfg.history) state.messages.shift();
    });
    return state.messages;
  };
  return { order, update };
};
