/**
 * The helmets of a season's drivers with where their facts come from (RF-3D-06, SRS §3.3/§7.3): design,
 * how it was picked (that season, a one-off, the nearest earlier design, or the team-colour fallback),
 * confidence (S / V / NV), the sources it was read from, and whether a 3D model or our painted primitive
 * draws it. No pictures of the real helmets: only links to where the facts were read.
 */

import React, { useMemo } from "react";
import { helmetCredits } from "./assets/helmetPick";
import { t } from "../components/texts";

const MATCH = {
  season: () => t("de la temporada", "this season's"),
  race: () => t("especial de este GP", "one-off for this GP"),
  earlier: () => t("el último conocido", "latest known"),
  fallback: () => t("colores del equipo", "team colours"),
};

const CONFIDENCE = {
  S: () => t("visto en fuente fechada", "seen in a dated source"),
  V: () => t("visto, años inferidos", "seen, years inferred"),
  NV: () => t("sin verificar", "not verified"),
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export function HelmetCredits({ year, drivers, options }) {
  const rows = useMemo(() => helmetCredits(drivers, year, options), [drivers, year, options]);
  if (!rows.length) return null;
  return (
    <ul className="mn-helmet-credits" aria-label={t("Cascos", "Helmets")}>
      {rows.map((row) => (
        <li key={row.driverId || row.designId} data-confidence={row.confidence} data-match={row.match}>
          <b>{row.name}</b>
          {" · "}
          <span title={row.notes}>{MATCH[row.match] ? MATCH[row.match]() : row.match}</span>
          {" · "}
          <abbr title={CONFIDENCE[row.confidence] ? CONFIDENCE[row.confidence]() : ""}>{row.confidence}</abbr>
          {" · "}
          {row.model === "glb" ? t("modelo 3D", "3D model") : t("pintado", "painted")}
          {row.sources.length > 0 && " · "}
          {row.sources.map((source, index) => (
            <React.Fragment key={source.url}>
              {index > 0 && ", "}
              <a href={source.url} target="_blank" rel="noopener noreferrer" title={source.what}>
                {hostOf(source.url)}
              </a>
            </React.Fragment>
          ))}
        </li>
      ))}
    </ul>
  );
}

export default HelmetCredits;
