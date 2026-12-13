/** RF-3D-03 §7.2. Geolocated landmarks visible beyond pit buildings.
 * Overlays are measured in each site's survey frame, then exported WGS84. */
export function cityData({mark,osm,ref,naip,legs}) {
  const usgs=ref('usgs-lidar-public.s3.us-west-2.amazonaws.com/USGS_LPC_CA_LosAngeles_2016_LAS_2018/ept.json');
  mark(7,'stadium','Hard Rock Stadium',[-13.6,14.4],121.68,276.8,247.8,108.8136,
    ['widthM','depthM','cableLocations','bowl','portal'],
    [osm(171419981),naip,ref('noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/10338/index.html'),ref('media.miamidolphins.com/wp-content/uploads/2016/09/Hard-Rock-Stadium-Modernization.pdf#page=2')],
    'Cubierta de 2016, mástiles y óculo ajustados al vuelo de 2025. Los Dolphins especifican 357 pies de altura y 200 pies sobre cubierta. El color de los asientos, las gradas y los tirantes son interpretaciones.',
    {roofM:47.8536,portal:[133.4,78.8],feet:legs(94.6,79.7)});
  mark(98,'sphere','Biosphère',[-697.68,-1504.04],158.76,75.44,75.33,62,
    ['innerFrame','frequency','gallery','headingDeg'],
    [osm(26288030),ref('open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947'),ref('www.parcjeandrapeau.com/en/the-dome-biosphere-history/')],
    'Domo geodésico de la isla Sainte-Hélène. Dimensiones de la envolvente OSM. Densidad de la malla reducida para la vista desde el circuito.',
    {frequency:8});
  mark(60,'bull','Der Bulle vom Spielberg',[-273.96,-391.99],123,22.4,19.1,17.2,
    ['widthM','depthM','headingDeg','facets','stance'],
    [osm(5443064309,'node'),ref('www.redbullring.com/de/red-bull-ring/geschichte/'),
     ref('www.clemensneugebauer.at/newpage'),ref('gis.stmk.gv.at/')],
    'Monumento de Clemens Neugebauer y Martin Kölldorfer del año 2013. Interpretación geométrica original del toro de acero de 14,6 m y arco de 17,2 m. Eje medido sobre ortofoto de Estiria.',
    {wgs:[14.7611031,47.2232459],bullM:14.6});
  mark(151,'lighthouse','Lions Lighthouse',[-122.96,682.33],77.8,4.33,4.29,20,
    ['lantern','balcony'],[osm(1054968664),naip,usgs],
    'Faro del parque en la orilla de Rainbow Harbor, altura y planta OSM. La linterna se interpreta visualmente.');
  mark(151,'wheel','The Pike Ferris Wheel',[-74.85,277.46],95.33,24.5,15.2,27.432,
    ['diameterM','legs','cabins','cabinM','depthM','widthM'],
    [osm(561127354),ref('www.visitlongbeach.com/blog/long-beach-summer-bucket-list/'),naip],
    'Ubicada según la planta de OSM y la ortofoto NAIP de 2024. Altura de 90 pies. Cabinas de color en la orientación de la explanada.',
    {diameterM:24.5,cabins:16,cabinM:1.9,feet:legs(5.83,5.46)});
  mark(151,'arena','Long Beach Arena',[414.6,248.9],141.1,121.2,120.9,32.1,
    ['headingDeg','wallFinish','gallery'],
    [osm(27525583),naip,usgs,ref('www.longbeachcc.com/facilities/arena/')],
    'Cuerpo circular principal ajustado a NAIP 2024 y a la cubierta según 3DEP 2018. El diseño ondulado original de fachada evoca el puerto. El anexo oeste se conserva desde los datos generales del recinto.');
  mark(151,'fountain','Rainbow Riders',[-302.85,374.04],28.6,25.9,25.9,5.18,
    ['heightM','jets','headingDeg','figures'],
    [osm(299098640,'node'),naip,ref('www.aquariumofpacific.org/visit/parking')],
    'Rotonda de Aquarium Way. Planta medida en NAIP 2024. Se representan chorros y formas estilizadas de delfines en el emplazamiento de la fuente de James Bottoms.');
  mark(151,'coaster','The Pike pedestrian bridge',[-179.2,241.1],29.05,123.97,7.57,26.5176,
    ['depthM','baseM','trussCurvature'],
    [osm(27275726),naip,usgs,ref('www.latimes.com/archives/la-xpm-2003-oct-16-me-surround16-story.html')],
    'Tramo recto sobre Shoreline Drive, con cerchas inspiradas en una montaña rusa. Altura total de 87 pies, perfil longitudinal en 31 tramos según el percentil 88 del LiDAR 3DEP de 2018. La rampa curva del centro comercial no forma parte del vano.',
    {baseM:5.86,crossing:true,roofM:[15,15,13,15,18,23,25,24,26,25,21,20,18,16,15,17,20,22,24,24,22,23,23,23,21,20,20,20,16,14,13]});
}
