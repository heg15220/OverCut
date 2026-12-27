/** What a colour is called, for whoever cannot see it (RF-CAR-06, RNF-08, RNF-09): the closest of colorNames.json. */
import { locale } from "../locale";
import data from "./colorNames.json";

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const NAMES = data.names.map((entry) => ({ ...entry, rgb: rgb(entry.hex) }));

/** "Redmean" distance: close to how different two colours look, and cheap. */
const apart = (a, b) => {
  const mean = (a[0] + b[0]) / 2;
  return (2 + mean / 256) * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + (2 + (255 - mean) / 256) * (a[2] - b[2]) ** 2;
};

export const colorName = (hex, language = locale) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return String(hex || "");
  const from = rgb(hex);
  const near = NAMES.reduce((best, entry) => (apart(from, entry.rgb) < apart(from, best.rgb) ? entry : best));
  return near[language] || near.en;
};
