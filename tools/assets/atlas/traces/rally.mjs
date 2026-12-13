/** RF-3D-03 RNF-05/07 §7.2. Daytona GRC 2016, full lap (no one-off
 * starting spur or joker). Paired pre/post-event FDOT flights bracket
 * the race. The earthworks are temporary, their position is estimated.
 */
import {projection} from '../elevation.mjs';
import {closedCurve} from './corridor.mjs';

export const volusia={
  source:'FDOT · Volusia 2015, 2018',
  url:'https://ca.dep.state.fl.us/image/rest/services/FDOT_Yearly_Aerials/Aerial_Imagery_2018/ImageServer',
  reference:'https://www.nbcsports.com/motor-sports/news/red-bull-grc-daytona-course-layout-revealed',
  flights:['VOL2015_244293','VOL2018_244293'],
  bbox:[-9025156.288700024,3398811.8740770114,-9024457.584740715,3399510.57803632],
  origin:[-81.06944,29.18556],
};

// Inspection grid with the Horseshoe approach running to the right.
// Both inspection rasters use the same local origin and metric scale.
const span=Math.hypot(95,125);
export function daytonaLocal([x,y]) {
  const a=.33*x-300,b=.33*y-88;
  return [-197+(95*a+125*b)/span,82+(-125*a+95*b)/span];
}

// Finish on the exit, driving towards the infield. The jump and its
// take-off/landing zone are on the straight part of the unpaved section.
const exit=[[1357,520],[1298,528],[1234,534],[1160,538],[1104,539],[1081,537]];
const earth=[
  [1062,529],[1035,508],[1002,479],[968,447],[941,427],[917,418],
  [885,416],[827,416],[767,416],[684,416],[596,415],[568,413],[539,402],
  [506,382],[482,373],[455,375],[434,388],[411,422],[384,469],[358,516],[341,535]
];
// Paved service lane, dogleg, connector to the concrete runoff and T2.
const connector=[
  [322,547],[302,546],[276,539],[249,525],[234,503],[223,480],[206,426],
  [188,372],[174,328],[163,307],[144,284],[125,254],[112,229],[110,204],
  [120,183],[141,166],[167,155],[202,143],[234,125],[261,105],
  [284,88],[304,81],[322,84],[347,98]
];
const approach=[
  [384,114],[431,130],[478,141],[533,149],[609,155],[662,160],[701,171],
  [737,189],[794,223],[835,248],[865,261],[908,268],[964,267],[1029,264],
  [1145,262],[1256,263],[1364,264],[1458,265],[1520,265]
];
const horseshoe=[
  [1553,269],[1585,279],[1610,295],[1633,320],[1646,349],[1649,379],
  [1644,407],[1632,431],[1612,452],[1585,469],[1547,482],[1495,496],[1434,510]
];

export function daytona(site) {
  if(site.lon!==volusia.origin[0]||site.lat!==volusia.origin[1])throw Error('Daytona frame changed');
  const {geo}=projection(site);
  const local=closedCurve([...exit,...earth,...connector,...approach,...horseshoe].map(daytonaLocal));
  // Integrate along the fitted path, including the seam, not the original
  // chords. Use the first and last unpaved stations as the material cuts.
  const distance=[0];
  for(let i=1;i<local.length;i++){
    const [x,z]=local[i], [a,b]=local[i-1];
    distance.push(distance.at(-1)+Math.hypot(x-a,z-b));
  }
  const dirt=[earth[0],earth.at(-1)].map(p=>{
    const [x,z]=daytonaLocal(p);
    const i=local.findIndex(([a,b])=>x===a&&z===b);
    if(i<0)throw Error('Missing dirt control');
    return Number((distance[i]/distance.at(-1)).toFixed(4));
  });
  return {points:local.map(p=>geo(p).map(v=>Number(v.toFixed(7)))),dirt};
}
