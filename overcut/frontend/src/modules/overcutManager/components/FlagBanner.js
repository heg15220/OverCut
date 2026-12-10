/**
 * Race control's flag graphic over the live race (FLAG-HUD, 2026-12-08; RF-SIM-10, RF-3D-04, RNF-02, RNF-08,
 * RNF-09). It paints the banner flagBannerModel.flagBannerOf gives - yellow, double yellow, safety car, "in this
 * lap", VSC, "VSC ending", red, green - and nothing else: the words come with it (never a colour alone).
 *
 * OverCut's own design: a navy plate with the brand's cut corner (--mn-cut), a flag block on the left in the
 * flag's colour with the flag's icon and its short code (Chivo Mono), the title in Archivo, race control's tag and
 * "since lap N" in mono, the sector and corner chips, and a flag-coloured rule. HUD-R (INCIDENTS.md §7): no loops -
 * the plate enters behind a cut-edged wipe of the flag's colour (--mn-dur-3), the flag block gives one attention
 * beat, and then everything holds still until the exit (transform and opacity only, RNF-02); the timings are
 * hud.json flagBanner.motion. With prefers-reduced-motion the plate is static (styles/flagBanner.css).
 *
 * Memoised on what it shows: the race view repaints every frame, this plate only when the flag changes. A flag
 * stays up at least motion.minShowMs of real time (so a green is seen at ×16 too), then plays its exit.
 */

import React, { memo, useEffect, useRef, useState } from "react";
import HUD from "../data/balance/hud.json";
import { flagStyleOf } from "./flagBannerModel";
import { IconDoubleYellow, IconFlagWave } from "./icons";
import "./styles/flagBanner.css";

const MOTION = HUD.flagBanner.motion;

/** The flag block's icon: a waved flag, two for the double yellow; the safety cars say it with their code alone. */
const FLAG_ICON = { yellow: IconFlagWave, doubleYellow: IconDoubleYellow, red: IconFlagWave, green: IconFlagWave };

const Plate = ({ banner, leaving = false }) => {
  const Icon = FLAG_ICON[banner.kind];
  return (
  <div
    className={`fb${leaving ? " is-out" : ""}`}
    data-kind={banner.kind}
    data-active={banner.active ? "" : undefined}
    style={flagStyleOf(banner)}
    role={leaving ? undefined : "status"}
    aria-live={leaving ? undefined : "polite"}
    aria-hidden={leaving ? "true" : undefined}
  >
    <div className="fb__flag" aria-hidden="true">
      {Icon && <Icon size={16} className="fb__icon" />}
      <span className="fb__code">{banner.code}</span>
    </div>
    <div className="fb__body">
      <div className="fb__top">
        <span className="fb__tag">{banner.tag}</span>
        {banner.since && <span className="fb__since">{banner.since}</span>}
      </div>
      <div className="fb__head">
        <strong className="fb__title">{banner.title}</strong>
        {banner.chips.map((chip) => (
          <b key={chip} className="fb__chip">
            {chip}
          </b>
        ))}
      </div>
      {banner.line && <div className="fb__line">{banner.line}</div>}
    </div>
    <i className="fb__wipe" aria-hidden="true" />
    <i className="fb__rule" aria-hidden="true" />
  </div>
  );
};

const sig = (banner) => (banner ? `${banner.key}|${banner.title}|${banner.line}|${banner.chips.join(",")}|${banner.since}` : "");

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** The flag plate with its entrance and exit. `banner`: flagBannerOf's result, or null. */
const FlagBanner = ({ banner }) => {
  // What is on air: the model's banner, held at least minShowMs after it came up.
  const [shown, setShown] = useState(banner);
  const [leaving, setLeaving] = useState(null);
  const since = useRef(banner ? now() : 0);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    const current = shownRef.current;
    if (sig(banner) === sig(current)) return undefined;
    // The same flag with new words (the safety car's phase): no new entrance.
    if (banner && current && banner.key === current.key) {
      setShown(banner);
      return undefined;
    }
    const swap = () => {
      if (current) setLeaving(current);
      setShown(banner);
      since.current = now();
    };
    // A higher flag takes the air at once; otherwise the one up keeps it for its minimum time.
    const wait = current && (!banner || banner.priority <= current.priority) ? Math.max(0, MOTION.minShowMs - (now() - since.current)) : 0;
    if (wait <= 0) {
      swap();
      return undefined;
    }
    const id = setTimeout(swap, wait);
    return () => clearTimeout(id);
  }, [banner]);

  useEffect(() => {
    if (!leaving) return undefined;
    const id = setTimeout(() => setLeaving(null), MOTION.exitMs);
    return () => clearTimeout(id);
  }, [leaving]);

  if (!shown && !leaving) return null;
  return (
    <div className="fb-host">
      {leaving && <Plate key={`out-${leaving.key}`} banner={leaving} leaving />}
      {shown && <Plate key={shown.key} banner={shown} />}
    </div>
  );
};

export default memo(FlagBanner, (a, b) => sig(a.banner) === sig(b.banner));
