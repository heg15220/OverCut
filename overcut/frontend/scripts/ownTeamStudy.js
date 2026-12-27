#!/usr/bin/env node
/**
 * RF-CAR-06, RNF-07: does any choice of "Mi equipo" dominate? Plays own-team careers on the quick mode with an autopilot
 * that signs sponsors and develops the car with the money it has, in parallel processes, and compares the options.
 *
 *   node scripts/ownTeamStudy.js choices   founders and philosophies against the neutral team
 *   node scripts/ownTeamStudy.js budget    random shares of the 12 points and what each point is worth (regression)
 *   node scripts/ownTeamStudy.js allin     five points on one item, the rest spread
 *   node scripts/ownTeamStudy.js backers   where each kind of team starts and how it does, and what its investors ask
 *   node scripts/ownTeamStudy.js ambitions the same three ambitions taken again every winter, against none
 *   options: --seeds 4 --years 1988,2012,2024 --seasons 2 --workers 6 --out <file.json> --only neutral,reliability
 */

const fs = require("fs");
const path = require("path");
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");

const MODULES = path.join(path.resolve(__dirname, ".."), "src", "modules");
const MANAGER = path.join(MODULES, "overcutManager");
const KEYS = ["car", "factory", "design", "staff", "crew", "cash"];

const work = () => {
  /* eslint-disable global-require, import/no-dynamic-require, import/no-extraneous-dependencies */
  require(path.join(__dirname, "..", "node_modules", "sucrase", "register"));
  const from = (file) => require(path.join(MANAGER, file));
  const C = from("engine/career");
  const { resolveEvent } = from("engine/events");
  const { startNextSeason } = from("engine/offseason");
  const { acceptSponsorOffer } = from("engine/finance");
  const { takeAmbition } = from("engine/ownTeam");
  const { expectedRankOf } = from("engine/world");
  const D = from("engine/development");
  const { fallbackBootstrap } = require(path.join(MODULES, "overcutTrayectoria", "data", "fallbackBootstrap"));
  const { reference } = from("data/reference");
  /* eslint-enable */
  const packs = {};
  const contextFor = (year, seasons) => {
    for (let y = year; y < Math.min(2027, year + seasons + 1); y += 1) packs[y] = packs[y] || from(`data/seasons/${y}.json`);
    return C.createContext(fallbackBootstrap, reference, packs);
  };

  const develop = (career) => {
    (career.finances.sponsorOffers || []).slice().forEach((offer) => acceptSponsorOffer(career, offer.id));
    (career.rd.done || []).filter((entry) => entry.designId && entry.year === career.year && entry.round === career.round && !entry.failed && !career.rd.built.some((row) => row.design === entry.designId))
      .forEach((entry) => D.manufactureParts(career, { designId: entry.designId, count: 2, fit: "both" }));
    const reserve = career.finances.seasonIncome * 0.12;
    for (let guard = 0; guard < 4; guard += 1) {
      const team = career.world.teams[career.teamId];
      const options = team.parts.list.map((part) => D.designQuote(career, { part, target: career.round > career.world.races.length * 0.6 ? "next" : "now" }))
        .filter((quote) => !quote.error && !quote.blocked.length && career.finances.balance - quote.cost > reserve && !career.rd.designs.some((entry) => entry.part === quote.part))
        .map((quote) => ({ quote, value: ((quote.expected.areas.aero || 0) * 0.38 + (quote.expected.areas.power || 0) * 0.32 + (quote.expected.areas.chassis || 0) * 0.3 + (quote.expected.areas.reliability || 0) * 0.05) / quote.cost }))
        .sort((a, b) => b.value - a.value);
      if (!options.length || D.startDesign(career, options[0].quote).error) break;
    }
  };

  parentPort.on("message", ({ index, year, seed, seasons, choice: { retake, ...choice } }) => {
    const context = contextFor(year, seasons);
    const world = C.seasonWorld(context, year, seed);
    // Two free drivers of the middle of the market: the same for every option of a seed.
    const free = Object.values(world.drivers).filter((driver) => driver.status === "free").sort((a, b) => b.rating - a.rating || (a.id < b.id ? -1 : 1));
    const career = C.createCareer(context, { year, seed, custom: { name: "Study Racing", hq: "oxon", backer: "corporate", driverIds: free.slice(1, 3).map((driver) => driver.id), ...choice } });
    const start = { rank: expectedRankOf(career.world, career.teamId), teams: career.world.order.length, cash: career.finances.balance / career.finances.seasonIncome };
    const income = career.finances.seasonIncome;
    const out = [];
    const earned = () => [...career.ownTeam.ambitions, ...career.ownTeam.pastAmbitions].reduce((sum, entry) => sum + (entry.paid || 0), 0) / income;
    for (let season = 0; season < seasons && !career.ended; season += 1) {
      const asked = career.board.expected;
      const pace = expectedRankOf(career.world, career.teamId);
      const paid = earned();
      while (career.phase !== "review" && !career.ended) {
        develop(career);
        C.simulateWeekend(career);
        C.closeWeekend(career);
        career.inbox.filter((item) => item.kind === "event" && !item.event.resolved).forEach((item) => resolveEvent(career, item.id, item.event.options[item.event.options.length - 1].id));
      }
      const rows = career.season.results.flatMap((race) => race.rows.filter((row) => row.teamId === career.teamId).map((row) => (row.status === "finished" ? row.position : race.rows.length) / race.rows.length));
      out.push({ place: rows.reduce((sum, value) => sum + value, 0) / rows.length, position: career.history[career.history.length - 1]?.position, cash: career.finances.balance / income, ended: career.ended?.reason || null, asked, pace, confidence: career.board.confidence, paid: earned() - paid });
      if (career.ended || season + 1 === seasons) break;
      C.openOffseason(career);
      startNextSeason(context, career);
      if (retake) retake.forEach((id) => takeAmbition(career, id));
    }
    parentPort.postMessage({ index, start, out, fans: career.ownTeam.fans, merch: career.ownTeam.merchandising / income, done: career.ownTeam.ambitions.filter((entry) => entry.status === "done").map((entry) => entry.id) });
  });
  parentPort.postMessage({ ready: workerData });
};

const study = () => {
  const args = { mode: process.argv[2] || "choices", seeds: 4, years: [1988, 2012, 2024], seasons: 2, workers: 6, shares: 36 };
  for (let i = 3; i < process.argv.length; i += 2) {
    const key = process.argv[i].slice(2);
    args[key] = key === "years" ? process.argv[i + 1].split(",").map(Number) : ["out", "only"].includes(key) ? process.argv[i + 1] : Number(process.argv[i + 1]);
  }
  const balance = JSON.parse(fs.readFileSync(path.join(MANAGER, "data", "balance", "own-team.json"), "utf8"));
  const names = (table) => Object.keys(table).filter((key) => !key.startsWith("$"));

  /** Shares of the points without a random source: a small congruential walk, the same every run. */
  const shares = (count) => {
    let state = 12345;
    const next = (n) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * n);
    };
    return Array.from({ length: count }, () => {
      const budget = Object.fromEntries(KEYS.map((key) => [key, 0]));
      for (let left = balance.budget.total; left > 0;) {
        const key = KEYS[next(6)];
        if (budget[key] < balance.budget.max) {
          budget[key] += 1;
          left -= 1;
        }
      }
      return budget;
    });
  };

  const CHOICES = {
    choices: () => [["neutral", {}], ...names(balance.founders).map((founder) => [`founder ${founder}`, { founder }]), ...names(balance.philosophies.list).filter((id) => id !== "balanced").map((philosophy) => [`philosophy ${philosophy}`, { philosophy }])],
    budget: () => shares(args.shares).map((budget) => [KEYS.map((key) => budget[key]).join("-"), { budget }]),
    allin: () => [["even", {}], ...KEYS.map((name, k) => [`all in ${name}`, { budget: Object.fromEntries(KEYS.map((key, i) => [key, i === k ? 5 : i === (k + 2) % 6 || i === (k + 4) % 6 ? 2 : 1])) }])],
    backers: () => ["garagiste", "corporate", "manufacturer"].flatMap((backer) => [[backer, { backer, ambitions: ["points", "podium", "youngster"] }], [`${backer}, car 5`, { backer, budget: { car: 5, factory: 2, design: 2, staff: 1, crew: 1, cash: 1 } }]]),
    ambitions: () => ["corporate", "manufacturer"].flatMap((backer) => [[backer, { backer }], [`${backer}, retaken`, { backer, ambitions: ["points", "podium", "win"], retake: ["points", "podium", "win"] }]]),
  };

  const options = CHOICES[args.mode]().filter(([name]) => !args.only || args.only.split(",").some((part) => name.includes(part)));
  const jobs = [];
  options.forEach(([, choice], option) => args.years.forEach((year) => {
    for (let seed = 0; seed < args.seeds; seed += 1) jobs.push({ option, year, seed: `own-${year}-${seed}`, seasons: args.seasons, choice });
  }));

  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const fmt = (value, digits = 3) => (Number.isFinite(value) ? value.toFixed(digits) : "-");
  const placeOf = (result) => mean(result.out.map((season) => season.place));
  const cashOf = (result) => result.out[result.out.length - 1].cash;

  /** Least squares by the normal equations. */
  const solve = (rows, targets) => {
    const size = rows[0].length;
    const m = Array.from({ length: size }, (_, i) => [...Array.from({ length: size }, (__, j) => rows.reduce((sum, row) => sum + row[i] * row[j], 0)), rows.reduce((sum, row, k) => sum + row[i] * targets[k], 0)]);
    for (let i = 0; i < size; i += 1) {
      const pivot = m.slice(i).reduce((best, row, k) => (Math.abs(row[i]) > Math.abs(m[best][i]) ? i + k : best), i);
      [m[i], m[pivot]] = [m[pivot], m[i]];
      for (let r = 0; r < size; r += 1) {
        if (r === i) continue;
        const f = m[r][i] / m[i][i];
        for (let c = i; c <= size; c += 1) m[r][c] -= f * m[i][c];
      }
    }
    return m.map((row, i) => row[size] / row[i]);
  };

  const report = () => {
    // Against the same year and seed of the other options, so the season's own luck cancels out.
    const key = (job) => `${job.year}${job.seed}`;
    const base = {};
    jobs.forEach((job) => (base[key(job)] ||= []).push(job.result));
    const rel = jobs.map((job) => {
      const field = ["choices", "allin"].includes(args.mode) ? jobs.filter((other) => other.option === 0 && key(other) === key(job)).map((other) => other.result) : base[key(job)];
      return { job, place: placeOf(job.result) - mean(field.map(placeOf)), cash: cashOf(job.result) - mean(field.map(cashOf)) };
    });
    if (args.mode === "budget") {
      // The six amounts always add up to the same, so cash is the reference and each item reads against their average.
      const rows = rel.map(({ job }) => KEYS.slice(0, 5).map((name) => job.choice.budget[name] - balance.budget.neutral));
      const worth = (values) => {
        const found = [...solve(rows, values), 0];
        return found.map((value) => value - mean(found));
      };
      const place = worth(rel.map((entry) => entry.place * 100));
      const cash = worth(rel.map((entry) => entry.cash * 100));
      console.log("| a point in, against the average item | mean finish, % of the field (less is better) | cash after, % of a season's income |\n| --- | --- | --- |");
      KEYS.forEach((name, i) => console.log(`| ${name} | ${fmt(place[i], 2)} | ${fmt(cash[i], 1)} |`));
    }
    console.log("\n| option | start | mean finish vs. | ± | cash after vs. | best title place | ended | merch/income |\n| --- | --- | --- | --- | --- | --- | --- | --- |");
    options.map(([name], option) => {
      const own = rel.filter((entry) => entry.job.option === option);
      const m = mean(own.map((entry) => entry.place));
      const sd = Math.sqrt(mean(own.map((entry) => (entry.place - m) ** 2)) / Math.max(1, own.length - 1));
      const results = own.map((entry) => entry.job.result);
      return { m, line: `| ${name} | ${args.years.map((year) => { const r = own.find((entry) => entry.job.year === year).job.result.start; return `${r.rank}/${r.teams}`; }).join(" ")} | ${fmt(m * 100, 1)} | ${fmt(sd * 100, 1)} | ${fmt(mean(own.map((entry) => entry.cash)) * 100, 0)} | ${Math.min(...results.flatMap((r) => r.out.map((s) => s.position || 99)))} | ${results.filter((r) => r.out.some((s) => s.ended)).map((r) => r.out[r.out.length - 1].ended).join(",") || "-"} | ${fmt(mean(results.map((r) => r.merch / r.out.length)) * 100, 1)} % |` };
    }).sort((a, b) => a.m - b.m).forEach(({ line }) => console.log(line));
    if (["backers", "ambitions"].includes(args.mode)) {
      console.log("\n| option | season | car | investors ask | finished | confidence after | out | ambitions, % of income |\n| --- | --- | --- | --- | --- | --- | --- | --- |");
      options.forEach(([name], option) => {
        for (let season = 0; season < args.seasons; season += 1) {
          const played = jobs.filter((job) => job.option === option).map((job) => job.result.out[season]).filter(Boolean);
          const full = played.filter((entry) => entry.position);
          if (played.length) console.log(`| ${name} | ${season + 1} | ${fmt(mean(full.map((entry) => entry.pace)), 1)} | ${fmt(mean(full.map((entry) => entry.asked)), 1)} | ${fmt(mean(full.map((entry) => entry.position)), 1)} | ${fmt(mean(played.map((entry) => entry.confidence)), 0)} | ${played.filter((entry) => entry.ended).length}/${played.length} | ${fmt(mean(played.map((entry) => entry.paid)) * 100, 1)} |`);
        }
      });
    }
    if (args.out) fs.writeFileSync(args.out, JSON.stringify({ args, options, jobs }));
  };

  let nextJob = 0;
  let done = 0;
  const started = Date.now();
  for (let w = 0; w < Math.min(args.workers, jobs.length); w += 1) {
    const worker = new Worker(__filename, { workerData: w });
    worker.on("error", (error) => { throw error; });
    worker.on("message", (message) => {
      if (message.index !== undefined) {
        jobs[message.index].result = message;
        done += 1;
      }
      if (nextJob < jobs.length) {
        worker.postMessage({ index: nextJob, ...jobs[nextJob] });
        nextJob += 1;
      } else worker.terminate();
      if (done === jobs.length) {
        console.log(`${jobs.length} careers of ${args.seasons} seasons in ${Math.round((Date.now() - started) / 1000)} s\n`);
        report();
      }
    });
  }
};

if (isMainThread) study();
else work();
