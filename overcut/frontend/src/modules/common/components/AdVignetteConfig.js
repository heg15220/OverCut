export const AD_VIGNETTES_ENABLED = true;

const createSlot = (id, overrides = {}) => ({
  id,
  provider: "google-ads-ready",
  adUnitId: "",
  targetUrl: "",
  ...overrides,
});

// Live GPs only. Fractions of the leader's distance, end exclusive.
// Set imageUrl and targetUrl together to replace a local OverCut promotion.
export const RACE_BREAKS = [
  createSlot("race-games", { provider: "overcut", from: 0.30, until: 0.45, durationMs: 12000,
    title: "OverCut Games", es: "Pon a prueba tu talento", en: "Put your skills to the test", targetUrl: "#/overcutgames-info", imageUrl: "" }),
  createSlot("race-history", { provider: "overcut", from: 0.65, until: 0.80, durationMs: 12000,
    title: "OverCut F1Hub", es: "Explora los circuitos", en: "Explore the circuits", targetUrl: "#/circuits", imageUrl: "" }),
];

export const DESKTOP_AD_VIGNETTE_SLOTS = [
  createSlot("desktop-left-top", {
    side: "left",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 280",
  }),
  createSlot("desktop-left-bottom", {
    side: "left",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 280",
  }),
  createSlot("desktop-right-top", {
    side: "right",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 280",
  }),
  createSlot("desktop-right-bottom", {
    side: "right",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 280",
  }),
];

export const TABLET_AD_VIGNETTE_SLOTS = [
  createSlot("tablet-left-top", {
    side: "left",
    sizeLabel: "Tablet side",
    fallbackSize: "Adaptive",
  }),
  createSlot("tablet-left-bottom", {
    side: "left",
    sizeLabel: "Tablet side",
    fallbackSize: "Adaptive",
  }),
  createSlot("tablet-right-top", {
    side: "right",
    sizeLabel: "Tablet side",
    fallbackSize: "Adaptive",
  }),
  createSlot("tablet-right-bottom", {
    side: "right",
    sizeLabel: "Tablet side",
    fallbackSize: "Adaptive",
  }),
];

export const MOBILE_BOTTOM_AD_VIGNETTE_SLOT = createSlot("mobile-bottom", {
  sizeLabel: "Mobile bottom",
  fallbackSize: "Adaptive",
});
