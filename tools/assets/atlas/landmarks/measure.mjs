/** RF-3D-03 §7.2. Measurements for independent architectural reconstructions.
 * Coordinates are always output in WGS84. Local east/south controls below
 * come from open imagery or projected OSM outlines, never simulator data. */
import fs from 'node:fs';
import {projection} from '../elevation.mjs';
import {cityData} from './city-data.mjs';
import {venueData} from './venue-data.mjs';
import {speedwayData} from './speedway-data.mjs';
import {suitesData} from './suites-data.mjs';
import {spanData} from './span-data.mjs';
const sites=JSON.parse(fs.readFileSync(new URL('../sites.json',import.meta.url)));
const catalog={};
const osm=(id,type='way')=>'https://www.openstreetmap.org/'+type+'/'+id;
const ref=(p)=>'https://'+p;
const round=n=>Number(n.toFixed(7));
function mark(id,kind,name,point,headingDeg,widthM,depthM,heightM,estimated,sources,note,details={}){
  const site=sites.find(s=>s.id===id);
  const local=p=>projection(site).geo(p).map(round);
  const [lon,lat]=details.wgs??local(point);
  delete details.wgs;
  if(details.feet){
    const t=headingDeg*Math.PI/180,u=Math.sin(t),v=-Math.cos(t);
    details.legs=details.feet.map(([x,z])=>local([point[0]+u*x-v*z,point[1]+v*x+u*z]));
    delete details.feet;
  }
  if(details.masts)details.masts=details.masts.map(([x,z,h])=>[...local([x,z]),h]);
  const record={kind,name,lon,lat,headingDeg,widthM,depthM,heightM,...details,sources,estimated,note};
  (catalog[id]??=[]).push(record);
}
const naip=ref('www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip');
const legs=(x,z)=>[[-x,-z],[x,-z],[-x,z],[x,z]];
mark(106,'wheel','Circuit Wheel',[-3.13,-475.65],143.36,48,16,50,
  ['legs','depthM','cabinM'],
  [osm(184107083),ref('www.suzukacircuit.jp/eng/park/attraction/circuit-wheel/'),ref('www.fwgp.com/db/fwdb2402/')],
  'El eje longitudinal y las bases se ajustan a la planta OSM. Altura redondeada por el parque. Apoyos estimados dentro del saliente central.',
  {diameterM:48,cabins:36,cabinM:2.08,feet:legs(5.65,7.52)});
mark(106,'pylon','Leader Tower',[201.63,-76.15],140.4,3.62,1.9,27,
  ['heightM','display'],[osm(469636517)],'Planta y situación según cartografía. Alzado y secuencia de paneles estimados.');
mark(3,'wheel','Grande roue de la fête foraine',[-1983,-1428],5,42,18,45,
  ['lon','lat','headingDeg','widthM','depthM','legs','cabins','cabinM','diameterM'],
  [ref('www.24h-lemans.com/en/news/seven-top-tips-to-enhance-your-24-hours-of-le-mans-experience-46610'),
   ref('www.lemans.org/media/cache/api_news_large/assets/fileuploads/62/b9/62b97f005d282.jpg'),
   ref('www.alouette.fr/insolite-une-grande-roue-en-plein-bocage-vendeen')],
  'Instalación itinerante. Ubicación interpretada sobre la explanada al oeste del Porsche Experience Center junto a Maison Blanche. Puede cambiar según el año.',
  {diameterM:42,cabins:32,cabinM:2.05,feet:legs(10.3,6.6)});
mark(3,'arch','Passerelle Goodyear',[-1535.8,-2758.7],152.96,35.9,6.63,13.8,
  ['heightM','baseM','stairs'],[osm(975419383),osm(167562784),osm(256129643),
    ref('www.24h-lemans.com/fr/actualites/l-aco-et-goodyear-annoncent-des-ameliorations-strategiques-dans-lexperience-des-24-heures-60190')],
  'Puente antiguo Dunlop. El arco representa la estructura sin vinilos comerciales. Los apoyos se ajustan a la cota del tablero y taludes.',
  {baseM:5.7,wgs:[.2124476,47.9578092],crossing:true});
mark(3,'pylon','Tour de chronométrage',[-1880,-2229],1.7,3.9,2.1,24,
  ['widthM','depthM','heightM','headingDeg','display'],[osm(7251952832,'node')],
  'Mástil de tiempos en la salida de boxes. Se estima la sección y el alzado.',{wgs:[.2078432,47.9530426]});
mark(3,'showroom','Porsche Experience Center',[-1881.42,-1506.92],172.34,64.16,32.43,13.43,
  ['heightM','facade'],[ref('docs.overturemaps.org/guides/buildings/'),ref('www.lemans.org/media/cache/api_news_large/assets/fileuploads/62/b9/62b97f005d282.jpg')],
  'Huella y altura indicativa de Overture Buildings, voladizos y distribución visual a partir de la vista del ACO.');
mark(81,'tower','Observation Tower',[309.2,-162.8],50.9,14.4,10.3,76.5048,
  ['headingDeg','widthM','depthM','stairRadiusM','tubeCount','bracing'],
  [osm(7911006730,'node'),osm(847781224),osm(847781223),ref('www.mirorivera.com/observation-tower')],
  'Cotas de 251 y 230 pies y tubos de ocho pulgadas según Miró Rivera. Eje hacia el anfiteatro y sección del mirador ajustados en planta.',
  {wgs:[-97.6379009,30.134249],deckM:70.104,tubeDiameterM:.2032,tubeCount:18,stairRadiusM:3.47,stageCenter:[272.3,-210.2]});
mark(71,'pagoda','IMS Pagoda',[-465.54,573.68],359.2,58,33.8,60.6552,
  ['eaves','floorM','facade'],[osm(286357114),osm(1213055867),
   ref('www.indianapolismotorspeedway.com/-/media/IMS/pdf/2025/Seasonal_staff/2025_Safety_Patrol_Handbook.pdf#page=38'),
   ref('pvu.thebluebook.com/inc/img/qp/2010283/r-a-d-fabrication-pogoda-indianapolis-motor-speedway.png')],
  'El IMS indica diez pisos y 199 pies hasta la punta del mástil. Anchura del alero y retranqueos parciales se estiman con la ortofoto NAIP de 2025.',
  {levels:10,floorM:4.34});
mark(71,'pylon','IMS Timing & Scoring Pylon',[-510.9,705.5],359.2,2.41,2.15,28.0924,
  ['widthM','depthM','display'],[osm(5623124056,'node'),
   ref('www.performanceracing.com/magazine/industry-news/07-23-2014/ims-introduces-new-high-tech-scoring-pylon')],
  'Marcador LED de 2014, altura de 92 pies y 2 pulgadas, con manga de viento.',{wgs:[-86.2387459,39.7919757]});
mark(71,'starter','IMS Flag Stand',[-528.35,574.17],89.2,4.76,2.25,8.35,
  ['heightM','baseM'],[osm(589357975),osm(1213055867)],
  'Puesto sobre el muro de la grada frente al Yard of Bricks. El soporte queda fuera de pista.',
  {baseM:5.52});
mark(83,'video','Colossus TV',[-6.65,-4.16],61.25,19.2024,19.2024,45.55,
  ['lon','lat','headingDeg','baseM','heightM','masts'],
  [naip,osm(116606212),ref('www.bristolmotorspeedway.com/media/media-guide.html'),
   ref('www.enr.com/articles/40811-sportsentertainment-award-of-merit---bristol-motor-speedway-colossus-tv')],
  'Pantallas activas de 63 por 30 pies. Corona LED de 60 pies de diámetro y 6 de altura. Altura libre superior a 100 pies. Las bases se aproximan en el perímetro exterior.',
  {baseM:31.3,screenM:9.144,ringM:18.288,beltM:1.829,masts:[[-200,-96,60.4],[35,-242,67.36],[192,83,60],[-57,239,57.61]]});
mark(31,'saucer','Plataforma Mirador Ovni',[117.12,-230.72],65.9,34.1,34.1,20,
  ['baseM','pierM','glazing'],[osm(1592126502),ref('circuitodejerez.com/circuito/')],
  'Planta y altura de la cubierta circular según OSM. El soporte está en el lado interior de boxes.',
  {baseM:8.55,pierM:-31.7,crossing:true});
mark(13,'bridge','Start/Finish Bridge',[-281.3,-217.3],125.2,48.768,5.25,10.5,
  ['headingDeg','depthM','heightM','baseM','access'],
  [naip,osm(60116334),ref('www.ksbw.com/article/new-finish-line-bridge-installed-over-laguna-seca-raceway/43543369')],
  'El nuevo puente instalado en 2023 mide 160 pies y se ha medido sobre el vuelo NAIP de 2024. La vía peatonal OSM anterior conserva el ángulo aproximado.',
  {baseM:6.25,crossing:true});
mark(13,'control','Tower',[-288.67,-280.24],143.81,11.21,10.3,18.3,
  ['heightM','roof'],[osm(639859962),naip],
  'Torre hexagonal de cinco plantas, a partir de la planta cartográfica y una altura estimada por piso.',{levels:5});
mark(13,'raceoffice','Start/finish building',[-292.44,-262.04],201.81,16.42,9.12,3.95,
  ['heightM','cladding'],[osm(639859963),naip],
  'Edificio bajo junto a la torre del lado exterior de meta.');
mark(66,'wing','Silverstone Wing',[-371.1,185.85],35.27,359.4,27.05,30,
  ['overhangs','folds','facade'],
  [osm(227332429),osm(1418514082),osm(1418514090),ref('www.ashandlacy.com/case-studies/the-silverstone-wing-building/'),
   ref('www.silverstone.co.uk/sites/default/files/pdf/Handy%20Guide%20Casuals%20Web.pdf#page=3')],
  'Longitud y orientación del cuerpo principal. Cubierta quebrada ajustada a las alturas de los volúmenes cartografiados. La punta sur sobresale del cuerpo de boxes.');
mark(66,'skyway','Hamilton Straight footbridge',[-434.44,193.48],126.37,69.75,4.75,18.5,
  ['mullions'],[osm(1412628537),osm(1412628538)],
  'Galería peatonal acristalada entre el hotel y el complejo Wing, elevada sobre la pista.',{baseM:14.5,crossing:true});
cityData({mark,osm,ref,naip,legs});
venueData({mark,osm,ref,naip});
speedwayData({mark,osm,ref,naip});
suitesData({mark,ref,naip});
spanData({mark,osm,ref});
const target=process.argv.includes('--preview')?'../../.cache/atlas-landmarks/catalog.json':'catalog.json';
fs.writeFileSync(new URL(target,import.meta.url),JSON.stringify(catalog,null,2)+'\n');
