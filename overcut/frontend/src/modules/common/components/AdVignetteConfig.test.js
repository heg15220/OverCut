function settings(overrides = {}) {
  const env = process.env;
  try {
    process.env = {
      ...env,
      REACT_APP_ADSENSE_ENABLED: "true",
      REACT_APP_ADSENSE_CLIENT: "ca-pub-0000000000000000",
      REACT_APP_ADSENSE_SLOT_DESKTOP: "1111111111",
      REACT_APP_ADSENSE_SLOT_TABLET: "2222222222",
      REACT_APP_ADSENSE_SLOT_MOBILE: "3333333333",
      ...overrides,
    };
    let config;
    jest.isolateModules(() => { config = require("./AdVignetteConfig"); });
    return config;
  } finally {
    process.env = env;
  }
}

test("a single switch controls the device units for every panel, including both GP windows", () => {
  const config = settings();
  const off = settings({ REACT_APP_ADSENSE_ENABLED: "false" });
  for (const [device, id, slots] of [
    ["mobile", "3333333333", []],
    ["tablet", "2222222222", config.TABLET_AD_VIGNETTE_SLOTS],
    ["desktop", "1111111111", config.DESKTOP_AD_VIGNETTE_SLOTS],
  ]) {
    for (const slot of [...slots, config.BOTTOM_SLOTS[device], ...config.RACE_BREAKS]) {
      expect(config.googleUnit(slot, device)).toBe(id);
      expect(off.googleUnit(slot, device)).toBeNull();
    }
  }
});

test("incomplete or invalid credentials never cause cross-device substitution", () => {
  expect(settings({ REACT_APP_ADSENSE_CLIENT: "" }).googleUnit({}, "desktop")).toBeNull();
  const config = settings({ REACT_APP_ADSENSE_SLOT_TABLET: "bad" });
  expect(config.googleUnit({}, "tablet")).toBeNull();
  expect(config.googleUnit({ units: { tablet: "4444444444" } }, "tablet")).toBe("4444444444");
  expect(config.googleUnit({}, "mobile")).toBe("3333333333");
});

test.each([
  [390, 844, true, "mobile", false], [844, 390, true, "mobile", false],
  [600, 1024, true, "tablet", false], [1024, 600, true, "tablet", true],
  [1366, 1024, true, "tablet", true], [1366, 768, false, "desktop", true],
])("placement at %ix%i", (width, height, coarse, device, rails) => {
  const { adLayout } = settings();
  expect(adLayout(width, height, coarse, "auto")).toEqual({ device, rails });
  expect(adLayout(width, height, coarse, "bottom")).toEqual({ device, rails: false });
});
