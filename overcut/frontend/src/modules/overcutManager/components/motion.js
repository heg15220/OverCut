/**
 * HUD-R (docs/manager/DESIGN.md §2.6, INCIDENTS.md §7; RNF-02): the module's motion for the few things the CSS cannot
 * do alone - a number that tweens to its new value, a tower row that slides to its new place. One curve and the three
 * durations of the theme (OvercutManager.css --mn-ease, --mn-dur-1..3); with prefers-reduced-motion nothing moves.
 *
 *   DUR                 the theme's durations in ms (mirror of --mn-dur-1..3)
 *   ease(k)             --mn-ease, cubic-bezier(0.2, 0.7, 0.2, 1), solved for x
 *   reducedMotion()     the viewer asked for less motion (or there is no animation frame: tests, server)
 *   splitNumber(text)   "+1.190" → { sign, value, decimals, suffix }; null for words ("Leader", "+1 L" keeps its unit)
 *   TweenNumber         a span whose number tweens from the shown value to the new one in DUR[3]
 */

import React, { useLayoutEffect, useRef } from "react";

export const DUR = { 1: 120, 2: 200, 3: 280 };

/** cubic-bezier(0.2, 0.7, 0.2, 1) at progress k (0..1): Newton on x, then y. */
export const ease = (k) => {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const [x1, y1, x2, y2] = [0.2, 0.7, 0.2, 1];
  const bx = (t) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
  const by = (t) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  const dx = (t) => 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
  let t = k;
  for (let step = 0; step < 6; step += 1) {
    const d = dx(t);
    if (Math.abs(d) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - (bx(t) - k) / d));
  }
  return by(t);
};

export const reducedMotion = () => {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return true;
  if (process.env.NODE_ENV === "test") return true;
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
};

const NUMBER = /^([+−-]?)(\d+(?:[.,]\d+)?)(\s?[^\d]*)$/;

export const splitNumber = (text) => {
  const match = NUMBER.exec(String(text ?? ""));
  if (!match) return null;
  const digits = match[2].replace(",", ".");
  const decimals = (digits.split(".")[1] || "").length;
  return { sign: match[1], value: Number(digits), decimals, comma: match[2].includes(","), suffix: match[3] };
};

const format = (parts, value) => {
  const body = value.toFixed(parts.decimals);
  return `${parts.sign}${parts.comma ? body.replace(".", ",") : body}${parts.suffix}`;
};

/**
 * A number that tweens (DESIGN §2.6: "a changed number tweens"): `value` is the text to show ("+1.190", "2.4 s");
 * when it and the shown one are the same kind of number (same sign and unit), the figure runs from one to the other
 * in DUR[3] on --mn-ease, written straight to the DOM (no React render per frame, RNF-02). Words show at once.
 */
export const TweenNumber = ({ value, className = undefined, ...rest }) => {
  const ref = useRef(null);
  const shown = useRef(null);
  const frame = useRef(0);
  const text = String(value ?? "");
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const next = splitNumber(text);
    const prev = shown.current;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    const same = next && prev && prev.sign === next.sign && prev.suffix === next.suffix && prev.decimals === next.decimals;
    if (!same || reducedMotion() || prev.value === next.value) {
      node.textContent = text;
      shown.current = next ? { ...next } : null;
      return undefined;
    }
    const from = prev.value;
    const start = performance.now();
    const tick = (time) => {
      const k = Math.min(1, (time - start) / DUR[3]);
      const current = from + (next.value - from) * ease(k);
      shown.current = { ...next, value: current };
      node.textContent = k >= 1 ? text : format(next, current);
      frame.current = k < 1 ? requestAnimationFrame(tick) : 0;
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [text]);
  // React renders no text child: the effect owns the figure (it sets it on the first layout, before paint).
  return <span ref={ref} className={className} {...rest} />;
};

/**
 * Rows that change place (GESTION-VIVA §10.1, gesture 8): each child with `data-flip` slides from where it was to where it
 * is, and a new one fades in. For short lists only (five rows at most); transform and opacity, never the layout. `key` is
 * what changes when the list does.
 */
export const useFlip = (ref, key) => {
  const places = useRef(new Map());
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const before = places.current;
    const top = host.getBoundingClientRect().top;
    const now = new Map();
    const still = reducedMotion();
    [...host.querySelectorAll("[data-flip]")].forEach((node) => {
      const id = node.dataset.flip;
      const y = node.getBoundingClientRect().top - top;
      now.set(id, y);
      if (still || !before.size || !node.animate) return;
      const from = before.get(id);
      if (from === undefined) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR[2], easing: EASE });
      else if (Math.abs(from - y) > 1) node.animate([{ transform: `translateY(${from - y}px)` }, { transform: "none" }], { duration: DUR[2], easing: EASE });
    });
    places.current = now;
  }, [ref, key]);
};
export const EASE = "cubic-bezier(0.2,0.7,0.2,1)";
