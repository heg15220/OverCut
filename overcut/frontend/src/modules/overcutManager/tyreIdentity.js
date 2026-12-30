// RF-SIM-03, RF-3D-02/05/06. Keep season pack IDs for physics, saves and
// provenance. Only the name printed in the game uses the livery identity.
export const TYRE_SUPPLIER = {
  avon: "Alve", bridgestone: "Bridgecrest", dunlop: "Durvox", firestone: "Firecrest",
  goodyear: "Roadstar", michelin: "Mistrale", pirelli: "Pirenza",
};

export const tyreName = (id) => TYRE_SUPPLIER[id] || "OverCut";

// Imported models lack Studio's supplier field. Only exceptions to the
// default are needed, checked against each constructor's pack by the tests.
const exceptions = {
  1986: { pirelli: ["benetton"] },
  2002: { michelin: ["jaguar", "mclaren", "minardi", "renault", "toyota", "williams"] },
  2003: { michelin: ["renault"] },
  2004: { michelin: ["mclaren", "renault"] },
  2005: { michelin: ["bar", "mclaren", "renault", "sauber", "toyota", "williams"] },
  2006: { michelin: ["honda", "mclaren", "red-bull", "renault", "toro-rosso"] },
};

export const tyreSupplierId = (year, teamRef) => {
  const choices = exceptions[year];
  if (choices && teamRef) {
    const id = Object.keys(choices).find((key) => choices[key].includes(teamRef));
    if (id) return id;
  }
  return year < 1959 ? "pirelli" : year < 1967 ? "dunlop" : year < 1975 ? "firestone"
    : year < 1998 ? "goodyear" : year < 2011 ? "bridgestone" : "pirelli";
};
