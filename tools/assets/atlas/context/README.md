# Cartografía de entorno para el atlas 3D

RF-3D-01/02/03, RNF-02/03/04/05/07 y SRS §7.2. Herramientas de preparación sin conexión durante el juego. La entrada es el catálogo de `tools/assets/.cache/atlas-stage/data` y la salida de esta fase son los ficheros `tools/assets/.cache/atlas-context/<id>.json`. El importador de Blender aplica después sus filtros de visibilidad, ocupación y época.

## Alcance del corte de diciembre de 2026

Se han comprobado las 150 entradas geográficas. Los identificadores 56 y 148 corresponden a circuitos ficticios y se omiten. El inventario previo a los filtros de Blender contiene 82 482 elementos. Una grada, una carretera o un edificio pueden estar repartidos en varias piezas. Las variantes del catálogo se cuentan por separado.

| Elemento | Piezas | Sedes con geometría |
| --- | ---: | ---: |
| Edificios | 25 212 | 150 |
| Gradas | 907 | 141 |
| Vías de servicio | 14 165 | 150 |
| Carreteras | 6 033 | 149 |
| Barreras y cercas | 6 286 | 116 |
| Agua | 654 | 112 |
| Árboles puntuales | 9 963 | 54 |
| Hileras de árboles | 377 | 35 |
| Vías de boxes | 160 | 91 |

Se han delineado 444 piezas de grada en 74 sedes y 612 elementos suplementarios en 13 de ellas. El resto procede de capas vectoriales. Entre las nueve sedes sin una grada vectorial independiente están 74 y 116, reconstruidas en `../periods`. En 26, 54, 55, 64, 107, 140 y 141 no se añadió una tribuna donde las fuentes no permitían situarla. En algunos casos el público ocupa el talud natural, una azotea o una zona de admisión general.

Cada fichero de [stands](stands/) e [history](history/) incluye los vértices en longitud y latitud WGS84, el área de referencia en EPSG:3857, la huella SHA-256 del recorte de trabajo y la fuente. Las fechas NAIP son las fechas de los fotogramas o el año de la cobertura histórica. El campo `front` da el número de vértices del borde delantero. Los restantes recorren el borde trasero en sentido contrario. La proyección local compartida con el trazado usa metros este y sur. El redondeo a centímetros deja estable el resultado de recortar polígonos y no expresa precisión de levantamiento.

- Las entradas con `event-estimate` usan el plano de espectadores para determinar las zonas del recinto y el lado de la pista. Los edificios, barreras, caminos, imágenes o medidas de altura sirven de referencia para colocar las tribunas. El fondo y las divisiones de las estructuras desmontables varían por evento. Los diagramas comerciales y las fotos de prensa de contraste no se redistribuyen.
- `footprint-estimate` indica una subdivisión estimada de un edificio cartografiado. En Sandown se conserva el vestíbulo trasero al separar el graderío frontal. En Bathurst se han contrastado las filas con el plano de venta. Una cubierta parcial puede representarse como una cubierta sencilla. Las fachadas, las alturas sin medir, los colores y el aforo final dependen de la reconstrucción en Blender.
- El valor de compatibilidad `Orthophoto` identifica la capa delineada. Incluye la tribuna de Rudskogen, medida con la diferencia entre superficie y terreno de [Kartverket](https://hoydedata.no/) a 1 m, © Kartverket, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La imagen Sentinel-2 aportó la cuadrícula de referencia. Los metadatos de cada bloque distinguen el tipo de comprobación.
- Los polígonos de exclusión de `history` retiran o recortan elementos posteriores a la época de la carrera. Se retienen los tramos exteriores de los viales. Se han contrastado los recintos de 61, 82, 84, 114, 130, 136, 145, 146, 149 y 150 con vuelos de época. En 136 y 145 se usa la imagen de 2007 y la nube de puntos de 2005, anteriores a la demolición. El grupo también contiene aportaciones específicas como las instalaciones temporales de 6 y 151 o los paneles solares de 85. Las áreas lejanas pueden reflejar cambios más recientes.

## Fuentes y atribución

- OpenFreeMap © OpenMapTiles, datos © OpenStreetMap contributors. Se emplean [teselas vectoriales](https://openfreemap.org/), trazados OSM y consultas acotadas a [Overpass](https://overpass-api.de/api/interpreter). La base de datos de OpenStreetMap está bajo [ODbL 1.0](https://www.openstreetmap.org/copyright). En este corte se conservaron consultas adicionales de los recintos 1 y 3. La falta de un elemento en OSM puede indicar que nadie lo ha cartografiado.
- © OpenStreetMap contributors, Overture Maps Foundation, [edición 2026-11-18.0](https://stac.overturemaps.org/2026-11-18.0/buildings/building/collection.json). Se usan `buildings/building`, `base/infrastructure` y `base/land` bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Conservar las [atribuciones de los temas combinados](https://docs.overturemaps.org/attribution/), incluidas las contribuciones de Microsoft, Esri Community Maps, Google Open Buildings, Qian Shi et al. ([2023](https://doi.org/10.5281/zenodo.8174931)), BTN 2024 del IGN de España, USGS 3DEP y, para Base, ESA WorldCover, Daylight, ETOPO1 y GLOBathy. Las geometrías procedentes de Overture, OSM y las teselas pueden representar el mismo objeto. Se deduplican por solape y tipo.
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), obtención directa adicional bajo [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). Se aceptan detecciones de confianza al menos 0,8 o sin confianza publicada, con control de solape posterior. Una detección automática de cubierta no acredita la forma exacta del muro.
- [USDA NAIP](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip), dominio público en EE. UU. Se leen [teselas originales en Planetary Computer](https://planetarycomputer.microsoft.com/dataset/naip) por ventanas y los vuelos históricos del [servicio GeoPlatform](https://imagery.geoplatform.gov/iipp/rest/services/NAIP). Los mosaicos pueden contener cortes entre campañas. Se conservan las fechas y las sumas por ventana.
- El [registro de ortofotos y otras fuentes de imagen](../orthos/credits.json) contiene por fuente los créditos, las licencias y las URL de los recortes georreferenciados. Incluye GSI de Japón, PNOA, GeoSN, DGT de Portugal, Lechner, NSW Spatial Services, AgEA, Environment Agency, Scottish Government y ESA WorldCover. El informe de auditoría vincula cada intervención manual con su crédito. Se han recortado y reproyectado los rásteres para ajustar las huellas.
- [USGS The National Map](https://tnmaccess.nationalmap.gov/api/v1/products) y [NOAA Digital Coast](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/index.html), datos públicos de elevación de EE. UU. Las fichas de cada tesela enlazan al proveedor. La disponibilidad geográfica de una tesela no garantiza retornos en toda su superficie. La vegetación, el agua, las cubiertas y los cambios de época afectan a la clasificación de suelo.

## Reproducción desde la raíz en PowerShell

Se requiere Node 26 con las dependencias de `tools/assets`, los trazados en preparación y la caché de `../maps.mjs`. Python necesita NumPy, Shapely 2.1, PyArrow 21, OpenCV, pyproj 3.7, laspy 2.7 y lazrs. El código reconoce las carpetas locales `atlas-libs`, `atlas-ortho-las-libs` y `atlas-context/pylib` dentro de `tools/assets/.cache`.

```powershell
npm ci --prefix tools/assets/atlas/context
$ctx = 'tools/assets/atlas/context'
node --test "$ctx/context.test.mjs"
node "$ctx/stac.mjs"
python "$ctx/overture.py"
python "$ctx/overture.py" --structures
python "$ctx/overture.py" infrastructure
python "$ctx/overture.py" land
node "$ctx/extra.mjs" 1 3
node "$ctx/buildings.mjs" 2 18 22 27 30 39 42 46 49 50 58 65 67 68 79 83 90 96 102 103 112 117 130 131 134 136 144 145
node "$ctx/extract.mjs"
```

El catálogo STAC y las tablas descargadas se conservan en caché. Sin el corte guardado, los catálogos externos pueden cambiar. Al modificar un origen o trazado, renovar las teselas y repetir las cuatro pasadas de Overture con `--refresh --site=68`, sustituyendo el identificador. Volver a solicitar las consultas y recortes de esa sede que dependan del origen anterior. Revisar la geometría de los recintos de época antes de aceptar cambios.

Para revisar las ortofotos se parte de las ventanas de `atlas-ortho` generadas a partir del terreno. Se elige el año más cercano de los disponibles según la tabla de `archive_naip.mjs`. Los ficheros `.modern` conservan la referencia anterior. La opción `--wide` genera una referencia auxiliar más amplia para validar posiciones, y `--staged` vuelve a calcular el recorte después de recentrar una sede.

```powershell
$us = (Get-Content 'tools/assets/.cache/atlas-stage/data/atlasCatalog.json' -Raw | ConvertFrom-Json) | Where-Object { $_.available -and $_.country -eq 'US' } | ForEach-Object { $_.id }
node tools/assets/atlas/archive_naip.mjs --staged @us
node "$ctx/flight-qa.mjs" @us
node tools/assets/atlas/archive_naip.mjs --activate @us
node tools/assets/atlas/archive_naip.mjs --period 61 149 150
node tools/assets/atlas/archive_naip.mjs --period --activate 61 149 150
node tools/assets/atlas/archive_naip.mjs --wide --survey 47 68
```

Los vuelos auxiliares de 47 y 68 y la referencia de 2010 de 149 se mantienen separados de la imagen activa. `flight-qa.mjs` señala contraste, nitidez y saturación atípicos para revisión visual. `survey.mjs` permite superponer trazado, edificios, alturas y huellas delineadas. Los nuevos puntos se guardan desde la entrada estándar de `--record`, que comprueba la huella del recorte. Para pruebas sin tocar los modelos activos se utiliza la vista previa.

```powershell
node "$ctx/survey.mjs" 93 --check --center --buildings
node "$ctx/extract.mjs" --preview
node "$ctx/review.mjs"
python "$ctx/validate.py" --photos --buildings --facing
node "$ctx/audit.mjs" --preview --write
```

`review.mjs` usa las bases sin editar de `raw` y escribe en `confirmed`. Con `--apply 93` publica sólo la sede indicada. `validate.py --final --photos --buildings --facing` verifica las capas activas. La separación mínima de las 444 piezas manuales con respecto al eje ensanchado por media anchura es 1,22 m en este corte. Los avisos de orientación en 7, 20, 67 y 106 se revisaron visualmente. El frente de una tribuna puede mirar a otro tramo del trazado, o a la recta de aceleración adyacente en Firebird. Esta prueba geométrica no da una cota del error de geolocalización.

`audit.mjs --preview` coteja todos los SHA-256 activos contra el reproceso y comprueba los créditos, orígenes, coordenadas y recuentos. Con `--write` genera `tools/assets/.cache/atlas-context/coverage.json`. Para reanudar sin red se necesitan como mínimo los 150 JSON de contexto, las fotos activas y sus metadatos, los trazados y las mallas de altura del resto del atlas. Para regenerar los vectores también se deben conservar las teselas de mapas y los JSON de entrada en `osm`, `ml`, `overture`, `structures`, `infrastructure`, `land` y `stac.json`. Los planos de contraste y los recortes de inspección son locales.

## Nubes de puntos auxiliares

```powershell
python "$ctx/coastal.py" --download
python "$ctx/usgs.py" 76 103 130 --download --workers 2
```

En `atlas-context/lidar` se guardan las teselas compartidas en `tiles` y un `<id>/index.json` por sede terminada. Los índices sólo se publican tras la lectura de la nube completa, el recuento por clases y el SHA-256. Si USGS limita el tráfico, se respeta la espera de HTTP 429 y se reanuda por rangos. Se debe dejar terminar el proceso antes de volver a ejecutar el mismo comando. Un fichero `.ranges` o `.part` está incompleto.

| Sede | Conjunto | EPSG horizontal |
| --- | --- | --- |
| 4 | NOAA 1124 | 3717 |
| 5 | NOAA 9480 | 6346 |
| 7 y 133 | NOAA 10338 | 6346 |
| 49 | NOAA 10005 | 6345 |
| 84 | NOAA 4814 | 6346 |
| 123 | NOAA 6209 | 6346 |
| 126 | NOAA 14835 | 3748 |
| 134 | NOAA 6264 | 6348 |
| 136 y 145 | NOAA 71 | 3747 |
| 144 | NOAA 8680 | 6345 |
| 76, 103 y 130 | USGS NC_Phase4_Cabarrus_2016 | 6543 |

La consulta abarca la pista, 250 m desde cada borde y una guarda de 5 m para el recorte. En Cabarrus el sistema vertical es EPSG:6360 y los tres ejes utilizan el pie topográfico estadounidense, equivalente a 1200/3937 m. Para la reconstrucción del terreno se usa clase 2. En las nubes costeras deben excluirse los retornos de batimetría del cálculo de alturas de estructuras.
