/**
 * The closed lists every part of the management layer agrees on (GESTION-VIVA §6.2, §8.2; RF-INB-04).
 *
 * Nothing here is a balance value or a sentence. A new value needs its template, its guard and its label at the same time,
 * so a list only grows through the owner of this file.
 */

export const LANGS = ["es", "en"];

/** §8.2: what a person can do in a conversation. */
export const ACTS = ["propose", "ask", "accept", "reject", "choose", "promise", "ultimatum", "cite_rival", "apologise", "remind", "thank", "pause", "walk", "small_talk", "unclear", "off_topic"];

/** Acts that commit, cost or move a relation: the card and the click. `ask` joins them when it spends a contact. */
export const CLICK_ACTS = ["propose", "accept", "reject", "choose", "promise", "ultimatum", "cite_rival", "walk", "apologise", "remind"];

/** Valid once per conversation (`convs.once`). */
export const ONCE_ACTS = ["apologise", "remind"];

/** Always at hand, never a button that changes anything but a turn counter. */
export const IDLE_ACTS = ["thank", "pause", "small_talk", "unclear", "off_topic"];

/** Acts that only exist with a table. */
export const TABLE_ACTS = ["propose", "accept", "reject", "ultimatum", "cite_rival", "walk"];

/** §8.2: one row per conversation. `fragments` are the terms a player may write; `clauses` the ones he may ask for. */
export const CONVERSATIONS = {
  driver_deal: { family: "driver", deal: true, actors: ["driver", "agent"], topics: ["terms", "priorities", "rivals", "deadline", "reason"], fragments: ["salary", "bonus", "years"], terms: ["role", "seat", "start", "replace"], clauses: ["performance_exit", "option", "equal_role", "next_upgrade", "per_result"] },
  driver_talk: { family: "driver-talk", deal: false, actors: ["driver"], topics: ["mood", "car", "teammate", "promise", "future"], fragments: ["years"], terms: [], clauses: ["equal_role", "next_upgrade", "upgrade_by", "free_to_talk"] },
  staff_deal: { family: "staff", deal: true, actors: ["staff"], topics: ["terms", "priorities", "notice", "reason", "rivals"], fragments: ["salary", "years", "notice"], terms: ["role"], clauses: ["autonomy", "resources"] },
  staff_talk: { family: "staff", deal: false, actors: ["staff"], topics: ["part", "risk", "factory", "future", "rival_car"], fragments: ["amount"], terms: [], clauses: ["resources", "upgrade_by"] },
  sponsor_deal: { family: "sponsor", deal: true, actors: ["sponsor"], topics: ["terms", "goals", "renewal", "reason"], fragments: ["amount", "bonus", "years", "days"], terms: ["space"], clauses: ["exclusive", "image_exit", "results_bonus"] },
  supplier_deal: { family: "supplier", deal: true, actors: ["supplier"], topics: ["terms", "spec", "delivery", "reason"], fragments: ["amount", "years"], terms: [], clauses: ["upgrade_by", "late_payment"] },
  board_mandate: { family: "board", deal: true, actors: ["board", "investors", "investor"], topics: ["target", "money", "patience", "reason"], fragments: ["amount", "position"], terms: [], clauses: ["reserve", "review"] },
  investor_deal: { family: "investor", deal: true, actors: ["investor", "investors"], topics: ["terms", "vote", "buyback", "reason"], fragments: ["amount", "share"], terms: [], clauses: ["board_vote", "buyback_right"] },
  rival_deal: { family: "rival", deal: true, actors: ["team"], topics: ["price", "reason", "staff", "driver"], fragments: ["amount", "years"], terms: [], clauses: ["loan", "early_release"] },
  media: { family: "media", deal: false, actors: ["media"], topics: ["rumour", "result", "plans"], fragments: [], terms: [], clauses: [] },
};

export const CONVERSATION_TYPES = Object.keys(CONVERSATIONS);
export const FAMILIES = ["driver-talk", "chat", "driver", "staff", "sponsor", "board", "supplier", "investor", "rival", "media", "story"];
export const TOPICS = [...new Set(Object.values(CONVERSATIONS).flatMap((entry) => entry.topics))];
export const CLAUSES = [...new Set(Object.values(CONVERSATIONS).flatMap((entry) => entry.clauses))];

/** The parameters of a clause: kind of each. */
export const CLAUSE_PARAMS = {
  performance_exit: { position: "position", round: "round" },
  option: { side: ["team", "driver"] },
  equal_role: {},
  next_upgrade: {},
  per_result: { result: ["point", "podium"], amount: "money" },
  upgrade_by: { round: "round" },
  free_to_talk: {},
  autonomy: {},
  resources: { amount: "money" },
  exclusive: {},
  image_exit: {},
  results_bonus: { result: ["points", "podium", "win"], amount: "money" },
  late_payment: { races: "count" },
  reserve: { share: "ratio" },
  review: { round: "round" },
  board_vote: { subject: ["colour", "car", "second_driver"] },
  buyback_right: { year: "year" },
  loan: { person: "text" },
  early_release: { races: "count" },
};

/** Option ids beyond clauses: `rumour:deny`, `press:target`, `founder:driver`, or an arc's own `story:<choice>`. */
export const OPTION = /^[a-z][a-z0-9_-]{0,31}(:[a-z0-9][a-z0-9_-]{0,47})?$/;

/** §6: the order in which an act and its terms are written. The same act is always the same text. */
export const ACT_KEYS = ["act", "topic", "option", "terms", "target", "ask"];
export const TERM_KINDS = {
  salary: "money", bonus: "money", years: "years", role: ["first", "equal", "second"], seat: ["race", "reserve"], start: ["now", "next"],
  replace: "text", amount: "money", position: "position", days: "count", notice: "count", space: "text", share: "share", clauses: "clauses",
};
export const TERM_KEYS = Object.keys(TERM_KINDS);

/** §5.1: who can be on the other side. */
export const REF_KINDS = ["driver", "agent", "staff", "sponsor", "team", "supplier", "board", "investors", "investor", "media"];
const REF = /^(?:(?:driver|agent|staff|sponsor|team|supplier|media):[\p{L}\p{N}][\p{L}\p{N} _.'&-]{0,63}|board(?::\d)?|investors|investor:\d)$/u;
export const isRef = (ref) => typeof ref === "string" && REF.test(ref);
export const refKind = (ref) => (isRef(ref) ? ref.split(":")[0] : null);
export const refId = (ref) => (isRef(ref) && ref.includes(":") ? ref.slice(ref.indexOf(":") + 1) : null);

/** §6.2: a fact and its marks; a mark ending in `?` may be missing. */
export const FACTS = {
  contract_end: ["year"], current_terms: ["salary", "role"], asked_terms: ["salary", "years", "role"], clause_state: ["clause", "races_left"], notice_period: ["weeks"], seat_open: ["seat"],
  rivals_interested: ["count"], rival_bid: ["team", "salary?"], deadline_near: ["races_left"], alternative: ["kind"],
  last_result: ["position", "race"], season_form: ["points", "position"], team_form: ["position"], teammate_gap: ["points"], car_rank: ["position"], reliability: ["count"], upgrade_due: ["part", "races_left"], upgrade_fitted: ["part"],
  promise_active: ["promise", "races_left"], promise_kept: ["promise"], promise_broken: ["promise", "year"], paid_on_time: [], paid_late: ["count"], past_talk: ["topic", "race"],
  budget_left: ["amount"], forecast: ["amount"], cap_left: ["amount"], sponsor_goal: ["goal", "progress"], sponsor_quality: ["word"], activation_days: ["done", "due"], solvency: ["word"], mandate_target: ["position"], reserve: ["amount"], equity_share: ["share"], project_status: ["project", "races_left"],
  rumour_seen: ["subject", "word"], rumour_source: ["source"], arc_state: ["arc"], next_race: ["race"], standings: ["driver", "position"], season_story: ["word"], history_note: ["event"],
};
export const FACT_KINDS = Object.keys(FACTS);
export const marksOf = (kind) => (FACTS[kind] || []).map((mark) => mark.replace("?", ""));

/** Every mark a line may carry, besides the numbered copies (`position_2`). */
export const MARKS = [...new Set([...FACT_KINDS.flatMap(marksOf), ...TERM_KEYS.filter((key) => key !== "clauses"), "salary_old", "amount_old", "years_old", "bonus_old", "days_old", "notice_old", "share_old", "position_old"])];
export const isMark = (mark) => MARKS.includes(String(mark).replace(/_\d+$/, ""));

export const REACTION_ACTS = ["open", "counter", "accept", "refuse", "evade", "inform", "warn", "leave", "thank", "ask_back", "clarify", "redirect", "wait"];
export const REACTION_REASONS = ["salary", "years", "role", "seat", "clause", "money", "trust", "rivals", "deadline", "performance", "car", "notice", "autonomy", "resources", "space", "exclusivity", "days", "image", "target", "patience", "reserve", "equity", "vote", "price", "delivery", "timing", "insult", "bluff", "window", "era", "strict", "satisfied", "greeting", "news", "chat", "off_topic", "unclear"];
export const OUTCOMES = ["agreed", "broken", "expired", "open"];

export const MATTER_KINDS = ["talk", "deal", "story", "press", "promise_due", "contract_expiring", "vacancy", "arrival", "budget_alert", "mandate", "sponsor_quality", "part_choice", "rumour"];
export const OBLIGATION_KINDS = ["roleEqual", "roleFirst", "seatNext", "nextUpgrade", "upgradeBy", "freeToTalk", "staffResources", "autonomy", "notSoldTo", "activationDays", "payOnTime", "reserveMin"];
export const OBLIGATION_STATES = ["active", "kept", "broken", "void"];

export const MEASURES = ["constructorsPosition", "driverPosition", "points", "wins", "podiums", "beatsTeammate", "beatsTeam", "topTenGrid", "bothFinish", "mechanicalDnfs", "upgradeFitted", "roleHeld", "seatHeld", "nextUpgradeTo", "activationDays", "paidOnTime", "cashAbove", "notSoldTo", "staffInPost", "freeToTalk"];
export const WINDOWS = ["race", "until", "share", "season-end"];

/** §6.2: the parameters of an effect. `[min, max]` limits a number; a list closes a word; `?` marks an optional one. */
export const EFFECTS = {
  cash: { share: [-0.1, 0.1], category: "text" },
  trust: { to: "ref", delta: [-25, 15] },
  morale: { driver: "text", delta: [-12, 12] },
  confidence: { delta: [-12, 8] },
  reputation: { delta: [-5, 5] },
  fans: { share: [-0.1, 0.1] },
  obligation: { kind: OBLIGATION_KINDS, to: "ref", "cond?": "condition", ticks: [1, 40], "weight?": [0, 1] },
  deal: { dealType: CONVERSATION_TYPES, actor: "ref", subject: "text" },
  design: { designId: "text", param: ["cost", "rounds", "quality", "risk", "units"], delta: [-2, 2] },
  areaGain: { area: ["aero", "power", "chassis", "reliability"], points: [-3, 0.6] },
  rumour: { claim: "object", source: "text", truth: "text" },
  staffMove: { person: "text", post: ["technical", "aero", "engineering", "operations", "commercial"], ticks: [0, 20] },
  clause: { to: "ref", cond: "condition", amount: [0, 1e9] },
  hqDiscount: { building: "text", share: [0, 1] },
  hqDelay: { building: "text", ticks: [0, 20] },
  activation: { dealId: "text", days: [-20, 20] },
  academyDay: { driver: "text" },
  carSponsor: { dealId: "text", slot: "text", on: "boolean" },
  equity: { investor: "text", share: [0, 15], kind: ["sell", "buyback"] },
  flag: { key: "text", value: "any" },
  arc: { arc: "text", delay: [0, 40] },
};
export const EFFECT_TYPES = Object.keys(EFFECTS);

/** Where a lane's hook goes inside each step (§6.1). The core's own work sits at these numbers; slot in between. */
export const HOOKS = ["afterRace", "afterMarket", "beat", "winterTick", "preseasonTick", "seasonEnd", "switchTeam", "newSeason"];
export const ORDER = {
  afterRace: { clauses: 20, payments: 30, arrivals: 40, obligations: 50, oblivion: 60 },
  afterMarket: { intents: 20, rumours: 30, deadlines: 40 },
  tick: { deadlines: 20, arrivals: 30, offers: 40, beat: 50 },
  seasonEnd: { conditions: 20, obligations: 30, mandate: 40, dividends: 50 },
  switchTeam: { core: 20 },
  newSeason: { core: 10, windows: 20, mandate: 30, budget: 40, intents: 50 },
};

/** Why something was not done. */
export const ERRORS = ["busy", "closed", "era", "window", "cooldown", "invalid", "illegal", "money", "contacts", "limit", "variable", "conflict", "once", "unknown"];

export const isAct = (act) => ACTS.includes(act);
