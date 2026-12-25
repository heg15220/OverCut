export const AD_VIGNETTES_ENABLED = true;
// Frontend build settings. The public publisher ID and responsive display
// unit IDs come from AdSense. Invalid or missing IDs keep the house creative.
export const ADSENSE_ENABLED = process.env.REACT_APP_ADSENSE_ENABLED === "true";
export const ADSENSE_CLIENT = process.env.REACT_APP_ADSENSE_CLIENT || "";
const units = {
  desktop: process.env.REACT_APP_ADSENSE_SLOT_DESKTOP,
  tablet: process.env.REACT_APP_ADSENSE_SLOT_TABLET,
  mobile: process.env.REACT_APP_ADSENSE_SLOT_MOBILE,
};

export function googleUnit(slot, device) {
  const id = slot?.units?.[device] || slot?.adUnitId || units[device];
  if (!AD_VIGNETTES_ENABLED || !ADSENSE_ENABLED || !/^ca-pub-\d{16}$/.test(ADSENSE_CLIENT)) return null;
  return /^\d{10}$/.test(id) ? id : null;
}

export function adDevice(width, height, touch) {
  const short = Math.min(width, height);
  if (width < 600 || (short < 540 && width < 1000)) return "mobile";
  if (width < 1200 || (touch && width <= 1366)) return "tablet";
  return "desktop";
}

export function adLayout(width, height, touch, placement) {
  const device = adDevice(width, height, touch);
  const rails = placement !== "bottom" && device !== "mobile" && width >= 1000 && width > height;
  return { device, rails };
}

const createSlot = (id, overrides = {}) => ({
  id,
  provider: "overcut",
  adUnitId: "",
  targetUrl: "",
  ...overrides,
});

// Live GPs only. The lap each one is due on, from the leader's lap: `lap`, or `lapsBefore` laps before the leader
// reaches `share` of the race distance. If race control or the player's pit call is on air it may still open during its `windowLaps` laps.
// Set imageUrl and targetUrl together to replace a local OverCut promotion.
export const RACE_BREAKS = [
  createSlot("race-games", { lap: 2, windowLaps: 2, durationMs: 12000,
    title: "OverCut Games", es: "Pon a prueba tu talento", en: "Put your skills to the test", targetUrl: "#/overcutgames-info", imageUrl: "" }),
  createSlot("race-history", { share: 0.25, lapsBefore: 2, windowLaps: 2, durationMs: 12000,
    title: "OverCut F1Hub", es: "Explora los circuitos", en: "Explore the circuits", targetUrl: "#/circuits", imageUrl: "" }),
  createSlot("race-career", { share: 0.5, lapsBefore: 2, windowLaps: 2, durationMs: 12000,
    title: "OverCut", es: "Empieza tu trayectoria", en: "Start your career", targetUrl: "#/careerMode", imageUrl: "" }),
];

export const DESKTOP_AD_VIGNETTE_SLOTS = [
  createSlot("desktop-left-top", {
    side: "left",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 300",
  }),
  createSlot("desktop-left-bottom", {
    side: "left",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 300",
  }),
  createSlot("desktop-right-top", {
    side: "right",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 300",
  }),
  createSlot("desktop-right-bottom", {
    side: "right",
    sizeLabel: "Desktop rail",
    fallbackSize: "160 x 300",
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

export const BOTTOM_SLOTS = {
  mobile: MOBILE_BOTTOM_AD_VIGNETTE_SLOT,
  tablet: createSlot("tablet-bottom"),
  desktop: createSlot("desktop-bottom"),
};
