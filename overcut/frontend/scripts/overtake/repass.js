// PISTA-FLUIDA PF-4 (11/12/2026): the pairs of a step race that change places more than twice in two laps of the leader
// (orderWatch.test.js VIEW-09), with the laps and causes of their flips. Usage: node scripts/overtake/repass.js "$(pwd)" <seeds…>
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { watchOrder, pairWindowCounts } = require(path.join(MANAGER, "engine", "sim", "orderWatch"));
for (const seed of process.argv.slice(3)) {
  const r = watchOrder({ seed });
  const counts = pairWindowCounts(r.pairs, 2);
  r.pairs.forEach((flips, key) => {
    const real = flips.filter((f) => ["duel", "pit", "incident", "blue", "none"].includes(f.cause) && f.lap > 1);
    for (let k = 0; k + 2 < real.length; k += 1) {
      if (real[k + 2].lap - real[k].lap < 2) {
        const [i, j] = key.split(":").map(Number);
        console.log(seed, r.state.cars[i].id, r.state.cars[j].id, JSON.stringify(real.slice(k, k + 3)));
        break;
      }
    }
  });
  if (!counts) console.log(seed, "no counts");
}
