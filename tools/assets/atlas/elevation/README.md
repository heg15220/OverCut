# Relieve georreferenciado del atlas

RF-3D-02/03, RNF-02/03/05, SRS §7.2 y ADR-001. La compilación consume rásteres en caché y guarda las alturas del terreno junto al trazado. El navegador y Blender pueden usar los mismos puntos. El juego no contacta con los servicios de elevación.

## Procedencia y límites

- Para EE. UU. se recortan GeoTIFF F32 del [servicio de elevación USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer). La fuente tiene [cobertura y resolución variables](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services). El [DEM USGS de un metro](https://data.usgs.gov/datacatalog/data/USGS%3A77ae0551-c61e-4979-aedd-d797abdcde0e) procede de LiDAR y es de dominio público. El servicio dinámico también puede servir otros modelos. La metadata incluye la petición, la fecha y el SHA-256 de cada recorte.
- Las otras sedes usan teselas WebP Terrarium de [Mapterhorn](https://mapterhorn.com/data-access/). El compilador elige el mosaico completo de mayor zoom disponible en caché y conserva la lista de fuentes y licencias. Incluir en las distribuciones el enlace de atribución [© Mapterhorn y proveedores originales](https://mapterhorn.com/attribution/), conforme a [sus condiciones de uso y almacenamiento](https://mapterhorn.com/faq/).
- Las cotas del trazado y de su entorno se extraen del mismo ráster. Se usa una proyección local en metros, con X este, Y arriba y Z sur. `heightBase` es la altura de la primera muestra redondeada al metro y el resto de alturas se expresa respecto a ella. Los valores absolutos de dos países pueden tener referencias verticales distintas.
- `gridSpacingM` describe el espaciado horizontal de las muestras del ráster consultado. El relieve entregado al juego se remuestrea en una cuadrícula de 241 × 241 sobre la extensión local del recinto. Ninguna de estas medidas certifica la resolución nativa del levantamiento, la posición real de los bordes de pista o el error vertical de las cotas.
- La pendiente transversal se estima en tres pares de puntos por sección de la calzada. Se rechazan secciones inconsistentes, se aplica una mediana longitudinal, se interpolan huecos entre secciones fiables y se suaviza el resultado. Se exige soporte local al menos en el 80 % de los puntos. `bankSamples` incluye los valores interpolados. Los recintos con levantamiento demasiado grueso, ciertos cruces, montajes temporales y versiones históricas conservan la estimación anterior. El signo positivo eleva el lado derecho.
- Los DEM de terreno representan una sola superficie por posición. En puentes y túneles no se pueden recuperar las dos plataformas de una misma celda. La pendiente longitudinal sin procesar puede recoger saltos por estructuras o desmontes. `layout.mjs` filtra el perfil, limita las pendientes y separa los pasos a distinto nivel conocidos. Un modelo moderno puede reflejar la urbanización posterior en un recinto histórico.

## Preparación

Desde la raíz del repositorio con Node 26 y las dependencias de `tools/assets` instaladas, partiendo del catálogo y los trazados que acompañan al proyecto, se puede ejecutar en PowerShell lo siguiente.

```powershell
node tools/assets/atlas/elevation/fetch.mjs
node tools/assets/atlas/elevation/fetch-webp.mjs --fine
node --test tools/assets/atlas/elevation/elevation.test.mjs
$env:ATLAS_REQUIRE_TERRAIN = "1"
node tools/assets/atlas/elevation/audit.mjs
```

Con `$env:ATLAS_STAGE = "1"` los tres comandos de datos leen `tools/assets/.cache/atlas-stage/data`. Se pueden pasar identificadores separados por espacios para un recorte o revisión parcial. En caso de fallo persistente de 3DEP, `node tools/assets/atlas/elevation/fetch-webp.mjs 13` descarga como respaldo la ventana de Mapterhorn para la sede 13. El compilador normal conserva la opción de recurrir al antiguo Mapzen. El modo estricto anterior aborta si no hay una ventana completa de las fuentes nuevas.

La caché está en `tools/assets/.cache/atlas-elevation/`. Las auditorías sin identificadores generan `audit.json` y `sources.json` con estadísticas de los perfiles sin filtrar y los SHA-256 de los rásteres de cada recinto. En revisión se antepone `stage-` a esos dos nombres. Se deben revisar las fuentes si se desplaza el origen o se amplía un recorrido. Antes de consolidar el catálogo se comprueban además las rutas ya filtradas y la alineación con las mallas exportadas según §7.2.
