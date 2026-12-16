# Volantes y cuadros de instrumentos de 1998 a 2009

El módulo [instruments98.py](../../instruments98.py) solo interviene en las 93 carrocerías nuevas del catálogo de ese periodo. El conjunto usa el pivote, la columna y los anclajes de manos de [pit.py](../../pit.py). Estos datos pertenecen al modelo gráfico. El motor de carrera continúa proporcionando la marcha, el régimen, el ángulo de giro y la información activa de cada época.

## Procedencia

Se han inspeccionado las 124 vistas del archivo V10 etiquetadas como habitáculo. Muchas muestran un casco o un piloto desde el exterior. Se ha ampliado la consulta con series de fabricantes, fotografías de época, colecciones y catálogos de subasta. El [índice de referencias](references.json) reúne 146 entradas repartidas en 135 páginas distintas. Las claves `v10-` enlazan vistas del archivo del proyecto por su identificador fotográfico. Para las demás se conserva el enlace de publicación y, cuando existe, el nombre del archivo de imagen. Ninguna fotografía se distribuye con el modelo ni se emplea como textura.

| Grado | Coches | Alcance |
|---|---:|---|
| `photo` | 36 | Una toma del volante o del habitáculo permite interpretar directamente la cara principal. |
| `partial` | 17 | La vista deja elementos fuera de campo, corresponde a una pieza incompleta o necesita una segunda referencia de fecha próxima. |
| `inferred` | 40 | El volante se aproxima con piezas relacionadas y soluciones contemporáneas. Las fuentes y la justificación están en la ficha. |

Cada JSON anual agrupa las fichas por identificador de chasis. `refs` recoge las vistas examinadas para esa ficha. `basis` señala la familia de partida y permite rastrear las diferencias e hipótesis entre evoluciones. Cada registro guarda la descripción gráfica completa y se puede modificar sin afectar a su donante. Los selectores, inscripciones y posiciones varían entre pilotos y grandes premios, como explica [Peter Wright en su análisis de los volantes](https://www.grandprix.com/features/peter-wright/technical-formula1-steering-wheels.html). Una fotografía de museo tampoco permite afirmar que todos los componentes sigan siendo originales.

### Criterios de elección

- En 1998 el [B198 en funcionamiento](https://us.f1authentics.com/products/official-b198-benetton-1998-running-race-car), el [Minardi de Tuero](https://noticias.autocosmos.com.ar/2021/08/24/comprate-el-minardi-de-tuero-listo-para-correr) y el [C17-04](https://www.salracing.com/f1-cars-for-sale/2025/1/1998-sauber-c17-04) muestran la lectura en el volante. El [volante suelto de Herbert](https://www.museonicolis.com/herbert-johnny-regno-unito/) permite detallar el centro turquesa y los tres pequeños mandos inferiores del Sauber. El [ejemplar de Takagi](https://www.museonicolis.com/takagi-toranosuke-giappone/) deja despejada la parte superior del Tyrrell.
- La [galería de Prost](https://f1-prost.over-blog.fr/2018/11/les-volants-8.html) distingue el tablero fijo del AP01 y su traslado al aro del AP02. En el AP03 domina la gran ruleta central. El AP04 añade mandos en los flancos inferiores.
- [McLaren Racing](https://www.mclaren.com/racing/team/through-the-ages-formula-one-steering-wheels/) documenta la estrella central, los cuernos, los mandos bajos y el paso de cuadro fijo a integrado en 2009. Se adopta para el MP4/24 la configuración de carrera con pantalla sobre el aro. La foto de presentación difiere de esa versión. La [imagen frontal del RB5](https://www.gettyimages.com.br/detail/foto-jornal%C3%ADstica/view-of-the-cockpit-showing-the-steering-wheel-of-foto-jornal%C3%ADstica/2298857437) muestra en cambio el panel por detrás de la escotadura central.
- Entre Ferrari F300, [F2001b](https://rmsothebys.com/auctions/fb23/lots/r0001-2002-ferrari-f2001b/), F2002B y F2003-GA cambian las ventanas, la posición de la placa y el reparto de selectores. Se omiten inscripciones no legibles y se simplifican los emblemas. Los rótulos, escudos, marcas y pistas de los selectores están dibujados mediante primitivas en el atlas.
- Los archivos de [Renault para el R23](https://imprensa.renault.com.br/release/item/o-volante-do-renault-r23-muito-mais-do-que-um-computador-de-bordo), [BMW para el F1.06](https://www.press.bmwgroup.com/global/photo/detail/P0025960/steering-wheel-of-bmw-sauber-f1-06-03/2006), [BAR Honda 006](https://global.honda/en/F1/machine/2004_BARHonda006/) y [Super Aguri SA07](https://global.honda/jp/F1/machine/2007_SuperAguriSA07/) sirven para diferenciar el selector central de sectores, la carcasa baja ancha, los visores y las botoneras de los extremos.
- El [Toyota expuesto en Goodwood en 2008](https://commons.wikimedia.org/wiki/File:Toyota_steering_wheel_1.jpg) sirve de referencia de familia. La fecha de subida del archivo a Wikimedia en 2009 no identifica un TF109. La [reproducción del RB3](https://www.amalgamcollection.com/products/red-bull-rb3-2) se trata como apoyo secundario para 2007. Las fichas de Spyker, Force India y Toro Rosso indican expresamente dónde se extrapola.

## Construcción y límites

Las coordenadas se dan en milímetros del espacio local del volante adaptado al juego. Son decisiones de modelado por proporciones visuales. Las empuñaduras se calculan con las diez secciones originales por lado y se conservan las dimensiones que espera la animación. Los 33 perfiles de placa se combinan con variantes de travesaño, aro, puentes, relieve de la almohadilla, levas, lentes, pulsadores y ruletas. Los modelos de cerca tienen chaflanes, selectores estriados, agujas, pulsadores con bisel y etiquetas sobre las teclas. Al alejar la cámara, la serigrafía del mismo atlas conserva la lectura de los mandos simplificados.

- `plate`, `lower`, `rail` y `grip` escogen la placa simétrica, el cierre inferior, el puente superior y el tono de la empuñadura. La cara se proyecta en la isla existente `@placard`. Los 12 píxeles útiles de arriba en el atlas base de 2048 alojan la banda de tejido de mayor rugosidad.
- `display` guarda la familia de marco, anchura, altura, posición vertical del centro, vidrio y lentes. Los huecos se adaptan al rectángulo de la telemetría de OverCut. Las pequeñas pantallas laterales de un coche real se interpretan juntas. La N pertenece a la presentación en reposo y queda dentro de la superficie que ocupa la lectura activa.
- `buttons` registra las coordenadas horizontal y vertical, color y leyenda. `dials` contiene ambas posiciones, radio, patrón de escala y orientación gráfica de la aguja. Las orientaciones y divisiones son decorativas y carecen de efectos sobre el reglaje.
- `fixed` mantiene el visor en la bañera de los A19, Jordan 198, AP01, SF02, Tyrrell 026, FW20, los seis McLaren del catálogo anteriores a 2009 y el RB5. En los otros 80 se aloja en el nodo animado `steering_wheel`. Se mantienen la cámara, los cascos, el cuerpo de los pilotos y las posiciones de las manos.

## Comprobación reproducible

Los controles corresponden a RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §7.2–7.3 y ADR-001. Desde `tools/assets/formula` y con las dependencias instaladas de la canalización y del frontend, usar Blender 5.2 y Node con `module.registerHooks`.

```powershell
blender --background --factory-startup --threads 4 --python-exit-code 2 --python research/instruments98/check.py -- --cockpit --emit
node research/instruments98/display.mjs
```

[check.py](check.py) valida las fichas y la huella de cada mando. Construye los tres LOD de los 93 coches, identifica la cara del LCD por sus UV, mide las secciones de empuñadura en la malla, comprueba los pivotes y verifica que el metadato de pantalla sea idéntico en los tres niveles. Con `--cockpit` incluye el suelo, el morro, la bañera y el asiento en la oclusión. Se lanzan 63 rayos por nivel desde la posición de lectura del piloto hasta el rectángulo activo con la dirección recta. Una mano o un brazo del volante puede cruzar un cuadro fijo con la dirección girada.

`--emit` deposita las cuatro esquinas de cada cristal y sus metadatos solo en `../.cache/formula/instruments98-qa/runtime.json`. [display.mjs](display.mjs) ejecuta las funciones reales de la vista, incluidos `driverEyeOf`, `wheelScreenPose`, `createWheelPivot` y `attachWheelDisplay`, y mueve el plano de Three.js en cinco posiciones de dirección por coche. El lienzo 2D de esta prueba está simulado. El control mide la postura de la geometría y los límites del visor, sin requerir un navegador ni mutar la aplicación.

La campaña de 279 conjuntos y 465 poses ha pasado. El máximo de triángulos del conjunto de columna, volante e instrumentos por LOD fue 9.066, 2.830 y 726. También se inspeccionaron renders privados del volante desde la posición de lectura y muestras oblicuas del montaje. Las referencias faltantes, la configuración por piloto, el detalle de piezas ocultas y la adaptación al panel activo siguen siendo límites de la reconstrucción.

Para verificar los archivos web ya comprimidos puede ejecutarse `node research/instruments98/packed.mjs 2009`. Acepta años o identificadores de chasis incluidos en el último informe de `--emit`. Sin filtros exige los archivos terminados de todo el informe. [packed.mjs](packed.mjs) decodifica los bytes con Meshopt, localiza las cuatro esquinas por las coordenadas del atlas, comprueba a qué nodo pertenece el cristal y aplica las matrices de mundo de la entrega. Compara los vértices con los del modelo previo a la compresión y exige una desviación inferior a 0,25 mm. Es una tolerancia de empaquetado. No expresa precisión respecto a la pieza histórica. En los cinco coches de 2009 se comprobaron las cuatro ediciones de cada coche y se observó un máximo de 0,0391 mm.
