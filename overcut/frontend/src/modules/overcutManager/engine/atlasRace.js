// RF-3D-03. Both calendars and the offline catalogue use the same path and pit revision.
import { elevationProfileCm, encodeHalves, encodePath } from "./atlasPath";
import pitLanes from "../data/atlasPitLanes.json";

export function atlasRace(site) {
  const pit = pitLanes[site.id];
  return {
    atlasId: site.id, atlasRevision: site.revision, atlasWidth: site.width,
    ...(site.halves ? { atlasHalves: encodeHalves(site.halves) } : {}),
    atlasPit: pit && pit.revision === site.revision ? pit : null,
    atlasPath: encodePath(site), atlasElevationCm: elevationProfileCm(site.points),
    lengthKm: (site.measured || site.length) / 1000,
  };
}
