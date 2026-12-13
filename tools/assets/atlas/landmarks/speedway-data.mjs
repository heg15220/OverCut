/** RF-3D-03 §7.2. Speedway towers and raised galleries from the height
 * rasters. The numbers and positions can be checked with scan.py.
 * Wings extending above the seating area use the aboveStand signal. */
export function speedwayData({mark,osm,ref,naip}) {
  const volusia=ref('usgs-lidar-public.s3.us-west-2.amazonaws.com/FL_Peninsular_Volusia_2018/ept.json');
  const rising=ref('www.daytonainternationalspeedway.com/daytona-rising/');
  const trilon=ref('www.daytonainternationalspeedway.com/2022/08/24/want-clear-colorful-informative-new-led-scoring-trilons-to-enhance-fan-experience-at-daytona-international-speedway-during-this-weekends-coke-zero-sugar-400-wawa-250/');
  const signage=ref('speedwaydigest.com/index.php/news/speedway-news/27300-daytona-international-speedway-begins-installation-of-new-larger-video-display-boards/');
  for (const id of [69,147]) {
    const rally=id===147;
    mark(id,'pressbox','Daytona Rising · Frontstretch suites',[-371.87,-267.56],35.9,165.4,22.64,45.6,
      ['depthM','baseM','cladding','floors'],
      [osm(350943720),volusia,naip,rising],
      'Torre de prensa y palcos acristalados de la tribuna central. Contorno superior y equipos de cubierta de 3DEP 2018. Se reserva la zona de apoyo al generar filas y público.',
      {design:'daytonaPress',baseM:30.3,aboveStand:true,levels:3});
    mark(id,'flagbox','Start and finish flagstand',[-329.72,-238.25],114.64,4.2,2.23,11.8,
      ['baseM','ladder','roof','postSetback'],
      [osm(1448349081),volusia,naip],
      'Cabina en la planta cartografiada con altura máxima tomada de los retornos de 2018. La columna se repliega hacia la grada dejando el asfalto despejado.',
      {baseM:7.7,postSetback:4.7});
    mark(id,'victory','Victory Lane',[-246.21,-160.46],36.34,44.72,17.72,3.8,
      ['heightM','podium','entrance'],[osm(407709763),volusia,naip,
       ref('www.daytonainternationalspeedway.com/Host-Your-Event/')],
      'Recinto frente al 500 Club. Se respeta el acceso de vehículos por el lado sur. Se ha interpretado el diseño de las gradas y el friso ajedrezado.');
    for(const [name,x,z,bearing,h] of [['UNOH FanZone',-3,-353,56,34.4],['Pit road exit',-378,81,15.2,33.4]]){
      mark(id,'trilon','Daytona · '+name,[x,z],bearing,3.048,2.64,h,
        ['headingDeg','supports','ledArtwork'],[volusia,naip,trilon],
        'Origen en el grupo de retornos de 32–35 m de 3DEP 2018. El circuito publica una cara útil de 77 × 10 pies para cada uno de los dos marcadores triangulares.'+
        (rally?' Se representa un marcador segmentado de la época de la prueba de RX, anterior a las pantallas de 2022.':''),
        {panelM:23.4696,era:rally?2016:2022});
    }
    for (const [name,x,z,bearing] of [['Norte',-161.1,-252.8,35.5],['Sur',-299.9,-59.7,37.6]]){
      mark(id,'screen','Daytona · Vision '+name,[x,z],bearing,25.74,5.72,24.384,
        ['depthM','truss','ledArtwork'],[volusia,naip,signage],
        'Pantalla de 80 × 40 pies en estructura de 80 pies. Ajustada a la franja de retornos de unos 26 × 6 m situada detrás de boxes.',
        {baseM:11.86,panelM:[24.384,12.192]});
    }
  }
}
