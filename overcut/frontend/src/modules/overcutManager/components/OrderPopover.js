/**
 * HUD-PIT HP-2 (docs/manager/HUD-PIT.md §3.2 «Ventanas emergentes hacia arriba»): what opens above a driver card -
 * the card itself never moves. RF-CMD-01, RF-CMD-02, RNF-08, RNF-09.
 *
 *   <EffectBars effect={...} />      one effect of an order as a bar of 0..levels segments with its word (never an
 *                                    arrow, difference 2 of §3.2), and an aria-label in words (RNF-09)
 *   <OrderList ... />                the orders of a column: one radio per option, each with its two effects; the
 *                                    order is sent on the pick (the popover closes)
 *   <OrderPopover ... />             the frame: a labelled dialog anchored over the card, closed with its button or Esc
 *   <PeekChart ... />                the passive chart shown on hover (tyre life by stint, fuel to the flag, battery
 *                                    this lap): an SVG with its words in the aria-label
 *
 * Effects come from driverCardModel (the engine's own tables, hud.json thresholds): nothing here holds a number of
 * balance (RNF-07).
 */

import React, { useEffect, useLayoutEffect, useRef } from "react";
import { cardWord, t } from "./texts";
import { PANEL } from "./driverCardModel";

const LEVELS = PANEL.effects.levels;

/** The word of an effect: its kind's sense ("more wear", "faster", "charges"…) or "same". */
export const effectWord = (effect) => (effect.segments === 0 ? cardWord("effect.same") : cardWord(`effect.${effect.kind}.${effect.sense}`));

const deltaWord = ({ kind, delta }) => {
  const decimals = kind === "time" ? 2 : 1;
  const n = Math.abs(delta).toFixed(decimals);
  const sign = Number(n) === 0 ? "" : delta > 0 ? "+" : "−";
  return sign + t(n.replace(".", ","), n) + (kind === "time" ? " s" : " pp");
};

export const EffectBars = ({ effect, numeric = false }) => {
  if (!effect) return null;
  const word = effectWord(effect);
  const delta = numeric && Number.isFinite(effect.delta) ? deltaWord(effect) : null;
  const label = cardWord("effect.label", { what: cardWord(`effect.kind.${effect.kind}`), word, n: effect.segments, of: LEVELS }) + (delta ? " · " + delta : "");
  return (
    <span className="dc-effect" data-kind={effect.kind} data-sense={effect.sense} data-segments={effect.segments} aria-label={label} title={label}>
      <span className="dc-effect__bars" aria-hidden="true">
        {Array.from({ length: LEVELS }, (_, index) => (
          <i key={index} className={index < effect.segments ? "is-on" : ""} />
        ))}
      </span>
      <span className="dc-effect__word">{delta || word}</span>
    </span>
  );
};

/**
 * The orders of one column: `options` are { value, label, effects } (driverCardModel *Options with their words),
 * `value` the order now. Category or scale alike: only the current one is marked (Dots' "category" mode, §3.6 test 4).
 */
export const OrderList = ({ label, options, value, onPick, pace = false }) => (
  <div className="dc-orders" role="radiogroup" aria-label={label}>
    {pace && (
      <div className="dc-pace-legend" title={t("Estimación por vuelta frente al ritmo normal. Desgaste en puntos porcentuales.", "Estimate per lap vs standard pace. Wear in percentage points.")}>
        <span>{t("Por vuelta vs. normal", "Per lap vs standard")}</span>
        <span>{t("Tiempo", "Time")}</span>
        <span>{t("Desgaste", "Wear")}</span>
      </div>
    )}
    {options.map((option) => (
      <button
        type="button"
        role="radio"
        key={option.value}
        aria-checked={option.value === value}
        aria-label={option.label}
        className={`dc-order${option.value === value ? " is-current" : ""}`}
        onClick={() => onPick(option.value)}
      >
        <span className="dc-order__name">
          {option.label}
          {option.value === value && <small> · {cardWord("now")}</small>}
        </span>
        <span className="dc-order__effects">
          {option.effects.map((effect) => (
            <EffectBars key={effect.kind} effect={effect} numeric={pace} />
          ))}
        </span>
      </button>
    ))}
  </div>
);

export const OrderPopover = ({ title, onClose, children, kind = "orders", driver }) => {
  const root = useRef(null);
  // Keep the keyboard in this driver's dialog across live updates. Do not
  // steal focus if the user has already moved to another driver or control.
  useLayoutEffect(() => {
    if (kind !== "pace") return undefined;
    const panel = root.current;
    const opener = document.activeElement;
    if (!opener?.matches(".dc-col__hit") || !panel?.closest(".dc")?.contains(opener)) return undefined;
    const target = panel.querySelector('.dc-order[aria-checked="true"]') || panel.querySelector("button");
    target?.focus({ preventScroll: true });
    return () => {
      if (panel.contains(document.activeElement) && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [kind]);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const key = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  // Escape belongs to the active panel before the immersive race shell.
  const panelKey = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return (
    <div ref={root} className="dc-pop" role="dialog" aria-label={title} data-kind={kind} onKeyDown={panelKey}>
      <header className="dc-pop__head">
        <b>{title}</b>
        {driver && <span>{driver}</span>}
        <button type="button" className="mn-icon-btn dc-pop__close" onClick={onClose} aria-label={cardWord("close")} title={cardWord("close")}>
          ×
        </button>
      </header>
      {children}
    </div>
  );
};

const W = 220;
const H = 64;

/**
 * The passive chart on hover. `series` is a list of { points: [[x, y], ...], tone } in 0..1 on both axes, `marks`
 * vertical lines { x, word } (stops, now). Words in the aria-label (RNF-09).
 */
export const PeekChart = ({ label, series = [], marks = [] }) => (
  <div className="dc-peek" role="img" aria-label={label}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false">
      <line className="dc-peek__axis" x1="0" y1={H - 1} x2={W} y2={H - 1} />
      {marks.map((mark, index) => (
        <line key={`m${index}`} className={`dc-peek__mark${mark.now ? " is-now" : ""}`} x1={mark.x * W} y1="0" x2={mark.x * W} y2={H} />
      ))}
      {series.map((line, index) => (
        <polyline key={`s${index}`} className={`dc-peek__line${line.tone ? ` is-${line.tone}` : ""}`} points={line.points.map(([x, y]) => `${(x * W).toFixed(1)},${((1 - y) * (H - 4) + 2).toFixed(1)}`).join(" ")} />
      ))}
    </svg>
    <small>{label}</small>
  </div>
);

export default OrderPopover;
