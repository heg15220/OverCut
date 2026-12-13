# Referencias visuales de los monoplazas modernos

RF-3D-01, 02, 04, 05 y 06, RNF-02 a 04 y SRS §7.2.

El lote cubre 93 chasis de 2010 a 2026 sin modelo instalado al preparar `catalog.json`. Están excluidos los equipos y temporadas que ya disponían de un GLB, incluidos los pendientes de revisión. La temporada 2015 distingue los dos morros del Force India. La forma y los colores corresponden a la configuración indicada en las notas de cada ficha. Las fotografías de pruebas, presentaciones y grandes premios pueden mostrar paquetes aerodinámicos y decoraciones distintos.

## Alcance de las imágenes

Cada enlace de imagen incluye su página de procedencia, el SHA-256 de los bytes consultados y los ángulos revisados. Los enlaces sin imagen sirven para contrastar la técnica o las dimensiones. Las 914 referencias visuales se consultaron como guía para dibujar y modelar. Los derechos pertenecen a sus autores. No se incluyen las imágenes en el repositorio, el GLB ni los recursos públicos.

Todos los coches cuentan con frente, flanco, tres cuartos delantero y trasero, cabina y detalles. Hay 92 vistas en planta y 92 traseras. Se admiten planos altos oblicuos que dejan ver las superficies superiores. El Force India VJM08 inicial solo se ve desde arriba parcialmente en Barcelona y Mónaco. En el MR03B, varias tomas posteriores oblicuas permiten reconstruir los colores del ala y los planos de la salida. Falta su toma axial. Las consultas adicionales de estos dos coches incluyeron el nombre de ambos pilotos y de los grandes premios, búsquedas por vista de grúa, parrilla, dron o salida del garaje, Commons y galerías de Octane Photos de 2015. Se comprobaron los nombres Manor y Marussia.

## Verificación

Desde esta carpeta con Node.js y las dependencias de `tools/assets` instaladas, se pueden ejecutar las siguientes comprobaciones locales.

```sh
node review.mjs --audit
node profiles.mjs --list
node inspect.mjs --selected --offline 2026
```

El tercer comando necesita los originales en la caché. Sin `--offline` se intenta consultar por HTTPS cada imagen de las fichas para comprobar su SHA-256. Si una dirección deja de responder o cambian los bytes, el proceso marca el fallo sin aceptar automáticamente la sustitución. Los mosaicos de revisión quedan en `tools/assets/.cache/formula/references/modern/selected/<id>/sheet.jpg`. La numeración se corresponde con el orden de las imágenes en cada ficha. Los modelos se construyen sin leer esta caché.

## Medición de perfiles

En 32 fichas entre 2015 y 2021, `wheelbaseEstimateM` da una proporción visual orientativa. Cada fila de `profiles.mjs` conserva la huella abreviada de la fuente y las coordenadas de los centros de las ruedas del lado más próximo a la cámara. Se mide sobre una vista de 800 px de ancho, con el origen en la esquina superior izquierda y conservando la relación de aspecto. La distancia entre centros se divide por el diámetro visible medio y se multiplica por el diámetro nominal medio de la sección del modelo. Se redondea a 5 cm tras promediar las vistas disponibles. Se agruparon los dos paquetes del VJM08.

La comparación de este mismo procedimiento con 29 batallas publicadas arrojó errores absolutos medios de 77 mm en 2016 y 44 mm en el grupo de 2017 a 2019. El máximo observado fue de 169 mm. Influyen el ángulo de cámara, la inclinación, el apoyo del neumático, la visión parcial de los bordes y la propia incertidumbre de las mediciones de prensa. Las cotas publicadas de `shape.wheelbaseM` tienen precedencia. Los valores visuales solo guían las proporciones de la malla.

## Ampliación manual del estudio

La búsqueda inicial combinó año, marca y modelo con términos como `launch`, `side view`, `front wing head on`, `rear view`, `rear three quarter` y `top view overhead`. Los resultados de búsqueda se pueden guardar en `<id>.json` en la raíz de la caché con el formato de `inspect.mjs`. Los siguientes comandos añaden fuentes de galerías sin necesidad de ese fichero.

```sh
node archive.mjs 2011
node archive.mjs 2011-virgin-mvr-02 MVR02 25
node commons.mjs 2011-virgin-mvr-02 Virgin_MVR-02
node months.mjs 2015 05 09
node gallery.mjs 2015-marussia-mr03b Manor https://octanephotos.co.uk/2015/05/09/2015-spanish-gp-f1-qualifying/
node inspect.mjs 2011-virgin-mvr-02 2015-marussia-mr03b
```

En este modo, la hoja original queda en `<id>/sheet.jpg` dentro de la caché. Los identificadores para importar una revisión con `review.mjs` se toman de esa hoja. Los ángulos se asignan después de ver las imágenes y comprobar las diferencias entre años, pruebas y carreras.
