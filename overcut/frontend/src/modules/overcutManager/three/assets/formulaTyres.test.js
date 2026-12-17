/** RF-SIM-03, RF-3D-01/02/04/05/06, RNF-02/03/04/07, SRS §7.2. */
import * as THREE from "three";
import { compoundBandMaterial, tyreMarkingOf } from "../carModel";
import { periodTyre } from "../periodTyres";
import { fitLevelCompound, levelFrom } from "./assetCar";
import { expandFormulaCar } from "./formulaCars";
import { treadCut } from "./formulaTread";
import fleet from "../../data/formula-assets.json";
import spec from "../../data/balance/formula-tyres.json";

const period = (year, supplier, compound = "dry") => periodTyre(supplier, year, compound, tyreMarkingOf(compound, year));
const material = (year, supplier) => compoundBandMaterial("dry", year, true, supplier);

describe("OverCut period tyres", () => {
  it("uses the actual supplier per constructor even within one season", () => {
    expect(material(1981, "avon").userData.marking.texts).toEqual(["AVON", "AVON"]);
    const michelin = material(2004, "michelin");
    const potenza = material(2004, "bridgestone");
    expect(michelin).not.toBe(potenza);
    expect(michelin.userData.marking.texts).toEqual(["MICHELIN", "MICHELIN"]);
    expect(potenza.userData.marking.texts).toEqual(["BRIDGESTONE", "POTENZA"]);
    expect(material(2002, "michelin")).toBe(michelin);
    expect(period(1990, "goodyear").letters).not.toBe(period(1993, "goodyear").letters);
    expect(period(1991, "pirelli").band).toBeNull();
    expect(period(2009, "bridgestone", "soft").band).toBe("#3fae49");
    expect(period(2009, "bridgestone", "wet").band).toBeNull();
    expect(period(2011, "pirelli", "wet").letters).toBe("#f07822");
    expect(period(2018, "pirelli", "soft").letters).not.toBe(period(2019, "pirelli", "soft").letters);
    expect(period(2025, "pirelli", "hard").row.kind).toBe("ring");
    expect(period(2026, "pirelli", "hard").row.kind).toBe("flag");
    expect(period(2026, "pirelli", "inter").labels).toContain("CINTURATO");
  });

  it("assigns each published chassis a compatible edition, without touching the old preview", () => {
    const issued = Object.entries(fleet.cars).filter(([, row]) => row.supplier);
    expect(issued.length).toBe(fleet.edition === "preview-1" ? 0 : 708);
    for (const [id, row] of issued) {
      const { season, tyres } = expandFormulaCar(id);
      expect(tyres.supplier).toBe(row.supplier);
      expect(spec.editions.filter((e) => e.supplier === tyres.supplier && e.from <= season && e.to >= season)).toHaveLength(1);
    }
  });

  it("places the paint in the inboard channel on either side, changing wet/dry without coating the rims", () => {
    const id = Object.keys(fleet.cars).find((key) => key.startsWith("2007-") || key.startsWith("2008-"));
    const asset = expandFormulaCar(id);
    asset.tyres.supplier = "bridgestone";
    const scene = new THREE.Group();
    for (const wheel of asset.wheelNodes) {
      const node = new THREE.Group();
      node.name = wheel;
      node.position.fromArray(asset.metrics.wheelHubs[wheel]);
      scene.add(node);
      for (const name of ["periodSidewall", "periodTread", "alloy"]) {
        const part = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
        part.name = name;
        part.material.userData = { [name]: true, recessed: true };
        node.add(part);
      }
    }
    const level = levelFrom({ scene }, asset);
    const fit = (compound) => fitLevelCompound(level, asset, asset.season, compound);
    fit("soft");
    const { compoundBands, treads } = level.userData;
    const grooves = compoundBands.filter((o) => o.userData.groove);
    expect(grooves).toHaveLength(4);
    expect(compoundBands).toHaveLength(8);
    expect(treads).toHaveLength(4);
    for (const groove of grooves) {
      expect(groove.visible).toBe(true);
      expect(groove.position.x).toBeCloseTo(groove.parent.name.endsWith("l") ? 0.025 : -0.025, 6);
      expect(groove.geometry.parameters.radiusTop).toBeLessThan(asset.metrics.wheelRadiusM[groove.parent.name]);
    }
    fit("inter");
    const intermediate = treads[0].rain.material;
    expect(treads.every(({ dry, rain, node }) => !dry.visible && rain.visible && rain.parent === node)).toBe(true);
    expect(grooves.every((g) => !g.visible)).toBe(true);
    fit("wet");
    expect(treads[0].rain.material).not.toBe(intermediate);
    for (const { rain, profile } of treads) {
      rain.geometry.computeBoundingBox();
      expect(rain.geometry.boundingBox.min.y).toBeCloseTo(-profile.radius, 4);
    }
    fit("hard");
    expect(treads.every(({ dry, rain }) => dry.visible && !rain.visible)).toBe(true);
    expect(grooves.every((g) => !g.visible)).toBe(true);
    expect(level.getObjectByName("alloy").material.userData.alloy).toBe(true);
    expect(scene.getObjectByName("periodSidewall").material.userData.periodSidewall).toBe(true);
  });

  it("tiles the sipes seamlessly and leaves more drainage on full rain tyres", () => {
    const density = (wet) => {
      let area = 0;
      for (let j = 0; j < 80; j++) {
        const v = j / 40 - 1;
        expect(treadCut(0, v, wet)).toBeCloseTo(treadCut(1, v, wet), 7);
        for (let i = 0; i < 80; i++) area += treadCut(i / 80, v, wet);
      }
      return area / 6400;
    };
    expect(density(true)).toBeGreaterThan(density(false) * 1.5);
  });
});
