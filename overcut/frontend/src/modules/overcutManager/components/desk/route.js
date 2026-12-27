/**
 * Where every section lives and how it is written in the address (GESTION-VIVA §9.1). Pure and small: the shell reads it
 * before the hub has been downloaded. The old names keep working, because archived messages and other screens use them.
 */

const OFFICE = { board: "board", budget: "budget", ledger: "budget", hq: "facilities", sponsors: "sponsors" };

/** Old name → { id, params } of today. */
export const ALIASES = {
  central: () => ({ id: "today" }),
  inbox: (params) => ({ id: "messages", params }),
  calendar: (params) => ({ id: "agenda", params }),
  standings: (params) => ({ id: "championship", params }),
  staff: (params) => ({ id: "technicians", params }),
  office: ({ tab, ...params }) => ({ id: OFFICE[tab] || "board", params: tab === "ledger" ? { ...params, tab } : params }),
  paddock: ({ tab, ...params }) => (tab === "engineering" ? { id: "factory", params: { ...params, tab } } : { id: "market", params: { ...params, tab: tab === "academy" ? "academy" : "rumours" } }),
};

export const HOME = "today";
export const resolveSection = (id, params = {}) => {
  const target = ALIASES[id]?.(params || {}) || { id: id || HOME, params };
  return { id: target.id, params: target.params || {} };
};

/** The address keeps only plain values; anything else travels in the history entry. */
export const searchOf = ({ id, params }) => {
  const query = new URLSearchParams({ s: id });
  Object.entries(params).forEach(([key, value]) => {
    if (["string", "number", "boolean"].includes(typeof value)) query.set(key, String(value));
  });
  return `?${query}`;
};
export const sectionFrom = (search, state) => {
  const { s, ...params } = Object.fromEntries(new URLSearchParams(search));
  const target = resolveSection(s, params);
  return state?.params && searchOf({ id: target.id, params: state.params }) === searchOf(target) ? { id: target.id, params: state.params } : target;
};
