/** RF-3D-03 §7.2. Surveyed upper decks of oval speedways. Centroids and
 * bearings come from open height-above-ground crops and NAIP. Dimensions
 * describe the main roof, not the antenna at the highest return. Core
 * locations are offsets along the front. Box entries specify centre,
 * width, depth, then top above ground. See scan.py and roof_profile.py. */
export function suitesData({mark,ref,naip}) {
  const sources={
    11:'USGS_LPC_WI_SEWRPC_2017_LAS_2019',
    58:'USGS_LPC_TN_Middle_B2_2018_LAS_2019',
    85:'PA_Northcentral_B5_2019',
    89:'AL_17Co_2_2020',
    97:'MI_LakeErie_UTM16_2010',
    104:'KS_Statewide_B16_2018',
    114:'USGS_LPC_CA_SoCal_Wildfires_B1_2018_LAS_2019',
    115:'KY_Statewide_1_2021',
    120:'AZ_MaricopaPinal_1_2020',
    121:'TX_Pecos_Dallas_B3_2018',
    125:'GA_Central_5_2018',
    127:'USGS_LPC_NV_LasVegas_QL1_2016_LAS_2018',
    128:'VA_South_Central_B2_2017',
    129:'NH_Coastal_2_2019',
    131:'USGS_LPC_IL_5County_WillCo_2014_LAS_2016'
  };
  const laser=id=>id===133?ref('noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/10338/index.html'):
    ref('usgs-lidar-public.s3.us-west-2.amazonaws.com/'+sources[id]+'/ept.json');
  const atl='hs.atlantamotorspeedway.com/media/track-info/';
  const mia='www.homesteadmiamispeedway.com/track-history/';
  const tex='www.texasmotorspeedway.com/documents/tms-2021-fall-media-guide-101421-pub.pdf';
  const fw='www.fortworthtexas.gov/files/assets/public/v/1/city-manager/documents/planning/comprehensive-planning/tms/tmsappendixcinsightresearchtmseconomicanalysis.pdf';
  const hoss='www.texasmotorspeedway.com/media/news/big-hoss-become-bigger-hoss-time-for-autotrader-echopark-automotive-400-weekend-texas-motor-speedway.html';
  const gallery=(ids,design,name,pose,tiers,cores,boxes,palette,info,note)=>{
    const [x,z,bearing,w,d,h]=pose,[baseM,levels]=tiers;
    const source=ids[0];
    for(const id of ids) {
      const historical=id!==source;
      // Visual observations only. No pixels from these photographs
      // or illustrations are incorporated in any mesh or texture.
      const views={
        58:'cdnph.upi.com/svc/sv/upi_com/9891591187206/2020/1/2639f220fd249bf79f8a448c3ad69543/Nashville-Superspeedway-to-host-first-NASCAR-Cup-Series-race-in-2021.jpg',
        89:'www.yardbarker.com/media/5/2/52a35ce7e4baf13c80e75a76dd7d880a97c79af7/thumb_16x9/nascar-potential-solution-fuel-saving-talladega.jpg?v=1',
        104:'tireball.com/nascar/files/2014/05/kansasspeedway.jpg',
        115:'www.snaplap.net/wp-content/uploads/2016/07/KentuckySpeedway_1.jpg',
        131:'fathead.com/cdn/shop/products/bdkxqbpruxtpm6vqpbmv.jpg?v=1627476732',
        133:'files.cdn-files-a.com/uploads/1270957/2000_5b42a45c82fd4.jpg'
      };
      const refs=[laser(source),naip,...info.map(ref)];
      if(views[source])refs.push(ref(views[source]));
      if(historical && source===85)refs.push(ref('www.poconoraceway.com/wp-content/uploads/2011/03/Pocono_Raceway_2011_E-Brochure.pdf#page=2'));
      const caution=historical?' Variante 2009. Se usa el volumen de la campaña '+(source===97?'2010':'2019')+' como aproximación. Se desconoce la configuración exacta de entonces.':'';
      mark(id,'pressbox',name,[x,z],bearing,w,d,h,
        ['baseM','levels','cladding','coreDetails','windowPitch','seatColours','signage',...(historical?['historicalFootprint']:[])],
        refs,note+caution,{design,baseM,levels,cores,boxes,palette,aboveStand:true});
    }
  };
  gallery([11],'mile','Milwaukee Mile · Grandstand press box',
    [-288.5,-45,0,52,11,29.7],[21.5,2],[-17,18],
    [[-16,-2,7.8,5.3,33.6],[18,-2,7.2,5.3,33.3]],['#325475','#dbcfc0'],
    ['onmilwaukee.com/articles/milwaukeemile'],
    'Cuerpo elevado unos 8 m sobre la última fila. El barrido SEWRPC muestra dos salientes posteriores de más de 33 m.');
  gallery([58],'nashville','Nashville · Tower Suites',
    [185.1,-215.9,10.5,69.4,30.5,46],[27.2,4],[-28.8,0,28.8],
    [[0,-10,28.4,9.5,53.9],[-.9,8.1,48.6,13.4,50.7]],['#405571','#dfded3'],
    ['www.nashvillesuperspeedway.com/documents/nss-facility-map.pdf'],
    'Torre alta en H3. Dos cuerpos escalonados, posterior y frontal, identificados en el retorno de Tennessee. Las alas de la grada quedan libres.');
  gallery([85,149],'pocono','Pocono · Grandstand suites',
    [-373.4,976.8,292.3,172,13.9,22.1],[16.9,1],[-48,67],
    [[-78,.7,14.4,10.6,28.2],[-57,1.8,24.5,10,24.6],[70,1.6,19.5,8.9,24.2]],['#384a58','#ece8df'],
    ['www.poconoraceway.com/ticket/nascar-tickets/','www.poconoraceway.com/simplified-grandstand-seating-layout-announced/'],
    'Franja asimétrica de palcos del lado de la curva 3. La ortofoto sitúa el extremo alto junto a la línea de salida. Los retornos aislados de 35 m se interpretan como mástiles.');
  gallery([89],'talladega','Talladega · Control Tower',
    [-92,210.5,328.4,62.9,16.2,39.4],[29.5,2],[-22,19],
    [[-3,-.6,14.3,7.5,40.5]],['#344d5c','#d0d5d5'],
    ['www.talladegasuperspeedway.com/facility-rentals/'],
    'Bloque más alto en un extremo de la tribuna frontal. Se ha medido el volumen completo separado de las alturas de las gradas contiguas.');
  gallery([97,150],'michigan','Michigan · Frontstretch tower',
    [-322.8,-148.4,13.3,67.7,13,36.8],[17.7,4],[-23,-4,23],[],['#29435a','#dad9cd'],
    ['www.legislature.mi.gov/documents/2009-2010/billanalysis/Senate/htm/2009-SFA-6235-A.htm'],
    'Alzado principal según el frente de retorno continuo de 2010. Volumen técnico trasero y desembarco central de 40 m medidos aparte.');
  gallery([104],'kansas','Kansas · Central suite level',
    [-302.3,-106,16.7,46.7,15.6,37.4],[23.6,3],[-17,15],[],['#263f4c','#d0d0c8'],
    ['kansasspeedwaytraining.com/wp-content/uploads/2025/04/2025-KSC-EVENT-STAFF-HANDBOOK.pdf#page=6'],
    'Tramo central de 37 m de altura, diferenciado de los palcos laterales más bajos y de las cajas traseras de ascensor.');
  gallery([114],'fontana','Auto Club · Frontstretch suites',
    [-63,329.9,270.4,294,19.3,36.46],[21.3,3],[-124,-7,119],
    [[-124,0,14.7,10.3,39.1],[-8,-5,21.7,10.3,41.1],[119,.24,17.4,9.8,39]],['#334b5c','#dedfd5'],
    ['lus.sbcounty.gov/wp-content/uploads/sites/48/Valley/AutoClubSpeedway/Appendices-A-H.pdf#page=4',
     'www.nascar.com/wp-content/uploads/sites/7/2022/02/15/Auto-Club-Speedway.pdf'],
    'Configuración del óvalo largo antes de la demolición. Tres núcleos sobresalientes en el vuelo de 2018. La unión con la tribuna suaviza la diferencia de ancho en los extremos.');
  gallery([115],'kentucky','Kentucky · Central race tower',
    [-265.8,-375,39.3,41.5,13.6,33],[22.3,2],[-14,12],
    [[1.8,2.1,29,8.5,37.87]],['#3b5f75','#e5e2d9'],
    ['www.kentuckyspeedway.com/documents/season-seating-chart.pdf','www.kentuckyspeedway.com/media/facts/'],
    'La cabina frontal supera en unos cinco metros la cubierta posterior. Los dos niveles inferiores y los voladizos son estimados.');
  gallery([120],'phoenix','Phoenix · Grandstand tower',
    [-316.9,-38.3,24.9,50.9,17.2,37.1],[17.8,4],[-19.6],[],['#354750','#d9c8b3'],
    ['www.phoenixraceway.com/maps/','cronkitenews.azpbs.org/2018/05/30/ism-raceway-demolition/'],
    'Geometría posterior a la demolición de la torre de 2018. Se reconstruye el tramo alto de 51 m de frente registrado en 2020.');
  gallery([125],'atlanta','Atlanta · Main grandstand suites',
    [114.7,-315.55,109.4,254,15.8,31.14],[21.68,2],[-120.2,-60.1,0,60.1,120.2],
    [[-42,4,110.2,6.1,33.4]],['#344f5c','#d8d2bf'],
    [atl,'www.echoparkspeedway.com/documents/2024seatingdiagramnascar.pdf'],
    'Tramo recto sobre la tribuna principal. El barrido registra cinco núcleos a intervalos de unos 60 m, con coronaciones alternas de 36 y 33 m.');
  gallery([127],'vegas','Las Vegas · Main grandstand suites',
    [-172.5,-396.5,50,97.8,9.2,20.18],[15.4,1],[-37,-12,13,38],
    [[-41,.4,14.5,6.6,24.3],[41,.4,14.5,6.6,24.3]],['#315565','#d8ddd8'],
    ['www.lvms.com/documents/lvms-speedway-seating-chart.pdf','www.lvms.com/documents/premium-comparison-chart.pdf'],
    'Frente de palcos central junto al área de control. Se excluye la zona de retornos altos en la curva 1 ocupada por asientos y accesos.');
  gallery([128],'martinsville','Martinsville · Frontstretch suites',
    [-176.5,-41.3,22.4,85.7,17.6,34.9],[21,3],[7.3],
    [[-3.1,3.8,69.8,9.1,38.5]],['#314e62','#e6e3d8'],
    ['www.martinsvillespeedway.com/maps/'],
    'Cuerpo superior acristalado hacia la línea de meta. Se interpreta el núcleo de acceso trasero de unos 41 m y la cabina frontal de 38 m.');
  gallery([129],'loudon','New Hampshire · Speedway suites',
    [-123.5,-112,19.1,133.6,17.8,28.24],[18.6,2],[-51.7,.1,49.5],
    [[-.3,.2,16.1,15.1,31.8]],['#40566b','#e2e1d8'],
    ['www.nhms.com/documents/track-pass-access-map.pdf'],
    'El vuelo de 2019 registra un descenso lateral hacia los extremos y una coronación central. Cajas posteriores y retranqueos aproximados.');
  gallery([131],'chicagoland','Chicagoland · Suite tower',
    [-283.4,222,322.1,94,23.2,47.4],[26,5],[-40,17.2,38],
    [[0,2.4,45.2,17.4,51.25]],['#304d61','#d8d8d4'],
    ['www.chicagolandspeedway.com/track-history/'],
    'Torre equivalente a 15 plantas según el circuito. Alturas de cubierta y remate central contrastadas con los retornos de Will County.');
  gallery([133],'homestead','Homestead · Tower Building',
    [-144.5,-262,63,124.9,20.1,31.46],[21.4,2],[-54,0,54],
    [[.3,0,22.7,17.4,35.6],[.6,4.7,19.1,8.5,39.7]],['#346073','#e4dfca'],
    [mia],'Tribunas de prensa y retransmisión escalonadas respecto al nivel de palcos. Torre central de 40 m y núcleos de escaleras traseros medidos en los datos de NOAA.');
  gallery([133],'champions','Homestead · Champions Club Tower',
    [-524.8,6.8,24,97.3,28.2,38.26],[23.6,3],[-30.4,8.1,39.2],
    [[-11.4,-5.7,18.3,12.4,40.1]],['#3b6070','#e6ddc8'],
    [mia],'Torre junto a la primera curva. El área VIP tiene dieciséis palcos según el circuito. El volumen se escalona por la curvatura de la tribuna.');
  for(const id of [121,61]){
    const older=id===61?' Modelo para 2009 a partir del edificio permanente de 1997 y un vuelo posterior.':'';
    mark(id,'residence','Lone Star Tower',[421.6,547.4],233.1,138.8,35,48.5,
      ['facade','recesses','balconies','equipment','windowPitch'],[laser(121),naip,ref(fw+'#page=4'),ref(tex+'#page=13'),
       ref('www.skyrises.com/uploads/texas-motor-speedway-skyrise.39.jpg')],
      'Diez plantas en la curva 2, cuatro de oficinas y seis residenciales. Núcleo de 54 m de altura y cubierta azul en dos alas orientadas a la pista.'+older,
      {design:'loneStar',levels:10,officeLevels:4});
    mark(id,'club','The Speedway Club',[82.6,557.2],307.9,81.8,45.2,47.5,
      ['facade','terrace','windowPitch','roofDetails'],[laser(121),naip,ref(tex+'#page=9'),ref(fw),
       ref('a.espncdn.com/combiner/i?img=%2Fphoto%2F2018%2F0406%2Fr352566_1296x729_16-9.jpg')],
      'Edificio de nueve plantas sobre la curva 1, con terraza intermedia y dos plantas acristaladas altas. El vuelo de 2018 muestra un frente de planta escalonada y una cubierta posterior ancha.'+older,
      {design:'speedwayClub',levels:9,aboveStand:true,baseM:20.9});
  }
  mark(121,'screen','Big Hoss TV',[569.9,173.3],15.9,69.3,7.7,46.8,
    ['panelAspect','baseM','truss','ledArtwork'],[laser(121),naip,ref(hoss),ref(tex+'#page=8')],
    'Pantalla de la contrarrecta. Pórtico medido en 2018. Área activa actual de 8 236 800 píxeles a 16 mm. Se supone matriz de 4160 × 1980. Inaugurada en 2014, se excluye de 2009.',
    {baseM:14.12,panelM:[66.56,31.68],design:'bigHoss'});
  mark(125,'residence','Tara Place',[424.5,-105.2],140,128.4,26.2,44.5,
    ['facade','windowPitch','roofDetails','officeLevels'],[laser(125),naip,ref(atl),
     ref('d36xftgacqn2p.cloudfront.net/listingphotos86/10599686-1.jpg')],
    'Torre de nueve plantas de 1994, con oficinas, salón, palcos y 46 viviendas. Coronación en el eje y alas a ambos lados medidos en el vuelo de Georgia.',
    {design:'taraPlace',levels:9,officeLevels:4});
}
