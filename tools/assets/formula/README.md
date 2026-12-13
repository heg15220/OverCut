# Monoplazas de OverCut de 1988 a 2026

Edición preliminar para uso privado. Corresponde a RF-3D-01, 02, 04, 05 y 06 y a RNF-02, 03 y 04 del SRS, apartados 7.2 y 7.3.

## Instalar en el Manager

Descarga los cinco paquetes `OverCut-F1-Web-*.zip` de la [release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261213-1988-2026-preview). Comprueba sus SHA-256 con `SHA256SUMS.txt` y extrae cada ZIP dentro de `overcut/frontend/public/manager-assets/`, conservando las carpetas `cars/formula` y `thumbs/formula`. El índice `formula-assets.json` ya se incluye en el código del Manager. Mantén instalados los activos anteriores.

La ampliación añade 378 entradas de competición y conserva las 153 originales. Cada coche nuevo tiene tres niveles de detalle, una versión para la exposición que comparte el nivel superior en esta edición y una miniatura. Los paquetes GLB independientes y Blender incluyen además tres estudios separados de la parrilla. Los materiales, dimensiones y decoraciones son reconstrucciones aproximadas. Parte de las decoraciones usa patrones comunes y quedan perspectivas sin contrastar. Los cambios posteriores en las fuentes pueden producir diferencias al regenerar la vista previa.

## Producción

El inventario se cruza con [F1DB](https://github.com/f1db/f1db) bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han normalizado identificadores y asociado chasis a las temporadas del juego. Las fichas de investigación en `research` conservan enlaces de referencia. Los archivos gráficos se distribuyen por separado en el repositorio privado.

Desde esta carpeta, con Blender 5.2, Python, Node y las dependencias de tools/assets instaladas, consulta `python series.py --help` para configurar Blender y seleccionar años o identificadores. Genera las escenas con `series.py` en la etapa `check` con vista hero y comprime con `python preview.py`. Tras comprobar la colección completa, `python bundles.py install` instala la vista previa y actualiza el índice. `python bundles.py local` y `python gallery.py` generan la galería local. Para empaquetar ejecuta `bundles.py` con cada argumento por separado, en orden `Web`, `GLB`, `Blender` y `hashes`. La publicación de la edición final se gestiona por separado con `publish.py`.
