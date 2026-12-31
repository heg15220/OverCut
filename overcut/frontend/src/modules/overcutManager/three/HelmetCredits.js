/**
 * The helmets of a season's drivers with where their facts come from (RF-3D-06, SRS §3.3/§7.3): design,
 * how it was picked (that season, a one-off, the nearest earlier design, or the team-colour fallback),
 * confidence (S / V / NV), the sources it was read from, and whether a 3D model or our painted primitive
 * draws it. No pictures of the real helmets: only links to where the facts were read. When a 3D model
 * draws any of them, the base model those GLBs are built on is credited too: title, author, licence,
 * source and "modified" (CC BY 4.0, data/helmet-base.json; criterion 7.2 "autor y licencia de cada GLB").
 */

import React, { useMemo } from "react";
import crewAssets from "../data/pit-crew-assets.json";
import { HELMET_MANIFEST, helmetBaseCredit, helmetCredits } from "./assets/helmetPick";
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

/** The base model's credit: "Title" by Author · licence · modified. */
export function HelmetBaseCredit({ base }) {
  if (!base) return null;
  const title = base.sourceUrl ? (
    <a href={base.sourceUrl} target="_blank" rel="noopener noreferrer">
      “{base.title}”
    </a>
  ) : (
    `“${base.title}”`
  );
  const author = base.authorUrl ? (
    <a href={base.authorUrl} target="_blank" rel="noopener noreferrer">
      {base.author}
    </a>
  ) : (
    base.author
  );
  const licence = base.licenceUrl ? (
    <a href={base.licenceUrl} target="_blank" rel="noopener noreferrer">
      {base.licence}
    </a>
  ) : (
    base.licence
  );
  return (
    <li className="mn-helmet-credits__base" data-licence={base.licence}>
      {t("Modelo base de los cascos: ", "Helmet base model: ")}
      {title}
      {t(" de ", " by ")}
      {author}
      {" · "}
      {licence}
      {base.modified && ` · ${t("modificado (solo la forma; librea y texturas propias)", "modified (shape only; own livery and textures)")}`}
    </li>
  );
}

/** The pit crew's figure (RF-3D-06, criterion 7.2): a CC BY helmet, modified, on a CC0 body. */
export function CrewCredit({ figure = crewAssets.figure }) {
  if (!figure) return null;
  return (
    <p className="mn-helmet-credits mn-helmet-credits__crew" data-licence={figure.license}>
      {t("Mecánicos: ", "Pit crew: ")}
      <span title={figure.attribution}>{figure.author}</span>
      {" · "}
      {figure.license}
      {figure.modified && ` · ${t("modificado", "modified")}`}
    </p>
  );
}

export function HelmetCredits({ year, drivers, options }) {
  const rows = useMemo(() => helmetCredits(drivers, year, options), [drivers, year, options]);
  const base = useMemo(() => helmetBaseCredit(rows, options?.manifest || HELMET_MANIFEST), [rows, options]);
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
      <HelmetBaseCredit base={base} />
    </ul>
  );
}

export default HelmetCredits;
