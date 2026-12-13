# Atlas · README de las gradas levantadas por fotointerpretación

SRS §7.2, RF-3D-02/03/04 y RNF-02/03/05/07. El módulo
`venues/spectator_sites.py` cubre tres recintos que carecían de gradas
utilizables en los datos vectoriales de Atlas. Cada intervención exige
concordancia entre la imagen, el relieve y una referencia que identifique
el uso de la zona. La textura del terreno, el trazado, las cotas de pista
y las fuentes descargadas se conservan.

## Coordenadas, precisión y lectura

Las esquinas y los perímetros en `BLEACHERS` y `BANKS` se expresan en metros
hacia el este y el sur del origen WGS84 de cada sede. La tabla permite
localizarlos. Los decimales de los centroides sirven para registrar capas.
La incertidumbre de las huellas interpretadas es del orden de uno a dos
metros, sin una certificación topográfica. Las alturas relativas usan el
mismo cero que el terreno de cada GLB.

| ID y zona | Longitud, latitud del centro | Medición en planta | Interpretación del modelo |
| --- | --- | --- | --- |
| 26 · Triple Gauche | 4.503347, 43.921604 | 19,3 m de frente y unos 6,8 m de fondo | 9 filas, dos pasillos |
| 139 · T10 norte | −83.818732, 34.149477 | 4.461 m² y unos 131 m de borde delantero | bancales con saltos de 0,58 m |
| 139 · T10 sur | −83.819206, 34.148474 | 3.319 m² y unos 161 m de borde delantero | bancales con saltos de 0,44 m |
| 140 · F | −77.974063, 39.240965 | 20,8 × 14,5 m | 18 filas frente a T9 |
| 140 · G | −77.975861, 39.240108 | 17,4 × 7,9 m | 10 filas frente a T5 |
| 140 · I norte | −77.973473, 39.239825 | 15,7 × 6,5 m | 8 filas |
| 140 · I sur | −77.973662, 39.238770 | 14,2 × 6,2 m | 8 filas |

El fondo construido se ajusta al múltiplo más cercano del paso de fila del
juego, actualmente 0,80 m. El paso transversal de 0,50 m, la densidad de
público y las plazas disponibles para la simulación proceden de
`data/balance/crowd.json`. Las cifras de plazas son estimaciones visuales.
Para conocer el aforo permitido hay que consultar al organizador. Los
asientos, el color, la perfilería, las uniones, las escaleras, la posición
exacta de los pasillos y las alturas intermedias se han reconstruido por
aproximación.

## 26 · Circuit de Lédenon

Se utilizó una [ventana WMS de BD ORTHO](https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG%3A3857&BBOX=501214.7610759233%2C5453159.002478973%2C501480.83482175996%2C5453426.006266403&WIDTH=2048&HEIGHT=2048&FORMAT=image%2Fjpeg)
de unos 192 m de lado solicitada a 2.048 píxeles. El paso de muestreo de
la petición, unos 9,4 cm, puede ser más fino que el del vuelo. El mosaico
base de Atlas tiene 0,82 m por píxel. El servicio WMS es dinámico y no
certifica una fecha concreta para la imagen servida.

El [MNH de LiDAR HD](https://cartes.gouv.fr/telechargement/IGNF_MNH-LIDAR-HD)
y el [MNT de LiDAR HD](https://cartes.gouv.fr/telechargement/IGNF_MNT-LIDAR-HD)
de IGN, vuelo 21LHD7NP del 26 de mayo de 2021, se publican a 0,50 m.
Atlas los compara en una malla de 1 m. La pendiente del perfil, las
líneas de bancos y dos interrupciones transversales permiten separar la
grada del aparcamiento. Un único polígono de edificio de Overture englobaba
ambos. Se reclasifica en memoria únicamente si procede de Overture, cubre
más del 75 % de la huella registrada y mide menos de 340 m². Los cruces
con otras construcciones de más de 1 m² requieren nueva inspección.

[Visitantes del circuito](https://www.petitfute.com/v18863-ledenon-30210/c1171-sports-loisirs/c1251-loisirs-et-sports-mecaniques/512066-circuit-de-ledenon/tous-les-avis.html)
y [testimonios sobre Triple Gauche](https://www.motopiste.net/t32283-ledenon-visibilite-du-public-sur-la-piste)
corroboran el uso. Son referencias secundarias. Las dimensiones proceden
de la ortofoto y de las alturas. Se mantiene la ladera sin graderío del
interior de la pista.

© IGN, BD ORTHO y LiDAR HD (MNH/MNT), datos adaptados bajo
[Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/).
Las máscaras y el contexto vectorial de Atlas mantienen los créditos de
[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
y [Overture Maps Foundation y colaboradores](https://docs.overturemaps.org/attribution/)
bajo ODbL 1.0, según el origen de cada elemento.

## 139 · Michelin Raceway Road Atlanta

El [plano del circuito, pág. 11](https://www.roadatlanta.com/images/2022/MRRA-RV-Camper-Info-Non-Reserved.pdf#page=11)
y la [crónica de la obra de 2001](https://www.roadracingworld.com/news/road-atlanta-adds-spectator-seating-in-chicane-pours-concrete-in-turn-seven/)
documentan las terrazas de grava y hormigón en el exterior de la chicane.
La zona de T5 pertenece a otro tipo de ladera y queda fuera de esta intervención.

Se interpretaron los bordes de la [ortofoto NAIP de Georgia SO](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ga_m_3408350_sw_17_030_20251011)
del 11 de octubre de 2025, de 0,30 m por píxel, en un mosaico de 0,625 m
que también incluye la [tesela SE](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ga_m_3408350_se_17_030_20251011).
El vuelo coincide con [Petit Le Mans](https://www.imsa.com/wp-content/uploads/sites/32/2025/08/27/2025-IMSA-Provisional-Schedule-and-SR-MPLM-082725.pdf#page=1).
Los vehículos, carpas y ocupantes visibles en la imagen pueden ser temporales.
Los dos perímetros dejan libre el acceso intermedio y los viales exteriores.

La nube de [USGS 3DEP, GA_Statewide_B3_2018](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/GA_Statewide_B3_2018/ept.json)
aporta la pendiente. Los bordes de los bancales se calculan cortando cada
triángulo del terreno por curvas de nivel y recortándolo contra el perímetro
visible. Los saltos estimados se derivan de la separación entre franjas y la
pendiente local. Las 17 y 30 cotas resultantes son el conjunto de niveles
de cada polígono irregular. El número de niveles debajo de un espectador
varía a lo largo del frente.

La superficie granular, de textura procedural repetible de 2,7 m, lleva
un margen de 7,5 cm sobre la cota alta del intervalo. El muro desciende
11 cm bajo la cota baja. Cada tramo de público ocupa una sola línea en
el borde inferior de la terraza, con la explanada libre detrás. Los tramos
demasiado estrechos, combados o cortos para sostener un asiento quedan
vacíos. El modelo de público del juego aporta asientos y animación.

## 140 · Summit Point Motorsports Park

Las [páginas 9 y 10 de la guía de PCA Potomac](https://pcapotomac.org/images/2025-rock-the-summit-program.pdf#page=9)
localizan las zonas de observación de la pista principal y distinguen los
dos graderíos de I. La [imagen NAIP del 21 de junio de 2025](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/va_m_3907750_se_18_030_20250621)
tiene 0,30 m por píxel, con paso de 0,508 m en Atlas. La nube
[USGS 3DEP, VA-WV-MD_FEMA_Region3_UTM18_2012](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/VA-WV-MD_FEMA_Region3_UTM18_2012/ept.json)
es anterior a esa imagen. Sus perfiles sirven para confirmar el orden de
magnitud de las alturas. La diferencia de fechas impide acreditar que
todos los elementos de 2012 se mantengan idénticos.

Se descartaron la zona E junto a T10, sin una coincidencia segura de planta
y altura, y una posible cubierta contigua a G. La estructura de cada grada
usa largueros, diagonales, barandillas abiertas en los accesos y escalones
intermedios. El acceso frontal baja a la altura de la superficie efectiva
del terreno.

Los dos emplazamientos estadounidenses utilizan [USDA NAIP](https://planetarycomputer.microsoft.com/dataset/naip)
y [USGS 3DEP LiDAR Point Clouds](https://registry.opendata.aws/usgs-lidar/),
datos del Gobierno de EE. UU. de dominio público. El índice STAC de NAIP
y el registro de USGS identifican los ficheros de origen. Se conserva la
atribución a los organismos productores. Los planos, testimonios y
programas de eventos se consultaron como documentación contextual.
No se incluyen copias de sus imágenes en los modelos.

## Integración y verificación

1. `filter_trees(venue, trees)` se ejecuta tras detectar las copas. Dentro
   del perímetro se excluyen troncos. Para los candidatos de copa o grupo
   inferidos se considera además el radio de copa y 40 cm de tolerancia.
   Los árboles cartografiados fuera de las huellas se conservan.
2. `prepare(site)` comprueba el origen y la separación respecto a la pista
   antes de construir la arquitectura. Solo en Lédenon se corrige un
   edificio mal clasificado.
3. `build(site, layer, stats, stands)` se ejecuta tras las gradas generales.
   Devuelve dos mallas por sede. Las filas se serializan como sectores
   `atlas-ID-survey-N` con los pasillos ya separados, de modo que el juego
   evita aplicar de nuevo el patrón de escaleras de las tribunas genéricas.
   `construction.surveyedTerraces` registra fuentes, huellas, perfil y límites.

Desde la raíz, tras disponer de los insumos de Atlas y Blender configurado,
se pueden reproducir las tres sedes y comprobar sus GLB.

```powershell
node tools/assets/atlas/compile.mjs 26 139 140
node --test tools/assets/atlas/venues/spectator_sites.integration.mjs
```

La prueba lee las mallas comprimidas de staging, verifica los troncos, las
caras, la procedencia y la textura KTX2 del bancal. Proyecta todas las
posiciones del público sobre la superficie de asiento y el terreno decodificado.
Exige apoyo a menos de 3 mm del perfil serializado. Esa tolerancia mide la
coherencia de la geometría del juego, sin establecer precisión física en
el mundo real. El resultado actual incluye 288, 5.994 y 1.420 posiciones
de simulación, respectivamente.
