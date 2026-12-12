import { useMemo } from "react";
import { radarForecast } from "../engine/weather/radar";
import R from "../data/balance/radar.json";

// Sample the observation at the same cadence as the radar. Avoid running
// a full ensemble per React frame when the tower refreshes or the user pauses.
export const useRainChance = radar => {
  const scan = radar && Math.floor(radar.seconds / R.refreshSeconds);
  const key = radar?.key;
  const accuracy = radar?.accuracy;
  // Hold this scan's observation until the next scan (clock may seek back).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => radar ? radarForecast(radar, R.horizons[1]).chance : null, [key, scan, accuracy]);
};
