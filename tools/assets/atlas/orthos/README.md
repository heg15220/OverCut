# Atlas de OverCut · Fuentes de imagen y relieve

SRS §7.2, RF-3D-01/02/03 y RNF-02/03/04/05/07. El proceso de preparación se ejecuta en tools/assets y fuera del juego. Las mallas de Blender reciben recortes georreferenciados. No requieren acceso a las agencias desde el cliente.

## Punto de reanudación

El lote de diciembre de 2026 contiene 155 recortes y 39 nombres de fuente. Las 100 sedes estadounidenses mantienen sus imágenes de referencia. Se han sustituido 28 de las 35 coberturas internacionales originales que solo disponían de Sentinel-2, incluida la composición canadiense de montreal.py. Usan Sentinel-2 a 10 m las sedes 6, 8, 37, 40, 41, 54, 105, 154, 155, 156 y 157.

Las once sedes con Sentinel-2 incorporan además una capa independiente de copas de árboles. Se descartó la cobertura de 1945 de [OpenAerialMap](https://api.openaerialmap.org/meta/5afcd3382b6a08001185f0f8) para Sandown por ser anterior al trazado. El [servicio de ortofotos de Noruega](https://kartkatalog.geonorge.no/api/getdata/d6611216-1c4a-4fed-9953-cbdee8832ee0) tiene acceso restringido a Norge digitalt. El visor público permite consultar imágenes bajo [condiciones distintas](https://www.geonorge.no/nib).

La ampliación 153–157 emplea [Mapterhorn](https://mapterhorn.com/attribution/) para el relieve. Antes de generar los marcos locales se pueden preparar las teselas con `node atlas/elevation/fetch-webp.mjs --seed --fine 153 154 155 156 157`. El relieve exterior cubre 11 km de lado en una cuadrícula de 257 × 257 muestras, salvo Bakú con 11,2 km. Las elevaciones urbanas pueden incluir cubiertas y requieren revisar por separado la cota de la calzada.

| Sede | Lado del recorte local | Fuente y alcance |
| --- | --- | --- |
| 153 Madring | 2720 m, 4096 px | [IGN PNOA MA](https://pnoa.ign.es/web/portal/pnoa-imagen/visualizadores-y-servicios-web), CC BY 4.0 ign.es. La ortofoto es anterior a la construcción de la pista. |
| 154 Bakú | 2960 m, 370 px | [ESA WorldCover, Sentinel-2 2021](https://esa-worldcover.org/en/data-access). Mosaico de color a 10 m remuestreado para el entorno. |
| 155 Singapur | 2400 m, 300 px | Misma fuente de 2021, anterior al cambio de trazado de 2023. |
| 156 Buddh | 2560 m, 320 px | Misma fuente de 2021. La imagen permite identificar masas de vegetación y explanadas. |
| 157 Lusail | 2400 m, 300 px | Misma fuente de 2021. El modelo de copas estima vegetación de más de 3 m en menos del 0,02 % de la ventana. |

Para una próxima revisión de Adelaida, [South Australia publica capas derivadas de LiDAR y teledetección de 2022](https://data.sa.gov.au/data/dataset/metropolitan-adelaide-tree-canopy-green-spaces-and-built-environment-2022). El [índice de vegetación a 0,5 m](https://location.sa.gov.au/LMS/Reports/ReportMetadata.aspx?p_no=2737) podría delimitar mejor las zonas verdes. El servidor de los GeoTIFF interrumpió la transferencia y estas capas quedan fuera de esta edición.

Conservar en la caché local los siguientes productos, con su JSON del mismo lote. Las rutas parten de tools/assets/.cache.

- atlas-ortho/{id}.jpg y {id}.json contienen la imagen orientada al norte, la envolvente Web Mercator y el marco local.
- atlas-lidar/{id}.json, .f32 y .ground contienen las alturas y la procedencia. Conservar también .u8 cuando hasClasses sea verdadero, .fine cuando hasFine sea verdadero y .dsm cuando hasDSM sea verdadero.
- atlas-stage/data, atlas-stage/scene y atlas-context permiten contrastar las nubes con sus trazadas y máscaras. Las fichas y los rásteres tienen orígenes propios. No desplazar los recortes si se afina una curva.
- Las descargas de trabajo atlas-ortho-docs, atlas-ortho-surveys, atlas-ortho-elevation y atlas-ortho-draft no son necesarias para leer el resultado. Para rehacer la fusión de intensidad de Reino Unido se requieren las parejas originales {id}.previous.jpg y {id}.previous.json de atlas-ortho-draft o un recorte limpio de Sentinel-2 con la misma envolvente. No volver a procesar un producto fusionado como fuente óptica.

Las matrices binarias se leen por filas desde el noroeste y contienen n × n celdas. La columna avanza hacia el este y la fila hacia el sur. La primera muestra está en (x + 0,5 m, z + 0,5 m). La malla de salida de 1 m no certifica una precisión de 1 m. Las resoluciones originales figuran en las fichas y en sus teselas. En `atlas-lidar` las alturas se codifican como Float32 little-endian en metros con −9999 para una celda sin datos. .f32 mide altura sobre el suelo, .ground mide elevación de terreno relativa a heightBase, ajustada por verticalOffsetM. Las etiquetas .u8 de esta carpeta representan desconocido (0), suelo (1), vegetación (2) y edificio (3). Las máscaras se derivan de las mediciones y las huellas del atlas.

| Cobertura | Producto o limitación |
| --- | --- |
| 1, 3, 26, 33 | IGN France LiDAR HD, altura normalizada y terreno de 0,5 m |
| 20, 36, 52, 70, 94, 28, 60, 143 | Modelos regionales de superficie y terreno de Alemania, Países Bajos, Austria y Flandes |
| 16, 17, 66, 78, 99, 100, 118, 122, 45 | Nubes británicas y terreno. La apariencia combina intensidad LiDAR y color Sentinel-2. El trazado histórico 100 comparte el levantamiento moderno de 66 |
| 38 | Virtual Shizuoka 2019, 54 hojas por producto. LAS, terreno de 0,5 m y ortofoto de 0,2 m antes del remuestreo |
| 9 | Terreno y superficie de INEGI por fotogrametría de 2020 a 1,5 m. Contraste con LiDAR de 2011 a 5 m. La ortofoto no indica fecha y presenta una configuración histórica del autódromo. Las 23 teselas vacías se han cubierto con la misma capa del nivel inferior |
| 23, 72 | Terreno LiDAR de Emilia-Romaña de 0,5 m, sin mediciones de altura de objetos |
| 24 | El DSM de Toscana 2021 se conserva como .dsm. La capa de suelo solo incluye la superficie continua verificada junto a la pista |
| 73, 106, 110, 124 | Terreno GSI DEM1A y DEM5A. El byte .fine vale 1 únicamente en los píxeles de origen DEM1A. No estimar peralte desde DEM5A. Revisar desniveles abruptos de Suzuka y mantener cotas independientes en los pasos elevados |
| 53, 75, 93 | Ortofotos de Lechner 2025 a 2,5 m, Bathurst ADS Towns 2022 y AgEA 2024. Las licencias corresponden a estos productos concretos |
| 98, 116 | Montreal usa retornos RGB de CanElevation con inserto de Sentinel-2. Oran Park emplea Landsat 7 de diciembre de 2002, pancromático de 15 m y color de 30 m, anterior a la urbanización |
| 87 | Ortofoto SPW 2024 y terreno de Mapterhorn derivado del vuelo SPW 2021–2022. El MNS de 2013 quedó pendiente de extracción y verificación. No se incorporó al modelo |

## Cobertura arbórea

Las 23 sedes 6, 8, 21, 23, 29, 37, 40, 41, 53, 54, 72, 73, 75, 87, 93, 105, 106, 110, 124, 154, 155, 156 y 157 usan recortes de [High Resolution Canopy Height Maps de Meta y WRI](https://registry.opendata.aws/dataforgood-fb-forests/) publicados en 2024 bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El modelo estima la altura de la vegetación a partir de imágenes Maxar. Las observaciones en las huellas de esta selección corresponden a 2016–2020. Se conservan las fechas por tesela en `files[].dates`. La resolución óptica de las ortofotos permanece intacta.

Cada pareja `atlas-canopy/{id}.u8` y `atlas-canopy/{id}.json` contiene una cuadrícula local de paso 1 m y una ficha con el origen geográfico, las URL, los intervalos de bytes y las huellas SHA-256. Los valores son metros sobre el suelo. Cero representa ausencia de copa y 255 se reserva para huecos. El lector devuelve −9999 fuera del recorte. El origen es la esquina noroeste de la ventana local y la primera muestra está en el centro de la primera celda. La cuadrícula original mide 1,1943 m en proyección Web Mercator y su distancia real sobre el terreno varía con la latitud.

`survey.py` identifica zonas con copas de al menos 3 m, respeta la distancia a la pista, edificios y pavimento, y prioriza alturas de objetos disponibles en los modelos de superficie. Cuenta por separado las alturas estimadas en `estimatedCanopyHeights`. La capa sirve para orientar la distribución visual. Una predicción puede confundir vegetación, sombras o estructuras, y las obras posteriores a la toma pueden cambiar el entorno. Los datos se mantienen separados de edificios, rasantes, retornos láser e imágenes en color.

Para repetir la preparación desde `tools/assets`, ejecuta los comandos siguientes con el Python de Blender. El primero descarga solo las filas necesarias de los BigTIFF y los polígonos de fechas asociados. Sin `--acquire` emplea exclusivamente los datos locales. Los productos de revisión quedan en `.cache/atlas-ortho-revision/canopy/`. Al rehacer la campaña ajusta la fecha de consulta en la ficha. Para compilar desde los paquetes Geo se usan directamente las parejas de `.cache/atlas-canopy/`.

~~~powershell
python atlas/orthos/canopy.py --acquire 37 54
python atlas/orthos/test_canopy.py
# Tras instalar los Geo de los seis intervalos
$env:ATLAS_CHECK_CANOPY = '1'
# Tras compilar las escenas con compile.mjs
$env:ATLAS_CHECK_CROWNS = '1'
python atlas/orthos/test_canopy.py -v
~~~

## Licencias y publicación

credits.json identifica el crédito, la licencia, la fuente y el enlace de condiciones de cada proveedor óptico, incluidas las versiones históricas de NAIP. Incluir los créditos al distribuir los modelos. Las fichas de altura añaden las URL de los productos, el crédito y la licencia aplicable a cada componente. Las huellas cartográficas derivadas de OpenStreetMap y Overture se identifican por separado en esas fichas.

La ortofoto GeoSampa 2020 de Interlagos (95) y sus adaptaciones se conservan bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Mantener este recurso identificable y exportable con la atribución de la Prefeitura do Município de São Paulo. En las combinaciones con Sentinel-2 conservar también el crédito a ESA WorldCover y Copernicus. Para Hungría solo se utiliza el [producto abierto de 2,5 m](https://inspire.lechnerkozpont.hu/inspire/hvd/orthoseries/manifest.json). El [catálogo nacional italiano](https://geodati.gov.it/geoportal-catalog/rest/metadata/item/agea%3AOI%3AORTOIMMAGINI%3Am005%2B-%2B%2B-%2B2026-09-25%2B13%3A30%3A51/html) documenta la licencia del vuelo de AgEA 2024. Bathurst verifica la huella del vuelo estatal antes de solicitar el recorte, excluyendo otras adquisiciones.

## Verificación sin red

Usar Node con las dependencias de tools/assets y Python 3 con NumPy, OpenCV, pyproj, Pillow, laspy y lazrs. El entorno de trabajo utiliza Python de Blender 5.2, laspy 2.7.0 y lazrs 0.9.0. Los tests de Node son independientes de las cachés. El verificador completo requiere la instantánea del atlas.

~~~sh
node --test atlas/orthos/regional.test.mjs
python atlas/orthos/verify.py
python atlas/orthos/grade_check.py 9 24 73 106 110 124
~~~

El verificador comprueba imágenes decodificables, créditos, dimensiones, huellas digitales y alineación de las 30 ventanas altimétricas preparadas aquí. grade_check.py estima la pendiente en tramos de unos 20 m como diagnóstico y no modifica las trazadas.

## Regeneración opcional

Usar la caché existente para reanudar. Las siguientes órdenes son para repetir la preparación desde las fuentes. Requieren las fichas geográficas de atlas-ortho y los datos de escena. regional.mjs genera una previsualización en atlas-ortho-draft/{id}.check.jpg. Revisar visualmente huecos, fecha, huellas de edificios y orientación antes de aplicar cada identificador. El modo --refresh solo genera borradores. orthophoto.mjs conserva los productos revisados al actualizar la colección general.

~~~sh
node atlas/orthos/regional.mjs --refresh 9 21 23 24 60 72 73 75 93 95 106 107 110 124 143
python atlas/orthos/hungary.py --acquire
python atlas/orthos/historical.py
node atlas/orthos/regional.mjs --apply 53
~~~

Para Inglaterra y Escocia descargar previamente la [rejilla oficial OSTN15](https://cdn.proj.org/uk_os_OSTN15_NTv2_OSGBtoETRS.tif) en atlas-ortho-docs con el nombre original. Los recortes británicos y Fuji también se publican mediante regional.mjs --apply tras la revisión.

~~~sh
node atlas/orthos/defra.mjs --product=national_lidar_programme_intensity
node atlas/orthos/defra.mjs --product=national_lidar_programme_point_cloud
node atlas/orthos/defra.mjs --product=national_lidar_programme_dtm
node atlas/orthos/defra.mjs --product=national_lidar_programme_vom
python atlas/orthos/defra.py
python atlas/orthos/lidar.py
python atlas/orthos/terrain.py 16 17 66 78 99 100 118 122
node atlas/orthos/scotland.mjs --acquire
python atlas/orthos/scotland.py
~~~

Para Europa continental, Japón y México los planificadores seleccionan solo hojas que cubren la sede solicitada. Es posible pasar identificadores concretos a surveys.py, elevations.py, terrain.py, bare.py y gsi.py.

~~~sh
node atlas/orthos/baden.mjs --acquire
python atlas/orthos/surveys.py --acquire
python atlas/orthos/surveys.py --acquire --terrain
python atlas/orthos/elevations.py
python atlas/orthos/terrain.py 1 3 20 26 28 33 36 52 60 70 94 143
python atlas/orthos/bare.py --acquire 23 72
python atlas/orthos/mugello.py --acquire
python atlas/orthos/shizuoka.py --acquire Grid Ortho Ground
python atlas/orthos/fuji.py --terrain --ortho --cloud
python atlas/orthos/gsi.py --acquire
python atlas/orthos/mexico.py --acquire
~~~

Para Spa el servidor provincial ignora las solicitudes parciales. wallonia.py --acquire MNS2013 permite reiniciar la lectura histórica en flujo hasta la última fila útil, con unos 8,7 GB previos a compresión ZIP y sin guardar el resto de Lieja. Precisa contraste con la geometría y los cambios de época antes de su uso. La opción --build solo procesa el par contemporáneo MNT y MNS de 2021–2022, que requiere decenas de GB de transferencia. Ninguna de estas consultas se ejecuta al verificar o cargar el atlas.

## Contrastes regionales

- Sandown usa el [inventario Vicmap Vegetation Tree Urban](https://discover.data.vic.gov.au/dataset/vicmap-vegetation-tree-urban-rest-api) para las posiciones y alturas de 1.518 árboles admitidos. Adelaida conserva 109 mediciones del [inventario municipal](https://data.sa.gov.au/data/dataset/street-trees) y el contraste de sus [curvas de nivel](https://data.sa.gov.au/data/dataset/adelaide-city-countours). Los datos normalizados están en `atlas-city`.
- En Hungaroring, `ddm25.py` transforma [DDM25 de Lechner](https://data.lechnerkozpont.hu/adatkor/ingyenes-domborzatmodell-25m) en el sistema EOV (EPSG 23700), con muestras en nodos a 25 m. La malla de 5 m interpola esa medición. La atribución CC BY 4.0 se conserva con el recorte.
- Véanse [Noruega](NORWAY.md) y [altimetría de Australia](../elevation/altimetry/README.md) para las fechas, el alcance y las limitaciones de las fuentes de altura.
