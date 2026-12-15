# Monoplazas de OverCut de 1988 a 2026

**Studio 2** cubre 39 temporadas del Manager. El catálogo tiene 531 entradas de competición. Se conservan los 153 coches anteriores y se incorporan 378 chasis o variantes con modelos propios. Las 381 escenas incluyen además el prototipo FIRST F189 de 1989 y los estudios hipotéticos March CG911C de 1993 y Larrousse LH95 de 1995. Los tres se guardan fuera de la parrilla.

Alcance del [SRS, apartados 7.2 y 7.3](../../../docs/manager/SRS.md) y [ADR-001](../../../docs/manager/ADR-001-pila-3d.md) · RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02, RNF-03 y RNF-04. El trabajo afecta a los modelos y a su representación. Las dimensiones visuales se mantienen separadas del cálculo de colisiones y del rendimiento de cada temporada.

## Instalar en el Manager

1. Conserva los activos anteriores. Descarga los cinco paquetes `OverCut-F1-Web-*.zip` y `SHA256SUMS.txt` de la [entrega privada Studio 2](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-1988-2026-studio-2). Comprueba la huella SHA-256 de cada archivo descargado.
2. Con el frontend detenido, extrae los cinco paquetes en `overcut/frontend/public/manager-assets/` conservando las rutas `cars/formula/<año>/` y `thumbs/formula/<año>/`. Actualiza a la vez el código de esta edición y los paquetes. El índice `formula-assets.json` ya se incluye en el [directorio de datos](../../../overcut/frontend/src/modules/overcutManager/data).
3. Comprueba que hay 1.512 GLB y 378 miniaturas dentro de esas dos carpetas. Cada chasis tiene tres niveles de carrera y una exposición con texturas propias. Los archivos de otras colecciones se conservan.

Los cinco ZIP `Blender` contienen los originales editables. Los cinco `GLB` incluyen tres resoluciones por modelo sin el empaquetado web, además de las versiones web de los tres estudios bajo `Estudios/`. Son opcionales para jugar. La distribución de los paquetes y sus materiales es privada. En el repositorio de código se conservan el generador, los datos, los enlaces y los resultados de las pruebas.

## Qué se ha medido

- Cada [ficha de forma](forms) contiene secciones longitudinales propias para el monocasco, la transición del puesto del piloto al eje, la punta del morro y la tapa motor. [forebody.py](forebody.py) y [cowling.py](cowling.py) interpolan esas secciones. El recorte de las aletas y de las superficies laterales se verifica sobre triángulos, además de contrastar los perfiles.
- [Las notas de medición](research/aero/README.md) explican los planos de referencia, la anchura según el año, las alas y la elección de las cotas. El [informe de la flota](../../../docs/manager/validation/monoplazas-medidas.csv) distingue una cifra publicada de una lectura sobre foto, una derivación o una reconstrucción. La desviación de compresión cuantifica el cambio entre el original y el GLB decodificado. La incertidumbre histórica se documenta por separado.
- Las fichas de [1988–1995](research/classic/README.md), [1996–2009](research/v10/README.md) y [2011 y 2015–2026](research/modern/README.md) indican las vistas disponibles y las excepciones. En 2010 y 2012–2014 se utilizan los coches de la colección anterior. Las fotos se usan para contrastar proporciones y colores. Las escenas incluyen geometría y gráficos construidos para OverCut. Las fotos de referencia quedan fuera de los paquetes.
- Los reglamentos acotan dimensiones y volúmenes según la temporada. A menudo el largo se obtiene sumando batalla y voladizos. Las superficies ocultas, los ángulos oblicuos, la altura estática elegida, las variantes de Gran Premio y los chasis de documentación escasa introducen incertidumbre. Se trata de reconstrucciones visuales. No se certifica una identidad con los planos de fábrica ni una homologación FIA.

El inventario se cruza con [F1DB](https://github.com/f1db/f1db) bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han normalizado identificadores y asociado chasis y variantes a las temporadas del juego.

## Generar y comprobar

Ejecuta desde `tools/assets/formula`. La producción se ha hecho en Windows con Blender 5.2, su Python, NumPy, Pillow y Shapely 2. Usa un entorno con los paquetes de Python en `../.cache/atlas-libs` y las dependencias de Node de `tools/assets` y `overcut/frontend` instaladas. Para la tipografía se usan fuentes locales de Windows. `BLENDER`, `TOKTX` y `CHROME_PATH` permiten indicar el ejecutable de Blender, el codificador de KTX-Software y Chrome. El cargador de prueba utiliza el transcodificador Basis del Manager.

El bloque de PowerShell siguiente corresponde a la colección completa. Para iterar sobre uno sustituye `all` o `--all` por su identificador en las órdenes que admiten selección. La instalación y el informe final siempre requieren la colección completa. Comprueba el código de salida de cada paso antes de pasar al siguiente.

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
node smoke.mjs build --all --views hero,eye,back
& $py -B fleet_check.py all --mode runtime
```

`series.py` conserva la huella de los archivos anteriores, de los datos por coche, del generador y de la escena. Reanuda las colas por chasis. Si se cambia una entrada vuelve a generar los modelos que dependan de ella y repite las mediciones. `probe.py` comprueba tres geometrías por coche. `pack.mjs` mide las cuatro entregas tras decodificarlas. `smoke.mjs` usa el cargador real del Manager, comprueba los datos, anclajes y mecanismos de los alerones y guarda vistas locales en `../.cache/formula/build`.

### Instalación local tras superar los controles

```powershell
& $py -B publish.py --install
node smoke.mjs build --all --installed --views hero,eye,back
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

En `outputs/OverCut-F1-1988-2026/`, abre `index.html` para la galería, `medidas.html` para superponer dos coches a escala o `comparar.html` para revisar una edición frente a la anterior. Las comparaciones utilizan los renders locales de `build` y, si existen, los de `check`. Conserva las carpetas de caché al mover estos visores.

El paso opcional [reference_views.py](reference_views.py) coloca la misma cámara en las dos ediciones para el Ferrari F2004M, el [Red Bull RB5 en Montmeló](https://commons.wikimedia.org/wiki/File:Vettel_Spain_2009.jpg) y dos vistas del [Mercedes W12 de presentación](https://www.caranddriver.com/es/formula-1/a35692569/f1-mercedes-w12-presentacion/). El ángulo sirve para comparar siluetas y decoración. El F2004M es la adaptación de competición de 2005. Se conserva el Ferrari de 2004 ya existente.

El paso `hashes` vuelve a leer los ZIP, coteja cada miembro y la instalación y escribe las sumas en `../.cache/formula/release-studio-2/`. El proceso local no publica en GitHub.
