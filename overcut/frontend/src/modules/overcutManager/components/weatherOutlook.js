/**
 * RF-SIM-11, RF-HQ-02, RNF-08/09. The forecast in words and as an hour of rain chances, from the scenarios the radar
 * carries (engine/weather/guidance.js). Reads only; with the present state nothing about the future is known here.
 */
import { useMemo } from "react";
import R from "../data/balance/radar.json";
import WX from "../data/balance/race-weather.json";
import { changesOf, stateOf } from "../engine/weather/guidance";
import { guidanceAge } from "../engine/weather/radar";
import { rainName, t } from "./texts";

const G = WX.forecast.guidance;
const D = WX.display.outlook;

const minutesOf = ({ from, to }) => {
  const a = Math.max(1, Math.round(from));
  const b = Math.max(a, Math.round(to));
  return a === b ? `${a} min` : `${a}–${b} min`;
};

/** One change: "Lluvia moderada en 6–12 min · 74 %", "Deja de llover en 4–9 min · 61 %". */
export const changeText = (change, first = true) => {
  const chance = Math.min(WX.forecast.max, Math.round(change.p * 100));
  const when = minutesOf(change);
  if (!change.rain) return t(`Deja de llover en ${when} · ${chance} %`, `Rain stops in ${when} · ${chance}%`);
  // RF-SIM-11: rain is not water on the track. A drizzle evaporates as it falls and never asks for another tyre.
  const damp = WX.states.list[change.peak].rainMmPerHour < D.wetsFromMmPerHour ? t(" · no moja la pista", " · track stays dry") : "";
  const name = rainName(change.peak);
  const title = name[0].toUpperCase() + name.slice(1);
  return first ? t(`${title} en ${when} · ${chance} %${damp}`, `${title} in ${when} · ${chance}%${damp}`)
    : t(`Vuelve la lluvia (${name}) en ${when} · ${chance} %${damp}`, `Rain returns (${name}) in ${when} · ${chance}%${damp}`);
};

/** What to tell the pit wall: the changes worth announcing, the headline and the chance of rain every few minutes. */
export const outlookOf = (radar) => {
  const guidance = radar?.guidance;
  if (!guidance) return null;
  const age = guidanceAge(radar);
  const raining = guidance.now >= WX.states.rainFrom;
  const changes = changesOf(guidance, G.horizonMin, age).filter(({ p }) => p >= D.minChance);
  const bars = [];
  for (let minute = 0; minute <= G.horizonMin; minute += D.stepMin) {
    const n = Math.floor((age + minute * 60) / guidance.stepSec);
    let rain = 0;
    for (let m = 0; m < guidance.members; m += 1) rain += stateOf(guidance, m, n) >= WX.states.rainFrom;
    bars.push({ minute, chance: Math.round((100 * rain) / guidance.members) });
  }
  const settled = raining ? t(`Lluvia estable · ${G.horizonMin} min`, `Rain settled in · ${G.horizonMin} min`)
    : t(`Seco estable · ${G.horizonMin} min`, `Settled dry · ${G.horizonMin} min`);
  return { raining, changes, bars, headline: changes.length ? changeText(changes[0]) : settled };
};

/** Refreshed with each radar scan, like the 5 minute chance (useRainChance.js). */
export const useWeatherOutlook = (radar) => {
  const scan = radar && Math.floor(radar.seconds / R.refreshSeconds);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => outlookOf(radar), [radar?.key, scan, radar?.accuracy, radar?.guidance?.issued, radar?.guidance?.at]);
};
