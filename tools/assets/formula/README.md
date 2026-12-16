# Monoplazas de OverCut de 1988 a 2026

**Studio 4** cubre 39 años de monoplazas. El catálogo tiene 531 entradas de competición. Se conservan los 153 coches anteriores y se incorporan 378 chasis o variantes con modelos propios. Las 381 escenas incluyen además el prototipo FIRST F189 de 1989 y los estudios hipotéticos March CG911C de 1993 y Larrousse LH95 de 1995. Los tres se guardan fuera de la parrilla. El [calendario de temporadas jugables](../../../overcut/frontend/src/modules/overcutManager/data/seasons/README.md) tiene su propio alcance.

Alcance del [SRS, apartados 7.2 y 7.3](../../../docs/manager/SRS.md) y [ADR-001](../../../docs/manager/ADR-001-pila-3d.md) · RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02, RNF-03 y RNF-04. El trabajo afecta a los modelos y a su representación. Las dimensiones visuales se mantienen separadas del cálculo de colisiones y del rendimiento de cada temporada.

## Instalar en el Manager

Descarga la [colección privada Studio 4](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261216-1976-2026-studio-4). Se puede instalar directamente, incluso en una copia del proyecto que carezca de las entregas previas de coches. La colección abarca los modelos de competición, el coche de seguridad y sus miniaturas. Los circuitos y los demás recursos del Manager se distribuyen aparte.

1. Descarga los cinco paquetes `OverCut-F1-Web-*.zip`, `OverCut-Manager-Originales-1976-2026.zip`, `OverCut-Manager-Safety-Car.zip` y `SHA256SUMS.txt`. Usa los archivos de la misma edición que los [índices del juego](../../../overcut/frontend/src/modules/overcutManager/data). Las sumas SHA-256 permiten identificar cada descarga.
2. Con el frontend detenido, extrae los siete ZIP en `overcut/frontend/public/manager-assets/` conservando las rutas internas. Los modelos propios se colocan en `cars/formula/<año>/` y `thumbs/formula/<año>/`, los originales en `cars/<año>/` y `thumbs/`, y el coche de seguridad en `safety-car/` junto con su miniatura en `thumbs/`. Mantén las carpetas de los demás activos.
3. Los archivos `formula-assets.json`, `manager-assets.json` y `safety-car.json` se incluyen en el código y se adjuntan a la entrega como referencia. El [inventario](../../../docs/manager/validation/monoplazas-distribucion-studio-4.json) recoge el tamaño y el número de ficheros de cada tipo. La [nota de integración](../../../docs/manager/MONOPLAZAS-REANUDAR.md) describe el alcance de esta revisión y las limitaciones de las fuentes.

| Paquetes instalables | GLB | Miniaturas | Contenido |
| --- | ---: | ---: | --- |
| 5 Web | 1.512 | 378 | Tres niveles de carrera y una exposición por modelo propio |
| Originales | 584 | 158 | Archivos de la colección anterior, incluidas variantes fuera del índice activo |
| Safety-Car | 3 | 1 | Coche de seguridad |

Para editar los coches se ofrecen además cinco ZIP `Blender` con las 381 escenas propias y cinco ZIP `GLB` con tres resoluciones por escena sin el empaquetado web. Estos últimos incluyen también las versiones web de los tres estudios bajo `Estudios/`. Los diez paquetes de trabajo son opcionales para jugar. La distribución de los paquetes y sus materiales es privada. En el repositorio de código se conservan el generador, los datos, los enlaces y los resultados históricos de las pruebas.

## Chasis de 1998 a 2009

Los 93 modelos propios de esas temporadas combinan las [referencias de chasis](research/chassis/README.md), las [mediciones fotográficas](research/v10/README.md) y las fichas de cada componente. Las [secciones del morro](research/nose98/README.md) gobiernan el asiento de los [soportes y alerones delanteros](research/wing98/README.md). La forma de los [pontones](research/side98/README.md) se coordina con la [admisión y la tapa motor](research/upper98/README.md), los [escapes, difusores y alas traseras](research/rear98/README.md) y los [puntos de suspensión y retrovisores](research/links98/README.md).

La [instrumentación](research/instruments98/README.md) distingue entre el cuadro fijo y el que gira con la dirección. El ajuste se comprueba usando el casco, las manos y el punto de vista del piloto en el cargador del Manager. En los años de catálogo sin pack de temporada, 2015 y 2017, [inventory.py](inventory.py) identifica por equipo, año y dorsal a los pilotos de ensayo en F1DB y escribe [las 21 correspondencias](research/modern/qa-pilots.json). Esta tabla solo interviene en las pruebas.

## Qué se ha medido

- Cada [ficha de forma](forms) contiene secciones longitudinales propias para el monocasco, la transición del puesto del piloto al eje, la punta del morro y la tapa motor. [forebody.py](forebody.py) y [cowling.py](cowling.py) interpolan esas secciones. El recorte de las aletas y de las superficies laterales se verifica sobre triángulos, además de contrastar los perfiles.
- [Las notas de medición](research/aero/README.md) explican los planos de referencia, la anchura según el año, las alas y la elección de las cotas. El [informe de la flota de Studio 2](../../../docs/manager/validation/monoplazas-medidas.csv) distingue una cifra publicada de una lectura sobre foto, una derivación o una reconstrucción. La desviación de compresión cuantifica el cambio entre el original y el GLB decodificado. La incertidumbre histórica se documenta por separado.
- Las fichas de [1988–1995](research/classic/README.md), [1996–2009](research/v10/README.md) y [2011 y 2015–2026](research/modern/README.md) indican las vistas disponibles y las excepciones. En 2010 y 2012–2014 se utilizan los coches de la colección anterior. Las fotos se usan para contrastar proporciones y colores. Las escenas incluyen geometría y gráficos construidos para OverCut. Las fotos de referencia quedan fuera de los paquetes.
- Los reglamentos acotan dimensiones y volúmenes según la temporada. A menudo el largo se obtiene sumando batalla y voladizos. Las superficies ocultas, los ángulos oblicuos, la altura estática elegida, las variantes de Gran Premio y los chasis de documentación escasa introducen incertidumbre. Se trata de reconstrucciones visuales. No se certifica una identidad con los planos de fábrica ni una homologación FIA.

El inventario se cruza con [F1DB](https://github.com/f1db/f1db) bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han normalizado identificadores y asociado chasis y variantes a las temporadas del juego.

## Generar y comprobar

Ejecuta desde `tools/assets/formula`. La producción se ha hecho en Windows con Blender 5.2, su Python, NumPy, Pillow y Shapely 2. Usa un entorno con los paquetes de Python en `../.cache/atlas-libs` y las dependencias de Node de `tools/assets` y `overcut/frontend` instaladas. Para la tipografía se usan fuentes locales de Windows. `BLENDER`, `TOKTX` y `CHROME_PATH` permiten indicar el ejecutable de Blender, el codificador de KTX-Software y Chrome. El cargador de prueba utiliza el transcodificador Basis del Manager.

El bloque de PowerShell siguiente corresponde a la colección completa. Para iterar sobre uno sustituye `all` o `--all` por su identificador en las órdenes que admiten selección. En una instalación completa, `publish.py --install --update 2009` permite sustituir solo los modelos propios de ese año que superen los controles. El informe final sí requiere la colección completa. Comprueba el código de salida de cada paso antes de pasar al siguiente.

```powershell
$env:BLENDER = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$env:PYTHONPATH = (Resolve-Path '../.cache/atlas-libs').Path
$py = 'C:\Program Files\Blender Foundation\Blender 5.2\5.2\python\bin\python.exe'
& $py -B -m unittest test_geometry
foreach ($level in 0..2) {
    & $env:BLENDER --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python probe.py -- all --lod $level --tag "fleet$level" --strict
    if ($LASTEXITCODE -ne 0) { throw "Error de geometría en nivel $level" }
}
& $py -B series.py all --stage build --views hero side left top front back cockpit rear wheel gearbox under snout frontwing rearwing engine radiator --samples 32 --pixels 1600 --ao 36 --pack --batch 8 --guard --workers 1
& $py -B series.py all --verify --guard
node smoke.mjs build --all --driver --views hero,eye,back,profile,visor,grips
& $py -B fleet_check.py all --mode runtime
```

`series.py` conserva la huella de los archivos anteriores, de los datos por coche, del generador y de la escena. Reanuda las colas por chasis. Si se cambia una entrada vuelve a generar los modelos que dependan de ella y repite las mediciones. `probe.py` comprueba tres geometrías por coche. `pack.mjs` mide las cuatro entregas tras decodificarlas. `smoke.mjs` usa el cargador real del Manager, comprueba los datos, anclajes y mecanismos de los alerones y guarda vistas locales en `../.cache/formula/build`.

### Instalación local tras superar los controles

```powershell
& $py -B publish.py --install
node smoke.mjs build --all --installed --driver --views hero,eye,back,profile,visor,grips
& $py -B fleet_check.py all --mode installed --report
```

### Catálogo, comparación y entrega

```powershell
& $py -B bundles.py local
& $py -B gallery.py
& $env:BLENDER --background --factory-startup --disable-autoexec --threads 4 --python-exit-code 2 --python reference_views.py
& $py -B compare.py
& $py -B scale_view.py
foreach ($kind in 'Web','GLB','Blender','hashes') {
    & $py -B bundles.py $kind
    if ($LASTEXITCODE -ne 0) { throw "Error de empaquetado en $kind" }
}
```

En `outputs/OverCut-F1-1988-2026/`, abre `index.html` para la galería, `medidas.html` para superponer dos coches a escala o `comparar.html` para revisar las ediciones por temporada y ángulo. Las vistas de juego solo se activan al existir recibos de carga de los mismos GLB. El comparador utiliza los renders locales de `build` y, si existen, los de `studio-2-comparison`, `studio-3-comparison` y `check`. Conserva las carpetas de caché al mover estos visores.

El paso opcional [reference_views.py](reference_views.py) coloca la misma cámara en las dos ediciones para el Ferrari F2004M, el [Red Bull RB5 en Montmeló](https://commons.wikimedia.org/wiki/File:Vettel_Spain_2009.jpg) y dos vistas del [Mercedes W12 de presentación](https://www.caranddriver.com/es/formula-1/a35692569/f1-mercedes-w12-presentacion/). El ángulo sirve para comparar siluetas y decoración. El F2004M es la adaptación de competición de 2005. Se conserva el Ferrari de 2004 ya existente.

Para una regeneración completa, el paso `hashes` vuelve a leer los ZIP, coteja cada miembro y la instalación y escribe las sumas en `../.cache/formula/release-studio-4/`. La publicación en GitHub es una operación aparte.

### Entrega a partir de varias ediciones

Para actualizar el visor de medidas con escenas de distintas ediciones, ejecuta `& $py -B scale_view.py --snapshot`. El visor muestra las cotas guardadas con cada escena y requiere todas las vistas de los chasis seleccionados. La orden sin opciones sigue exigiendo una generación completa con la versión actual del código.

Para reproducir el tipo de distribución de Studio 4 usa la instalación completa del Manager y las escenas correspondientes en `../.cache/formula/build/`. Los ZIP Web se construyen desde la carpeta pública. Las fuentes y los GLB sin empaquetar proceden de cada directorio de producción. Esta operación permite conservar coches de ediciones anteriores cuando solo ha cambiado un grupo. Mantén juntos los binarios y sus fuentes.

```powershell
& $py -B installed_release.py all
```

[installed_release.py](installed_release.py) escribe 17 ZIP, los tres índices del juego, `distribucion.json` y `SHA256SUMS.txt` en `../.cache/formula/release-studio-4/`. Para actualizar solo los paquetes que abarcan 1998–2009, ejecuta `& $py -B installed_release.py 1996 2002 metadata` si los demás ZIP ya están preparados. Los años de la orden son los iniciales de cada intervalo de empaquetado. El paso `metadata` incorpora todos los grupos al inventario. La preparación de la distribución no ejecuta la batería de pruebas de juego ni publica la Release.
