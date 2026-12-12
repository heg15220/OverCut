// RF-3D-02/03, RNF-02/08. Only the selected geometry enters the 3D viewer.
import entries from "../../data/atlasCatalog.json";

export const catalog = entries;

export async function loadSite(id) {
  const entry = entries.find(item => item.id === id);
  if (!entry?.available) throw new RangeError("No layout for this site");
  const { default: layout } = await import(/* webpackChunkName: "atlas-[request]" */ `../../data/atlas/${id}.json`);
  if (layout.id !== id || !layout.points?.length || layout.terrain?.heights?.length !== layout.terrain.n ** 2) {
    throw new Error("Invalid circuit dataset");
  }
  return { ...entry, ...layout };
}
