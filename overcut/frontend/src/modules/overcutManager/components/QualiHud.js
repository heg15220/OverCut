/**
 * Q-HUD (docs/manager/QUALI-DRIVERS.md §2, DESIGN.md §6.6; RF-WKD-03, RF-WKD-07, RF-3D-04, RNF-08, RNF-09): the
 * qualifying HUD - not the race's wall. Same brand and plate anatomy as HUD-R2 (ink, a tile that means something, bone
 * words, Chivo Mono figures, the logo's 45° cut toward the picture), its own language: the clock and the cut.
 *
 *   QualiTower   the board by best lap: the clock head (segment tile, time left, the chequered flag with laps still
 *                under way, the drop-zone tension), each row's state or its three sector lights, the gap to P1, the
 *                cut line with its time and the cars knocked out under their divider
 *   QualiPlate   the car you follow: the running lap, its sectors, the delta to its own best and to the pole and the
 *                place the lap is worth; at the line the lap and its place; off a flying lap its state and best
 *   QualiBanner  provisional pole, improves to Pn, lap deleted, knocked out: one plate at a time
 *   TyreSets     the sets left of each compound (new and used) for your cards
 *
 * Data from components/qualiModel.js (pure, tested); thresholds in data/balance/hud.json quali (RNF-07).
 */

import React, { useState } from "react";
import { OwnTeamMark, Tyre, readableOn } from "./atoms";
import { useSlidingRows } from "./Broadcast";
import { IconAlert, IconArrowUp, IconExit, IconFlag } from "./icons";
import { deltaText, hasCut, runStateText, timedAttemptsOf } from "./qualiModel";
import { COMPOUND, lapTime, t } from "./texts";
import "./styles/qualiHud.css";


/** Three sector lights: lit in their tone with their words (title and screen-reader text), empty until passed. */
export const SectorLights = ({ cells, times = false, label = null }) => (
  <span className={`qh-lights${times ? " has-times" : ""}`} role="group" aria-label={label || t("Sectores", "Sectors")}>
    {[0, 1, 2].map((index) => {
      const cell = cells?.[index] || {};
      const lit = Number.isFinite(cell.value);
      const words = lit ? `S${index + 1} ${cell.value.toFixed(3)} · ${cell.text}` : t(`S${index + 1} sin pasar`, `S${index + 1} not yet`);
      return (
        <span key={index} className="qh-lights__cell" data-tone={lit ? cell.tone || "slow" : undefined} title={words}>
          {times ? <span aria-hidden="true">{lit ? cell.value.toFixed(3) : `S${index + 1}`}</span> : null}
          <span className="lv-sr">{words}</span>
        </span>
      );
    })}
  </span>
);

const AttemptMonitor = ({ attempts, who, onPick, focusId, board }) => (
  <div className="qh-monitor">
    <div className="qh-monitor__head">
      <span>{t("Parciales", "Splits")}</span>
      <span>{board.cutTime !== null ? t("Corte", "Cut") : "P1"} <b>{lapTime(board.cutTime ?? board.rows[0]?.best)}</b></span>
    </div>
    <ol aria-label={t("Intentos cronometrados", "Timed attempts")}>
      {attempts.map((row) => {
        const driver = who[row.id];
        const sector = row.flying ? `S${row.passed + 1}` : t("Meta", "Line");
        return (
          <li key={row.id}>
            <button type="button" className="qh-attempt" aria-current={row.id === focusId ? "true" : undefined}
              data-user={row.user ? "" : undefined} data-live={row.flying ? "" : undefined}
              style={{ "--rail": readableOn(driver?.color || "#808080", "#0e1520") }}
              onClick={() => onPick?.(row.id)}>
              <span className="qh-attempt__driver"><small>P{row.position}</small> {driver?.code || row.id}</span>
              <span className="qh-attempt__phase">{sector}</span>
              <b>{row.flying ? lapTime(row.time).slice(0, -2) : lapTime(row.time)}</b>
              <SectorLights cells={row.cells} times />
              <span className="qh-attempt__delta" data-tone={DELTA_TONE(row.delta)}>
                <small>Δ P1</small> {deltaText(row.delta)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
    {!attempts.length && <p>{t("Sin vueltas lanzadas en pista", "No flying laps on track")}</p>}
  </div>
);

/** The value of a row: the lap time for P1 (and for the knocked out), the gap for the rest, a dash without a time. */
const rowValue = (row) => {
  if (row.best === null) return "—";
  if (row.knocked !== null || row.position === 1) return lapTime(row.best);
  return `+${row.gapSec.toFixed(3)}`;
};

/**
 * The qualifying tower. `board` from qualiModel.qualiBoardOf, `who` { [id]: { code, color } }, `lights` { [id]: cells }
 * (qualiModel.lapLightsOf), `clock` (qualiClockOf) with its `words`, `fold` { open, onToggle, keep: Set } over the
 * picture, `flag` a yellow { kind, label } or null.
 */
export const QualiTower = ({ board, who = {}, lights = {}, clock, words, segmentName, variant, focusId = null, onPick, fold = null, monitor = null, flag = null, label }) => {
  const [following, setFollowing] = useState(false);
  const attempts = following && monitor ? timedAttemptsOf({ ...monitor, board, lights }) : null;
  const collapsed = Boolean(fold && !fold.open);
  const listRef = useSlidingRows(attempts || board.rows, collapsed);
  const cut = hasCut(variant) && board.keep !== null && board.keep < board.live ? board.keep : null;
  const firstKnocked = board.live < board.rows.length ? board.live : null;
  // Folded, the divider of the knocked-out cars stays only over one of yours.
  const showKnocked = firstKnocked !== null && (!collapsed || board.rows.slice(firstKnocked).some((row) => fold?.keep?.has(row.id)));
  return (
    <section
      className={`lv-tower qh-tower${collapsed ? " is-collapsed" : ""}`}
      aria-label={label}
      data-variant={variant}
      data-clock={clock.mode}
      data-tension={clock.tension ? "" : undefined}
    >
      <header className="qh-clock" key={`${clock.mode}-${clock.tension ? 1 : 0}`}>
        <span className="qh-clock__seg" aria-hidden={clock.mode === "chequered" ? undefined : "true"}>
          {clock.mode === "chequered" ? <IconFlag size={20} /> : segmentName}
        </span>
        <span className="qh-clock__words">
          <b className="qh-clock__time" role="timer" aria-label={`${segmentName} · ${words}`} data-testid="quali-clock">
            {clock.text}
          </b>
          <small>{words}</small>
        </span>
      </header>
      {flag && (
        <p className="qh-flag" data-flag={flag.kind} role="status">
          <IconFlag size={16} />
          {flag.label}
        </p>
      )}
      {monitor && (
        <div className="qh-views" role="group" aria-label={t("Vista de tiempos", "Timing view")}>
          <button type="button" aria-pressed={!following} onClick={() => setFollowing(false)}>{t("Tiempos", "Standings")}</button>
          <button type="button" aria-pressed={following} onClick={() => setFollowing(true)}>
            {t("En vuelta", "Flying laps")} <b>{monitor.onFlyingLap}</b>
          </button>
        </div>
      )}
      {attempts ? <AttemptMonitor attempts={attempts} who={who} focusId={focusId} onPick={onPick} board={board} /> : (
      <ol className="qh-rows" ref={listRef} aria-label={label}>
        {board.rows.map((row, index) => {
          const meta = who[row.id] || {};
          const lit = lights[row.id];
          const far = collapsed && fold?.keep && !fold.keep.has(row.id);
          return (
            <React.Fragment key={row.id}>
              {cut !== null && index === cut && (
                <li className="qh-cut" data-testid="quali-cut" aria-label={t(`Corte: pasan los ${cut} primeros`, `Cut: the top ${cut} go through`)}>
                  <span>{t("Corte", "Cut")}</span>
                  <b>{board.cutTime !== null ? lapTime(board.cutTime) : `P${cut}`}</b>
                </li>
              )}
              {showKnocked && index === firstKnocked && (
                <li className="qh-out-divider" aria-hidden="true">
                  {t("Eliminados", "Knocked out")}
                </li>
              )}
              <li
                data-id={row.id}
                className={`qh-row${far ? " is-far" : ""}`}
                data-zone={row.zone || undefined}
                data-leader={row.position === 1 && row.best !== null ? "" : undefined}
                data-state={row.state}
                data-user={row.user ? "" : undefined}
                data-focus={row.id === focusId ? "" : undefined}
                data-knocked={row.knocked !== null ? "" : undefined}
                style={{ "--stripe": readableOn(meta.color || "#808080", "#0e1520") }}
                tabIndex={0}
                aria-current={row.id === focusId ? "true" : undefined}
                onClick={() => onPick?.(row.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPick?.(row.id);
                  }
                }}
              >
                <span className="qh-row__pos">{row.position}</span>
                <i className="qh-row__stripe" aria-hidden="true" />
                <span className="qh-row__code">{meta.code}<OwnTeamMark team={meta.ownTeam} className="lv-own-mark" /></span>
                <span className="qh-row__state">
                  {row.knocked !== null ? (
                    <span className="qh-row__word">{row.knocked}</span>
                  ) : lit ? (
                    <SectorLights cells={lit} label={runStateText(row.state)} />
                  ) : (
                    <span className="qh-row__word" title={runStateText(row.state)}>
                      {runStateText(row.state, true)}
                    </span>
                  )}
                </span>
                <span className={`qh-row__value${row.best === null ? " is-none" : ""}`} title={row.best === null ? t("Sin tiempo", "No time") : undefined}>
                  {rowValue(row)}
                  {row.best === null && <span className="lv-sr">{t("Sin tiempo", "No time")}</span>}
                </span>
                {row.zone === "drop" && <span className="lv-sr">{t("en la zona de eliminación", "in the drop zone")}</span>}
              </li>
            </React.Fragment>
          );
        })}
      </ol>
      )}
      {!attempts && fold && board.rows.length > fold.keep.size && (
        <div className="qh-more">
          <button type="button" className="mn-link" aria-expanded={fold.open} onClick={() => fold.onToggle(!fold.open)}>
            {fold.open ? t("Ver solo el corte y lo mío", "Show the cut and mine only") : t(`Ver los ${board.rows.length}`, `Show all ${board.rows.length}`)}
          </button>
        </div>
      )}
    </section>
  );
};

const DELTA_TONE = (value) => (!Number.isFinite(value) ? "" : value <= 0 ? "pos" : "neg");

/**
 * The plate of the car you follow (centre zone). `who` { position, code, name, team, color }; `lap` the flying lap
 * (qualiModel.flyingLapOf) or null; `result` the lap it has just finished at the line { time, position, improved,
 * pole, deleted, cells } or null; `state` its run state; `best`, `gapSec`; `tyre` { compound, laps }.
 */
export const QualiPlate = ({ who, lap = null, result = null, state, best = null, gapSec = null, tyre = null, cutTime = null }) => {
  if (!who) return null;
  const mode = lap ? "flying" : result ? "result" : "state";
  const tile = mode === "flying" && lap.projected ? lap.projected : mode === "result" && result.position ? result.position : who.position;
  const tone = mode === "result" ? (result.deleted ? "warn" : result.pole ? "best" : result.improved ? "pos" : "slow") : mode === "flying" ? "live" : "";
  return (
    <section className="qh-plate" data-testid="quali-plate" data-mode={mode} data-tone={tone || undefined} aria-label={t("Coche en pantalla", "Car on air")} style={{ "--rail": readableOn(who.color || "#808080", "#0e1520") }}>
      <span className="qh-plate__tile" title={mode === "flying" && lap.projected ? t(`Esta vuelta vale P${tile}`, `This lap is worth P${tile}`) : undefined}>
        <small>{mode === "flying" && lap.projected ? t("Est.", "Est.") : "P"}</small>
        <b>{tile ?? "–"}</b>
      </span>
      <i className="qh-plate__rail" aria-hidden="true" />
      <span className="qh-plate__who">
        <b>{who.name}<OwnTeamMark team={who.ownTeam} size={20} className="qh-plate__own" /></b>
        <small>{mode === "flying" ? runStateText("flying") : mode === "result" ? (result.deleted ? t("Vuelta anulada", "Lap deleted") : result.pole ? t("Pole provisional", "Provisional pole") : result.improved ? t(`Mejora a P${result.position}`, `Improves to P${result.position}`) : t("No mejora", "No improvement")) : [runStateText(state), who.team].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="qh-plate__clock">
        <b data-testid="quali-lap-clock">{mode === "flying" ? lapTime(lap.elapsed).replace(/\d\d$/, "") : mode === "result" ? lapTime(result.time) : best !== null ? lapTime(best) : "—"}</b>
        <small>{mode === "state" ? (best !== null ? (gapSec ? `+${gapSec.toFixed(3)}` : t("Mejor de la sesión", "Session best")) : t("Sin tiempo", "No time")) : mode === "result" && result.gapSec ? `+${result.gapSec.toFixed(3)}` : ""}</small>
      </span>
      {mode === "result" && <SectorLights cells={result.cells} times />}
      {mode === "flying" && (
        <span className="qh-plate__deltas">
          <span data-tone={DELTA_TONE(lap.own) || undefined}>
            <small>{t("A su mejor", "To own best")}</small>
            <b data-testid="quali-delta-own">{lap.own === null ? "—" : deltaText(lap.own)}</b>
          </span>
          <span data-tone={DELTA_TONE(lap.pole) || undefined}>
            <small>{t("A P1", "To P1")}</small>
            <b data-testid="quali-delta-pole">{lap.pole === null ? "—" : deltaText(lap.pole)}</b>
          </span>
        </span>
      )}
      {mode === "flying" && (
        <div className="qh-splits">
          {[0, 1, 2].map((i) => {
            const cell = lap.lights?.cells?.[i];
            const active = lap.active === i;
            return (
              <span key={i} data-active={active ? "" : undefined} data-tone={cell?.tone || undefined} title={cell?.text}>
                <small>S{i + 1}</small>
                <b>{active ? lap.sectorClock.toFixed(1) : Number.isFinite(cell?.value) ? cell.value.toFixed(3) : "—"}</b>
                {cell?.text && <span className="lv-sr">{cell.text}</span>}
              </span>
            );
          })}
          <span className="qh-splits__estimate">
            <small>{t("Estimación", "Estimate")}</small>
            <b>{lapTime(lap.projectedTime)}</b>
          </span>
          {Number.isFinite(cutTime) && (
            <span className="qh-splits__cut" data-tone={DELTA_TONE(Number.isFinite(lap.projectedTime) ? lap.projectedTime - cutTime : null)}>
              <small>{t("Al corte", "To cut")}</small>
              <b>{Number.isFinite(lap.projectedTime) ? deltaText(lap.projectedTime - cutTime) : "—"}</b>
            </span>
          )}
          {Number.isFinite(lap.progress) && <i aria-hidden="true" style={{ transform: `scaleX(${lap.progress})` }} />}
        </div>
      )}
      {mode === "state" && tyre && tyre.compound && (
        <span className="qh-plate__tyre" title={`${COMPOUND[tyre.compound]?.() ?? tyre.compound} · ${t(`${tyre.laps ?? 0} vueltas`, `${tyre.laps ?? 0} laps`)}`}>
          <Tyre compound={tyre.compound} age={tyre.laps} size={20} />
        </span>
      )}
    </section>
  );
};

const BANNER_TONE = { pole: "best", fastest: "best", improve: "pos", deleted: "warn", knockedOut: "neg" };

/** A banner's words: { title, line } with the names of `who` { [id]: { code, name } }. */
export const bannerWords = (banner, who = {}, { segmentName = "", variant = "open" } = {}) => {
  const name = who[banner.carId]?.name || "";
  const code = who[banner.carId]?.code || "";
  switch (banner.kind) {
    case "pole":
      return { title: t("Pole provisional", "Provisional pole"), line: `${name} · ${lapTime(banner.time)}` };
    case "fastest":
      return { title: t("Más rápido de la sesión", "Fastest of the session"), line: `${name} · ${lapTime(banner.time)}` };
    case "improve":
      return {
        title: t(`${name} mejora a P${banner.position}`, `${name} improves to P${banner.position}`),
        line: `${lapTime(banner.time)}${hasCut(variant) ? ` · ${banner.dropZone ? t("sigue en la zona de eliminación", "still in the drop zone") : t("fuera de la zona de eliminación", "clear of the drop zone")}` : ""}`,
      };
    case "deleted":
      return { title: t(`Vuelta anulada a ${name}`, `${name}'s lap deleted`), line: `${lapTime(banner.time)} · ${banner.reason === "yellow" || banner.reason === "doubleYellow" ? t("bandera amarilla", "yellow flag") : t("dirección de carrera", "race control")}` };
    case "knockedOut": {
      const codes = (banner.carIds || []).map((id) => who[id]?.code).filter(Boolean).join(" · ");
      return banner.user ? { title: t(`${name}, eliminado en ${segmentName}`, `${name} knocked out in ${segmentName}`), line: codes } : { title: t(`Eliminados en ${segmentName}`, `Knocked out in ${segmentName}`), line: codes || code };
    }
    default:
      return { title: "", line: "" };
  }
};

/** The banner plate: the tile in its tone with the place or the icon in ink, the title in bone, the line under it. */
export const QualiBanner = ({ banner, who = {}, segmentName, variant }) => {
  if (!banner) return null;
  const words = bannerWords(banner, who, { segmentName, variant });
  const tone = BANNER_TONE[banner.kind] || "info";
  return (
    <section className="qh-banner" key={banner.key} data-kind={banner.kind} data-tone={tone} role="status" aria-live="polite" data-testid="quali-banner">
      <span className="qh-banner__tile" aria-hidden="true">
        {banner.kind === "deleted" ? <IconAlert size={20} /> : banner.kind === "knockedOut" ? <IconExit size={20} /> : banner.kind === "improve" ? (
          <>
            <IconArrowUp size={16} />
            <b>{banner.position}</b>
          </>
        ) : (
          <b>P1</b>
        )}
      </span>
      <span className="qh-banner__words">
        <b>{words.title}</b>
        <small>{words.line}</small>
      </span>
    </section>
  );
};

/** The sets left for a card: each compound's letter in its ring, the new sets and the used ones (words in the title). */
export const TyreSets = ({ sets = [] }) =>
  sets.length ? (
    <span className="qh-sets" role="group" aria-label={t("Juegos que quedan", "Sets left")}>
      {sets.map((row) => {
        const words = `${COMPOUND[row.compound]?.() ?? row.compound}: ${t(`${row.fresh} nuevos, ${row.used} usados`, `${row.fresh} new, ${row.used} used`)}`;
        return (
          <span key={row.compound} className={`qh-sets__item${row.fresh === 0 ? " is-empty" : ""}`} title={words}>
            <Tyre compound={row.compound} size={16} />
            <b aria-hidden="true">{row.fresh}</b>
            {row.used > 0 && <small aria-hidden="true">+{row.used}</small>}
            <span className="lv-sr">{words}</span>
          </span>
        );
      })}
    </span>
  ) : null;
