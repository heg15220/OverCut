/**
 * DRV-ML (RF-STF-02, RF-STF-03; docs/manager/QUALI-DRIVERS.md): what the driver screens show of the trained
 * driver model (`driver.model`, from the season pack): the media, the driving level, the extraction over the car
 * with its uncertainty, and the Performance Breakdown components (car strength, against the team-mate,
 * consistency, finishes). Pure: numbers and signs, no words (texts.js holds those, RNF-08).
 */

const signed = (value, digits) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}`;
const pct01 = (value) => (Number.isFinite(value) ? Math.round(value * 100) : null);

export const driverModelView = (model) => {
  if (!model || !Number.isFinite(model.media)) return null;
  const pct = model.extractionPct ?? 0;
  const sd = model.extractionSdPct ?? 0;
  const quali = model.duels?.quali || { won: 0, lost: 0 };
  const race = model.duels?.race || { won: 0, lost: 0 };
  return {
    year: model.year ?? null,
    media: model.media,
    pace: model.pace,
    tier: model.tier,
    extraction: {
      seconds: `${signed(model.extractionSec ?? 0, 3)} s`,
      share: `${signed(pct, 2)} %`,
      spread: `± ${sd.toFixed(2)} %`,
      tone: pct > 0 ? "pos" : pct < 0 ? "neg" : "neutral",
      // The estimate is within one posterior sd of the average driver: say so.
      uncertain: Math.abs(pct) < sd,
    },
    racecraft: Number.isFinite(model.racecraft) ? signed(model.racecraft, 1) : null,
    teammate: {
      share: Number.isFinite(model.vsTeammatePct) ? `${signed(model.vsTeammatePct, 2)} %` : null,
      tone: (model.vsTeammatePct ?? 0) > 0 ? "pos" : (model.vsTeammatePct ?? 0) < 0 ? "neg" : "neutral",
      quali: `${quali.won}-${quali.lost}`,
      race: `${race.won}-${race.lost}`,
    },
    // 0-100 bars, in the Breakdown's order.
    bars: [
      { key: "car", value: pct01(model.carStrength) },
      { key: "consistency", value: pct01(model.consistency) },
      { key: "finishRate", value: pct01(model.finishRate) },
      { key: "breakdown", value: Number.isFinite(model.breakdownIndex) ? Math.round(model.breakdownIndex) : null },
    ].filter((bar) => bar.value !== null),
  };
};
