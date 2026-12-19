// RF-STF-04/06. A prior for continuity, conditional on staying in F1.
// At the opening round, use car pace and neutral teammate evidence.
import model from "../data/market-continuity.model.json";
import balance from "../data/balance/market.json";
import { predict } from "./marketFeatures";
import { constructorStandings, driverStandings } from "./standings";
import { teamsByPace } from "./world";

const B = balance.negotiation;
export function continuityTable(c) {
  const count = c.season.results.length;
  const order = count ? constructorStandings(c).map(row => row.teamId) : teamsByPace(c.world).map(team => team.id);
  const pts = new Map(driverStandings(c).map(d => [d.driverId, d.total]));
  const table = {};
  order.forEach((teamId, rank) => {
    const team = c.world.teams[teamId];
    for (const id of team.drivers) {
      const d = c.world.drivers[id];
      if (!d || !Number.isFinite(d.age)) continue;
      const best = Math.max(0, ...team.drivers.filter(m => m !== id).map(m => pts.get(m) || 0));
      const own = Math.max(0, pts.get(id) || 0);
      const entered = c.season.drivers[id]?.starts || 0;
      const row = { year: Math.min(c.year, 2026), age: d.age,
        strength: 1 - rank / Math.max(1, order.length - 1),
        starts: count ? Math.min(1, entered / count) : 1,
        advantage: (own - best) / (1 + own + best) };
      table[id] = { continuity: predict(model.weights, row), own, best, entered, position: rank + 1 };
    }
  });
  return table;
}

export function contenders(c, driverId) {
  return Object.entries(c.paddock?.teams || {}).filter(([, policy]) => policy.lead?.driverId === driverId)
    .map(([teamId, { lead }]) => ({ teamId, ...lead }));
}

export function leverage(c, d) {
  const grid = d.status === "grid";
  const history = grid ? continuityTable(c)[d.id] : null;
  const rivals = contenders(c, d.id);
  const premium = Math.min(B.premiumCap, rivals.reduce((sum, lead) =>
    sum + (lead.stage === "talks" ? B.talksPremium : lead.stage === "approach" ? B.contactPremium : 0), 0));
  const loyalty = history ? (history.continuity - 0.5) * B.continuityWeight : 0;
  return { history, rivals, premium, loyalty };
}
