// RF-CAR-02/03/05/06. A calendar belongs to one year. The career mode, grid,
// transfers, scoring and winter continue to belong to the normal career.
export function checkCareerCalendar(year, races) {
  if (races == null) return;
  if (!Array.isArray(races) || !races.length || races.some((race, i) =>
    !race?.personalized || race.round !== i + 1 || !race.date?.startsWith(year + "-") ||
    (i > 0 && race.date <= races[i - 1].date) || (race.sprint && year < 2021))) {
    throw Error("invalid-calendar");
  }
}

export function applyCareerCalendar(world, races) {
  if (!races) return;
  world.races = races;
  world.customCalendar = true;
  // Historical results and events indexed by round no longer match the venues.
  world.events = [];
  world.anchors = null;
  if (!world.regulations) return;
  const pointsScheme = { ...world.regulations.pointsScheme };
  // 1976–80 counted the best finishes in each half. Keep the quotas and
  // scale the boundaries so that extra rounds can also score.
  const blocks = pointsScheme.bestResultsSplit;
  if (blocks?.length) {
    const total = blocks[blocks.length - 1].toRound;
    const boundary = n => Math.round(n * races.length / total);
    pointsScheme.bestResultsSplit = blocks.map(block => ({
      ...block, fromRound:boundary(block.fromRound - 1) + 1, toRound:boundary(block.toRound),
    })).filter(block => block.fromRound <= block.toRound);
  }
  world.regulations = { ...world.regulations, pointsScheme, nonScoringEntries:[],
    sprintWeekends: races.filter(race => race.sprint).length };
}
