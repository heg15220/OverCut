/**
 * DRV-ML (RF-STF-02, RF-STF-03; docs/manager/QUALI-DRIVERS.md): the trained model's read of a real driver -
 * media, driving level, how much he gets over the car (with its uncertainty) and the Breakdown components -
 * on the driver and market cards. Nothing when the driver has no model record (generated drivers, seasons
 * without a pack). Texts in texts.js (RNF-08).
 */

import React from "react";
import { Badge, Bar, Rating } from "./atoms";
import { DRIVER_MODEL, DRIVER_TIER } from "./texts";
import { driverModelView } from "./driverModelView";
import "./styles/driverModel.css";

export default function DriverModelPanel({ model }) {
  const view = driverModelView(model);
  if (!view) return null;
  return (
    <section className="mn-dm" aria-label={DRIVER_MODEL.title()}>
      <header className="mn-dm__head">
        <h4>{DRIVER_MODEL.title()}</h4>
        {view.year && <small>{DRIVER_MODEL.source(view.year)}</small>}
      </header>
      <div className="mn-dm__top">
        <div className="mn-dm__media" title={DRIVER_MODEL.mediaHint()}>
          <Rating value={view.media} size="md" />
          <span>
            <b>{DRIVER_MODEL.media()}</b>
            {view.tier && DRIVER_TIER[view.tier] && <Badge tone={view.tier === "elite" || view.tier === "top" ? "accent" : "neutral"}>{DRIVER_TIER[view.tier]()}</Badge>}
          </span>
        </div>
        <Bar label={DRIVER_MODEL.pace()} value={view.pace} min={40} max={98} caption={Math.round(view.pace)} tone="gold" />
      </div>
      <dl className="mn-dm__facts">
        <div title={DRIVER_MODEL.extractionHint()}>
          <dt>{DRIVER_MODEL.extraction()}</dt>
          <dd className={`is-${view.extraction.tone}`}>
            {view.extraction.seconds} <small>{DRIVER_MODEL.perLap()}</small>
          </dd>
          <small>
            {view.extraction.share} {view.extraction.spread}
            {view.extraction.uncertain ? ` · ${DRIVER_MODEL.uncertain()}` : ""}
          </small>
        </div>
        {view.teammate.share && (
          <div>
            <dt>{DRIVER_MODEL.vsTeammate()}</dt>
            <dd className={`is-${view.teammate.tone}`}>{view.teammate.share}</dd>
            <small>
              {DRIVER_MODEL.duelsQuali()} {view.teammate.quali} · {DRIVER_MODEL.duelsRace()} {view.teammate.race}
            </small>
          </div>
        )}
        {view.racecraft && (
          <div>
            <dt>{DRIVER_MODEL.racecraft()}</dt>
            <dd>{view.racecraft} σ</dd>
          </div>
        )}
      </dl>
      <div className="mn-dm__bars">
        {view.bars.map((bar) => (
          <Bar key={bar.key} label={DRIVER_MODEL[bar.key]()} value={bar.value} min={0} max={100} caption={bar.value} tone="steel" />
        ))}
      </div>
    </section>
  );
}
