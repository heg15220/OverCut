# Pasarelas de carrera y gradas de St. Petersburg

SRS §7.2, RF-3D-02/03/04, RNF-02/03/05/07.

El generador `venues/urban.py` se ejecuta después de las gradas y antes del
recuento de espectadores. Añade geometría editable a la colección 28 y emplea
las cotas locales de la calzada y del terreno para el tablero, las escaleras
y los apoyos. Conserva los viales, los muros y el arbolado existentes.

Las coordenadas se expresan en metros al este y al sur del origen de la
sede. Los extremos de cada tablero, su anchura y el desarrollo de ambos
accesos están en `SPANS`. Los vanos se han registrado individualmente. La
altura libre, los perfiles metálicos, el reparto de peldaños, el acabado
y la luz entre montantes son estimaciones visuales. Los paneles muestran
la ciudad o el circuito y tienen grafismo propio. Las fuentes y las
limitaciones se conservan también en `construction.eventBridges` del GLB.

## 5 · St. Petersburg

Los planos del promotor de [2026](https://gpstpete.com/media/attachments/2026/02/09/gpspmap2026-2.pdf) y
[2025](https://www.gpstpete.com/media/attachments/2025/02/18/gpspmap2025_v6.pdf) muestran cuatro pasarelas. Se han situado
en los cruces de las curvas 2 y 3, el acceso a Pioneer Park y la conexión
del Yacht Club con el paseo junto al agua. Las escaleras usan las aceras
y explanadas disponibles entre el aeropuerto Albert Whitted, el frente
marítimo y las calles de la ciudad.

La [guía de asientos oficial](https://gpstpete.com/seating-guide)
identifica los cinco sectores PL3 a PL7, el PL4 frente a meta, las gradas
de las curvas 1 y 10 y sus vistas. En el modelo se conserva el graderío
del estadio Al Lang y se crean otros siete sectores de evento con
peldaños, bastidores y barandillas. La primera fila de la recta está a
49 m a la derecha del eje de meta y al otro lado de boxes. El PL4 abarca
la estación cero. Las longitudes y el número de filas se han ajustado al
espacio disponible al comparar el plano, la vía de servicio del aeropuerto
y las posiciones de los árboles. Las 11 028 posiciones brutas preceden al
descuento de pasillos y al porcentaje de ocupación del juego. La cifra
no representa el aforo certificado de la prueba.

El control horizontal procede de [USDA NAIP, 19 de octubre de 2025](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/fl_m_2708212_sw_17_030_20251019).
El vuelo es posterior al montaje. Las posiciones y proporciones del material
desmontable son aproximadas.

## 47 · Chicago

El [plano del evento de 2025](https://www.nascarchicago.com/wp-content/uploads/sites/1039/2025/06/05/CHI-25-1288109-2025-CSR-Course-Map-Clubs-1.pdf),
consultado en la [reproducción de FOX 32 Chicago](https://images.foxtv.com/static.fox32chicago.com/www.fox32chicago.com/content/uploads/2025/06/932/524/nascar-race-2025-map.jpg?tl=1&ve=1),
sitúa los cruces peatonales en la salida de la curva 12, sobre South
Columbus Drive, y entre las curvas 1 y 2, en Balbo Drive. La
[crónica local del primer año](https://chicago.suntimes.com/live/chicago-nascar-street-race-2023-live-updates-news)
documenta la conexión de Balbo entre los espacios de aficionados. El
registro usa los dos vértices de la recta y las alineaciones del
[vuelo de USDA NAIP del 3 de agosto de 2025](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/il_m_4108712_nw_16_060_20250803).
Las carpas que se ven en el vuelo corresponden a otra fecha. La longitud
de los vanos de Columbus y Balbo es de 38 y 44 m respectivamente, elegida
para apoyar las escaleras más allá de las barreras.

### Controles de boxes

En la recta, `u` crece en el sentido de carrera, de Jackson a Balbo. La
coordenada `v` positiva apunta a la derecha del piloto, al oeste. La meta
es el origen. Los vértices de referencia están cerca de −279 m (T12)
y +289 m (T1). El plano del promotor sitúa la calle de boxes en el lado
**derecho** de South Columbus Drive. La disposición longitudinal se
contrastó con las asignaciones de [NASCAR 2025](https://www.nascar.com/news-media/2025/07/05/2025-chicago-street-race-pit-stall-assignments/)
y [NASCAR 2024](https://www.nascar.com/news-media/2024/07/06/2024-chicago-street-race-pit-stall-assignments/).
[AutoWeek](https://www.autoweek.com/racing/nascar/a44345750/latest-nascar-chicago-course-map-what-fans-need-to-know-about-grant-park-220-weekend/)
documenta puestos de 28 pies (8,53 m) en South Columbus Drive.

| Control | Estaciones aproximadas en el sistema de meta, en metros |
| --- | --- |
| Eje de pista existente | (−265, 3.96), (−210, 2.97), (−105, 1.52), (0, 0), (160, 0.15), (234, 1.16) |
| Eje propuesto para la calle rápida | (−259, 10.80), (−231, 11.95), (−202, 11.75), (−110, 10.40), (−43, 9.48), (0, 8.95), (93, 8.95), (145, 9.03), (187, 9.48), (212, 9.74), (238, 8.15) |
| Línea de intervención | Entre 3 y 3,5 m hacia la derecha del eje rápido |
| Frente de trabajo | De −205 a +165 m, incertidumbre aproximada de 15 m en cada extremo |

Estas medidas son referencias para ajustar la calle de boxes. El plano
es esquemático y no proporciona replanteo topográfico. El trazado usado
por el juego se genera en `pit/`. Los controles anteriores no crean una
segunda vía ni se utilizan para dibujar el tablero.

## 75 · Mount Panorama

Se contrastaron los pasos del [plano oficial de Supercars de 2025, página 2](https://assets.ctfassets.net/xd502h20t7lh/62A06gV7jESMipgNMAsyXO/b23940c1ab2bed7266c7b5fa566b2634/SC25-BATH-Track_Map-V3_compressed.pdf#page=2)
con las líneas peatonales de OpenStreetMap y cuatro recortes del servicio
público NSW Imagery. Los recortes cubren aproximadamente 104 m en 1024
píxeles. La [cobertura de imagen](https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery_Dates/MapServer/0)
identifica el vuelo ADS Towns de Bathurst del 12 de febrero de 2022,
con resolución de origen de 10 cm. El servicio dinámico puede cambiar
de vuelo en el futuro.

| Paso y recorte NSW | Intervención |
| --- | --- |
| [Conrod Straight, frente a Rydges](https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export?bbox=16648955.43140%2C-3954218.75788%2C16649079.94636%2C-3954093.66622&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image) | Tablero de 34,28 × 2,63 m sobre el circuito, celosía de canto variable, pretil, dos accesos. |
| [Hinton Road](https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export?bbox=16648347.22367%2C-3953765.30704%2C16648471.73864%2C-3953640.22027&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image) | Conexión junto a Hell Corner de 29,32 × 2,85 m sobre el vial de acceso, celosía abierta. |
| [National Motor Racing Museum](https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export?bbox=16649075.15733%2C-3953820.63430%2C16649199.67229%2C-3953695.54694&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image) | Doble tramo en paralelo de 35,22 × 6,34 m sobre el acceso a Harris Park, cuatro escaleras y apoyos retranqueados respecto al muro y a la cerca. |
| [Pit Straight](https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/export?bbox=16648853.66436%2C-3953863.93409%2C16648978.17932%2C-3953738.84626&bboxSR=3857&imageSR=3857&size=1024,1024&format=jpg&f=image) | Se conserva el hito del catálogo. Se enlaza su descanso sur con el camino del paddock por una escalera de 10,64 m, según el [paso cartografiado](https://www.openstreetmap.org/way/791554959). |

En Bathurst hay cuatro conexiones modeladas en conjunto. Dos atraviesan la
pista y dos salvan otras vías. Las posiciones en planta siguen el vuelo y
la cartografía. La altura del intradós y las secciones de la estructura se
han estimado para el modelo.

## Créditos y comprobación

- USDA National Agriculture Imagery Program, dominio público de EE. UU.
- © State of New South Wales (Department of Customer Service, Spatial
  Services), Bathurst ADS Towns, 12 February 2022. Adapted from NSW
  Imagery. Extracted 13 December 2026. Creative Commons Attribution.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
  vía [OpenMapTiles](https://openmaptiles.org/) y [OpenFreeMap](https://openfreemap.org/).
  Datos geográficos derivados bajo ODbL 1.0.
  [Créditos generales del Atlas](../../../../overcut/frontend/public/atlas-credits.txt).
- Los planos de los organizadores se consultaron como referencia visual.
  El GLB no incorpora sus imágenes, logotipos o anuncios.

Tras compilar las tres sedes, ejecutar
`node --test tools/assets/atlas/venues/urban.integration.mjs`.
La prueba lee las mallas del GLB, comprueba los paneles desde ambos
sentidos, los apoyos frente al trazado y boxes, la continuidad de cada
paso y de sus escaleras, la conexión sur de Pit Straight y el apoyo
de los espectadores sobre los siete sectores desmontables.
