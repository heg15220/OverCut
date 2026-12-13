# Hitos de los circuitos del Atlas

SRS §7.2, RF-3D-02/03/04 y RNF-02/03/05/07/08/09. Esta carpeta contiene **98 registros de estructuras en 46 entradas del catálogo**, incluidas variantes históricas de un mismo recinto. Es una capa adicional a la topografía, el trazado, las gradas, los edificios generales y la vegetación del [Atlas](../README.md). Las restantes sedes siguen usando las capas generales y, cuando corresponda, sus reconstrucciones históricas específicas.

## Qué se ha reconstruido

| Entradas | Elementos específicos |
| --- | --- |
| 1, 24, 28, 38, 48, 52, 53, 66, 75, 87, 93, 94, 105, 107 | Edificios de boxes, torres de control, zonas de prensa, podios y pasarelas según cada sede. Incluye la cubierta del Silverstone Wing, el frente de Monza, la torre de Phillip Island y las reformas de Barcelona y Hungría. |
| 3, 13, 31, 71, 81, 83, 106 | Noria, arco y control de Le Mans, pasarela y torre de Laguna Seca, OVNI de Jerez, pagoda y marcador de Indianápolis, torre y escenario de Austin, videomarcador suspendido de Bristol y noria y marcador de Suzuka. |
| 7, 60, 98, 151 | Estadio de Miami, escultura y arco de Spielberg, Biosphère y edificio de boxes de Montreal, noria, faro, fuente, arena y estructura de la montaña rusa de Long Beach. |
| 69, 147 | Dos configuraciones de Daytona. Se han situado los palcos, la cabina de salida, Victory Lane, el club, dos marcadores triangulares y dos pantallas. |
| 11, 58, 61, 85, 89, 97, 104, 114, 115, 120, 121, 125, 127, 128, 129, 131, 133, 149, 150 | Torres, palcos y edificios de las curvas medidos individualmente. Incluyen Lone Star Tower, The Speedway Club, Big Hoss TV, Tara Place y el Champions Club. La pantalla de Texas es posterior a 2009 y se omite de la edición 61. |

## Coordenadas, fuentes y límites

`catalog.json` es la entrada de Blender. Cada registro conserva los enlaces de evidencia en `sources`, las propiedades interpretadas en `estimated` y las decisiones de reconstrucción en `note`. `measure.mjs` convierte las estaciones métricas propias de cada sede a longitud y latitud WGS84. El eje del ancho sigue el rumbo `headingDeg` medido en grados en sentido horario desde el norte. El eje del fondo gira otros 90°. El eje positivo del fondo de los palcos apunta a la pista. Los campos con sufijo M se expresan en metros. Las alturas se miden desde el terreno bajo los apoyos, o desde la calzada para los pasos elevados. Al preparar cada malla se registran también la cota elegida y el desplazamiento del apoyo, si existe.

* Para las plantas derivadas de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) se aplica [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). La base geográfica derivada se entrega en formato legible en este repositorio. Los identificadores de los elementos están en los enlaces de cada registro.
* Los datos de [Overture Buildings](https://docs.overturemaps.org/guides/buildings/) y las fuentes topográficas regionales se usan junto con las atribuciones del Atlas. Las referencias enlazadas de cada elemento incluyen los productos consultados en Estados Unidos, Canadá y Europa. Para los óvalos se cruzaron las [nubes de puntos USGS 3DEP](https://www.usgs.gov/3d-elevation-program), productos de [NOAA Digital Coast](https://coast.noaa.gov/digitalcoast/) y ortofotografías de [USDA NAIP](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip). Los enlaces EPT o al índice del vuelo permiten identificar la campaña concreta.
* Las fichas y fotografías de circuitos, publicaciones municipales, promotores, arquitectos y prensa permiten contrastar medidas, fechas, función, colores o aspecto. Los modelos y rótulos se construyen geométricamente. Las fotografías de referencia, los mapas de espectadores y los diseños publicitarios de terceros no se incluyen como texturas de esta capa.
* Se distinguen las dimensiones de una cubierta de los remates y mástiles. Los perfiles de retorno sirven para situar volúmenes y comprobar su altura. Las fachadas, subdivisiones, ventanas, apoyos y acabados contienen interpretaciones. La resolución efectiva depende de cada fuente, de su fecha y del registro entre tomas. Las coordenadas con siete decimales evitan errores acumulados al reproyectar. La precisión física puede ser de varios metros.
* La noria itinerante de Le Mans tiene una ubicación aproximada. Los edificios históricos de 61, 149 y 150 se aproximan con vuelos posteriores al año de la carrera. Los gráficos de pantalla son composiciones estáticas con la silueta del propio circuito. El aforo de las gradas es una estimación geométrica, sin validez oficial.

## Integración y comprobación

`footprints(site)` suministra las plantas que sustituyen edificios genéricos. `crossings(site)` reserva los tramos cubiertos. `seating` cruza los rayos desde cada grada con la fachada de su palco y usa la cota de su balcón para limitar la subida de las filas. Así el modelo de asientos y el público utilizan el mismo recorte. `seat_tint` aproxima patrones observados en las gradas. `covered` queda preparado para sustituir cubiertas planas al incorporar futuras cerchas medidas. `build(site, layer, stats)` agrupa mallas por material y devuelve la procedencia en `landmarkSources`.

Desde la raíz, con las dependencias de `tools/assets` y las entradas de staging del Atlas disponibles, se puede comprobar la regeneración sin modificar los datos publicados.

```powershell
node tools/assets/atlas/landmarks/measure.mjs --preview
(Get-FileHash tools/assets/atlas/landmarks/catalog.json).Hash -eq (Get-FileHash tools/assets/.cache/atlas-landmarks/catalog.json).Hash
node tools/assets/atlas/landmarks/survey.mjs --preview 69 121
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$atlasPython = 'C:\Program Files\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe'
& $atlasPython tools/assets/atlas/landmarks/scan.py --track --limit=6 69:40:8:3 121:32:20:1
& $atlasPython tools/assets/atlas/landmarks/roof_profile.py 69 121
& $blender -b -t 3 --factory-startup --python-exit-code 1 --python tools/assets/atlas/landmarks/test_landmarks.py -- --preview
& $blender -b -t 3 --factory-startup --python-exit-code 1 --python tools/assets/atlas/landmarks/test_landmarks.py -- --preview --stands --strict --render 69 121 125 147
```

* `scan.py` acepta `id:alturaM:celdasMínimas:cierre`. Detecta parches conectados a partir de alturas sobre el suelo. Se obtiene la caja orientada mínima y los percentiles de retorno. El cierre usa anclas complementarias para evitar desplazamientos de un píxel. Un componente puede ser una copa de árbol o varios edificios unidos. Se exige revisar el recorte antes de interpretarlo.
* `survey.mjs` acepta un ID de catálogo o `id,este,sur,rumbo,ancho,fondo`. Reproyecta el recorte EPSG:3857 en el marco del edificio y superpone el contorno rojo, las gradas verdes y el eje de pista naranja. `map.mjs 13 71 106` permite renovar ventanas pequeñas desde la API pública de OSM. También acepta `id,este,sur,semiancho` en metros. Las consultas y las vistas de revisión quedan en `tools/assets/.cache/atlas-landmarks`.
* La prueba nativa de Blender comprueba plantas, índices, valores finitos, UV de paneles, caras degeneradas y muestras de vértices, aristas y centros de triángulos próximas a la calzada. `--ground` usa el terreno reconstruido. `--stands` incorpora también las gradas y valida los perfiles del público. `--strict` rechaza solapes de las últimas filas revisadas. `--render` guarda una vista de Cycles centrada en el primer registro de la sede. `--kind=wheel` permite limitarla por tipo. Son pruebas geométricas de muestreo y requieren revisión visual para detectar errores de silueta, acabados o antigüedad.
* Para publicar los cambios de medición ya revisados se ejecuta `node tools/assets/atlas/landmarks/measure.mjs` y se reconstruyen los GLB afectados mediante el proceso principal. La ejecución del juego utiliza los modelos resultantes. No necesita acceso a las fuentes de medición.

## Punto de reanudación

El corte de 98 estructuras coincide con la salida de `measure.mjs`. Quedan pendientes las cubiertas y torres específicas de más óvalos y dos pasos sobre Dover. Estas mediciones preliminares permiten retomar el estudio sin confundirlas con objetos ya incorporados.

```powershell
node tools/assets/atlas/landmarks/survey.mjs 19,199.9,-101.9,107.5,250.1,19.3 50,-8.1,-80.9,88.5,72.2,16.7 57,-128.4,-33.4,9.1,128.2,40 79,-116.7,-9,6.6,112,26.8 90,-75,14.4,350.3,112,21
node tools/assets/atlas/landmarks/survey.mjs 108,-147.78,226.74,80.5,50,6 108,-216.72,-112.53,80.5,35,3
& $atlasPython tools/assets/atlas/landmarks/scan.py --start=135 --limit=3 15:9:15:1 27:15:28:1 59:10:48:1 80:13:52:1 102:10:48:1 108:23:100:1 111:15:28:1 112:23:100:1 113:15:28:1 117:9:14:1 119:9:14:1 123:15:28:1 126:15:28:1 132:9:14:1 134:9:14:1 137:15:28:1 142:9:14:1
```

Conviene revisar los anclajes según el [informe de Nashville](https://www.nashville.gov/sites/default/files/2023-03/Driven-International-Fairgrounds-Speedway-Full-Report.pdf?ct=1677697302#page=32) y el [plano de Eldora](https://www.eldoraspeedway.com/wp-content/uploads/2024/03/SEATING_WEB-CMYK.pdf#page=1). En Dover se distinguen el [palco de la entrada de la curva 3](https://www.dovermotorspeedway.com/business/venue-rentals/) y la [pasarela de la curva 2](https://www.dovermotorspeedway.com/documents/new2026-garage-pit-pass-final.pdf#page=1). Dentro de una misma ejecución, los recortes de un mismo ID llevan índices consecutivos.
