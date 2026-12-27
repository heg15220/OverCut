# Monoplazas de OverCut de 1976 a 2026

**Catálogo local de Studio 6.** Las 51 temporadas suman 863 chasis y variantes de competición en 667 combinaciones de temporada y constructor. Conviven 155 coches anteriores y 708 modelos propios. Las 711 escenas incluyen además el prototipo FIRST F189 de 1989 y los estudios hipotéticos March CG911C de 1993 y Larrousse LH95 de 1995. Los tres se guardan fuera de la parrilla. El [calendario de temporadas jugables](../../../overcut/frontend/src/modules/overcutManager/data/seasons/README.md) tiene su propio alcance.

Alcance del [SRS, apartados 7.2 y 7.3](../../../docs/manager/SRS.md) y [ADR-001](../../../docs/manager/ADR-001-pila-3d.md) · RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02, RNF-03 y RNF-04. El trabajo afecta a los modelos y a su representación. Las dimensiones visuales se mantienen separadas del cálculo de colisiones y del rendimiento de cada temporada.

## Ampliación de 1977–1985 y 1987

Los [281 modelos adicionales](research/heritage/README.md) aportan 1.124 GLB y 281 miniaturas. Cada chasis se instala con sus tres niveles de carrera y la versión de exposición. Para la primera integración sobre el índice de 427 modelos propios ejecuta los controles de la sección de generación y usa el siguiente comando desde esta carpeta con los diez años juntos.

```powershell
& $py -B publish.py --install --update 1977 1978 1979 1980 1981 1982 1983 1984 1985 1987
```

En la exportación local se usaron 16 vistas de revisión de 640 píxeles y 3 muestras. Los parámetros de render de estas vistas y de la miniatura son independientes de los niveles de geometría del juego. La ampliación de la colección privada corresponde a la huella `3bd69eab0876d8f0`.

## Studio 6

La [selección de cuatro coches](../../../outputs/OverCut-F1-1988-2026/index.html#studio-6) reúne dos revisiones de morro y alerón delantero, el [MP4-22](research/pair/MP422.md) y el [W12](research/pair/W12.md), junto a dos construcciones nuevas en Blender, el [MP4/8](research/pair/MP48.md) y el [SF90](research/pair/SF90.md). Cada coche tiene tres niveles de carrera, un GLB de expositor y un archivo de Blender editable.

Se guardan los 157 modelos originales con su manifiesto. La marca `replacement` de las dos nuevas construcciones sustituye las entradas correspondientes en carrera, expositor y créditos. La sustitución solo se activa para la variante principal de la temporada y el equipo. La restricción de uso privado se mantiene incluso cuando existe una versión archivada.

## Studio 5 en la instalación local

En la [galería](../../../outputs/OverCut-F1-1988-2026/index.html#studio-5) el filtro de novedades reúne 236 escenas. El nombre histórico del directorio de salida se mantiene para conservar los enlaces. Las temporadas de 1977 a 1985 y 1987 quedan fuera del catálogo. La galería incluye 1989 aunque esa temporada carece de paquete jugable.

- Los [dos modelos de Hamilton](research/pair/README.md) son el McLaren MP4-22 de 2007 con frontal abierto y el Mercedes W12 de 2021. Las fichas explican los cambios de geometría, los elementos pintados y la configuración tomada como referencia.
- Las [secciones delanteras de 1988 a 1996](research/front76/README.md) distinguen la caída de la punta, el perfil de las alas y el contorno de las placas. De las 187 escenas de este bloque, 184 pertenecen al catálogo de competición.
- Las [47 fichas de 1976 y 1986](research/heritage/README.md) se combinan con [los paneles de cada chasis](heritage.py). Se conservan las entradas anteriores del 312T, B186, 98T y 015. Los coches con más de una variante disponen de selector en el expositor.
- El P34 tiene seis nodos de rueda, con dos pares directrices. La distancia del segundo eje al trasero se guarda en `tandem`. En el Manager se calcula su ángulo a partir de la distancia de cada eje para que las dos parejas describan la misma curva. En boxes, ambas ruedas delanteras de cada lado comparten el tiempo de servicio. Se mantienen los cuatro tiempos de esquina del simulador.

## Instalar la edición publicada Studio 6

La [release privada de Studio 6](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261216-1976-2026-studio-6) conserva los paquetes originales y añade los intervalos `1977-1979`, `1980-1982`, `1983-1985` y `1987-1987`. El paquete anterior `1976-1986` solo contiene los dos años de sus extremos. Los archivos con el prefijo `anterior-` documentan el índice anterior.

1. Verifica los ficheros con `SHA256SUMS.txt`. Si partes del código `82548ffbe`, extrae `OverCut-Manager-Codigo-3bd69eab0876d8f0.zip` en la raíz de una copia limpia del proyecto. Incluye los datos de las temporadas y el índice actualizado.
2. Para una instalación completa de los coches, descarga los diez ZIP `OverCut-F1-Web-*`, `OverCut-Manager-Originales-1976-2026.zip` y `OverCut-Manager-Safety-Car.zip`. Con el frontend detenido, extrae los doce en `overcut/frontend/public/manager-assets/` conservando sus rutas internas. Si ya tenías Studio 6 con huella `0eaf63d3201f4f07`, solo necesitas los cuatro paquetes Web de la ampliación además del código actualizado.
3. Conserva los demás recursos. Los circuitos y los cascos se distribuyen por separado. El inventario `distribucion.json` recoge los tamaños y cantidades.

Los diez ZIP Blender contienen 711 escenas editables y los diez ZIP GLB incluyen las mallas de trabajo y las variantes de estudio. La galería de clásicos se puede abrir sin el juego. Extrae su ZIP y abre `index.html`. Para tener enlaces a los modelos desde la galería, extrae los ZIP Blender y Web de la ampliación junto al archivo HTML. La distribución es privada.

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

En `outputs/OverCut-F1-1988-2026/`, abre `index.html` para la galería, `medidas.html` para superponer dos coches a escala o `comparar.html` para revisar las ediciones por temporada y ángulo. Las vistas de juego solo se activan al existir recibos de carga de los mismos GLB. El comparador utiliza los renders locales de `build` y, si existen, los de `studio-2-comparison`, `studio-3-comparison`, `studio-4-comparison` y `check`. Conserva las carpetas de caché al mover estos visores.

El paso opcional [reference_views.py](reference_views.py) coloca la misma cámara en las dos ediciones para el Ferrari F2004M, el [Red Bull RB5 en Montmeló](https://commons.wikimedia.org/wiki/File:Vettel_Spain_2009.jpg) y dos vistas del [Mercedes W12 de presentación](https://www.caranddriver.com/es/formula-1/a35692569/f1-mercedes-w12-presentacion/). El ángulo sirve para comparar siluetas y decoración. El F2004M es la adaptación de competición de 2005. Se conserva el Ferrari de 2004 ya existente.

Para una regeneración completa, el paso `hashes` vuelve a leer los ZIP, coteja cada miembro y la instalación y escribe las sumas en `../.cache/formula/release-studio-6/`. La publicación en GitHub es una operación aparte.

### Entrega a partir de varias ediciones

Para actualizar el visor de medidas con escenas de distintas ediciones, ejecuta `& $py -B scale_view.py --snapshot`. El visor muestra las cotas guardadas con cada escena y requiere todas las vistas de los chasis seleccionados. La orden sin opciones sigue exigiendo una generación completa con la versión actual del código.

Para preparar la distribución de Studio 6 usa la instalación completa del Manager y las escenas correspondientes en `../.cache/formula/build/`. Los ZIP Web se construyen desde la carpeta pública. Las fuentes y los GLB sin empaquetar proceden de cada directorio de producción. Esta operación permite conservar coches de ediciones anteriores cuando solo ha cambiado un grupo. Mantén juntos los binarios y sus fuentes.

```powershell
& $py -B installed_release.py all
```

[installed_release.py](installed_release.py) prepara 29 ZIP y los índices de una reconstrucción completa en `../.cache/formula/release-studio-6/`. Agrupa los primeros doce años en cuatro bloques de tres años. La release ampliada conserva la partición de los seis paquetes Web anteriores y añade cuatro para evitar descargar de nuevo las temporadas ya instaladas. Para instalar una edición usa la partición indicada en su propio inventario. La preparación local de los paquetes no publica la release.

## Coches de «Mi equipo»

**Sustituido el 27/12/2026 por `ownform.py` ([guía](OWN-FORMS.md)).** Se conserva porque el generador nuevo usa sus materiales y su informe. `ownteam.py` (con `ownteam_body.py` y `ownteam_wings.py`) construye un monoplaza neutro por cada una de las diez épocas de `own-team.json`. Reutiliza las piezas mecánicas de este generador y tiene perfiles propios en [ownteam_eras.json](ownteam_eras.json). No reproduce ningún chasis real. Cada GLB lleva las variantes a, b y c de morro, pontones, cubierta motor y alerones. El contrato de nodos y materiales está en [MI-EQUIPO.md](../../../docs/manager/MI-EQUIPO.md).

Ejecuta desde `tools/assets`:

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender --background --factory-startup --python-exit-code 2 --python formula/ownteam.py -- e2022 --ao 36 --levels 0 1 2 --glb --blend --views hero side front top back --sheet
node own_car_pack.mjs e2022             # comprime en .cache/formula/own/<época>/web
node own_car_check.mjs --built e2022    # nombres, presupuestos, cajas, ruedas, juntas y piezas sueltas
node own_car_pack.mjs e2022 --install   # copia a public/manager-assets/cars/own y actualiza data/own-car.json
node own_car_check.mjs all              # lo instalado contra el índice
node own_car_view.mjs all --pick bcabc  # Chrome con el cargador y la pintura del juego
```

`--pick` elige las variantes en el orden morro, pontones, cubierta motor, alerón delantero y alerón trasero. Las vistas y la hoja de variantes quedan en `.cache/formula/own/<época>/`.
