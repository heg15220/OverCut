import React, { useEffect, useState } from "react";
import AdPreviewCard from "./AdPreviewCard";
import { useAdvertisingAllowed } from "./AdSenseUnit";
import {
  adLayout, BOTTOM_SLOTS, DESKTOP_AD_VIGNETTE_SLOTS, TABLET_AD_VIGNETTE_SLOTS,
} from "./AdVignetteConfig";
import "./AdVignetteLayout.css";

const measure = placement => adLayout(window.innerWidth, window.innerHeight,
  window.matchMedia?.("(pointer: coarse)")?.matches, placement);

function usePanelLayout(placement) {
  const [layout, setLayout] = useState(() => measure(placement));
  useEffect(() => {
    const update = () => {
      const next = measure(placement);
      setLayout(old => old.device === next.device && old.rails === next.rails ? old : next);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [placement]);
  return layout;
}

export default function AdVignetteLayout({ children, page = "games", placement = "auto" }) {
  const allowed = useAdvertisingAllowed();
  const { device, rails } = usePanelLayout(placement);
  const locale = navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
  const slots = device === "desktop" ? DESKTOP_AD_VIGNETTE_SLOTS : TABLET_AD_VIGNETTE_SLOTS;
  const column = side => allowed && rails && (
    <aside className={`overcut-ad-column overcut-ad-column--${side}`}>
      {slots.map((slot, index) => slot.side === side && (
        <AdPreviewCard key={slot.id} slot={slot} device={device} locale={locale} index={index} />
      ))}
    </aside>
  );

  return (
    <section className={`overcut-ad-layout overcut-ad-layout--${page} overcut-ad-layout--${placement}`}
      data-device={device} data-panels={allowed ? (rails ? "rails" : "bottom") : "off"}>
      {column("left")}
      <main className="overcut-ad-layout__content">{children}</main>
      {column("right")}
      <div className="overcut-ad-layout__mobile-bottom">
        {allowed && !rails && <AdPreviewCard slot={BOTTOM_SLOTS[device]} device={device} locale={locale} />}
      </div>
    </section>
  );
}
