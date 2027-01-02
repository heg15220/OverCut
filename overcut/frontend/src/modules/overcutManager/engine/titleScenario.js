import { projectTitles } from "./titleRace";

// A private what-if classification for the strategy screen. Positions are
// places, never point values: a move shifts everyone between the two places.
export function scenarioGrid(ctx, grid) {
  const { field } = ctx.current;
  const ids = [...new Set(grid?.length ? grid : field.byDriver.keys())];
  return ids.filter(id => field.byDriver.has(id)).map((id, i) => ({
    driverId: id, teamId: field.byDriver.get(id), name: ctx.career.world.drivers[id]?.name || id,
    status: "finished", position: i + 1,
  }));
}

export function changeFinish(rows, driverId, place) {
  const driver = rows.find(row => row.driverId === driverId);
  if (!driver || !Number.isInteger(place) || place < 0 || place > rows.length) return rows;
  const rest = rows.filter(row => row !== driver);
  const ahead = place ? Math.min(place - 1, rest.filter(row => row.status === "finished").length) : rest.length;
  rest.splice(ahead, 0, { ...driver, status: place ? "finished" : "retired" });
  return rest.map((row, i) => ({ ...row, position: i + 1 }));
}

// Three rows fit above the team orders. Keep the leader and both of
// the manager's contenders even if they have slipped outside the top 3.
export function titleRows(table) {
  const contenders = table.own.filter(row => row.alive);
  const rows = new Set([table.leader, ...(contenders.length ? contenders : table.focus ? [table.focus] : []), ...table.entries]);
  return [...rows].slice(0, 3).sort((a, b) => a.position - b.position);
}

// Countback details whenever points alone don't explain a change of leader.
export function decider(table) {
  const [a, b] = table.entries;
  if (!a || !b || a.total !== b.total) return null;
  for (let i = 1; i < Math.max(a.places.length, b.places.length); i++) {
    const first = a.places[i] || 0, second = b.places[i] || 0;
    if (first !== second) return { position: i, first, second };
  }
  return { position: null };
}

// The projected order already includes retirements. Change ONE car's finish
// at a time, retaining everyone else's relative order and the actual fastest
// lap holder. This is a conditional scenario, never an instruction to the AI.
export function finishTargets(ctx, rows, fastest, category) {
  const start = ctx.start[category];
  const drivers = category === "drivers";
  const active = rows.filter(r => r.status === "finished").length;
  return rows.filter(r => r.teamId === ctx.career.teamId).map(row => {
    const candidate = drivers ? start.own.find(o => o.id === row.driverId) : start.focus;
    const goal = candidate?.canSeal ? "title" : "lead";
    const base = { row, goal, position: null };
    if (!candidate?.alive) return { ...base, reason: "out" };
    if (row.status !== "finished") return { ...base, reason: "retired" };
    for (let p = active; p >= 1; p--) {
      const field = changeFinish(rows, row.driverId, p);
      const table = projectTitles(ctx, field, fastest)[category];
      const best = goal === "title" ? table.winner : table.leader;
      if (best?.id === candidate.id) return { ...base, position: p };
    }
    return { ...base, reason: "others" };
  });
}
