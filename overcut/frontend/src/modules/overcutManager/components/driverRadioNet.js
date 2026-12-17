// RF-CMD-03, RNF-01/05. Frozen BGE features, trained 768 → 192 → 11 head.
// See tools/radio. Decode once, run only when the team has a new message.
import net from "../data/driver-radio.model.json";
import dialogue from "../data/driver-dialogue.model.json";
import cfg from "../data/balance/driver-radio.json";

const decode = ({ bytes, scale }) => Float32Array.from(atob(bytes), (c) => ((c.charCodeAt(0) << 24) >> 24) * scale);
const layer = (x, weights, bias) => {
  const y = bias.slice();
  let k = 0;
  for (let i = 0; i < x.length; ++i) {
    for (let j = 0; j < y.length; ++j) y[j] += x[i] * weights[k++];
  }
  return y;
};

const cosine = (a, b) => {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return ab / Math.sqrt(aa * bb || 1);
};

let weights, output;
const profiles = new WeakMap();
const profile = (hidden) => {
  const logits = layer(hidden, output, net.offset);
  const max = Math.max(...logits);
  const intent = logits.map((v) => Math.exp((v - max) / cfg.temperature));
  return { hidden, intent, tone: net.labels[logits.indexOf(max)] };
};

// Variation is stable for the event, independent of the simulation's random streams.
const fraction = (key) => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h >>> 0) / 4294967296;
};

export const chooseReaction = (topic, cues, seed, previous) => {
  if (!net.bank[topic]) return null;
  if (!weights) {
    weights = decode(net.weights);
    output = decode(net.output);
  }
  const input = decode(net.cues[topic]);
  const strength = cfg.contextWeight / Math.sqrt(cues.length || 1);
  cues.forEach((key) => {
    const cue = decode(net.cues["@" + key]);
    for (let i = 0; i < input.length; i++) input[i] += strength * cue[i];
  });
  const scene = profile(layer(input, weights, net.bias).map(Math.tanh));
  let best = -Infinity, selected;
  net.bank[topic].forEach((line, index) => {
    if (previous === index && net.bank[topic].length > 1) return;
    if (!profiles.has(line)) profiles.set(line, profile(decode(line.hidden)));
    const reply = profiles.get(line);
    const score = cfg.intentWeight * cosine(scene.intent, reply.intent)
      + (1 - cfg.intentWeight) * cosine(scene.hidden, reply.hidden) + cfg.variation * fraction(seed + "/" + index);
    if (score > best) {
      best = score;
      selected = { index, tone: reply.tone, intent: scene.tone };
    }
  });
  // Conditional vocal state from the driver subset, marginalised over the scene's intents.
  const total = scene.intent.reduce((sum, p) => sum + p, 0);
  let draw = fraction(seed + "/affect") * total;
  for (const [mood, probabilities] of Object.entries(net.affect)) {
    draw -= scene.intent.reduce((sum, p, i) => sum + p * probabilities[i], 0);
    if (draw <= 0) return { ...selected, mood };
  }
  return { ...selected, mood: "Calm" };
};

// Qwen log-likelihood ratios are compiled offline. Restrict facts before ranking,
// so sampling cannot change a name, sanction, compound or a confirmed instruction.
export const chooseTurn = (topic, facts, seed, memory) => {
  const allowed = [];
  dialogue.bank[topic]?.forEach((line, i) => {
    if (!line.needs.every((key) => facts[key])) return;
    const weights = line.weights;
    let score = weights[0];
    for (let j = 1; j < weights.length; ++j) if (facts[dialogue.features[j]]) score += weights[j];
    score += cfg.detailWeight * line.needs.length + cfg.dialogueVariation * fraction(seed + "/turn/" + i);
    allowed.push({ i, line, score });
  });
  if (!allowed.length) return null;
  const required = ["penalty", "offence", "compound", "double", "changed", facts.order, facts.action]
    .filter((key) => facts[key] && allowed.some(({ line }) => line.needs.includes(key)));
  const specific = allowed.filter(({ line }) => required.every((key) => line.needs.includes(key)));
  const options = specific.length ? specific : allowed;
  const recent = memory.get(topic) || [];
  const avoid = recent.filter((i) => options.some((opt) => opt.i === i)).slice(0, Math.min(cfg.avoidLast, options.length - 1));
  const best = options.filter(({ i }) => !avoid.includes(i)).sort((a, b) => b.score - a.score)[0];
  memory.set(topic, [best.i, ...recent.filter((i) => i !== best.i)].slice(0, cfg.avoidLast));
  return { turn: best.i, answer: best.line.reply };
};

export const lineFor = (message) => {
  const turn = dialogue.bank[message.topic]?.[message.turn];
  if (!turn) return net.bank[message.topic]?.[message.index];
  const fill = (lang) => turn[lang].replace(/{(\w+)}/g, (_, key) => message.slots[key]?.[lang] ?? message.slots[key])
    .replace(/(^|[.!?] )([¿¡]?)([a-záéíóúñ])/g, (_, start, mark, c) => start + mark + c.toUpperCase());
  return { es: fill("es"), en: fill("en") };
};
