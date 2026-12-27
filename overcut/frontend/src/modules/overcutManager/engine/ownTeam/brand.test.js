import { brandKey, brandOf, catalog, colorOf, eraIdFor, normalizeBrand } from "./brand";

describe("the brand of an own team (RF-CAR-06, RNF-06)", () => {
  it("is complete from nothing, idempotent and JSON-safe", () => {
    const brand = normalizeBrand();
    expect(normalizeBrand(JSON.parse(JSON.stringify(brand)))).toEqual(brand);
    expect(Object.keys(brand.livery.zones)).toEqual(catalog.zones);
    expect(brandKey(brand)).toBe(brandKey(normalizeBrand(brand)));
  });
  it("drops what the catalogue does not know, and any markup or scriptable picture", () => {
    const brand = normalizeBrand({ motto: "<b>Go</b>", colors: { primary: "red" }, parts: { nose: "z" }, livery: { angle: NaN, scale: 99 }, logo: { image: "data:image/svg+xml;base64,AAAA" }, sponsors: [{ slot: "nose", name: "Nova" }, { slot: "nose", name: "Dup" }, { slot: "roof", name: "X" }, null] });
    expect(brand.motto).toBe("bGo/b");
    expect(brand.colors.primary).toBe(catalog.defaults.primary);
    expect(brand.parts.nose).toBe("a");
    expect(brand.livery.scale).toBe(2.5);
    expect(brand.logo.image).toBeNull();
    expect(brand.sponsors).toEqual([{ slot: "nose", name: "Nova", color: "accent" }]);
  });
  it("completes a design saved with five parts, and keeps what it had (RNF-06)", () => {
    const old = { parts: { nose: "b", sidepods: "c", cover: "a", frontWing: "b", rearWing: "c" }, livery: { zones: { nose: "accent", floor: "primary" } } };
    const brand = normalizeBrand(old);
    expect(brand.parts).toEqual({ ...old.parts, bargeboards: "a", floor: "a", diffuser: "a" });
    expect(brand.livery.zones).toMatchObject({ nose: "accent", floor: "primary", bargeboards: "carbon", diffuser: "carbon" });
  });
  it("gives a real team none and an old save its two colours", () => {
    expect(brandOf({ custom: false, color: "#ff0000" })).toBeNull();
    const brand = brandOf({ custom: true, color: "#ff0000", color2: "#00ff00" });
    expect([colorOf(brand, "primary"), colorOf(brand, "secondary"), colorOf(brand, "#123456")]).toEqual(["#ff0000", "#00ff00", "#123456"]);
  });
  it("has a car era for every playable season", () => {
    for (let year = 1976; year <= 2026; year += 1) expect(catalog.eras.filter((era) => year >= era.from && year <= era.to)).toHaveLength(1);
    expect(eraIdFor(2012)).toBe("e2012");
    expect([1977, 1978, 1983, 2005, 2011, 2014, 2016, 2019].map(eraIdFor)).toEqual(["e1976", "e1978", "e1983", "e2005", "e2009", "e2014", "e2015", "e2019"]);
  });
});
