/** RF-3D-03 §7.2. Connected over-track structures and paired pits.
 * OSM footways describe the span axes. The height checks intentionally
 * ignore underpasses and distinguish elevations from clearances. */
export function spanData({mark,osm,ref}) {
  const pro=ref('www.circuitpaulricard.com/fr/circuit/histoire');
  const ign=ref('cartes.gouv.fr/telechargement/IGNF_MNH-LIDAR-HD');
  const tus=ref('www502.regione.toscana.it/geoscopio/geometa/html/r_toscan_c5c907bf-50cc-4a76-8787-abc547509c8d.htm');
  const bat=ref('www.bathurst.nsw.gov.au/Services/Facilities/Mount-Panorama/Venue-Function-Hire/Other-Function-Spaces/Pit-Lane');
  mark(48,'rooftop','The Rooftop',[-34.49,-249.48],149.19,70.75,27.67,30,
    ['baseM','floors','staircase','fins'],
    [osm(1372681544),ref('pnoa.ign.es/'),ref('www.circuitcat.com/es/noticias/formula-1/el-rooftop-ya-se-alza-como-nuevo-emblema-del-circuit/')],
    'Puente de 2024 sobre la contrarrecta. Altura declarada de la torre sur desde su propia base en la cota baja, no desde la rasante de la pista. Los vuelos LiDAR anteriores a 2024 no contienen el edificio.',
    {crossing:true,baseM:6.48});
  mark(1,'pitblock','Pit Building I · Bâtiment principal',[136.85,-121.84],302.34,260.93,53.22,10.22,
    ['bays','terrace','rearWings'],[osm(158903945),osm(158903932),pro,ign],
    'Fachada hacia el carril de boxes con cubierta principal de unos 10 m y cuerpos salientes de hasta 13 m según LiDAR HD IGN 2021. Se simplifica la parte trasera de planta irregular.',
    {design:'ricard',bays:29});
  mark(1,'pitblock','Pit Building II',[-37,-220.97],307.39,92.88,13.14,11.23,
    ['roof','commentary','podium'],[osm(158903942),pro,ign],
    'Ampliación de 2010. Cinco garajes divisibles, dos cuerpos técnicos, cinco cabinas y podio. Perfil de 8–12 m según el levantamiento IGN 2021.',
    {design:'ricardExtension',bays:5});
  for(const [name,id,x,z,a,w,h] of [['Sud',242947741,-122.91,-247.26,38.33,35.76,7.14],['Pinède',1107731474,-236.38,-331.65,37.03,40.41,7.63]]) {
    mark(1,'overpass','Passerelle '+name,[x,z],a,w,3.54,h,
      ['depthM','baseM','heightM','stairs'],[osm(id),ign],
      'Pasarela de hormigón sobre el sector de salida. Trazado OSM con referencias de altura aisladas en LiDAR HD IGN. El gálibo, la barandilla y los accesos se estiman.',
      {crossing:true,baseM:5.33,design:'ricard'});
  }
  mark(24,'pitblock','Mugello · Palazzina box',[-42.37,71.85],24.24,249.6,14.88,21.44,
    ['facade','controlRoom','windows'],
    [osm(339812256),tus,ref('mugellocircuit.com/en/35-autodromo/pista')],
    'Veinte garajes de 12 × 12 m según el circuito. El DSM de Toscana 2021 registra dos cotas, unos 10 m para boxes y 21 m para la torre del extremo noreste.',
    {design:'mugello',bays:20,garageM:[12,12]});
  mark(24,'mugelloSpan','Mugello · Passerella',[-19.05,-56.76],113.41,78.78,4.36,11.46,
    ['baseM','depthM','heightM','columns'],[osm(612264990),tus,
     ref('cdn-motosprint.corrieredellosport.it/images/2022/03/24/152233375-8badbba9-d4fb-463d-a85c-2bc9ec918089.jpg')],
    'Galería cerrada desde la tribuna a la torre del paddock, con paneles translúcidos y estructura de tubos vista bajo el vano.',
    {crossing:true,baseM:7.31});
  mark(53,'pitblock','Hungaroring · Paddock',[-276.89,270.7],308.28,340,19.5,20.23,
    ['heightM','widthM','depthM','lon','lat','canopy'],
    [osm(123905481),ref('www.dvmgroup.com/en/references/projects/hungaroring'),
     ref('hungaroring.hu/site/files/ops/f1mediakit2025.pdf#page=16')],
    'Renovación de 2025 según DVM. Cinco niveles y más de 340 m de largo. Se identifican 36 boxes numerados y 5 auxiliares A–E hacia pista. Se conserva el eje de la construcción preexistente y se aproxima el alargamiento. No se presupone que sobreviva la pasarela anterior a las obras.',
    {design:'hungary',bays:41});
  mark(75,'pitblock','Mount Panorama · Pit Complex',[157.29,-882.05],99.23,306.18,24.99,10.82,
    ['heightM','terrace','facade'],[osm(80890302),bat],
    'Treinta y seis garajes en el edificio de dos plantas. Los cuatro cuerpos de la fachada posterior están situados en las posiciones medidas sobre la planta OSM.',
    {design:'bathurst',bays:36});
  mark(75,'overpass','Pit Straight pedestrian bridge',[314.41,-876.73],9.75,50.17,4.36,8.48,
    ['depthM','baseM','heightM','stairs'],[osm(791554959),ref('www.bathurst.nsw.gov.au/Services/Facilities/Mount-Panorama/Freqently-Asked-Questions')],
    'Pasarela de Harris Park sobre Pit Straight. Planta según el eje peatonal GPS de OSM. Proporciones y acabado estimados.',
    {crossing:true,baseM:5.62,design:'bathurst'});
  mark(105,'overpass','Gardner Straight pedestrian overpass',[-357.35,1.02],70.5,49.34,3.72,8.81,
    ['depthM','baseM','heightM','stairs'],[osm(43598419),
     ref('www.phillipislandcircuit.com.au/latest-news/maintenance-works-on-schedule/'),
     ref('www.phillipislandcircuit.com.au/wp-content/uploads/2020/05/2022-Circuit-Map-Colour-No-Gridlines.pdf#page=1')],
    'Pasarela junto a la línea de salida. Celosías de acero a los lados, escaleras de acceso y friso inspirado en Melbourne sin marcas.',
    {crossing:true,baseM:5.85,design:'island'});
  mark(107,'overpass','Mosport · Front straight footbridge',[313.12,-469.76],16.4,38,5.25,7.54,
    ['depthM','baseM','stairs'],[osm(1181187872),
     ref('open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947')],
    'Tramo recto de 38 m y escalera oblicua bajo el tramo occidental según cartografía. La parte alta en el perfil LiDAR de Ontario de 2025 mide unos 7,5 m.',
    {crossing:true,baseM:5.16,design:'mosport'});
}
