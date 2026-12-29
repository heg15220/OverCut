# Monoplazas de F1 · punto de reanudación del 29 de diciembre de 2026

## Libreas alternativas de 1976 a 2026

Se trabaja en la rama `wp/urban-rebuild`, sobre la base `ae46eb67c`. El objetivo es que cada monoplaza mantenga su diseño, silueta y colores, con inscripciones comerciales ficticias y emblemas redibujados. El cambio abarca los 708 chasis de Studio y los 158 externos guardados, incluidas las tres variantes de archivo. Permanecen las autorías, las restricciones de uso y el estado de selección de cada modelo. Se mantienen los indicadores de compuesto y proveedor de las ruedas, la instrumentación, los dorsales y los nombres de los pilotos. Los 60 GLB sin decoración fija de Mi equipo se personalizan en ejecución y quedan intactos.

La [guía de trabajo y restauración](../../tools/assets/identity/README.md) describe la edición. El destino de los paquetes es la [Release privada de libreas](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261229-1976-2026-libreas). La copia anterior local está sellada en `outputs/OverCut-Libreas-20261229/backup/`, con 10.628 archivos y 34.555.902.644 bytes. Incluye GLB de Sketchfab, originales, conversiones, fuentes de trabajo, miniaturas y los manifiestos previos. Conservarla incluso después de publicar.

### Edición local y privada del 29 de diciembre

El primer commit de herramientas y diseños es `50acd6560`. La instalación usa `manager-assets.json` con versión `5679531e8d498db7` y `formula-assets.json` con versión `f371be69b791abd1`. El plan `installation.json` tiene SHA-256 `c099252dadee744b6fe4ebc11aeb103f8bd1f37dd588c782b47b173b66518c9d`. Para confirmar que esta es la copia activa, ejecutar `python tools/assets/identity/install.py check` en la raíz.

- 866 modelos físicos de 51 temporadas, 863 activos en el catálogo privado. Se mantienen archivados el McLaren de 1993 y el Ferrari de 2019 externos, además del Alfa Romeo de 2023 sin entrada en el catálogo. Las seis fichas externas de revisión conservan su estado.
- El plan incluye 3.416 GLB, 866 miniaturas y los dos manifiestos. Los siete archivos Web y los dos ZIP de texturas de la Release suman 7.811.074.155 bytes. Los modelos locales anteriores y los paquetes ya publicados permanecen separados.
- Studio registra 19.472 cambios de rótulo y 2.281 intervenciones en emblemas. Los externos usan 8.577 zonas sobre 611 texturas compartidas. Se compararon 4.330 pares de vistas antes y después y se verificó la carga WebGL de las 3.416 variantes. Las comprobaciones de integridad no certifican que cada microtexto se haya leído y sustituido.
- Las variantes para carrera conservan el límite individual de 8 MB. En 28 chasis externos la suma de los tres niveles sigue superándolo. Eran 29 en la instalación anterior. El total de los niveles de pista pasa de 3.505.976.504 a 3.568.764.652 bytes.

### Dónde retomar

1. Consultar el estado de instalación en la guía. Comparar los dos costados y el morro en `tools/assets/.cache/identity/gallery/{stock,stage}`. Priorizar las modificaciones de 1976–1990. Ya se revisaron las dos vistas laterales de 1994–1997 a escala de catálogo. Queda ampliar los detalles finos del capó, los pontones y los planos del alerón delantero.
2. Revisar recortes de las tapas de Brabham BT59Y y Coloni C4 de 1991, Footwork A11C, Jordan 192 y 194 y Larrousse LH94. Ajustar la tipografía SAVOR en los Jordan de 1992 a 1994 y la K de las derivas y el morro del Tyrrell 020 de 1991. Hay recortes heredados de los atlas originales. Conservar la geometría y corregir el área rotulada.
3. Terminar la segunda lectura de los rótulos secundarios de 2002–2007. Las zonas principales ya están en `zones/v10-*.txt`. Consultar `tools/assets/.cache/identity/review-open.json` y contrastar sobre el mapa original los identificadores 0478–0784, en especial 0511, 0530, 0636, 0638, 0639, 0643, 0692, 0694, 0709, 0710, 0728, 0729, 0740 y 0756. Los resultados incluyen falsos positivos de nombres, avisos de seguridad y botones.
4. Verificar de cerca las zonas ajustadas de 2008–2014 y las inscripciones más pequeñas de 2021–2026. En 1335 quedan píxeles bajo la línea secundaria de la segunda banda azul inclinada. Revisar también el panel B&H de Jordan 1997, la parte superior de los Minardi de 1994 y el texto de Pacific 1995. El Mercedes de 2010 externo ya carecía de parte de los pontones y de la tapa del motor. El cambio de librea conserva esa geometría. En el Ferrari de 2019 archivado se corrige la transparencia de la pintura que mostraba el lado opuesto.

Requisitos de referencia en el [SRS](SRS.md), apartados 3.3, 7.2 y 7.3, RF-3D-01/02/04/05/06 y RNF-02/03/04, y [ADR-001](ADR-001-pila-3d.md).

## Actualización del 17 de diciembre

El catálogo con huella `3bd69eab0876d8f0` completa las 51 temporadas entre 1976 y 2026. Añade 281 chasis propios en 172 combinaciones de temporada y equipo. Los 427 registros propios anteriores mantienen sus archivos y ajustes. Se comprobaron los 1.124 GLB nuevos instalados en WebGL y se simularon los 156 grandes premios de las diez temporadas incorporadas. Las dimensiones de estas variantes son estimaciones visuales. La [guía de instalación](../../tools/assets/formula/README.md) distingue la actualización de la instalación completa.

El código de la ampliación se distribuye con el archivo `OverCut-Manager-Codigo-3bd69eab0876d8f0.zip` para la base `82548ffbe`. Los apartados siguientes describen la entrega anterior.

## Objetivo y alcance

Mejorar los monoplazas nuevos del Manager de 1976, 1986 y de 1988 a 2026 a partir de sus dimensiones, reglamentos y fotografías de época. El objetivo visual es reproducir la caída entre el habitáculo y la punta, el volumen de la tapa motor, los alerones, las ruedas y la decoración de cada variante. Se conservan los coches que ya estaban modelados, los cascos y el cálculo de la simulación.

El plan aplica [SRS, apartados 7.2 y 7.3](SRS.md) y [ADR-001](ADR-001-pila-3d.md). RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05 y RF-3D-06 cubren la representación y sus vistas. RNF-02, RNF-03 y RNF-04 guían los controles de integración, peso y rendimiento.

## Studio 6 · modelos publicados

La [galería de cuatro coches](../../outputs/OverCut-F1-1988-2026/index.html#studio-6) reúne los archivos de Blender, GLB y vistas de la edición local con huella `0eaf63d3201f4f07`. En el [comparador](../../outputs/OverCut-F1-1988-2026/comparar.html#2007-mclaren-mp4-22,frontwing) se pueden contrastar los dos frontales con Studio 5.

| Coche | Configuración y trabajo realizado |
|---|---|
| [W12](../../tools/assets/formula/research/pair/W12.md) | Presentación de 2021. Punta, bandeja, soportes, cinco planos, ajustadores y pintura. |
| [MP4-22](../../tools/assets/formula/research/pair/MP422.md) | Frontal abierto de 2007, sin puente. Doble flap rojo, perfil en cuchara, conducto y soportes curvos. |
| [SF90](../../tools/assets/formula/research/pair/SF90.md) | Barcelona 2019. Reconstrucción propia del dorsal 5. |
| [MP4/8](../../tools/assets/formula/research/pair/MP48.md) | Mónaco 1993. Reconstrucción propia del dorsal 8. El perfil fotográfico da 4187 mm de longitud frente a los 4420 nominales. Se han mantenido los voladizos observados y los 2902 mm de batalla. |

Se sustituyeron las entradas de Ferrari 2019 y McLaren 1993 en la selección de carrera, expositor y créditos. Los ficheros originales y su índice permanecen aparte. Hay 427 coches propios activos y 155 anteriores, con tres estudios fuera de parrilla. Se mantienen los cascos y la simulación.

Pasaron 22 pruebas del generador y 82 del frontend. Las tres resoluciones de carrera de los cuatro coches pasaron la inspección geométrica estricta. Se probaron los 16 GLB instalados en WebGL con piloto y se cotejaron las huellas SHA-256 de los ficheros servidos por el frontend. La [entrega privada Studio 6](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261216-1976-2026-studio-6) incluye Studio 5, los 20 paquetes y cinco archivos de inventario y verificación. Se cotejaron las 25 huellas SHA-256 con GitHub y los 1708 GLB de los paquetes Web con el índice. El código de integración sigue en el espacio de trabajo local.

## Studio 5 · trabajo local anterior

Esta revisión abarca **236 escenas**. La [galería de novedades](../../outputs/OverCut-F1-1988-2026/index.html#studio-5) separa esta selección del resto de la colección. Se mantiene la ruta histórica de salida, con un directorio por año para los coches de competición y otro para los estudios.

El índice local `studio-5` tiene huella `7b9fd04607046145`. Para los 233 modelos de competición de esta entrega se instalaron 932 GLB y 233 miniaturas. La carpeta de salida reúne también los 236 archivos de Blender y sus GLB de máxima geometría. Pasaron 21 pruebas del generador y 51 del frontend. En el navegador se comprobó el filtro de la galería, la comparación de ediciones y la escala del P34.

| Grupo | Escenas | Cambios principales |
| --- | ---: | --- |
| [McLaren MP4-22 y Mercedes W12](../../tools/assets/formula/research/pair/README.md) | 2 | Puente del ala delantera, aletas y paneles laterales del McLaren. Volumen y aberturas del capó, aletas de admisión, retrovisores y decoración del Mercedes. |
| [1988 a 1996](../../tools/assets/formula/research/front76/README.md) | 187 | Morros, alerones, soportes y detalles de época. Se mantienen aparte el FIRST F189 y los estudios March CG911C y Larrousse LH95. |
| [1976](../../tools/assets/formula/research/heritage/1976.json) | 29 | Frentes de cuña y de pala, pórticos, admisiones, motores descubiertos, transmisiones y escapes. El Tyrrell P34 lleva dos ejes delanteros directrices. |
| [1986](../../tools/assets/formula/research/heritage/1986.json) | 18 | Pontones, refrigeración y carrocerías de los turbo, incluido el perfil bajo del Brabham BT55. |

Hay 233 entradas de competición en esta revisión y tres escenas fuera de parrilla. El catálogo completo reúne 425 modelos propios de competición y 157 originales protegidos, en 41 temporadas. Las temporadas de 1977 a 1985 y 1987 no figuran en el catálogo. En 1989, 2015 y 2017 hay escenas para la galería y falta el paquete de temporada jugable.

### Pruebas manuales y límites

- En el Manager, abrir el coche en la temporada y equipo correspondientes. Para ver una evolución distinta, usar «Ver otro chasis de la temporada». En Ferrari 1976 el 312T original sigue como principal y el 312T2 se elige con el selector. En Tyrrell 1976 el P34 es el principal.
- Comparar el [ala del MP4-22](../../outputs/OverCut-F1-1988-2026/comparar.html#2007-mclaren-mp4-22,frontwing), la [tapa del W12](../../outputs/OverCut-F1-1988-2026/comparar.html#2021-mercedes-f1-w12,engine) y las [distancias entre ejes del P34](../../outputs/OverCut-F1-1988-2026/medidas.html#1976-tyrrell-p34,1976-mclaren-m23d,side). Las capturas del cargador corresponden a los dos coches de Hamilton, al P34 y al BT55. No se ha realizado una prueba de conducción de toda la flota.
- En las [fichas de 1976 y 1986](../../tools/assets/formula/research/heritage/README.md) se distinguen 29 batallas de referencia y 18 estimadas. Las vías de 34 chasis se derivan de las tablas de CSCRA a escala 1/32. Las secciones de carrocería, zonas ocultas y decoraciones se reconstruyen con las imágenes disponibles. La tabla de mediciones de Studio 2 sigue siendo histórica.
- Se conservan los cascos y el comportamiento del motor de carrera. Para el P34, las dos ruedas delanteras en cada costado comparten tiempos de servicio y la entrada de suspensión. Las seis ruedas tienen pivotes y radios de rodadura propios. La representación de los dos ejes delanteros se prueba en `assetCar.test.js` y `pitCrew.test.js`.
- La última distribución remota es Studio 4. Para una entrega nueva, usar la [guía del generador](../../tools/assets/formula/README.md) y `installed_release.py all`. La primera serie de paquetes de Studio 5 reúne 1976 y 1986. Conservar las vistas anteriores de `studio-4-comparison` junto a las cachés de las otras ediciones.

## Historial de Studio 4

Se integraron **93 de 93 monoplazas propios de 1998 a 2009** en la rama `wp/overtake-ai`. Esta entrega reúne en una sola [Release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261216-1976-2026-studio-4) los archivos de los coches instalados, los originales de años anteriores y los tres niveles del coche de seguridad. El [índice del Manager](../../overcut/frontend/src/modules/overcutManager/data/formula-assets.json) identifica la edición `studio-4` con huella `b21023abbe4789cd`. El [inventario de descarga](validation/monoplazas-distribucion-studio-4.json) recoge el tamaño y el contenido de cada paquete.

Se mantienen los coches originales, incluidos los 53 del periodo usados como referencia, los 91 monoplazas modernos de Studio 3, los cascos y los recursos de neumáticos por época. Las modificaciones afectan al modelo visual y a su ajuste en el juego. Esta revisión no modifica el código de simulación ni el formato de las partidas guardadas.

### Qué se ha reconstruido

| Periodo | Chasis propios por año | Total |
| --- | --- | ---: |
| 1998–2001 | 10, 10, 11 y 11 | 42 |
| 2002–2005 | 3, 11, 11 y 5 | 30 |
| 2006–2009 | 3, 11, 2 y 5 | 21 |

- El [morro y la transición desde el habitáculo](../../tools/assets/formula/research/nose98/README.md) definen el apoyo de los [alerones delanteros](../../tools/assets/formula/research/wing98/README.md). Cada variante tiene secciones, soportes y apéndices propios. La generación contempla el cambio de anchura y altura del ala de 2009.
- Los [pontones](../../tools/assets/formula/research/side98/README.md) incorporan bocas de refrigeración, deflectores, contornos del fondo y salidas según la temporada. La [admisión y la tapa motor](../../tools/assets/formula/research/upper98/README.md) se coordinan con los [alerones traseros, escapes y difusor](../../tools/assets/formula/research/rear98/README.md).
- Las [suspensiones y los retrovisores](../../tools/assets/formula/research/links98/README.md) parten de las posiciones del morro, la rueda y el piloto. La última exportación sitúa los anclajes posteriores sobre el cárter de la caja y separa el recorrido de los tirantes del palier, el escape bajo y el difusor.
- La [instrumentación](../../tools/assets/formula/research/instruments98/README.md) distingue las pantallas fijas de las que giran con el volante. Hay 36 volantes con foto directa, 17 con referencias parciales y 40 reconstruidos por analogía. Se documentan las hipótesis en las fichas. Para piezas ocultas y especificaciones que cambian entre grandes premios, la precisión queda limitada por las fuentes disponibles.

### Instalación y continuación

1. Para restaurar los coches descarga los **cinco ZIP Web**, el ZIP `Originales` y el ZIP `Safety-Car` de Studio 4. Extrae los siete en `overcut/frontend/public/manager-assets/` con las rutas internas intactas. Usa los índices de esta revisión. No hace falta superponer archivos de Studio 2 o 3. Consulta [las instrucciones de distribución](../../tools/assets/formula/README.md) para localizar las escenas editables y los GLB sin empaquetar.
2. Para revisar los cambios abre [el Manager](http://127.0.0.1:3000/careerMode/manager) con los servicios locales iniciados o abre la [galería local](../../outputs/OverCut-F1-1988-2026/index.html). El [comparador](../../outputs/OverCut-F1-1988-2026/comparar.html) usa los renders disponibles de cada edición. Mantén las carpetas `build`, `studio-2-comparison`, `studio-3-comparison` y `check` de `tools/assets/.cache/formula/` si necesitas las vistas anteriores.
3. **La última exportación queda para pruebas manuales.** Durante el desarrollo se probó en el cargador del Manager una versión previa de los 372 GLB con el piloto. Las pruebas corresponden a versiones intermedias. Se omitió la pasada final de geometría y carga en Three.js. La tabla `monoplazas-medidas.csv` y los resultados de Studio 2 describen aquella versión. Los perfiles de prueba del piloto, las fotos de investigación y los archivos temporales se guardan por separado.
4. Si hay una discrepancia visual, registrar temporada, equipo, chasis, variante y cámara. Partir de la [ficha del chasis](../../tools/assets/formula/research/chassis/README.md) y de las imágenes de la [temporada](../../tools/assets/formula/research/v10/README.md). Ajustar la ficha del componente y regenerar las variantes afectadas. Conservar los niveles de detalle, los anclajes, la pintura y la calibración del puesto de pilotaje al actualizar el índice.

## Historial de Studio 3

La [entrega incremental de 2015–2026](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-2015-2026-studio-3) corresponde al [código 32f8b6c5c](https://github.com/heg15220/OverCut/commit/32f8b6c5cf9e7562d5c39e89080005778c21ef9b) y a la huella `9f904e620f4160cf`. Sobre Studio 2 actualizó 61 chasis de 2015–2021 y 30 de 2022–2026. El paquete WIP de 1998–2009 contenía solo escenas de ensayo. Studio 4 sustituye ese trabajo parcial en los doce años.

- Morros, alerones delanteros, pontones, deflectores, suelo y pintura revisados por chasis según la época. Los 61 modelos desde 2018 tienen carenado del halo y posición del piloto propios. En las 244 combinaciones de GLB de estos 61 modelos la posición bajó entre 50,98 y 80,96 mm. Los mínimos medidos son 19,76 mm bajo el arco y 3,75 mm respecto a la línea de control al girar el casco. Son comprobaciones del modelo visual, sin homologación ni exactitud de CAD.
- Verificados los recibos del cargador WebGL, los cuatro niveles de cada coche y las vistas de piloto. Pasaron 278 pruebas en 22 suites del Manager y 16 pruebas de geometría.

## Historial de Studio 2

- Rama `wp/overtake-ai`. El [índice de aquella revisión](https://github.com/heg15220/OverCut/blob/06a6ec9bdcd657bca3ca8ffff6e853fbf30fb5af/overcut/frontend/src/modules/overcutManager/data/formula-assets.json) corresponde a `studio-2` con huella `9d7d47f2555a313c`. La [entrega privada Studio 2](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-1988-2026-studio-2) agrupa cinco ZIP Web, cinco Blender, cinco GLB, el índice, el informe y la lista de SHA-256. Los ficheros pesados y las fotos de investigación quedan fuera del Git de código.
- Hay 531 entradas de competición entre las 39 temporadas, con 66 combinaciones de equipo y año que admiten varias versiones. Se preservan los 153 originales y se instalaron 378 coches nuevos. El FIRST F189 de 1989 es un prototipo y el March CG911C de 1993 y el Larrousse LH95 de 1995 son estudios hipotéticos. Los tres se pueden revisar fuera de la parrilla.
- Las 381 escenas nuevas se reparten entre 174 de [1988–1995](../../tools/assets/formula/research/classic/README.md), 114 de [1996–2009](../../tools/assets/formula/research/v10/README.md) y 93 de [2011 y 2015–2026](../../tools/assets/formula/research/modern/README.md). En 2010 y 2012–2014 ya estaban cubiertos todos los chasis de competición. Los 15 coches modernos que faltaban en la revisión anterior ya tienen ficha. Hay 35 módulos anuales de pintura.
- Todos tienen secciones propias del monocasco, arranque y recorrido del morro y tapa motor. Se ajustaron las uniones y la curvatura longitudinal, las esquinas de los monocascos, los perfiles y las placas de los alerones, los pontones y los alojamientos del piloto. Cuatro clásicos tienen colectores y trompetas individualizados con el motor descubierto. Se ajustaron las decoraciones, el proveedor y la banda de rodadura por época, los pivotes de DRS y los elementos delanteros móviles de 2026.

### Evidencia y límites de Studio 2

Las [notas de medición](../../tools/assets/formula/research/aero/README.md) explican cómo distinguir la anchura total de la parte regulada. Los límites de una época se comprueban en el plano aplicable. La batalla y los dos voladizos determinan el largo si falta una medida fiable. La [tabla de las 381 escenas](validation/monoplazas-medidas.csv) incluye seis estaciones de altura y anchura de la tapa y separa dato publicado, derivación, observación visual, nominal descartado y reconstrucción.

| Cota en los 378 de competición | Publicada | Derivada | Visual | Nominal sin imponer | Reconstruida |
| --- | ---: | ---: | ---: | ---: | ---: |
| Largo | 125 | 1 | 0 | 9 | 243 |
| Ancho | 98 | 1 | 5 | 7 | 267 |
| Batalla | 263 | 6 | 109 | 0 | 0 |

Hay 76 chasis con las tres cotas publicadas. El resto combina fuentes. La envergadura de las alas se estima sobre fotografías con referencia a las guías de construcción y a los límites de su año. El origen y el margen figuran en las fichas. Para los Mercedes W15 y W16 se eligieron 3.575 mm de batalla común como estimación. [Formula 1 confirma la continuidad de la batalla y la posición del piloto](https://www.formula1.com/en/latest/article/tech-analysis-how-mercedes-have-targeted-their-key-weaknesses-through-the.01qX10KtcigWQeyCCLAYvm), sin publicar ahí la cifra exacta.

La precisión de exportación mide la diferencia entre Blender y los ficheros del juego. Para justificar fidelidad milimétrica al vehículo real harían falta planos de fábrica, escaneos o mediciones equivalentes. En la documentación se distinguen los detalles visibles y las inferencias. Quedan los siguientes puntos abiertos para futuras fuentes.

- Faltan perfiles laterales calibrados de la configuración exacta del Tyrrell 017B, el Benetton B189B y el Onyx ORE-1 de 1990. Para el Benetton se utilizó la hipótesis de 2.690 mm y se conserva la alternativa de 2.851 mm.
- La vista posterior directa del Forti FG03 sigue sin identificación segura. Hay vistas oblicuas de la zaga. La vista superior del VJM08 inicial es elevada y oblicua. Conviene buscar una cenital perpendicular antes de sustituir las cotas.
- El color y el patrocinio dependen de la carrera. Se contrastaron, entre otros, el carbono de la punta del VJM08 inicial y el interior de las placas traseras del MR03B. El VJM08B conserva la decoración de su morro de dos conductos.

### Comprobaciones de Studio 2

| Control | Resultado |
| --- | --- |
| Geometría previa en Blender | 1.143 comprobaciones válidas en los tres niveles de 381 escenas. |
| Secciones modernas | 279 controles de monocasco y tapa y 183 de morro para 2015–2021. |
| GLB en el cargador del Manager | 1.524 archivos distintos probados antes y después de la instalación. 1.512 son de competición y 12 de estudio. |
| Instalación | 1.512 GLB y 378 miniaturas. La exposición tiene un atlas de 4.096 px propio. Los 738 archivos anteriores y su manifiesto conservaron sus huellas. |
| Entrega de carrera | El mayor conjunto de tres niveles ocupa 6.807.052 bytes. El límite local es de 8.000.000. |
| Exportación | Desplazamiento máximo de 0,0736 mm en el morro y 0,0737 mm en la tapa por compresión. La mayor variación de longitud entre niveles es de 1,82 mm. |
| Regresión | 13 pruebas de geometría y 281 pruebas de 24 suites del Manager superadas. Se incluyeron las simulaciones de solapamiento de 1988 y 2024. |
| Visores | 381 fichas, 1.907 enlaces locales verificados, 16 vistas estándar y cuatro encuadres adicionales. Se comprobaron anchos hasta 320 px. |

Las dos pruebas de boxes `pitPathAudit.test.js` y `pitHooks.contract.test.js` fallaban también en `c3cd942c7` y el usuario pidió dejarlas en pausa. No forman parte de estas 24 suites.

### Cómo se preparó Studio 2

1. Abrir la [galería local](../../outputs/OverCut-F1-1988-2026/index.html), el [comparador a escala](../../outputs/OverCut-F1-1988-2026/medidas.html) o [el antes y después](../../outputs/OverCut-F1-1988-2026/comparar.html). Para los ángulos de las referencias hay accesos al [Ferrari F2004M](../../outputs/OverCut-F1-1988-2026/comparar.html#2005-ferrari-f2004m,match-f2004m), [RB5](../../outputs/OverCut-F1-1988-2026/comparar.html#2009-red-bull-rb5,match-rb5) y [W12](../../outputs/OverCut-F1-1988-2026/comparar.html#2021-mercedes-f1-w12,match-w12f). Las páginas necesitan las carpetas de producción locales. El [resumen de secciones](validation/monoplazas-secciones.png) sí se incluye en el repositorio.
2. En un equipo nuevo, seguir [las instrucciones de instalación y generación](../../tools/assets/formula/README.md). Para jugar bastan los cinco ZIP Web junto con los activos previos. La caché `tools/assets/.cache/formula/build/` contiene las escenas de Studio 2 y `check/` los renders anteriores. Comprobar los puertos antes de arrancar los servicios para una prueba manual.
3. Ante otra corrección registrar coche, variante, fecha de la foto, vista y margen de medida. Cambiar primero la ficha o el módulo de pintura y regenerar todos los chasis afectados. Repetir las mediciones y las pruebas de carga antes de publicar una nueva edición. Mantener el manifiesto original y los cascos intactos.
4. Si hay que recuperar la [vista previa](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261213-1988-2026-preview), su código está en [87ebf3e26](https://github.com/heg15220/OverCut/commit/87ebf3e267cd2a8ce01b078f9a1a38f08e6b8bbc) y su índice es `897be655049a6eb0`. El borrador parcial del día 14 es anterior al lote completo. El trabajo independiente de circuitos continúa en [el registro del Atlas](ATLAS-REANUDAR.md).
