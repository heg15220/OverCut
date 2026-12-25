import { useMemo } from "react";
import { guidanceAge, radarForecast } from "../engine/weather/radar";
import { rainWithin } from "../engine/weather/guidance";
import R from "../data/balance/radar.json";
import WX from "../data/balance/race-weather.json";

// Sample the observation at the same cadence as the radar. Avoid running
// a full ensemble per React frame when the tower refreshes or the user pauses.
export const rainChanceOf = radar => radar.guidance
  ? Math.min(radar.guidance.now >= WX.states.rainFrom ? 100 : WX.forecast.max, rainWithin(radar.guidance, R.horizons[1], guidanceAge(radar))) : radarForecast(radar, R.horizons[1]).chance;

export const useRainChance = radar => {
  const scan = radar && Math.floor(radar.seconds / R.refreshSeconds);
  const key = radar?.key;
  const accuracy = radar?.accuracy;
  // Hold this scan's observation until the next scan (clock may seek back).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => radar ? rainChanceOf(radar) : null, [key, scan, accuracy, radar?.guidance?.issued, radar?.guidance?.at]);
};
