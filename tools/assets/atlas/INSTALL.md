# Atlas de OverCut · Corte del 26 de diciembre de 2026

Reconstrucción georreferenciada en curso. Los datos públicos combinan vuelos, ortofotos, modelos digitales, cartografía y reconstrucciones documentales. No todas las zonas cuentan con observaciones LiDAR. Las superficies, los colores y las dimensiones sin medida directa son estimaciones. Algunas imágenes de entorno y construcciones pertenecen a campañas distintas de la fecha de competición.

## Para jugar

La edición `atlas-20261226-kerbs` cambia 95 modelos sobre `atlas-20261226-history`. Instala primero la anterior con los pasos siguientes. Después descomprime encima los ZIP `OverCut-Atlas-Web-kerbs-*.zip` de la [release nueva](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261226-kerbs) y usa el código de su misma etiqueta. Los paquetes Blender, GLB-PNG y Geo no se han regenerado. Los modelos editables se obtienen con `tools/assets/atlas/README.md`.

Usa el código de la etiqueta `atlas-20261226-history` del repositorio OverCut. Descarga de la [release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261226-history) los 16 ZIP `OverCut-Atlas-Web-*.zip`. Cada paquete es independiente y los números indican el intervalo de identificadores. Los intervalos 164–217 y 255–283 son versiones históricas de otras sedes. Si solo necesitas una sede puedes descargar su intervalo. Verifica las descargas con `SHA256SUMS.txt`.

Descomprime los ZIP Web en `overcut/frontend/public/`. Los modelos deben quedar en `overcut/frontend/public/manager-assets/circuits/atlas/`. Mantén también las licencias de la carpeta `Atlas`. El repositorio incluye `atlas-credits.txt`, el catálogo, las trayectorias y el manifiesto con las huellas SHA-256. Los decodificadores Basis usados por todo el Manager deben permanecer en `manager-assets/basis/`.

Si instalas solo el Atlas y faltan los decodificadores, instala primero las dependencias del frontend y ejecuta estos comandos de PowerShell desde la raíz. Usan la misma versión de Three.js que el visor.

```powershell
$basis = 'overcut/frontend/public/manager-assets/basis'
New-Item -ItemType Directory -Force -Path $basis | Out-Null
foreach ($file in 'basis_transcoder.js','basis_transcoder.wasm') {
  Copy-Item -LiteralPath "overcut/frontend/node_modules/three/examples/jsm/libs/basis/$file" -Destination $basis
}
```

Los identificadores 56 y 148 corresponden a pistas ficticias. Mount Washington, 55, es una subida abierta. El visor admite 278 modelos (198 sedes y 80 trazados históricos) y el calendario personalizado admite 277 recorridos cerrados.

## Qué representa el modelo

La versión `survey-5` incluye una zona cercana con fotografía, relieve y detalle reconstruido y una segunda malla de paisaje de entre 11 y 28 km de lado. La malla exterior combina un modelo digital de elevación con color de satélite. La simulación y las cámaras usan la superficie de pista para determinar las cotas del coche. Los tramos curvos incorporan muestras intermedias en la malla visible.

Consulta en `atlasModels.json` el campo `survey` de cada sede. `image` y `sampleM` describen la imagen de proximidad y el paso de muestreo en metros. `landscapeM` es el lado del paisaje completo. `estimatedCanopyHeights` cuenta los árboles cuya altura se ha inferido mediante un modelo de copas. Las cantidades en `municipalTreeHeights`, `laserTreeHeights` y `photogrammetricTreeHeights` proceden de inspecciones, retornos láser y fotogrametría, respectivamente. El informe `Atlas-audit.json` contiene las comprobaciones y la procedencia de la geometría. La precisión de exportación se calcula respecto al eje digital de partida.

La capa de agua conserva islas y orillas. `water` cuenta las superficies resueltas y `district` los volúmenes del entorno exterior. `statistics.district` en la auditoría distingue alturas cartográficas, estimaciones y alturas obtenidas de superficies observadas. Las fachadas y sus acabados son interpretaciones.

Cada uno de los 277 trazados cerrados tiene una calle de boxes vinculada a la revisión del eje. En `survey.pit.kind`, `survey` indica una vía registrada con cartografía, una ortofoto o un plano del evento (221 casos). `apron` indica una solución provisional para la simulación (56 casos). Usa el archivo `atlasPitLanes.json` de la misma versión. Los paquetes Geo contienen los puntos y cotas de trabajo, las capas urbanas e hidrográficas y los datos del registro de boxes.

## Para editar o reanudar

- **Blender** contiene los proyectos `.blend` con las imágenes empaquetadas, las cámaras y los objetos editables. Se han verificado en Blender 5.2.
- **GLB-PNG** contiene los GLB sin compresión Meshopt ni texturas KTX2. Sirven para importar en herramientas de modelado.
- **Geo** contiene las entradas georreferenciadas procesadas, las máscaras, las cotas y las secciones de cada modelo. Descomprime estos ZIP en la raíz de la copia de trabajo. Los archivos de caché van bajo `tools/assets/.cache`. Descarga todos los intervalos para recompilar las 198 sedes. Los trazados históricos no llevan paquete Geo. Se regeneran desde el de su sede con `periods/layouts/mirror.py`. Conserva una copia aparte si tienes mediciones locales más recientes.
- Cada paquete contiene su índice, comprobaciones, créditos y sumas en `Atlas/<tipo>-<intervalo>/`. El informe global es `Atlas-audit.json`. Las verificaciones de eje y malla comprueban la exportación, sin certificar la exactitud absoluta de la cartografía.

Las imágenes modificadas de Interlagos conservan CC BY-SA 4.0. El paquete Geo 076–100 incluye su textura y su original recortado, los datos fuente de altura PMSP, las capas derivadas y sus avisos independientes. El código de reconstrucción está en `tools/assets/atlas`. La base geográfica derivada se comparte con ODbL 1.0. Consulta `atlas-credits.txt` y los créditos del paquete para las fuentes de cada sede.

El punto de reanudación, los resultados y los límites conocidos se documentan en `docs/manager/ATLAS-REANUDAR.md`.
