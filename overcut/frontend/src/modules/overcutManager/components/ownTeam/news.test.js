import { normalizeBrand } from "../../engine/ownTeam/brand";
import { LOOKS, applyLook, newDesign, withBrand } from "./design";
import { ownTeamNews } from "./news";

jest.mock("../../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }) }));

describe("news and numbers of an own team (RF-CAR-06, RF-INB-01)", () => {
  it("writes one line for every kind of news, without holes", () => {
    const lines = [
      ownTeamNews.rebrand("Garua", { from: "Garua", to: "Tramontana", groups: ["name"] }),
      ownTeamNews.rebrand("Garua", { from: "Garua", to: "Garua", groups: ["livery"] }),
      ownTeamNews["team-milestone"]("Garua", { milestone: "win", name: "Ada" }, "Monaco GP"),
      ownTeamNews["team-milestone"]("Garua", { milestone: "start" }, "Monaco GP"),
      ownTeamNews["team-anniversary"]("Garua", { of: "years", count: 5 }),
      ownTeamNews["ambition-done"]("Garua", { ambition: "podium" }),
      ownTeamNews["ambition-failed"]("Garua", { ambition: "podium" }),
    ];
    lines.forEach((line) => expect(line).toMatch(/\S/));
    expect(lines.join(" ")).not.toMatch(/undefined|null|NaN/);
  });
  it("keeps the race numbers valid, and through a change of style", () => {
    expect(normalizeBrand({ livery: { numbers: [44, 100] } }).livery.numbers).toEqual([44, null]);
    expect(normalizeBrand({}).livery.numbers).toEqual([null, null]);
    const mine = withBrand(newDesign(), { livery: { ...newDesign().brand.livery, numbers: [44, 7] } });
    LOOKS.forEach((look) => expect(normalizeBrand(applyLook(mine, look.id).brand).livery.numbers).toEqual([44, 7]));
  });
});
