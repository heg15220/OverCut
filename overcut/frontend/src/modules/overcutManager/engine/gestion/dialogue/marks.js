/**
 * Marks: the only way a figure or a name gets into a line (GESTION-VIVA §8.4-§8.6). A reaction decides which marks exist
 * and what they hold; the writer, person or model, only places them.
 */

const OLD = "_old";

/** Every mark of a reaction in a fixed order: [{ mark, value, fact }]. A repeated one is numbered: {count}, {count_2}. */
export const marksOfReaction = (reaction) => {
  const out = [];
  const seen = {};
  const add = (mark, value, fact = null) => {
    if (value === null || value === undefined) return;
    seen[mark] = (seen[mark] || 0) + 1;
    out.push({ mark: seen[mark] > 1 ? `${mark}_${seen[mark]}` : mark, value, fact });
  };
  (reaction.moved || []).forEach(({ issue, from, to }) => {
    if (issue === "clauses") return;
    add(issue, to);
    if (typeof from === "number") add(`${issue}${OLD}`, from);
  });
  (reaction.facts || []).forEach((entry) => Object.entries(entry.slots || {}).forEach(([mark, value]) => add(mark, value, entry.id)));
  return out;
};

export const slotsOf = (reaction) => Object.fromEntries(marksOfReaction(reaction).map(({ mark, value }) => [mark, value]));

/** The marks of some of its facts: the ones a line must show when it answers with them. */
export const marksOfFacts = (reaction, ids) => marksOfReaction(reaction).filter((entry) => ids.includes(entry.fact)).map((entry) => entry.mark);

const PLACE = /\{([a-z_]+(?:_\d+)?)\}/g;
export const placedMarks = (text) => [...String(text).matchAll(PLACE)].map((match) => match[1]);
export const fillMarks = (text, fill) => String(text).replace(PLACE, (whole, mark) => fill(mark) ?? whole);
