/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 3) and HP-1 (§2.2, §2.3): the battery / boost gauge shared by
 * the onboard band (HP-1, size "band") and the driver card (HP-2, size "mini"). RF-SIM-05, RF-SIM-08, RNF-02, RNF-07,
 * RNF-08, RNF-09, SRS §6.2.
 *
 * Fixed contract (HP-0; HP-1 fills the body, HP-2 only imports it; nobody else creates this file):
 *
 *   <EnergyGauge model={energyGaugeOf(rules, car, pose)} size="band" | "mini" busKey={...} bus={...} />
 *     model   components/energyModel.js energyGaugeOf output (null: nothing is drawn)
 *     size    "band" (onboard band) or "mini" (driver card)
 *     busKey  the field of the telemetry bus frame (BroadcastHud useTelemetryBus) that carries this gauge's model;
 *             with `bus`, every published frame repaints through `paint` - no React render per frame (RNF-02)
 *
 *   paint(el, model)  writes the model into the gauge's root node directly (attributes and CSS variables) and the
 *                     figures and words of its own parts if it has them (never creates nodes): data-kind, data-dir,
 *                     data-clipping, data-overtake, data-level, --share (0..1), --lap-deploy, --lap-harvest,
 *                     aria-valuenow (0..100), aria-valuetext and aria-label in words. Safe on null nodes and models;
 *                     returns the node.
 *
 * What it shows (§2.3, never a switch on years: the model's `kind` comes from the rules):
 *   allowance   KERS (2009, 2011-2013): the lap's allowance, emptied by deploying and refilled at the line
 *               (§10.2 answer 2), worded "KERS · lap"
 *   charge      ERS (2014-2025): the store's charge with the lap's deployed / limit and recovered / limit, and the
 *               clipping mark; 2026 (ers2026): the charge and the recovered / limit (no deploy bar: no per-lap
 *               deploy limit, model.lap.deployLimit null) with the overtake mode's segment (available / active,
 *               from the engine's overtakeArmed / overtakeActive)
 *   boost       the turbo's boost (1977-1988, a turbo car): the level on its ladder (commandsFor(rules, car).boost)
 * Every state is a word as well as a colour (RNF-09); every word comes from broadcastTexts.js (RNF-08); every size from
 * hud.json broadcast.telemetry.energy (RNF-07).
 */

import React, { useEffect, useLayoutEffect, useRef } from "react";
import HUD from "../data/balance/hud.json";
import { boostWord, bt } from "./broadcastTexts";
import "./styles/energyGauge.css";

export const GAUGE_SIZES = ["band", "mini"];
export const GAUGE_CONFIG = HUD.broadcast.telemetry.energy;

const setAttr = (el, name, value) => {
  const text = value === null || value === undefined ? null : String(value);
  if (text === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== text) el.setAttribute(name, text);
};
const setVar = (el, name, value) => {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
};
const setText = (node, text) => {
  if (node && node.textContent !== text) node.textContent = text;
};
const clamp01 = (value) => Math.max(0, Math.min(1, value));

/** The model's share clamped to 0..1, or null without one. */
const shareOf = (model) => (model && Number.isFinite(model.share) ? clamp01(model.share) : null);

/** The boost level's place on its ladder (0 the lowest, 1 the highest), or null. */
const boostPlaceOf = (model) => {
  if (!model || model.kind !== "boost" || !model.boost) return null;
  const levels = model.boost.levels || [];
  const index = levels.indexOf(model.boost.level);
  if (index < 0) return null;
  return levels.length > 1 ? index / (levels.length - 1) : 1;
};

/** What the gauge fills to: the store's share, or the boost level's place on its ladder. */
export const fillOf = (model) => (model && model.kind === "boost" ? boostPlaceOf(model) : shareOf(model));

/** aria-valuenow (0..100) of the model, undefined without a share (RNF-09: a meter carries its value from the first render). */
const valueNowOf = (model) => {
  const fill = fillOf(model);
  return fill === null ? undefined : Math.round(fill * 100);
};

/** The gauge's name: by its kind and its system (energyModel.js), never by years. */
export const gaugeLabelOf = (model) => {
  if (!model || !model.kind) return "";
  if (model.kind === "boost") return bt("gaugeBoost");
  if (model.kind === "allowance") return bt("gaugeKers");
  return model.system === "ers2026" ? bt("gaugeBattery") : bt("gaugeErs");
};

/** empty / low / ok against hud.json broadcast.telemetry.energy emptyShare / lowShare (null for boost or no share). */
export const levelOf = (model, config = GAUGE_CONFIG) => {
  const share = model && model.kind !== "boost" ? shareOf(model) : null;
  if (share === null) return null;
  if (share <= config.emptyShare) return "empty";
  if (share <= config.lowShare) return "low";
  return "ok";
};

const DIR_WORD = { deploying: "dirDeploying", recovering: "dirRecovering", neutral: "dirNeutral" };
const DIR_ARROW = { deploying: "↓", recovering: "↑", neutral: "–" };

/** The overtake mode's state: "active", "armed" or "off"; null in the seasons without it. */
const overtakeOf = (model) => (model && model.overtake ? (model.overtake.active ? "active" : model.overtake.armed ? "armed" : "off") : null);
const OVERTAKE_WORD = { active: "overtakeActive", armed: "overtakeArmed", off: "overtakeOff" };

/** The lap's bar share and figures ("1.8 / 4.0 MJ"), or null when the era sets no limit (2026 deploy). */
const lapPart = (value, limit) => {
  if (!Number.isFinite(limit) || !(limit > 0)) return null;
  const used = Number.isFinite(value) ? Math.max(0, value) : 0;
  return { share: clamp01(used / limit), text: `${used.toFixed(1)} / ${limit.toFixed(1)} MJ` };
};

const pct = (share) => `${Math.round(share * 100)} %`;

/** The gauge's words for a screen reader (RNF-09): name, value, direction, clipping, level, overtake. */
export const gaugeWordsOf = (model) => {
  if (!model || !model.kind) return "";
  const parts = [gaugeLabelOf(model)];
  if (model.kind === "boost") {
    if (model.boost) parts.push(boostWord(model.boost.level));
    return parts.join(": ");
  }
  const share = shareOf(model);
  const tail = [];
  if (share !== null) tail.push(pct(share));
  tail.push(bt(DIR_WORD[model.dir] || "dirNeutral"));
  if (model.clipping) tail.push(bt("clipping"));
  const level = levelOf(model);
  if (level === "low") tail.push(bt("levelLow"));
  if (level === "empty") tail.push(bt("levelEmpty"));
  const overtake = overtakeOf(model);
  if (overtake) tail.push(`${bt("overtake")} ${bt(OVERTAKE_WORD[overtake])}`);
  return `${parts[0]}: ${tail.join(", ")}`;
};

/** What paint writes, as one string: equal strings, nothing to touch (RNF-02). */
const signatureOf = (model) => {
  if (!model) return "none";
  const lap = model.lap || {};
  return [model.kind, model.system, fillOf(model), model.dir, model.clipping ? 1 : 0, overtakeOf(model), lap.deploy, lap.deployLimit, lap.harvest, lap.harvestLimit, model.boost ? model.boost.level : ""].join("|");
};
const painted = new WeakMap();

export const paint = (el, model) => {
  if (!el) return el;
  const signature = signatureOf(model);
  if (painted.get(el) === signature && el.hasAttribute("data-kind")) return el;
  painted.set(el, signature);
  const fill = fillOf(model);
  setAttr(el, "data-kind", model ? model.kind ?? "none" : "none");
  setAttr(el, "data-dir", model ? model.dir ?? "neutral" : "neutral");
  setAttr(el, "data-clipping", model && model.clipping ? "1" : "0");
  setAttr(el, "data-overtake", overtakeOf(model));
  setAttr(el, "data-level", levelOf(model));
  setAttr(el, "aria-valuenow", fill === null ? null : Math.round(fill * 100));
  const words = gaugeWordsOf(model);
  setAttr(el, "aria-valuetext", words || null);
  if (words) setAttr(el, "aria-label", words);
  setVar(el, "--share", fill === null ? "0" : String(fill));
  const lap = model && model.lap ? model.lap : null;
  const deploy = lap ? lapPart(lap.deploy, lap.deployLimit) : null;
  const harvest = lap ? lapPart(lap.harvest, lap.harvestLimit) : null;
  setVar(el, "--lap-deploy", deploy ? String(deploy.share) : "0");
  setVar(el, "--lap-harvest", harvest ? String(harvest.share) : "0");
  // The parts this gauge drew (none in a bare node: paint never creates them).
  if (!el.firstElementChild || !model) return el;
  setText(el.querySelector('[data-part="value"]'), model.kind === "boost" ? (model.boost ? boostWord(model.boost.level) : "") : fill === null ? "—" : pct(fill));
  setText(el.querySelector('[data-part="arrow"]'), DIR_ARROW[model.dir] || DIR_ARROW.neutral);
  setText(el.querySelector('[data-part="dir"]'), bt(DIR_WORD[model.dir] || "dirNeutral"));
  setText(el.querySelector('[data-part="lap-deploy"]'), deploy ? deploy.text : "");
  setText(el.querySelector('[data-part="lap-harvest"]'), harvest ? harvest.text : "");
  const overtake = overtakeOf(model);
  setText(el.querySelector('[data-part="overtake"]'), overtake ? bt(OVERTAKE_WORD[overtake]) : "");
  if (model.kind === "boost" && model.boost) {
    el.querySelectorAll("[data-level-id]").forEach((node) => setAttr(node, "data-on", node.getAttribute("data-level-id") === model.boost.level ? "on" : "off"));
  }
  return el;
};

/** The arc variant of the cell (hud.json energy.shape "arc"): a 220° sweep drawn with a dash of the share. */
const ArcCell = () => (
  <svg className="mn-eg__arc" viewBox="0 0 48 40" aria-hidden="true">
    <path className="mn-eg__arc-track" d="M 6 34 A 20 20 0 1 1 42 34" pathLength="1" />
    <path className="mn-eg__arc-fill" d="M 6 34 A 20 20 0 1 1 42 34" pathLength="1" />
  </svg>
);

export const EnergyGauge = ({ model = null, size = "band", busKey = null, bus = null, config = GAUGE_CONFIG }) => {
  const root = useRef(null);
  useLayoutEffect(() => {
    paint(root.current, model);
  });
  useEffect(() => (bus && busKey ? bus.subscribe((frame) => paint(root.current, frame ? frame[busKey] : null)) : undefined), [bus, busKey]);
  if (!model || !model.kind) return null;
  const sized = GAUGE_SIZES.includes(size) ? size : "band";
  const boost = model.kind === "boost";
  const lap = model.lap || null;
  const style = {
    "--eg-height": `${config.heightPx}px`,
    "--eg-lap": `${config.lapBarsPx}px`,
    "--eg-low": String(config.lowShare),
  };
  return (
    <div
      ref={root}
      className={`mn-energy-gauge mn-energy-gauge--${sized}`}
      data-testid="energy-gauge"
      data-size={size}
      data-shape={config.shape}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valueNowOf(model)}
      aria-label={gaugeWordsOf(model)}
      style={style}
    >
      <div className="mn-eg__head">
        <b className="mn-eg__label">{gaugeLabelOf(model)}</b>
        <span className="mn-eg__value" data-part="value" />
      </div>
      <div className="mn-eg__body">
        {boost ? (
          <ol className="mn-eg__ladder" aria-hidden="true">
            {[...((model.boost && model.boost.levels) || [])].reverse().map((level) => (
              <li key={level} data-level-id={level} data-on="off">
                {boostWord(level)}
              </li>
            ))}
          </ol>
        ) : (
          <div className="mn-eg__cell" aria-hidden="true">
            {config.shape === "arc" && sized === "band" ? <ArcCell /> : <div className="mn-energy-gauge__fill" style={{ transform: sized === "band" ? "scaleY(var(--share, 0))" : "scaleX(var(--share, 0))" }} />}
            <i className="mn-eg__low" />
            {config.clipMarker && <i className="mn-eg__clip">{bt("clipping")}</i>}
          </div>
        )}
        {!boost && (
          <div className="mn-eg__side">
            <span className="mn-eg__dir">
              <i data-part="arrow" aria-hidden="true" />
              <span data-part="dir" />
            </span>
            {sized === "band" && lap && Number.isFinite(lap.deployLimit) && lap.deployLimit > 0 && (
              <span className="mn-eg__lap" data-lap="deploy">
                <small>{bt("lapDeployed")}</small>
                <i className="mn-eg__lapbar" aria-hidden="true">
                  <i />
                </i>
                <span data-part="lap-deploy" />
              </span>
            )}
            {sized === "band" && lap && Number.isFinite(lap.harvestLimit) && lap.harvestLimit > 0 && (
              <span className="mn-eg__lap" data-lap="harvest">
                <small>{bt("lapRecovered")}</small>
                <i className="mn-eg__lapbar" aria-hidden="true">
                  <i />
                </i>
                <span data-part="lap-harvest" />
              </span>
            )}
            {model.overtake && (
              <span className="mn-eg__overtake">
                <small>{bt("overtake")}</small>
                <b data-part="overtake" />
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default EnergyGauge;
