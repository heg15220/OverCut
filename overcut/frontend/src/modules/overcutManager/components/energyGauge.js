/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 3): the battery / boost gauge shared by the onboard band (HP-1,
 * size "band") and the driver card (HP-2, size "mini"). RF-SIM-05, RNF-02, RNF-09.
 *
 * Fixed contract (HP-1 fills the body, HP-2 only imports it; nobody else creates this file):
 *
 *   <EnergyGauge model={energyGaugeOf(rules, car, pose)} size="band" | "mini" busKey={...} bus={...} />
 *     model   components/energyModel.js energyGaugeOf output (null: nothing is drawn)
 *     size    "band" (onboard band) or "mini" (driver card)
 *     busKey  the field of the telemetry bus frame (BroadcastHud useTelemetryBus) that carries this gauge's model;
 *             with `bus`, every published frame repaints through `paint` - no React render per frame (RNF-02)
 *
 *   paint(el, model)  writes the model into the gauge's root node directly (attributes and CSS variables only):
 *                     data-kind, data-dir, data-clipping, data-overtake, --share (0..1) and aria-valuenow (0..100).
 *                     Safe on null nodes and models; returns the node.
 *
 * The skeleton draws a root and a fill bar with no words of its own (HP-1 adds the rótulos from broadcastTexts.js,
 * RNF-08, and the aria-label in words, RNF-09).
 */

import React, { useEffect, useLayoutEffect, useRef } from "react";

export const GAUGE_SIZES = ["band", "mini"];

const setAttr = (el, name, value) => {
  const text = value === null || value === undefined ? null : String(value);
  if (text === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== text) el.setAttribute(name, text);
};

/** The model's share clamped to 0..1, or null without one. */
const shareOf = (model) => (model && Number.isFinite(model.share) ? Math.max(0, Math.min(1, model.share)) : null);

/** aria-valuenow (0..100) of the model, undefined without a share (RNF-09: a meter carries its value from the first render). */
const valueNowOf = (model) => {
  const share = shareOf(model);
  return share === null ? undefined : Math.round(share * 100);
};

export const paint = (el, model) => {
  if (!el) return el;
  const share = shareOf(model);
  setAttr(el, "data-kind", model ? model.kind ?? "none" : "none");
  setAttr(el, "data-dir", model ? model.dir ?? "neutral" : "neutral");
  setAttr(el, "data-clipping", model && model.clipping ? "1" : "0");
  setAttr(el, "data-overtake", model && model.overtake ? (model.overtake.active ? "active" : model.overtake.armed ? "armed" : "off") : null);
  setAttr(el, "aria-valuenow", share === null ? null : Math.round(share * 100));
  const value = share === null ? "0" : String(share);
  if (el.style.getPropertyValue("--share") !== value) el.style.setProperty("--share", value);
  return el;
};

export const EnergyGauge = ({ model = null, size = "band", busKey = null, bus = null }) => {
  const root = useRef(null);
  useLayoutEffect(() => {
    paint(root.current, model);
  });
  useEffect(() => (bus && busKey ? bus.subscribe((frame) => paint(root.current, frame ? frame[busKey] : null)) : undefined), [bus, busKey]);
  if (!model || !model.kind) return null;
  return (
    <div ref={root} className={`mn-energy-gauge mn-energy-gauge--${GAUGE_SIZES.includes(size) ? size : "band"}`} data-testid="energy-gauge" data-size={size} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={valueNowOf(model)}>
      <div className="mn-energy-gauge__fill" style={{ transform: "scaleY(var(--share, 0))" }} />
    </div>
  );
};

export default EnergyGauge;
