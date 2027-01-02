import React from "react";
import { firstGridChange } from "../engine/gridWeather";
import { isWetTyre } from "../engine/race";
import { StatTile, Tyre } from "./atoms";
import { IconDroplet, IconRain, IconSafetyCar, IconThermometer } from "./icons";
import { t } from "./texts";
import "./styles/gridConditions.css";

const decimal = (n, digits) => {
  const value = n.toFixed(digits);
  return t(value.replace(".", ","), value);
};

// The car has already gone through wet-start and qualifying tyre rules.
export const gridTyre = (preview) => {
  const tyre = preview?.cars[0]?.compound;
  return isWetTyre(tyre) ? tyre : null;
};

export const wetTyreLabel = (tyre) => tyre === "wet" ? t("Lluvia extrema", "Full wets") : t("Intermedios", "Intermediates");

export function GridWater({ preview }) {
  const water = preview.weather.water[0];
  const rain = preview.weather.rain[0];
  return <StatTile label={t("Agua en parrilla", "Water on grid")} value={decimal(water, 2)} unit="mm"
    hint={rain > 0 ? t(`Lluvia · ${decimal(rain, 1)} mm/h`, `Rain · ${decimal(rain, 1)} mm/h`) : t("Sin lluvia ahora", "No rain now")} />;
}

export default function GridConditions({ preview, rules, eraHint }) {
  const tyre = gridTyre(preview);
  const { wetStart, weather, trackTemp } = preview;
  const rain = weather.rain[0] > 0;
  const label = tyre ? t("Salida en mojado", "Wet start")
    : rain ? t("Llueve, pero aún hay agarre para seco", "Raining, still on dry tyres")
      : t("Salida con neumáticos de seco", "Dry tyre start");
  const rule = tyre && rules.tyres.mandatoryDryCompounds >= 2
    ? t("Al salir con neumáticos de agua no hace falta usar dos compuestos de seco.", "Starting on wet-weather tyres removes the two-dry-compound requirement.")
    : eraHint;
  const change = firstGridChange(preview);
  return (
    <section className={`wk-weather${tyre ? " is-wet" : ""}`} aria-label={t("Condiciones de salida", "Starting conditions")}>
      <div className="wk-weather__main">
        {tyre ? <Tyre compound={tyre} size={32} /> : <IconDroplet size={23} />}
        <div>
          <strong>{label}{tyre && <> · <span>{wetTyreLabel(tyre)}</span></>}</strong>
          <p>{rule}</p>
        </div>
      </div>
      <div className="wk-weather__readings">
        <span><IconThermometer size={16} /> {t("Pista", "Track")} <b>{decimal(trackTemp, 1)} °C</b></span>
        {Number.isFinite(weather.forecast) && <span><IconRain size={16} /> {t("Pronóstico inicial de lluvia", "Earlier rain forecast")} <b>{weather.forecast} %</b></span>}
      </div>
      {wetStart && <div className="wk-weather__sc">
        <IconSafetyCar size={20} />
        <span>
          <strong>{t("Salida tras el coche de seguridad", "Safety car start")}</strong>
          {" · "}{t(`${wetStart.laps} vueltas previstas`, `${wetStart.laps} laps expected`)}
          {wetStart.mandatory && (change < preview.laps
            ? t(`. Lluvia extrema obligatoria hasta la reanudación. Cambio permitido desde la V${change}.`, `. Full wets required until the restart. First possible planned change on lap ${change}.`)
            : t(". Lluvia extrema obligatoria hasta la reanudación.", ". Full wets required until the restart."))}
        </span>
      </div>}
    </section>
  );
}
