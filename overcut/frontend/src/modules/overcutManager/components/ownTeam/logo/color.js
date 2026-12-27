/** Colour maths of the logo (RNF-09): what can be told apart, and the darker or lighter facet of a colour. */
const channels = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

export const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio, 1 to 21. */
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export const mix = (a, b, share) => {
  const to = channels(b);
  return `#${channels(a).map((value, k) => Math.round(value + (to[k] - value) * share).toString(16).padStart(2, "0")).join("")}`;
};

/** The facet turned away from the light. A near-black colour can only show it by getting lighter. */
export const shadeOf = (hex) => (luminance(hex) < 0.03 ? mix(hex, "#ffffff", 0.2) : mix(hex, "#000000", 0.26));
