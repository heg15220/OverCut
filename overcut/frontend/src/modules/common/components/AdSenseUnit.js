import React, { useEffect, useRef, useState } from "react";
import { useOptionalConsent } from "../../../cookies/ConsentContext";
import { ADSENSE_CLIENT, AD_VIGNETTES_ENABLED } from "./AdVignetteConfig";
import { loadAdSense } from "./adSenseScript";

export function useAdvertisingAllowed() {
  const consent = useOptionalConsent();
  return Boolean(AD_VIGNETTES_ENABLED && consent?.loaded && consent.ads && !consent.bannerOpen);
}

function DisplayUnit({ unit, children }) {
  const container = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return undefined;
    const host = container.current;
    let active = true;
    let started = false;
    let observer, timeout;
    const visible = () => host.clientWidth > 0 && host.clientHeight > 0 && !document.hidden;
    const fail = () => { if (active) setFailed(true); };
    const start = async () => {
      if (!active || started || !visible()) return;
      started = true;
      try {
        await loadAdSense();
        if (!active) return;
        if (!visible()) {
          started = false;
          return;
        }
        // Google owns this subtree. Never put a link, timer or close button over it.
        const ins = document.createElement("ins");
        ins.className = "adsbygoogle";
        ins.style.cssText = "display:inline-block;width:100%;height:100%";
        ins.dataset.adClient = ADSENSE_CLIENT;
        ins.dataset.adSlot = unit;
        observer = new MutationObserver(() => {
          if (ins.dataset.adStatus === "unfilled") fail();
          if (ins.dataset.adStatus) clearTimeout(timeout);
        });
        observer.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
        host.appendChild(ins);
        timeout = setTimeout(() => {
          if (!ins.dataset.adStatus && !ins.querySelector("iframe")) fail();
        }, 15000);
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        fail();
      }
    };
    // Hidden panels (including the outer manager banner in a GP) must not request ads.
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(start) : null;
    resize?.observe(host);
    document.addEventListener("visibilitychange", start);
    start();
    return () => {
      active = false;
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", start);
      resize?.disconnect();
      observer?.disconnect();
      host.replaceChildren();
    };
  }, [unit, failed]);
  return failed ? children : <div className="oc-ad-unit" data-provider="adsense" ref={container} />;
}

export default function AdSenseUnit({ unit, children }) {
  const allowed = useAdvertisingAllowed();
  if (!allowed) return null;
  return unit ? <DisplayUnit key={unit} unit={unit}>{children}</DisplayUnit> : children;
}
