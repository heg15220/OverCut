/**
 * RF-3D-02/03/04, RNF-02/08/09, SRS §7.2. The map and elevation graph
 * stay available without WebGL. Neither projection changes simulation data.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { locale, t } from "../texts";
import { IconArrowLeft, IconAlert, IconPause, IconPlay, IconFlag, IconCamera } from "../icons";
import { catalog, loadSite } from "./atlasData";
import { circuitAliases } from "../../engine/atlasGrandPrix";
import models from "../../data/atlasModels.json";
import { atlasSunSite } from "../../engine/atlasSun";
import AtlasView from "./AtlasView";
import "./atlas.css";

const kinds = {
  road: t("Permanente", "Road course"), street: t("Urbano", "Street"),
  oval: t("Óvalo", "Oval"), trioval: t("Trióvalo", "Tri-oval"),
  hill: t("Subida", "Hill climb"), offroad: t("Todoterreno", "Off-road"),
  fictional: t("Ficticio", "Fictional"),
};
const surfaces = { asphalt: t("Asfalto", "Asphalt"), dirt: t("Tierra", "Dirt"), mixed: t("Mixto", "Mixed") };
const cameras = { orbit: t("Órbita", "Orbit"), drive: t("A bordo", "Onboard"), aerial: t("Aérea", "Aerial"), map: "2D" };
const countryNames = Intl.DisplayNames && new Intl.DisplayNames([locale], { type: "region" });
const country = code => /^[A-Z]{2}$/.test(code) ? countryNames?.of(code) || code : code;
const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const formats = [0, 1, 2, 3].map(digits => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const number = (n, digits = 0) => formats[digits].format(n);
const distance = m => Number.isFinite(m) && m > 0 ? number(m / 1000, 3) + " km" : "—";
const altitude = n => number(n, 1) + " m";
const rows = catalog.map(entry => ({
  ...entry,
  search: normalize([entry.id, entry.name, entry.country, country(entry.country), circuitAliases(entry.id), surfaces[entry.surface]].join(" ")),
})).sort((a, b) => a.name.localeCompare(b.name, locale));
const initial = catalog.find(s => s.id === 87 && s.available) || catalog.find(s => s.available) || catalog[0];

function Catalog({ selected, choose }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [expanded, setExpanded] = useState(false);
  const list = useRef(null);
  const term = normalize(query);
  const visible = rows.filter(row => (!kind || row.kind === kind) && row.search.includes(term));
  const current = visible.find(entry => entry.id === selected.id) || visible[0];
  const label = t("Buscar por circuito o país", "Search circuits or countries");
  useEffect(() => {
    const parent = list.current;
    const active = parent.querySelector("[aria-current=true]");
    if (active && !query && !kind) {
      let first = active;
      while (first.previousElementSibling && active.offsetTop - first.offsetTop < parent.clientHeight / 4) {
        first = first.previousElementSibling;
      }
      parent.scrollTop = first.offsetTop;
    } else parent.scrollTop = 0;
  }, [selected, query, kind, expanded]);
  // Keep the entire catalogue in one tab stop.
  const browse = event => {
    const row = event.target;
    const move = {
      ArrowDown: row.nextElementSibling, ArrowUp: row.previousElementSibling,
      Home: list.current.firstElementChild, End: list.current.lastElementChild,
    };
    if (Object.hasOwn(move, event.key)) {
      event.preventDefault();
      move[event.key]?.focus();
    }
  };

  return (
    <aside className={"at-catalog" + (expanded ? " is-open" : "")} aria-label={t("Catálogo", "Catalogue")}>
      <button className="at-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? t("Cerrar catálogo", "Close catalogue") : t("Cambiar circuito", "Choose circuit")}
        <span>{rows.length}</span>
      </button>
      <div className="at-filters">
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={label} aria-label={label} />
        <select value={kind} aria-label={t("Tipo de circuito", "Circuit type")} onChange={event => setKind(event.target.value)}>
          <option value="">{t("Todos los tipos", "All types")}</option>
          {Object.entries(kinds).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
        <span role="status">{visible.length} / {rows.length}</span>
      </div>
      <div className="at-list" ref={list}>
        {visible.map(entry => (
          <button key={entry.id} aria-current={entry.id === selected.id} tabIndex={current === entry ? 0 : -1}
            onKeyDown={browse} onClick={() => { choose(entry); setExpanded(false); }}>
            <span className="at-country">{entry.country || "—"}</span>
            <span>{entry.name}<small>{entry.available
              ? kinds[entry.kind] + " · " + distance(entry.length)
              : t("Sin trazado", "No layout")}</small></span>
          </button>
        ))}
        {!visible.length && <button onClick={() => { setKind(""); setQuery(""); }}>{t("Sin resultados. Limpiar filtros", "No results. Clear filters")}</button>}
      </div>
    </aside>
  );
}

// Arc length in 3D, including the final segment only on a closed course.
// SVG coordinates use +Z south. No simplification near short hairpins.
function project(site) {
  const points = site.closed ? [...site.points, site.points[0]] : site.points;
  const arc = [0];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  points.forEach(([x, y, z], i) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    if (i) {
      const [a, b, c] = points[i - 1];
      arc.push(arc[i - 1] + Math.hypot(x - a, y - b, z - c));
    }
  });
  const length = arc[arc.length - 1] || 1;
  const unit = Math.max(maxX - minX, maxZ - minZ, 1) / 100;
  const box = [minX - unit * 7, minZ - unit * 7, maxX - minX + unit * 14, maxZ - minZ + unit * 14].join(" ");
  const graphY = y => maxY > minY ? 92 - 84 * (y - minY) / (maxY - minY) : 50;
  const profile = "M" + points.map(([, y], i) => (arc[i] / length * 1000).toFixed(2) + "," + graphY(y).toFixed(2)).join(" ");
  const path = "M" + points.map(([x, , z]) => x + "," + z).join(" ");
  const at = fraction => {
    const target = fraction * length;
    let lo = 0, hi = points.length - 1;
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] > target) hi = mid;
      else lo = mid;
    }
    const ratio = (target - arc[lo]) / (arc[hi] - arc[lo] || 1);
    const value = index => points[lo][index] + (points[hi][index] - points[lo][index]) * ratio;
    return { x: value(0), y: value(1), z: value(2), graphY: graphY(value(1)) };
  };
  return { minY, maxY, unit, box, profile, path, length, at, start: points[0] };
}

function MapView({ track, marker }) {
  const { unit, box, path, start } = track;
  return (
    <div className="at-map">
      <span aria-hidden="true">↑ N</span>
      <svg role="img" aria-label={t("Plano del circuito", "Track map")} viewBox={box}>
        <path d={path} fill="none" stroke="var(--mn-text)" strokeWidth={unit * 1.65} strokeLinejoin="round" />
        <rect x={start[0] - 1.7 * unit} y={start[2] - 1.7 * unit} width={3.4 * unit} height={3.4 * unit} fill="var(--mn-text)" />
        <circle data-testid="atlas-position" cx={marker.x} cy={marker.z} r={3.3 * unit} stroke="var(--mn-bg)" strokeWidth={unit} fill="var(--mn-accent)" />
      </svg>
    </div>
  );
}

function Profile({ site, track, marker, progress, jump }) {
  const base = site.heightBase ?? 0;
  const [preview, setPreview] = useState(null);
  const { length } = track;
  const position = number(progress * length) + " m";
  const height = altitude(base + marker.y);
  const title = t("Perfil de elevación", "Elevation profile");
  return (
    <section className="at-profile">
      <div className="at-row">
        <h3>{title}</h3>
        <span className="at-mono">{position} · {height}</span>
      </div>
      <div className="at-graph">
        <div>
          <span>{altitude(base + track.maxY)}</span>
          <span>{altitude(base + track.minY)}</span>
        </div>
        <div className="at-curve">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={track.profile + " V100 H0 Z"} fill="var(--mn-accent-soft)" />
            <path d={track.profile} fill="none" stroke="var(--mn-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <span style={{ left: progress * 100 + "%" }}>
            <i style={{ top: marker.graphY + "%" }} />
          </span>
          {preview !== null && (
            <output className="at-preview" aria-hidden="true" style={{ left: preview * 100 + "%" }}>
              <b style={{ transform: "translateX(-" + preview * 100 + "%)" }}>
                {number(preview * length)} m · {altitude(base + track.at(preview).y)}
              </b>
            </output>
          )}
          <input type="range" min="0" max="1" step="0.0001" value={progress}
            aria-label={title} aria-valuetext={position + " · " + height}
            onPointerMove={event => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (rect.width && event.pointerType === "mouse") setPreview(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)));
            }}
            onPointerLeave={() => setPreview(null)}
            onChange={event => jump(Number(event.target.value))} />
        </div>
        <div className="at-axis">
          <span>0 m</span><span>{distance(length / 2)}</span><span>{t("Trazado 3D", "3D route")} · {distance(length)}</span>
        </div>
      </div>
    </section>
  );
}

function Credits({ site }) {
  const { geometrySource: geometry, elevationSource: elevation } = site;
  const sources = [geometry, elevation].join(" ");
  const survey = models.models[site.id]?.survey;
  const sun = atlasSunSite(site.id);
  const estimate = t("Estimación", "Estimate");
  const source = value => value === "approximate" ? estimate : value || "—";
  return (
    <footer className="at-source">
      {/^https:\/\//.test(site.source) && <a href={site.source} target="_blank" rel="noreferrer">{t("Ubicación", "Location")}</a>}
      <span>{t("Trazado", "Layout")} · {source(geometry)}</span>
      {/^https:\/\//.test(site.reference) && <a href={site.reference} target="_blank" rel="noreferrer">{t("Referencia del recorrido", "Route reference")}</a>}
      {site.terrain?.cover && <>
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>
      </>}
      <span>{t("Elevación", "Elevation")} · {source(elevation)}</span>
      {survey && <>
        <a href={survey.imageUrl} target="_blank" rel="noreferrer">{t("Imagen", "Imagery")} · {survey.image}</a>
        <details className="at-survey">
          <summary>{t("Entorno 3D", "3D surroundings")} · {number(survey.landscapeM / 1000, 1)} {t("km de lado", "km across")}</summary>
          <dl>
            {sun && <div><dt>{t("Zona horaria", "Time zone")}</dt><dd>{sun.tz}</dd></div>}
            <div><dt>{t("Muestreo de imagen local", "Local imagery sampling")}</dt><dd>{number(survey.sampleM, 2)} m/px</dd></div>
            <div><dt>{t("Edificios", "Buildings")}</dt><dd>{number(survey.buildings)}</dd></div>
            <div><dt>{t("Árboles", "Trees")}</dt><dd>{number(survey.trees)}</dd></div>
            {[
              [t("Alturas de inventario", "Inventory heights"), survey.municipalTreeHeights],
              [t("Alturas de láser", "Laser heights"), survey.laserTreeHeights],
              [t("Copas según Vicmap", "Vicmap canopy heights"), survey.vicmapTreeHeights],
              [t("Alturas de fotogrametría", "Photogrammetric heights"), survey.photogrammetricTreeHeights],
              [t("Alturas estimadas por modelo de copas", "Modelled canopy heights"), survey.estimatedCanopyHeights],
              [t("Otras alturas estimadas", "Other estimated heights"), survey.trees - survey.municipalTreeHeights -
                survey.laserTreeHeights - survey.photogrammetricTreeHeights - survey.estimatedCanopyHeights -
                (survey.vicmapTreeHeights || 0)],
            ].filter(([, count]) => count > 0).map(([label, count]) => (
              <div key={label}><dt>{label}</dt><dd>{number(count)}</dd></div>
            ))}
          </dl>
          {t("El muestreo indica la separación de los píxeles de la textura local. La resolución de origen puede ser inferior.",
            "Sampling is the pixel spacing of the local texture. Source resolution may be lower.")}
        </details>
        {survey.terrain && <span>{t("Datos de altura", "Height data")} · {survey.terrain}</span>}
        <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">© Overture Maps</a>
        <a href="https://www.iana.org/time-zones/tz-link" target="_blank" rel="noreferrer">IANA tzdata</a>
        <a href="https://github.com/evansiroky/timezone-boundary-builder" target="_blank" rel="noreferrer">Timezone Boundary Builder · ODbL</a>
        <a href="https://esa-worldcover.org/en/data-access" target="_blank" rel="noreferrer">© ESA WorldCover project 2021</a>
        <span>Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium</span>
        {survey.estimatedCanopyHeights > 0 && <span>© Meta / WRI · High Resolution Canopy Height (2024)</span>}
        {survey.vicmapTreeHeights > 0 && <span>© State of Victoria · Vicmap Vegetation (CC BY 4.0)</span>}
        {(site.base || site.id) === 95 && <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">© GeoSampa · CC BY-SA 4.0</a>}
        {[37, 54].includes(site.id) && <a href="https://kartverket.no/api-og-data/vilkar-for-bruk" target="_blank" rel="noreferrer">© Kartverket</a>}
      </>}
      {(survey?.landscapeM > 0 || /mapterhorn/i.test(sources)) &&
        <a href="https://mapterhorn.com/attribution/" target="_blank" rel="noreferrer">{t("Proveedores de Mapterhorn", "Mapterhorn providers")}</a>}
      {(site.terrain?.cover || /openstreetmap|osm|opentrackdata/i.test(sources)) &&
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors · ODbL</a>}
      {/opentrackdata/i.test(sources) &&
        <a href="https://github.com/chendo/opentrackdata" target="_blank" rel="noreferrer">OpenTrackData · ODbL</a>}
      {/mapzen|terrain tiles/i.test(sources) &&
        <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">Mapzen Terrain Tiles</a>}
      {/bacinger|f1[- ]circuits/i.test(sources) &&
        <a href="https://github.com/bacinger/f1-circuits" target="_blank" rel="noreferrer">bacinger/f1-circuits · MIT</a>}
      <a href={(process.env.PUBLIC_URL || "") + "/atlas-credits.txt"} target="_blank" rel="noreferrer">
        {t("Fuentes y licencias", "Sources and licences")}
      </a>
      <span>{t("Reconstrucción geográfica. Las alturas, la fecha de las imágenes y el detalle varían por zona.",
        "Geographic reconstruction. Heights, imagery dates and detail vary by area.")}</span>
    </footer>
  );
}

function Viewer({ site }) {
  const track = useMemo(() => project(site), [site]);
  const [mode, setMode] = useState("orbit");
  const [playing, setPlaying] = useState(() => typeof window !== "undefined" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);
  const [seek, setSeek] = useState(() => ({ fraction: 0 }));
  const [failed, setFailed] = useState(false);
  const marker = track.at(progress);
  const flat = mode === "map";
  const fallback = React.useCallback(() => {
    setFailed(true);
    setMode("map");
  }, []);

  // The lightweight fallback follows the same distance axis with no WebGL.
  useEffect(() => {
    if (!flat || !playing) return undefined;
    const pace = site.surface === "dirt" || site.kind === "hill" ? 27 : 45;
    const interval = setInterval(() => {
      setProgress(p => (p + speed * pace / (10 * track.length)) % 1);
    }, 100);
    return () => clearInterval(interval);
  }, [flat, playing, speed, track, site]);

  const jump = fraction => {
    setProgress(fraction);
    setSeek({ fraction });
  };
  const changeMode = next => {
    if (flat) jump(progress);
    setFailed(false);
    setMode(next);
  };
  const playback = playing ? t("Pausar", "Pause") : t("Reproducir", "Play");
  const restart = t("Volver a la salida", "Return to start");
  return (
    <>
      <div className={"at-view__scene" + (flat ? " is-map" : "")}>
        {!flat && <AtlasView site={site} mode={mode} playing={playing} speed={speed} onProgress={setProgress}
          onError={fallback} seek={seek} />}
        <MapView track={track} marker={marker} />
        {mode === "orbit" && <span className="at-tip">{t("Arrastra para girar · Rueda para acercar", "Drag to rotate · Scroll to zoom")}</span>}
        {failed && <span className="at-tip" role="status">{t("3D no disponible. Mostrando el plano.", "3D unavailable. Showing the map.")}</span>}
      </div>
      <div className="at-controls">
        <div role="group" aria-label={t("Cámara", "Camera")}>
          <IconCamera />
          {Object.entries(cameras).map(([key, text]) => (
            <button key={key} aria-pressed={mode === key} onClick={() => changeMode(key)}>{text}</button>
          ))}
        </div>
        <div role="group" aria-label={t("Reproducción", "Playback")}>
          <button aria-label={restart} title={restart} onClick={() => jump(0)}><IconFlag /></button>
          <button className="at-play" aria-label={playback} title={playback} onClick={() => setPlaying(!playing)}>
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          {[0.5, 1, 2].map(rate => (
            <button key={rate} aria-pressed={speed === rate} onClick={() => setSpeed(rate)}>{number(rate, rate < 1 ? 1 : 0)}×</button>
          ))}
        </div>
      </div>
      <Profile site={site} track={track} marker={marker} progress={progress} jump={jump} />
      <dl className="at-stats">
        <div><dt>{t("Longitud publicada", "Published length")}</dt><dd>{distance(site.nominalLength ?? site.length)}</dd></div>
        <div><dt>{t("Desnivel", "Elevation range")}</dt><dd>{altitude(track.maxY - track.minY)}</dd></div>
        <div><dt>{t("Anchura", "Width")}</dt><dd>{altitude(site.width)}</dd></div>
        <div><dt>{t("Peralte máx.", "Max banking")}</dt><dd>{number(site.bank ?? 0, 1)}°</dd></div>
      </dl>
      <Credits site={site} />
    </>
  );
}

function Circuit({ entry }) {
  const [site, setSite] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!entry.available) return undefined;
    let active = true;
    loadSite(entry.id).then(result => {
      if (active) setSite(result);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [entry, attempt]);
  const data = site || entry;
  const approximate = [];
  const uncertain = data.confidence === "approximate";
  if (uncertain) approximate.push(t("ubicación", "location"));
  if (data.geometrySource === "approximate") approximate.push(t("trazado", "layout"));
  if (data.elevationSource === "approximate") approximate.push(t("elevación", "elevation"));
  if (data.estimated?.includes("width")) approximate.push(t("anchura", "width"));
  if (data.estimated?.includes("bank")) approximate.push(t("peralte", "banking"));
  if (data.estimated?.includes("surface")) approximate.push(t("superficie", "surface"));
  if ([106, 116].includes(data.base || data.id)) approximate.push(t("altura del puente", "bridge clearance"));
  const notices = [];
  if (approximate.length) notices.push(t("Datos estimados", "Estimated data") + " · " + approximate.join(", "));
  if (data.estimated?.includes("variant")) {
    notices.push(t("La distancia del trazado 3D difiere de la longitud publicada", "The 3D route differs in length from the published distance"));
  }
  if (data.estimated?.includes("era")) {
    notices.push(t("Versión histórica aproximada. El trazado exacto de ese año no está disponible", "Approximate historical layout. The exact course for that year is unavailable"));
  }
  const located = Number.isFinite(data.lat) && Number.isFinite(data.lon);
  return (
    <section className="at-circuit" aria-label={data.name}>
      <div className="at-row at-name">
        <div>
          <div className="at-location">{[country(data.country), kinds[data.kind], surfaces[data.surface]].filter(Boolean).join(" · ")}</div>
          <h2>{data.name}</h2>
        </div>
        {located && <span className="at-mono">{uncertain && "≈ "}{data.lat.toFixed(uncertain ? 2 : 5)}° · {data.lon.toFixed(uncertain ? 2 : 5)}°</span>}
      </div>
      {entry.available && notices.length > 0 && (
        <p className="at-notice"><IconAlert size={15} /><span>{notices.join(". ")}.</span></p>
      )}
      {!entry.available ? (
        <p className="at-message">{entry.kind === "fictional"
          ? t("Circuito ficticio sin ubicación geográfica real.", "Fictional circuit with no real geographic location.")
          : t("No hay un trazado disponible para este circuito.", "No layout is available for this venue.")}</p>
      ) : failed ? (
        <div className="at-message" role="alert">
          {t("No se pudo cargar el circuito.", "Could not load this circuit.")}
          <button onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>{t("Reintentar", "Retry")}</button>
        </div>
      ) : site ? <Viewer site={site} /> : <p className="at-message" role="status">{t("Cargando trazado…", "Loading layout…")}</p>}
    </section>
  );
}

export default function Atlas({ onBack }) {
  const [entry, setEntry] = useState(initial);
  return (
    <div className="at-root">
      <header className="at-row at-head">
        <h1>{t("Atlas de circuitos", "Circuit atlas")}</h1>
        {onBack && <button onClick={onBack}><IconArrowLeft />{t("Volver", "Back")}</button>}
      </header>
      <div className="at-body">
        <Catalog selected={entry} choose={setEntry} />
        <Circuit key={entry.id} entry={entry} />
      </div>
    </div>
  );
}
