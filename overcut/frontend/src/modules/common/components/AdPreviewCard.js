import React from "react";
import logo from "../../app/components/Resources/LogoOverCut.png";
import AdSenseUnit from "./AdSenseUnit";
import { googleUnit, RACE_BREAKS } from "./AdVignetteConfig";

const promotions = [
  ...RACE_BREAKS,
  { title: "OverCut Manager", es: "Dirige tu escudería", en: "Manage your team", targetUrl: "#/careerMode/manager" },
  { title: "OverCut", es: "Empieza tu trayectoria", en: "Start your career", targetUrl: "#/careerMode" },
];

export default function AdPreviewCard({ slot, device, locale, index = 0 }) {
  const promo = slot.targetUrl ? slot : promotions[index];
  return (
    <article className="overcut-ad-card" data-slot={slot.id}>
      <small>{locale === "es" ? "Publicidad" : "Advertisements"}</small>
      <AdSenseUnit unit={googleUnit(slot, device)}>
        <a className="oc-ad-house" data-provider="overcut" href={promo.targetUrl} target="_blank" rel="noopener noreferrer">
          <img src={logo} alt="" />
          <span><strong>{promo.title || "OverCut"}</strong>{promo[locale]}</span>
        </a>
      </AdSenseUnit>
    </article>
  );
}
