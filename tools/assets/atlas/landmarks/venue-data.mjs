/** RF-3D-03 §7.2. Measured pit buildings, media centres and race control.
 * Door counts not independently published are explicitly approximate.
 * The roof offsets from the national surveys can be reproduced with
 * roof_profile.py using the same atlas-lidar rasters as the terrain. */
export function venueData({mark,osm,ref,naip}) {
  const de=ref('www.lgl-bw.de/Produkte/Open-Data/');
  const ca=ref('open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947');
  const be=ref('geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_2024/MapServer/WMSServer');
  const jp=ref('fsw.tv/guide/facility/racing.html');
  const pi=ref('www.phillipislandcircuit.com.au/wp-content/uploads/2020/05/2022-Circuit-Map-Colour-No-Gridlines.pdf#page=1');
  const hor=ref('www.hockenheimring.de/wp-content/uploads/2024/02/streckenplan-hockenheimring-2024.pdf#page=1');
  mark(87,'pitblock','Stand F1',[-412.65,-786.87],330.05,312.18,32.28,21.8,
    ['heightM','bays','terrace','control'],
    [osm(77352246),be,ref('bag.archi/projets/infrastructures-et-voiries-du-circuit-de-formule-1-spa-francorchamps/'),
      ref('www.spa-francorchamps.be/en/our-rooms')],
    'Planta OSM del pabellón F1, con cuerpo longitudinal de unos 300 m según BAG. Incluye la tribuna de prensa y el saliente central de 78 m. Número de módulos y perfil estimados.',
    {design:'spa',bays:42});
  mark(87,'lodge','Salons de l’Eau Rouge',[-96.93,-555.79],17.21,50.97,40.48,15.2,
    ['heightM','truss','annex','roof'],
    [osm(176136366),be,ref('www.spa-francorchamps.be/fr/news/437_travaux-damenagement-des-infrastructures-au-circuit'),
     ref('www.spa-francorchamps.be/assets/cache/d451d18f-65a2-431b-9c02-6b0562c26947/eau-rouge-facade.jpg')],
    'Villa con entramado oscuro y anexo de planta redondeada. La posición de los hastiales y la altura de las cubiertas son aproximaciones visuales.');
  mark(87,'customs','Ancienne Douane',[115.52,-617.54],73.77,23.56,9.39,10.4,
    ['heightM','fenestration','roof'],
    [osm(77352241),be,ref('www.spa-francorchamps.be/assets/92877afd-4a41-48f6-91ad-c6e9602aa0a3/panneau-ancienne-douane-ok-compressed.pdf#page=1')],
    'Antiguo edificio aduanero. Planta medida, interpretación de los vanos de la fábrica de piedra y tejado de pizarra.');
  mark(28,'pitblock','Pitgebouw',[75.23,-99.46],23.01,220.87,27.8,13.6,
    ['heightM','bays','widthM','extension','control'],
    [osm(52473177),ref('service.pdok.nl/hwh/luchtfotorgb/wms/v1_0'),
      ref('www.circuitzandvoort.nl/nieuws/grootschalige-uitbreiding-en-vernieuwing-pitgebouw/'),
      ref('govigo.nl/project/circuit-zandvoort')],
    'Se prolonga la planta histórica de OSM 35 m hacia Tarzan según la cubierta visible en PDOK tras las obras de 2024. Las seis puertas acristaladas del anexo se modelan aparte.',
    {design:'zandvoort',bays:30,extensionM:35});
  mark(98,'pitblock','Espace Paddock',[-10.31,-89.79],347.99,329.91,26.86,13.98,
    ['bays','glulamSpacing','facade'],
    [osm(42229671),ca,ref('www.nordic.ca/en/projects/structures/paddocks-grand-prix-du-canada'),
     ref('www.parcjeandrapeau.com/files/publications/parc_jean_drapeau_rapport_annuel_2019.pdf#page=33')],
    'Pabellón de tres niveles para trece equipos. Cubierta de madera laminada de 300 m. Cota de alero según CanElevation 2023–2024. Se interpreta la retícula de vigas y la terraza ajardinada.',
    {design:'montreal',bays:39,roofLengthM:300});
  mark(52,'baden','Baden-Württemberg-Center',[48.72,-138.25],68.83,27.46,27.29,26.46,
    ['core','pilots','cladding'],
    [osm(232009816),de,ref('www.hockenheimring.de/wp-content/uploads/2024/03/detailinfo-panoramaterrasse-hockenheimring.pdf#page=13')],
    'Siete niveles según OSM. Perfil de planta curva y alero a 26,46 m según DOM1 menos DGM de Baden-Württemberg, 2022. El volumen de terraza se eleva otros 3 m.');
  mark(52,'ravenol','RAVENOL-Haus',[28.31,-12.07],334.59,32.6,13.42,10.61,
    ['facade','bottle','signage'],
    [osm(202491056),de,hor],
    'Dos cuerpos escalonados y terraza. DOM1 2022 sitúa la coronación del monolito a unos 23 m. La silueta se simplifica sin copiar marcas.');
  mark(52,'sachs','SACHS-Haus',[31.7,-191.54],64.32,28.02,27.16,7.24,
    ['roof','cladding'],[osm(256789030),de,hor],
    'Bloque de planta cuadrada. En DOM1 2022 las cotas son 4 m para la primera terraza y 7,24 m para el volumen central.');
  mark(52,'pitblock','Boxengebäude',[-19.57,-123.42],334.05,197.33,20.8,9.27,
    ['canopy','cladding'],
    [osm(202491057),de,ref('www.hockenheimring.de/wp-content/uploads/2024/04/detailinfo-boxengebaeude-hockenheimring-en.pdf#page=6')],
    'Cuarenta y siete garajes y tres zonas técnicas según el plano del circuito. Altura de cubierta de DOM1 2022.',
    {design:'hockenheim',bays:47});
  mark(93,'pitblock','Palazzina Box',[-623.84,365.75],6.14,230.1,25.34,15.4,
    ['heightM','cantilever','fascia'],
    [osm(34404652),ref('www.monzanet.it/wp-content/uploads/2025/06/MIMO-2025_mappa_MONZA-10.pdf#page=1'),
     ref('www.monzanet.it/images/content/pages/docs/autodromo-monza-3XeO5SonZeuiMpy.pdf#page=2')],
    'Fachada del edificio de boxes anterior a la ampliación prevista. Sesenta módulos en planta según la distribución del recinto.',
    {design:'monza',bays:60});
  const monzaMap=ref('www.fia.com/sites/default/files/media_kit_-_italian_grand_prix_2025.pdf#page=6');
  mark(93,'hospitality','Hospitality Building',[-608.42,192.51],5.4,90.29,29.27,24.13,
    ['heightM','roof','levels','seating'],
    [osm(194458105),monzaMap,ref('images.msv.com/high-res/59e17521-88b4-490b-8c53-142df380ca2c/main.jpg')],
    'Pabellón elevado a continuación de la palazzina. Galerías, graderío azul y esquinas acristaladas estimadas visualmente.');
  mark(93,'podium','Podio',[-658.83,451.99],6.14,10.88,10.8,11.86,
    ['heightM','headingDeg','supports','railings'],[osm(219396377),osm(219396384),monzaMap],
    'Plataforma circular junto a la línea de meta y pasarela de 7,48 m hacia boxes. La altura del balcón es aproximada.');
  for(const [name,id,x,z] of [['Torre Nord',2396630508,-632.68,-98.24],['Torre Sud',2396630532,-686.24,485.05]]){
    mark(93,'signalTower',name,[x,z],186.14,8.5,6.42,15.98,
      ['headingDeg','widthM','depthM','heightM','glazing'],
      [osm(id,'node'),monzaMap,ref('www.monzasport.it/sopraelevata-curiosita/')],
      'Antigua torre de señalización en la recta principal. Localización a partir del nodo y alzado aproximado por comparación visual.');
  }
  for (const id of [69,147]) mark(id,'daytona','Daytona 500 Club',[-228.93,-145.91],36.32,68.63,27.38,17.44,
    ['facade','entrance','parapet'],
    [osm(407709762),naip,ref('usgs-lidar-public.s3.us-west-2.amazonaws.com/FL_Peninsular_Volusia_2018/ept.json'),
     ref('www.daytonainternationalspeedway.com/Host-Your-Event/')],
    'Perfil frontal de 16–18 m y alas traseras de 4–9 m de acuerdo con USGS 3DEP 2018. Vidrieras hacia la recta del trióvalo.');
  mark(38,'pitblock','ピットビルA',[191.67,-123.1],51.22,324.24,41.67,15.9,
    ['heightM','gallery','ends'],
    [osm(374404683),jp,ref('www.fsw.tv/freeinfo/pdf-cms/SF_test_map.pdf#page=1')],
    'Fachada de 34 boxes de 7 × 22 m según el circuito. La cubierta excede los garajes a ambos lados.',
    {design:'fuji',bays:34,garageM:[7,22]});
  mark(38,'pitblock','ピットビルB',[361.55,-264.88],50.94,98.02,13.3,6.4,
    ['heightM','ends'],[osm(593209602),jp],
    'Bloque secundario de 11 boxes de 7 × 11 m según el circuito.',
    {design:'fujib',bays:11,garageM:[7,11]});
  mark(38,'fujiControl','コントロールセンター',[44.98,-15.08],49.58,35.05,13.92,21.1,
    ['heightM','cladding','levels'],[osm(593469925),jp,ref('www.fsw.tv/freeinfo/pdf-cms/SF_test_map.pdf#page=1')],
    'Edificio de dirección de carrera junto al extremo occidental de boxes A. Alzado y distribución interior estimados.');
  mark(105,'islandControl','Race Control',[-350.43,-58.31],347.72,13.54,11.23,15.72,
    ['heightM','roof','windows'],
    [osm(43598517),pi,ref('photos.worldsbk.com/2025/02/16/00008_dcp_r1_2025_ambience_full.jpg')],
    'Torre de cristaleras oscuras con cubierta piramidal y escalera lateral. Altura aproximada a partir de sus tres niveles y planta baja.');
  mark(105,'pitblock','Pit Garages and Pit Roof Suites',[-407.92,-225.8],341.72,264.36,20.06,9.45,
    ['heightM','roof','garageSpacing'],
    [osm(43598497),pi,ref('www.phillipislandcircuit.com.au/wp-content/uploads/2021/02/Phillip-Island-Grand-Prix-Circuit_COVIDSafe-Plan-22.01.21.pdf#page=10')],
    'Cincuenta y nueve garajes repartidos en tres bloques y suites de planta superior. Profundidad variable de la fachada simplificada.',
    {design:'island',bays:59});
  mark(94,'rheinland','TÜV Rheinland Tower',[-7.95,-24.27],224.03,41.35,28.03,28.35,
    ['cladding','floors','antennae'],
    [osm(33076412),ref('lvermgeo.rlp.de/geodaten-geoshop/open-data'),
     ref('nuerburgring.de/news/tuev-rheinland-und-nuerburgring-betreiber-verlaengern-partnerschaft-fruehzeitig-bis-2027?locale=en')],
    'Alturas escalonadas de fachada y equipos de cubierta según DOM1 de Rheinland-Pfalz de 2025. El dibujo de paneles y plantas es aproximado.');
  mark(107,'mosport','Canadian Tire Motorsport Park Event Centre',[141.57,-577.54],288.07,80.03,18.06,16.1,
    ['cladding','windows','roof'],
    [osm(661721321),ca,ref('canadiantiremotorsportpark.com/pages/about-us')],
    'Edificio del centro de eventos de 23 000 pies cuadrados. CanElevation Central East 2025 registra 8–10 m en el ala larga y hasta 16,1 m en la torre.');
}
