/** RF-CAR-02 RF-3D-03 §7.2. Exact F1DB layout matches only.
 * Keep earlier Marina Bay chicanes on their original geometry. */
export const layoutBySite = {
  6: "adelaide-1",
  153: "madring-1", 154: "baku-1", 155: "marina-bay-4", 156: "buddh-1", 157: "lusail-1",
  158: "monaco-6", 159: "jeddah-1", 160: "las-vegas-1", 161: "melbourne-2",
  163: "valencia-1",
};
export const siteByLayout = Object.fromEntries(
  Object.entries(layoutBySite).map(([id, layout]) => [layout, Number(id)])
);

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
