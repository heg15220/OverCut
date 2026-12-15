# Referencias visuales de los monoplazas modernos

RF-3D-01, 02, 04, 05 y 06, RNF-02 a 04 y SRS §7.2.

El lote cubre 93 chasis que carecían de modelo instalado al preparar `catalog.json`. Son dos de 2011, 61 de 2015 a 2021 y 30 de 2022 a 2026. Están excluidos los equipos y temporadas que ya disponían de un GLB, incluidos los pendientes de revisión. La temporada 2015 distingue los dos morros del Force India. La forma y los colores corresponden a la configuración indicada en las notas de cada ficha. Las fotografías de pruebas, presentaciones y grandes premios pueden mostrar paquetes aerodinámicos y decoraciones distintos.

## Alcance de las imágenes

Cada enlace de imagen incluye su página de procedencia, el SHA-256 de los bytes consultados y los ángulos revisados. Los enlaces sin imagen sirven para contrastar la técnica o las dimensiones. Las fichas anuales contienen 943 referencias visuales y [extra-views.json](extra-views.json) añade diez comprobaciones independientes. Las 953 huellas son distintas. Los derechos pertenecen a sus autores. No se incluyen las imágenes en el repositorio, el GLB ni los recursos públicos.

En las fichas anuales hay 93 coches con frente, flanco, tres cuartos delantero y trasero, cabina y detalles, 92 con planta y 92 con trasera. El suplemento completa las ocho categorías para los 93 chasis. El recuento de planta admite un ángulo alto oblicuo que muestre las superficies superiores. Los comandos de auditoría de las fichas anuales y el generador siguen leyendo solo sus archivos habituales.

- **Force India VJM08 inicial.** La [clasificación de Montreal](https://www.formula1.com/en/latest/article/in-pictures-the-best-from-montreal.40TKiSFGV1ZPXWMgj8ASVi) del 6 de junio de 2015 deja ver el coche de Hülkenberg completo desde arriba en oblicuo. Se distinguen la parte superior del morro continuo, el habitáculo, el hombro del pontón y la cubierta. La tapa oculta parte del otro pontón. Las fotos de Pérez en Montreal y Shanghái completan el flanco opuesto. Se excluyeron los morros posteriores de dos orificios. Sigue faltando una cenital perpendicular para medir anchuras.
- **Manor Marussia MR03B.** La [clasificación de Singapur](https://octanephotos.co.uk/2015/09/19/2015-singapore-gp-f1-qualifying/) de Stevens y los [libres de Rossi](https://octanephotos.co.uk/2015/09/18/2015-singapore-gp-f1-practice-1/) proporcionan dos vistas casi axiales de la configuración posterior a Silverstone. La [tapa desmontada en Austin](https://octanephotos.co.uk/2015/10/24/2015-usa-gp-f1-practice-3/) permite ver los recortes inferiores que oculta el alerón una vez montado.

En el VJM08 inicial, el [detalle de Montreal](https://media.formula1.com/image/upload/c_fit%2Cw_3200%2Ch_1800/q_auto/v1740000001/content/dam/fom-website/sutton/2015/Canada/Thursday/dcd1504ju241.webp) y los [repuestos del jueves](https://octanephotos.co.uk/2015/06/04/2015-canadian-gp-f1-thursday-setup/) aclaran dónde termina la banda naranja. Una franja oscura envuelve la punta por debajo del emblema. En el MR03B, las vistas de Suzuka, Hungría y Abu Dabi de la ficha anual muestran la cara interior oscura de las placas del alerón trasero. El azul, el filete blanco y el naranja quedan por fuera. Los reflejos rojizos cambian con la posición de la cámara.

## Verificación

Desde esta carpeta con Node.js y las dependencias de `tools/assets` instaladas, se pueden ejecutar las siguientes comprobaciones locales.

```sh
node review.mjs --audit
node profiles.mjs --list
node inspect.mjs --selected --offline 2026
node gauge.mjs audit
node gauge.mjs grid fw43b rear 1000 80 275
node compare.mjs fw43b @side,side,@chin,frontwing 480 .55 dev
```

El tercer comando necesita los originales en la caché. Sin `--offline` se intenta consultar por HTTPS cada imagen de las fichas para comprobar su SHA-256. Si una dirección deja de responder o cambian los bytes, el proceso marca el fallo sin aceptar automáticamente la sustitución. Los mosaicos de revisión quedan en `tools/assets/.cache/formula/references/modern/selected/<id>/sheet.jpg`. La numeración se corresponde con el orden de las imágenes en cada ficha. Los modelos se construyen sin leer esta caché.

## Medición de perfiles

En 32 fichas entre 2015 y 2021, `wheelbaseEstimateM` da una proporción visual orientativa. Cada fila de `profiles.mjs` conserva la huella abreviada de la fuente y las coordenadas de los centros de las ruedas del lado más próximo a la cámara. Se mide sobre una vista de 800 px de ancho, con el origen en la esquina superior izquierda y conservando la relación de aspecto. La distancia entre centros se divide por el diámetro visible medio y se multiplica por el diámetro nominal medio de la sección del modelo. Se redondea a 5 cm tras promediar las vistas disponibles. Se agruparon los dos paquetes del VJM08.

La comparación de este mismo procedimiento con 29 batallas publicadas arrojó errores absolutos medios de 77 mm en 2016 y 44 mm en el grupo de 2017 a 2019. El máximo observado fue de 169 mm. Influyen el ángulo de cámara, la inclinación, el apoyo del neumático, la visión parcial de los bordes y la propia incertidumbre de las mediciones de prensa. Esta primera estimación se conserva para contrastar las proporciones. Las fichas de `dimensions` tienen prioridad en la fabricación actual.

## Medición por chasis

Cada año de `dimensions` guarda una ficha por versión. En `spec`, el par representa milímetros publicados e índice de la URL en `sources`. En `photo` se intercala el margen estimado en milímetros. En `nominal` quedan las cifras redondeadas, ambiguas o incompatibles con otras cotas, con su fuente y el motivo explicado en la ficha. `nominalF` y `nominalR` identifican la sección nominal Pirelli. Difieren del ancho exterior sobre llanta. Los límites de reglamento acotan la construcción y se distinguen de las medidas específicas. Los datos complementarios de las alas y estructuras comunes se guardan en `../aero`.

Los puntos de `anchors` se toman desde la esquina superior izquierda con una escala isótropa y la anchura `width` indicada. Cada grupo identifica la imagen por URL y prefijo de su huella. `gauge.mjs audit` reproduce con ellos las cotas calculadas y comprueba la correspondencia con los registros anuales, incluso sin conexión. `grid` permite repetir la lectura en la imagen original. `compare.mjs` compone el contraste de fotografías y renders que ya existan en la caché. Los dos últimos comandos requieren las imágenes privadas.

- En perfil se nivelan los centros de rueda y se calibra cada extremo por su radio visible. Se usa la media geométrica de las escalas al medir la batalla y se interpola la profundidad inversa para los voladizos. Si se ve el segundo buje de un eje se admite una corrección de paralaje para la nariz o la esquina de la placa. Las observaciones oblicuas conservan márgenes mayores. La placa trasera (`plateAft`) y la luz de lluvia (`rear`) pueden quedar en estaciones diferentes.
- La cota `topR` representa altura sobre asfalto. Cuando la imagen deja ver el borde recto del fondo, `stepLine` documenta dos puntos del escalón de 50 mm. Se estima la inclinación longitudinal en esa toma antes de trasladar las mediciones al plano de referencia de la malla. El campo `setup.floor` distingue ese nivel del suelo. Los montajes de carrera pueden variar con carga, combustible y velocidad.
- Las plantas de presentación se calibran por batalla o por los diámetros medidos localmente. Las vistas axiales usan una regla local de diámetro o dos cotas publicadas de vía para extrapolar la escala hasta el alerón. Las mediciones repetidas guardan la diferencia entre imágenes. El margen registrado expresa una estimación del error de lectura, perspectiva y configuración. No es una tolerancia de fabricación.

### Batalla común de los Mercedes W15 y W16

[Mark Hughes en Formula 1](https://www.formula1.com/en/latest/article/tech-analysis-how-mercedes-have-targeted-their-key-weaknesses-through-the.01qX10KtcigWQeyCCLAYvm) indica que Mercedes conservó la batalla, la posición del habitáculo y la caja de cambios de 2024 en el W16. La [ficha de Mercedes](https://www.mercedesamgf1.com/f1-w16-2025-technical-specifications) omite la distancia entre ejes. El [artículo 3.4.2 de la FIA](https://api.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=15) fija un máximo de 3.600 mm. Las lecturas originales de `dimensions` de 3.590 ± 135 mm para el W15 y 3.475 ± 110 mm para el W16 se solapan entre 3.455 y 3.585 mm. Los 3.575 mm considerados para ambos son una estimación dentro del solapamiento. Las fuentes consultadas no publican esa cifra como medida del fabricante.

Como contraste independiente, `scale` en el suplemento conserva los centros de rueda y los extremos horizontales de la goma en los archivos originales, medidos en píxeles desde la esquina superior izquierda. Se multiplica la distancia entre centros por el [diámetro nominal Pirelli de 720 mm](https://press.pirelli.com/a-look-into-the-future-of-formula-1-with-new-18-inch-tyres-for-2022-cars/) y se divide por la media geométrica de ambos diámetros aparentes. Sin aplicar el máximo reglamentario se obtienen 3.597 mm para [Hamilton en Silverstone](https://commons.wikimedia.org/wiki/File:2024_British_Grand_Prix,_Hamilton_(1).jpg) y 3.620 mm para [Antonelli en Suzuka](https://commons.wikimedia.org/wiki/File:2025_Japan_GP_-_Mercedes_-_Kimi_Antonelli_-_FP2.jpg). El segundo resultado excede el límite y muestra el sesgo posible de la lectura.

Para reproducir `sensitivityMm` se acorta la distancia entre centros 6 px y se amplían los dos diámetros 20 px, luego se invierten ambos ajustes. Esto equivale a variar cada centro 3 px sobre la línea entre ejes y cada borde horizontal 10 px. Es una prueba de sensibilidad al marcado. El escorzo, la deformación de la cubierta y el contraste de la goma contra el asfalto impiden distinguir unos pocos milímetros de batalla con estas fotos.

### Dimensiones y perfiles del monocasco y la tapa del motor

De los 93 chasis, doce tienen batalla publicada en `spec` y 81 usan la estimación de las fotos. En anchura hay 16 valores publicados, cinco fotográficos y 72 sin cota individual directa. En longitud hay siete valores publicados y cinco nominales. Para reconstruir el resto se suman la batalla y los dos voladizos efectivos. El extremo del ala delantera y la punta del morro se miden por separado. En algunos coches de 2015 y 2016 la punta sobresale del ala.

Los límites por época y enlaces a los reglamentos FIA están en [envelopes.json](../../envelopes.json). La anchura de referencia pasa de 1.800 mm en 2011 y 2015–16 a 2.000 mm en 2017–25 y 1.900 mm en 2026. Desde 2022 se distingue la envolvente de la carrocería del ancho de las ruedas montadas. La batalla máxima es de 3.600 mm en 2022–25 y de 3.400 mm en 2026. Una cota reglamentaria solo establece un límite y no aporta la medida de un chasis concreto.

Cada `loftGuide` de `dimensions/<año>.json` enlaza las fotografías de referencia mediante prefijos SHA-256 en `photos`, una fuente adicional en `comparison` y una interpretación de las formas en `note`. La distancia `xaAheadMm` sitúa la sección A-A por delante del eje delantero en esta reconstrucción. Se estiman tanto esa estación como la posición de C-C. En las formas anuales se usan dos sistemas de coordenadas.

- Del habitáculo al morro, `scuttleWidth` y `scuttleBottom` marcan la anchura del cierre y su cota inferior sobre el plano de referencia, en milímetros. En `chassisLoft` la primera columna avanza desde el cierre, en 0, hasta el eje delantero, en 1. Siguen la anchura completa, las alturas inferior y superior y el exponente de la sección. En el VJM10 de 2017, `stepTrace` sitúa cinco secciones adicionales por delante del eje en milímetros para formar el escalón antes de `noseRoot`.
- En la tapa del motor, las longitudes están en metros. Y avanza desde el eje trasero y Z se mide desde el asfalto. En `cowlTrace` se indican Y, cota inferior, cota superior, semianchuras baja, media y alta y peso de la corrección por altura del arco de seguridad. En `finTrace` se dibuja la aleta con Y, Z y ese mismo peso. El generador ajusta por separado los hombros y la aleta a sus límites en vista lateral. Para el W12, el AMR21, el FW43B y los 30 chasis de 2022–26, `plenumTrace` modela el resalte bajo la admisión mediante Y, altura central, ensanchamiento lateral y extensión por encima y por debajo del centro.

Desde `tools/assets/formula` se pueden comprobar los perfiles sin conexión, repetir el ajuste en Blender y superponer las secciones a las tomas originales.

```sh
python research/modern/profile_check.py --strict
blender --background --factory-startup --threads 1 --python-exit-code 2 --python research/modern/profile_check.py -- --strict --mesh 2021
node research/modern/forebody.mjs 2021 --width=680
node research/modern/forebody.mjs w16 --cover --width=850
```

La comprobación recorre las secciones de los tres niveles de detalle, los cambios de límite y los intervalos intermedios con un paso máximo de 4 mm. Compara proyecciones de altura, anchura y profundidad del monocasco y el morro con los artículos indicados en [profile_check.py](profile_check.py). Con `--mesh` primero se ajusta el coche completo en Blender, se comprueba la continuidad longitudinal de la tapa y se vuelve a construir el morro en cada nivel. Las proyecciones se refieren a las secciones de la piel exterior. Las entradas, las sujeciones y la estructura interna requieren otros controles.

El margen `corners` mide el espacio vertical que queda al alojar la sección transversal mínima entre las caras superior e inferior. Se usan los ángulos de muestreo de cada nivel de malla y se interpolan sus vértices entre secciones. El cálculo incluye los extremos de cada segmento y sus puntos de tangencia con los arcos. Así se detectan hombros que pierden demasiado volumen pese a conservar la anchura y la altura centrales.

- En 2011 y 2015–21, las secciones se interpolan desde un rectángulo de 450 × 400 mm con radios de 50 mm en B-B hasta otro de 300 × 275 mm con radios de 25 mm en A-A. Se aplica el artículo 15.4.4 de [2011](https://argent.fia.com/web/fia-public.nsf/2B2B158DE64879C7C12578C0004B1DF6/%24FILE/2011_F1__TECHNICAL_REGULATIONS_30-06-2011.pdf#page=49) y [2015–17](https://www.fia.com/sites/default/files/2017_technical_regulations_2017-03-09_1.pdf#page=72) y el artículo 15.4.3 de [2018–21](https://www.fia.com/sites/default/files/2021_formula_1_technical_regulations_-_iss_5_-_2020-06-19.pdf#page=81). En 2015–21 se limita además el techo estructural a 525 mm en A-A, con subida lineal hasta los 625 mm a 375 mm de distancia. La envolvente exterior del panel por encima de esa cota se mide aparte. En el FW33 y el MCL35 se reserva, por precaución, la profundidad máxima del canal de las crestas en toda la anchura.
- En 2022–26 se comparan las caras con los arcos de `RV-CH-FRONT-MIN` y las esquinas de 50 mm. Las secciones siguen el apéndice 1 §10 de [2022](https://api.fia.com/sites/default/files/fia_2022_formula_1_technical_regulations_-_issue_12_-_2022-06-29.pdf#page=144) a [2025](https://api.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=148) y el apéndice C2 §13 de [2026](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_17_-_2026-04-28.pdf#page=212). En 2026 se parte de las estaciones definidas respecto a C-C y se recorta en A-A.

Los exponentes de las superelipses controlan el redondeo de los hombros y la transición hacia la raíz del morro. En el VJM10 se conserva el redondeo de cada estación del escalón y se comprueba que `roundNose` no lo sustituya. El cálculo aproxima el redondeo longitudinal mediante cortes transversales independientes. No certifica la continuidad del volumen interior ni el espesor de las paredes. Un valor negativo de `corners` representa la falta de espacio vertical al intentar alojar esa sección en conjunto. No mide la desviación visible de la superficie respecto al coche real.

Los comandos de Node necesitan las imágenes privadas en la caché. Los mosaicos de perfil y planta quedan en `../.cache/formula/modern-qa`. La opción `--probe=<nombre>` usa el voladizo de construcción y la batalla del ajuste guardado por `probe.py`. Sin ella se dibujan las secciones de partida. En `--cover` se ven las líneas de la tapa y la aleta antes del ajuste a los límites reglamentarios. Las fotos sin ejes calibrados conservan su encuadre original y aparecen marcadas como `unscaled`.

### Morros y alerones de 2015 a 2021

Cada `noseGuide` remite al artículo y edición del reglamento FIA y a las vistas usadas para las secciones de la punta, el ensanchamiento y las patas. Las estaciones de `noseTrace` en la forma anual indican el retroceso desde la punta, la anchura total y las cotas inferior y superior desde el plano de referencia, en milímetros, seguidas del exponente de forma. La sección de enlace `noseRoot` se refiere a 150 mm por delante del eje. El borde del ala se comprueba por separado con el dibujo 7. Un labio de carbono, una abertura de refrigeración o una funda de la estructura de impacto pueden ocultar su contorno interno.

Desde `tools/assets/formula` y con el entorno de construcción de Blender instalado se pueden contrastar los tres niveles de detalle de los 61 morros de este grupo.

```sh
blender --background --factory-startup --python-exit-code 2 --python research/modern/nose_check.py -- --strict
```

El control mide el voladizo de la punta, la separación respecto a la sección central neutra del ala, las secciones a 50 y 150 mm y el crecimiento de área hacia el eje. Usa la envolvente externa del modelo sin carenados añadidos ni soportes. Las mediciones fotográficas y estos cálculos verifican la reconstrucción visual. No equivalen a planos de fábrica, un escaneado físico ni una homologación.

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
