# Atlas de circuitos de OverCut Mánager

RF-3D-01/02/03/04, RNF-02/03/04/05/07/08/09 y SRS §7.2.

El atlas se abre desde el menú de Mánager y carga cada GLB bajo demanda. Si falta el modelo, se usa la representación procedural local. La vista orbital, la cámara a bordo, la vista aérea, el plano 2D y el perfil comparten un eje de distancia en tres dimensiones. El jugador puede explorar el circuito sin iniciar una partida.

La referencia de [nombres del catálogo](https://www.iracing.com/tracks/) aporta 152 entradas. Las 150 sedes reales cuentan con geometría independiente. Las dos ficticias (56 y 148) carecen de posición geográfica y de geometría en el atlas. Las sesiones históricas mantienen el manifiesto y las splines calibradas. El atlas no altera los calendarios ni certifica una trazada de competición conforme al criterio 7.2.

## Modelos 3D

La [release privada de los modelos](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261212) contiene dos ZIP, cada uno con 150 GLB, catálogo, créditos y sumas SHA-256.

- **Meshopt-KTX2**. Copia la carpeta `manager-assets` del ZIP a `overcut/frontend/public/`, conservando los otros recursos de Mánager. El visor usa `data/atlasModels.json` para resolver la URL de cada modelo y su versión de caché. El botón **Descargar GLB** guarda el mismo archivo optimizado que usa el juego.
- **Blender-PNG**. Los GLB de `masters/` llevan texturas PNG integradas y geometría sin compresión Meshopt. Se pueden importar en Blender 5.2. Los dos formatos usan `EXT_mesh_gpu_instancing` para los objetos repetidos. Los lectores sin soporte del atributo `_COLOR_0` pueden mostrar diferencias de color.

Los archivos contienen la malla de terreno, calzada, señalización horizontal, protecciones, edificios, vegetación y gradas de cada escenario. Los datos de colocación del público se guardan en los metadatos de la escena. El juego añade el público animado, las banderas, la iluminación y los detalles de superficie al cargarlos. El campo `maxDeviationM` compara cada muestra del eje local con el centro de los dos bordes de la calzada descomprimida. Esta medida verifica la exportación y no determina la precisión geográfica respecto al circuito real.

## Cartografía y precisión

- `sites.json` registra país, posición de referencia, entorno, longitud, superficie, anchura, peralte, parámetros estimados y fuente de cada sede. La posición de referencia es el origen local y puede estar fuera del eje de la pista.
- `loops.mjs` busca recorridos cerrados por vértices compartidos. El compilador excluye vías de boxes, selecciona variantes y compara la distancia de cada candidata con la de referencia. Los óvalos cortos pueden publicar longitudes medidas en el exterior. Se conserva el recorrido sin estirarlo. `measured` representa el eje en planta antes de suavizar. La gráfica de la interfaz mide la curva final en 3D.
- Los dos ejes de `special.json` correspondientes a St. Petersburg y Mount Washington usan geometría de OSM. Otras ocho reconstrucciones especiales y los seis óvalos de `ovals.json` se identifican como estimados. Cada registro enlaza a su referencia. Las ediciones históricas 61, 146, 149 y 150 aproximan su trazado con cartografía actual. La elevación y el entorno de los recintos históricos también pueden reflejar cambios posteriores.
- Las coordenadas de entrada son longitud y latitud en grados WGS84. El sistema local usa metros hacia el este, hacia arriba y hacia el sur. La cuarta coordenada expresa el peralte en grados, positivo cuando sube el borde derecho. Las pendientes se suavizan sobre el perfil de elevación de Mapzen. Los modelos digitales del terreno no resuelven pasos a distinto nivel. Las separaciones de Suzuka y Oran Park se reconstruyen localmente.
- La cubierta terrestre se rasteriza en 256 × 256 celdas. Se aproximan los edificios cartografiados mediante prismas orientados con alturas de representación de OpenMapTiles. Se descartan los que invaden la pista o los elementos ya reservados. La vegetación, las gradas, los aficionados, los acabados y los edificios auxiliares son interpretaciones visuales. La posición de la salida y el sentido de marcha son orientativos cuando faltan referencias.
- El visor usa recursos locales. La regeneración requiere red y puede producir diferencias con nuevas revisiones de OSM. El repositorio conserva los resultados finales para poder reproducir el recorrido publicado.

## Regeneración en PowerShell

Desde la raíz del repositorio, con las dependencias de `tools/assets` instaladas y los JSON versionados presentes, se ejecutan estos comandos. Los descargadores conservan las entradas en `tools/assets/.cache/atlas`. Respetar los tiempos de espera y reintentar únicamente las descargas pendientes si el proveedor está saturado.

```powershell
node tools/assets/atlas/fetch.mjs
Expand-Archive -LiteralPath tools/assets/.cache/atlas/tracks.zip -DestinationPath tools/assets/.cache/atlas/tracks -Force
node tools/assets/atlas/osm.mjs
node tools/assets/atlas/osm-extra.mjs
node tools/assets/atlas/maps.mjs --buildings
node tools/assets/atlas/build.mjs
```

Para revisar las sedes de Estados Unidos, `node tools/assets/atlas/sites-review.mjs` genera un mosaico de comprobación en la caché. Los datos de entrada no se solicitan durante una partida. La interfaz importa `data/atlasCatalog.json` y los ficheros individuales de `data/atlas` bajo `overcut/frontend/src/modules/overcutManager`.

## Exportación y validación de GLB

El exportador lee los JSON versionados y reutiliza los generadores de geometría de Three.js mediante los ganchos ESM del proyecto. Requiere Node con `registerHooks`, dependencias del frontend y de `tools/assets`, y KTX-Software. Por defecto busca `tools/assets/.cache/ktx/bin/toktx.exe`. Se puede indicar otro ejecutable mediante `TOKTX`. Las fuentes PNG y los ZIP se guardan en `tools/assets/.cache/atlas-models/`.

```powershell
node tools/assets/atlas/glb.mjs
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python-exit-code 1 --python tools/assets/atlas/check_blender.py
python tools/assets/atlas/package_glb.py
```

Para una comprobación parcial se pueden pasar identificadores, por ejemplo `node tools/assets/atlas/glb.mjs 87 55`. Solo una ejecución completa actualiza el manifiesto. El empaquetador valida los tamaños, la cabecera GLB, el hash de cada modelo web y los CRC de los ZIP.

## Pruebas

```powershell
Set-Location overcut/frontend
node node_modules/react-scripts/scripts/test.js --watchAll=false --maxWorkers=3 --testPathPattern='overcutManager/(components/(atlas|replay|managerRender)|three/(atlas|crowd))'
```

Las pruebas comprueban carga y continuidad, peraltes, límites de la malla, puentes, variantes de óvalos, navegación sin partida, controles de cámara y liberación de recursos.

## Atribución

La base de datos geográfica derivada se distribuye bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Cartografía © colaboradores de OpenStreetMap y © OpenTrackData. OpenFreeMap y © OpenMapTiles aportan las capas de terreno y edificios. Mapzen Terrain Tiles aporta las cotas. F1 Circuits de Tomislav Bacinger usa la licencia MIT. Los [créditos y avisos completos](../../../overcut/frontend/public/atlas-credits.txt) acompañan a la aplicación. Los datos de atribución específicos de los trazados se conservan en este directorio.
