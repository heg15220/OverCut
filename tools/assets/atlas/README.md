# Atlas de circuitos de OverCut Manager

RF-3D-01/02/03/04/05, RNF-02/03/04/05/07/08/09 y SRS §7.2. Aplican [CLAUDE.md](../../../CLAUDE.md) y [ADR-001](../../../docs/manager/ADR-001-pila-3d.md). Consulta [instalación](INSTALL.md) y [memoria de trabajo](../../../docs/manager/ATLAS-REANUDAR.md).

## Qué se entrega

El [catálogo de referencia](https://www.iracing.com/tracks/) aporta nombres y contexto. La geometría se modela con fuentes geográficas independientes. Hay 155 entradas geográficas, incluidas variantes históricas, 154 circuitos cerrados y una subida abierta. Las dos entradas ficticias 56 y 148 carecen de coordenadas. Las sesiones históricas conservan las splines calibradas. El modo personalizado identifica los recorridos del Atlas por su revisión para conservar los fines de semana ya iniciados.

El visor solicita un GLB bajo demanda y dispone de una representación local de respaldo. Cada modelo web conserva la misma proyección que la escena de Blender. El juego aporta las animaciones del público, banderas, iluminación y sombreado del firme. El atributo `maxDeviationM` compara las muestras del eje local con el punto medio entre los dos bordes de la calzada descomprimida. Esta medida controla la exportación. La calidad cartográfica depende del vuelo, la variante y la antigüedad de cada fuente.

## Grandes premios · atlas-20261213-grand-prix

El intervalo 153–157 incluye MADRING, Bakú, Marina Bay desde 2023, Buddh y Lusail. En el modo personalizado, los cinco identificadores de F1DB correspondientes también seleccionan estas geometrías. Los filtros de tipo incluyen las sedes históricas. Corea usa el GLB histórico de Yeongam. Las tres ediciones anteriores de Marina Bay conservan sus propios recorridos.

- [Datos de entorno y boxes](context/GP.md), [calles de servicio](pit/README.md) y [Singapore Flyer y SkyPark](venues/FLYER.md). OpenTrackData proporciona los ejes 154–157. En Madrid se utiliza la línea de bacinger/f1-circuits. La [ficha de MADRING](https://www.madring.com/circuito) especifica una pendiente transversal del 24 % en La Monumental. El intervalo de transición es estimado.
- El perfil de la calzada usa dos pasadas de suavizado sobre la distancia recorrida en las cinco sedes. Se atenúa la influencia de las celdas que mezclan asfalto, arbolado y edificios. Las imágenes de Madrid son anteriores a la obra. Las otras cuatro imágenes se basan en Sentinel-2 de 2021 a 10 m. No equivalen a escaneos actuales de pista.
- Para verificar la carga en carrera, ejecutar `node tools/assets/atlas/check_web.mjs --weekend 153 154 155 156 157` y `node tools/assets/atlas/check_web.mjs --weekend --historical yeongam-1 marina-bay-1`. El perfil de Yeongam se regenera con `node tools/assets/road_profile.mjs --only yeongam-1`. El eje de referencia contiene una segunda superficie que pasa bajo la visible a ambos lados de meta. Se utiliza la superior del lote Object_13 y se comprueba su continuidad.

## Revisión de viales interiores y edificios · atlas-20261213-infield

La segunda tanda modifica las 43 sedes pendientes de inspección. Consultar [torres, naves y pasos superiores](venues/OPEN_PITS.md), [edificios de boxes europeos y japoneses](venues/EAST_PITS.md), [accesos interiores](pit/PHOTO_EXTRA.md) y [materiales y equipos desmontables](pit/INFIELD.md). La revisión propia de la vuelta cambia en Tsukuba. Cinco óvalos renuevan la huella de la calle sin cambiar la vuelta. Una carrera guardada con la calle anterior conserva sus datos y recibe el trazado de respaldo si el GLB es incompatible.

## Primera revisión de boxes y tribunas

La versión `atlas-20261213-paddock` amplía 22 modelos de la base geográfica. La edición anterior de Releases se mantiene separada. Ver [boxes y torre de Jerez](venues/JEREZ.md), [tribuna de meta](venues/JEREZ-STANDS.md) y [fachadas de boxes](pit/README.md). El modo personalizado distingue GLB Atlas, GLB histórico y trazado generado. En Jerez hay que elegir la variante Atlas de 4,430 km para ver la reconstrucción. La vista del fin de semana comprueba la misma geometría que la carrera antes de sustituir el plano.

## Fuentes y coordenadas

- [Trazados y posiciones de salida](traces/README.md). Longitud y latitud en WGS84. El eje conserva su longitud medida, que puede diferir de la nominal en óvalos cortos. Los cuatro componentes de cada muestra son este, altura relativa, sur en metros y peralte en grados, positivo cuando sube el borde derecho. En Blender los ejes son este, norte y altura.
- [Relieve y muestreo](elevation/README.md). Se usan 3DEP, Mapterhorn y modelos regionales. Se corrigen huecos, cambios de época y puentes. El espaciado de una cuadrícula interpolada no certifica su precisión.
- [Imágenes, nubes y licencias](orthos/README.md). La resolución óptica puede ser menor que la de la cuadrícula, especialmente al combinar intensidad LiDAR y Sentinel. La altura de una copa o cubierta puede proceder de una medición o de una estimación.
- [Edificios, gradas y accesos](context/README.md), [estructuras singulares](landmarks/README.md) y `periods/` documentan el trabajo por sede. Los objetos con datos históricos parciales se reconstruyen con limitaciones explícitas.
- [Créditos generales y por sede](../../../overcut/frontend/public/atlas-credits.txt). Los datos derivados de OpenStreetMap y Overture se comparten bajo ODbL 1.0. Se conservan por separado las licencias y productos de GeoSampa. Los servicios externos solo se utilizan en la preparación.

- [Altimetría de Australia](elevation/altimetry/README.md), [modelo noruego](orthos/NORWAY.md), [control de Adelaida](context/ADELAIDE.md) y [calles de boxes](pit/README.md) documentan comprobaciones de campo y límites de las fuentes.
- [Chicago](venues/CHICAGO.md), [Montreal](venues/MONTREAL.md), [Ciudad de México](venues/MEXICO.md), [Nürburgring](venues/NUERBURGRING.md), [puentes urbanos](venues/URBAN.md) y [colinas de espectadores](venues/SPECTATOR_SITES.md) incluyen referencias locales.

## Reproducir el corte localmente

La [release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261213-grand-prix) contiene siete intervalos por formato. Para volver a modelar desde los recortes procesados extrae todos los paquetes Geo sobre una copia de la etiqueta del código. No hace falta descargar de nuevo las nubes originales. Usa Node con `registerHooks`, las dependencias de `tools/assets` y del frontend, Blender 5.2, KTX-Software y su ejecutable `toktx`. El valor predeterminado de `TOKTX` es `tools/assets/.cache/ktx/bin/toktx.exe`. Las variables `BLENDER` y `ATLAS_PYTHON` admiten rutas alternativas. Las bibliotecas se instalan en la caché del proyecto sin cambiar NumPy de Blender.

```powershell
$python = 'C:\Program Files\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe'
& $python -m pip install --no-deps --target tools/assets/.cache/atlas-libs scipy==1.16.3 shapely==2.1.2 opencv-python-headless==4.12.0.88 mapbox-earcut==2.0.0 Pillow==12.1.1 pyproj==3.7.2
$env:ATLAS_STAGE = "1"
$env:ATLAS_REQUIRE_TERRAIN = "1"
node tools/assets/atlas/compile.mjs 69 --jobs=1
node tools/assets/atlas/compile.mjs --jobs=3 --batch=3
& $python tools/assets/atlas/release_data.py --install
```

El compilador conserva los resultados en `tools/assets/.cache/atlas-stage/`. Comprueba huellas de entrada y salida para reanudar por fase. Se puede detener la cadena con `--to=blend` para revisar una escena antes de exportar. El último paso de verificación abre cada .blend en Blender, comprueba los datos empaquetados y contrasta el eje con la calzada. Los créditos y el manifiesto se instalan al superar los controles de todo el lote.

Para regenerar fuentes en lugar de reusar los recortes hay instrucciones separadas en cada carpeta. Conserva los ficheros versionados, las cachés y el informe de cada vuelo. Se requieren las bases de datos auxiliares locales de `fetch.mjs`, `osm.mjs`, `osm-extra.mjs` y `maps.mjs --buildings`, los DEM y las fotos de las agencias. Una revisión de la geometría invalida las secciones existentes. Regenera los marcos con `ATLAS_SKIP_SECTIONS=1`, ajusta con `sections.py` y repite la compilación sin esa variable. Para las nubes LAS se usaron laspy 2.7.0 y lazrs 0.9.0 en `tools/assets/.cache/atlas-ortho-las-libs/`.

### Agua y entorno urbano

Los ZIP Geo ya contienen los recortes normalizados `atlas-hydro` y `atlas-skyline`. Solo para renovar las fuentes de estos dos conjuntos, con el terreno cercano y exterior y los marcos ya preparados, ejecutar en este orden. Omitir `--fetch` para trabajar sin red con teselas locales completas. El argumento `--inventory` de los dos scripts de Node permite contar las teselas pendientes sin escribir.

```powershell
node tools/assets/atlas/water/shoreline.mjs --fetch
& $python tools/assets/atlas/water/hydrography.py
node tools/assets/atlas/context/skyline.mjs --fetch
& $python tools/assets/atlas/context/skyline.py
```

[OpenFreeMap](https://openfreemap.org/) aporta las teselas de OpenMapTiles y OpenStreetMap. Los polígonos de agua a zoom 14 se unen a los de zoom 12 fuera de la malla local. Se recorta el margen de tesela y se conservan las islas. El nivel usa alturas interiores y descarta perfiles remotos de pendiente inverosímil. El nivel del océano es estático y no simula las mareas. Las fachadas lejanas se apoyan sobre las dos triangulaciones de terreno y usan tres materiales compartidos. Se excluyen obstáculos cercanos al eje, huellas ya presentes, piezas elevadas sin apoyo y la urbanización moderna de Oran Park. `district.surface` cuenta alturas con soporte de superficie, `district.map` las cartográficas y `district.estimate` las inferidas. Una huella puede incluir varias piezas.

## Verificación y empaquetado

```powershell
$env:ATLAS_STAGE = "1"
$env:ATLAS_REQUIRE_TERRAIN = "1"
node --test tools/assets/atlas/context/context.test.mjs tools/assets/atlas/elevation/elevation.test.mjs tools/assets/atlas/orthos/regional.test.mjs tools/assets/atlas/traces/traces.test.mjs
node tools/assets/atlas/elevation/audit.mjs
& $python tools/assets/atlas/pit/check.py --published --strict --strict-wheels --tag release
node tools/assets/atlas/check_web.mjs
node tools/assets/atlas/check_web.mjs --weekend 74 87 105
node tools/assets/atlas/check_web.mjs --grid
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b -t 4 --factory-startup --python-exit-code 1 --python tools/assets/atlas/review.py -- --views Grid Sector Overview --width 960 --samples 5
& $python tools/assets/atlas/archive.py
& $python tools/assets/atlas/archive.py --finalize
Set-Location overcut/frontend
node node_modules/react-scripts/scripts/test.js --watchAll=false --maxWorkers=3 --testPathPattern='overcutManager/(components/(atlas|managerRender)|engine/customSeason|three/(atlas|assets))'
```

La auditoría DEM usa los rásteres oficiales de la campaña original. El empaquetado utiliza su índice `atlas-elevation/stage-sources.json`, los créditos de cada vuelo y las licencias SPDX, además de los modelos verificados. Los ZIP se escriben en `atlas-stage/atlas-20261213-grand-prix` y se validan con CRC y SHA-256. Para rehacer un único intervalo usa `archive.py 1` hasta `archive.py 7`. Después ejecuta `archive.py --finalize` para detectar paquetes desactualizados. Verifica los hashes de GitHub contra los locales antes de publicar.
