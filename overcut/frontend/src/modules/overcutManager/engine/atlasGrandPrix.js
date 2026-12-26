/** RF-CAR-02 RF-3D-03 §7.2. Exact F1DB layout matches only.
 * Every season drives the Atlas version of its layout; the older GLB stays as
 * a fallback for layouts without one (Sochi). */
export const layoutBySite = {
  6: "adelaide-1",
  153: "madring-1", 154: "baku-1", 155: "marina-bay-4", 156: "buddh-1", 157: "lusail-1",
  158: "monaco-6", 159: "jeddah-1", 160: "las-vegas-1", 161: "melbourne-2",
  163: "valencia-1",
  // Present-day circuits that are the exact layout of those seasons.
  1: "paul-ricard-3", 7: "miami-1", 9: "mexico-city-3", 21: "portimao-1", 24: "mugello-1", 28: "zandvoort-5",
  38: "fuji-2", 99: "brands-hatch-2", 107: "mosport-1", 118: "donington-1", 124: "aida-1",
  31: "jerez-2", 33: "magny-cours-3", 48: "catalunya-6", 52: "hockenheimring-4", 53: "hungaroring-3",
  60: "spielberg-3", 66: "silverstone-8", 72: "imola-3", 81: "austin-1", 87: "spa-francorchamps-4",
  93: "monza-7", 94: "nurburgring-4", 95: "interlagos-2", 98: "montreal-6", 100: "silverstone-7", 106: "suzuka-2",
  218: "sepang-1", 219: "shanghai-1", 220: "istanbul-1", 221: "yas-marina-2", 222: "yeongam-1", 223: "bahrain-1",
  // Former layouts (tools/assets/atlas/periods/layouts/variants.json).
  167: "catalunya-4", 177: "indianapolis-2", 185: "marina-bay-1", 188: "melbourne-1", 197: "monza-6",
  200: "nurburgring-3", 208: "spa-francorchamps-2", 212: "suzuka-1", 255: "yas-marina-1",
  164: "catalunya-1", 165: "catalunya-2", 166: "catalunya-3", 168: "catalunya-5", 169: "fuji-1",
  170: "hockenheimring-1", 171: "hockenheimring-3", 173: "hungaroring-1", 174: "hungaroring-2",
  175: "imola-1", 176: "imola-2", 178: "interlagos-1", 179: "jerez-1",
  180: "long-beach-1", 181: "long-beach-2", 182: "long-beach-3", 183: "magny-cours-1", 184: "magny-cours-2",
  186: "marina-bay-2", 187: "marina-bay-3", 189: "mexico-city-2", 190: "monaco-4", 191: "monaco-5",
  192: "montreal-1", 193: "montreal-2", 194: "montreal-3", 195: "montreal-4", 196: "montreal-5",
  198: "nurburgring-1", 199: "nurburgring-2", 201: "paul-ricard-1", 202: "paul-ricard-2",
  203: "silverstone-2", 204: "silverstone-3", 205: "silverstone-4", 206: "silverstone-5",
  209: "spa-francorchamps-3", 210: "spielberg-1", 211: "spielberg-2", 213: "watkins-glen-3",
  214: "zandvoort-2", 215: "zandvoort-3", 216: "zandvoort-4", 217: "zolder-2",
  // Venues that left the calendar (periods/courses) and their older layouts,
  // with the 1950-1975 courses of the present ones.
  224: "estoril-2", 225: "kyalami-2", 226: "jarama-2", 227: "anderstorp-1", 228: "dijon-2",
  229: "jacarepagua-1", 230: "buenos-aires-4", 231: "caesars-palace-1", 232: "detroit-2",
  233: "dallas-1", 234: "phoenix-2", 235: "bugatti-1", 236: "mont-tremblant-1",
  237: "clermont-ferrand-1", 238: "east-london-1", 239: "aintree-1", 240: "nivelles-1",
  241: "montjuic-1", 242: "riverside-1", 243: "zeltweg-1", 244: "rouen-2", 245: "reims-2",
  246: "bremgarten-1", 247: "pedralbes-1", 248: "porto-1", 249: "monsanto-1", 250: "ain-diab-1",
  251: "avus-1", 252: "pescara-1", 253: "spa-francorchamps-1", 254: "sebring-1", 256: "bahrain-2",
  257: "bahrain-3", 258: "estoril-1", 259: "kyalami-1", 260: "jarama-1", 261: "dijon-1",
  262: "buenos-aires-3", 263: "buenos-aires-2", 264: "buenos-aires-1", 265: "detroit-1",
  266: "phoenix-1", 267: "rouen-1", 268: "reims-1", 269: "silverstone-1", 270: "monaco-1",
  271: "monaco-2", 272: "monaco-3", 273: "monza-1", 274: "monza-2", 275: "monza-3", 276: "monza-4",
  277: "monza-5", 278: "zandvoort-1", 279: "watkins-glen-1", 280: "watkins-glen-2",
  281: "mexico-city-1", 282: "brands-hatch-1", 283: "zolder-1",
  // The Indianapolis 500 counted for the championship until 1960.
  71: "indianapolis-1",
};
export const siteByLayout = {
  ...Object.fromEntries(Object.entries(layoutBySite).map(([id, layout]) => [layout, Number(id)])),
  // F1DB numbers a change of corner radii that the drawing does not show.
  "silverstone-6": 206,
  "hockenheimring-2": 171,
};

const names = {
  adelaide: "Adelaide Street Circuit Adelaida Australia",
  valencia: "Valencia València Valencia Street Circuit Circuito urbano de Valencia Puerto Gran Premio de Europa",
  madring: "MADRING Madrid IFEMA",
  baku: "Bakú Baku City Circuit Azerbaiyán Azerbaijan",
  "marina-bay": "Singapur Singapore Marina Bay Street Circuit",
  buddh: "Buddh International Circuit Circuito Internacional de Buddh Greater Noida India",
  yeongam: "Korea International Circuit Yeongam Corea del Sur South Korea",
  monaco: "Mónaco Montecarlo Monte Carlo Circuit de Monaco",
  jeddah: "Yeda Jeddah Corniche Circuit Arabia Saudí Saudi Arabia",
  "las-vegas": "Las Vegas Strip Circuit Estados Unidos United States",
  melbourne: "Albert Park Melbourne Australia",
  lusail: "Lusail International Circuit Losail Catar Qatar",
};
export const circuitAliases = (site, venue) => names[venue || layoutBySite[site]?.replace(/-\d+$/, "")] || "";
