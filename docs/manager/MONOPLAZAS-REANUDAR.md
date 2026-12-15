# Monoplazas de F1 · punto de reanudación del 15 de diciembre de 2026

## Objetivo y alcance

Mejorar los monoplazas nuevos del Manager entre 1988 y 2026 a partir de sus dimensiones, reglamentos y fotografías de época. El objetivo visual es reproducir la caída entre el habitáculo y la punta, el volumen de la tapa motor, los alerones, las ruedas y la decoración de cada variante. Se conservan los coches que ya estaban modelados, los cascos y el cálculo de la simulación.

El plan aplica [SRS, apartados 7.2 y 7.3](SRS.md) y [ADR-001](ADR-001-pila-3d.md). RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05 y RF-3D-06 cubren la representación y sus vistas. RNF-02, RNF-03 y RNF-04 guían los controles de integración, peso y rendimiento.

## Último cierre · Studio 3 incremental

**Retomar por los 93 chasis nuevos de 1998 a 2009.** El usuario aprobó la mejora visual moderna y pidió aplicar el mismo trabajo a esos doce años. Dejó la sesión en pausa para guardar y subir lo hecho. No sustituir los 153 modelos originales ni editar los cascos o los neumáticos históricos. Mantener el trabajo en la rama `wp/overtake-ai`. Las pruebas de boxes indicadas al final siguen en pausa.

### Disponible en el juego

- La [entrega privada Studio 3](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-2015-2026-studio-3) es **incremental**. Su base es [Studio 2](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-1988-2026-studio-2), código `06a6ec9bd`. Para una instalación desde cero, extraer primero los cinco ZIP Web de Studio 2 en `overcut/frontend/public/manager-assets/` y superponer los dos ZIP Web de Studio 3 en esa misma carpeta. Conservar los activos originales del Manager. Usar el índice de este commit, `studio-3` con huella `9f904e620f4160cf`.
- Cambiaron **91** de los 378 modelos instalados. Son 61 de 2015–2021 y 30 de 2022–2026. El resto de los 378 conserva sus ficheros de Studio 2. Se han contrastado los 364 GLB y 91 PNG servidos por el frontend local por SHA-256. Los 738 ficheros originales y su manifiesto superan el control de integridad. El código de preparación de la siguiente edición ha seguido evolucionando después de instalar los 91. Los binarios publicados corresponden a los instalados.
- Los dos ZIP Blender contienen 91 escenas editables y los dos ZIP GLB contienen sus 273 niveles sin empaquetar. Los tres ZIP Renders contienen vistas y recibos de exportación. El ZIP WIP de 1998–2009 guarda 16 escenas de ensayo de la admisión y vistas de trabajo. **No instalar WIP.** `SHA256SUMS.txt` identifica los 12 ficheros de la entrega. `checkpoint.json` conserva la relación de las dos huellas, versiones de entrada y recibos. `checkpoint.py` verifica y empaqueta los seis ZIP principales a partir de la instalación y de los recibos de WebGL. Las capturas y ensayos se archivaron aparte.
- Morros, alerones delanteros, pontones, deflectores, suelo y pintura revisados por chasis según la época. Los 61 modelos desde 2018 tienen carenado del halo y posición del piloto propios. En las 244 combinaciones de GLB de estos 61 modelos la posición bajó entre 50,98 y 80,96 mm. Los mínimos medidos son 19,76 mm bajo el arco y 3,75 mm respecto a la línea de control al girar el casco. Son comprobaciones del modelo visual, sin homologación ni exactitud de CAD.
- Verificados los recibos del cargador WebGL, los cuatro niveles de cada coche y las vistas de piloto. Pasaron 278 pruebas en 22 suites del Manager y 16 pruebas de geometría. El informe de 381 escenas y los visores enlazados más abajo siguen siendo los de Studio 2 hasta regenerar el conjunto.

### Estado de la reconstrucción de 1998–2009

Ninguno de los 93 chasis ha sustituido aún su GLB jugable. La [investigación de los chasis](../../tools/assets/formula/research/chassis/README.md) documenta las referencias de Sketchfab y las secciones de contraste. Se conservan las fotos y diagnósticos en caché local, fuera de Git y de los paquetes distribuidos. Las dimensiones de detalle estimadas deben revisarse a partir de las fotos de la variante, el eje de rueda y las restricciones del año.

| Conjunto | Punto alcanzado | Siguiente paso |
| --- | --- | --- |
| Admisión, tapa motor y cámaras | `upper98.py` y fichas de 93 coches, conectados en `shell.py`. En aislamiento pasaron 279 pruebas de visibilidad y espacio con el casco. | Repetir `research/upper98/check.py` tras integrar el resto. Revisar aletines y anclaje de cámara. |
| Alerón delantero | `wing98.py`, `mount98.py`, `tips98.py` y 67 fichas de 1998–2004. Pasaron 201 casos aislados. Pintura 2005–06 adelantada. | Empezar por el Ferrari F2004M de 2005. Faltan 26 coches, el verificador y las notas. Al completar, conectar `wing98.front(d)` desde `wings.frontwing` y eliminar los caminos antiguos del FW26 y RB5 sin duplicar apéndices. |
| Morro | `nose98.py` y 24 fichas de 2004–06 y 2009. Primera inspección en Blender de 16. | Revisar el RB1 y el TF106B, añadir aletines y cámara. Completar 2007–08 y después 1998–2003, 69 formas. Activar `nose98.nose(d)` desde `shell.nose_shell` al completar las fichas. |
| Pontones y deflectores | `side98.py` y 20 fichas de 1998–99. Revisar dos avisos tras los últimos cambios en las salidas del F399 y el AP02. | Continuar en 2000, con 73 chasis pendientes. Conectar suelo, estaciones, sección, pontón y escapes en `flanks.py`, los elementos laterales en `wings.flow_devices` y retirar las duplicaciones en `paint/v10/bodywork.py`. |
| Conjunto trasero | 93 fichas en `research/rear98`. `rear98.py` contiene una primera versión de perfiles, placas y ranuras, sin ensamblaje ni validación. Clasificación de escapes corregida en el A22, BAR 003, B201 y MP4-16. | Acabar las uniones, refuerzos, soportes, UV, fijaciones y 29 salidas bajas. Verificar límites por época, área lateral descontando ranuras, huecos y contacto de las puntas. Conectar a `rearfoil.rear` y `flanks.plumbing` al superar pruebas. |

Tomar como referencia [el análisis técnico de los escapes](https://scarbsf1.wordpress.com/2011/06/17/history-periscope-exhausts/) y el [reglamento FIA de 2009](https://argent.fia.com/web/fia-public.nsf/E280B4702B22A1E9C125753C0056FF76/%24FILE/Formula%20One%20Technical%20regulations%20Sum.pdf). El cambio de 2009 requiere recalcular vano, altura y anclajes. En `rear98` las estaciones se miden en milímetros desde el eje trasero. El campo `outlet` define semiseparación, distancia a popa, altura inicial, diámetro y ángulo en grados.

### Cómo reanudar Studio 3

1. Trabajar desde `tools/assets/formula/`. Las cachés de `../.cache/formula/` incluyen `qa-98/`, `wing15-qa/`, `side98-qa/`, `nose98-qa/handover.json`, `sketchfab-study/` y `studio-2-comparison/`. La carpeta `build/` de esa caché contiene los 91 modernos instalados y los chasis anteriores. Preservarla hasta preparar el siguiente lote. Las escenas del ZIP WIP solo sirven de muestra.
2. Continuar en paralelo por grupos, activar cada ruta únicamente para 1998–2009 y registrar los nuevos módulos y datos por coche en `series.visual_hash`. Dejar intactos los años no afectados. Hacer pruebas en Blender a tres niveles y comparar perspectivas con las referencias antes de sustituir un coche.
3. Volver a exportar con el generador final los 93 históricos y los modernos con refinamientos posteriores a su instalación. Verificar las firmas de los restantes y conservar sus binarios si siguen vigentes. Usar `probe.py --strict` en los tres niveles, `smoke.mjs` con piloto y vistas hero, eye, profile y visor, y `fleet_check.py` antes y después de instalar. Actualizar los informes y la galería. Publicar una nueva entrega sin sobrescribir este punto de recuperación.

## Historial de Studio 2

- Rama `wp/overtake-ai`. El índice [formula-assets.json](../../overcut/frontend/src/modules/overcutManager/data/formula-assets.json) corresponde a `studio-2` con huella `9d7d47f2555a313c`. La [entrega privada Studio 2](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261215-1988-2026-studio-2) agrupa cinco ZIP Web, cinco Blender, cinco GLB, el índice, el informe y la lista de SHA-256. Los ficheros pesados y las fotos de investigación quedan fuera del Git de código.
- Hay 531 entradas de competición entre las 39 temporadas, con 66 combinaciones de equipo y año que admiten varias versiones. Se preservan los 153 originales y se instalaron 378 coches nuevos. El FIRST F189 de 1989 es un prototipo y el March CG911C de 1993 y el Larrousse LH95 de 1995 son estudios hipotéticos. Los tres se pueden revisar fuera de la parrilla.
- Las 381 escenas nuevas se reparten entre 174 de [1988–1995](../../tools/assets/formula/research/classic/README.md), 114 de [1996–2009](../../tools/assets/formula/research/v10/README.md) y 93 de [2011 y 2015–2026](../../tools/assets/formula/research/modern/README.md). En 2010 y 2012–2014 ya estaban cubiertos todos los chasis de competición. Los 15 coches modernos que faltaban en la revisión anterior ya tienen ficha. Hay 35 módulos anuales de pintura.
- Todos tienen secciones propias del monocasco, arranque y recorrido del morro y tapa motor. Se ajustaron las uniones y la curvatura longitudinal, las esquinas de los monocascos, los perfiles y las placas de los alerones, los pontones y los alojamientos del piloto. Cuatro clásicos tienen colectores y trompetas individualizados con el motor descubierto. Se ajustaron las decoraciones, el proveedor y la banda de rodadura por época, los pivotes de DRS y los elementos delanteros móviles de 2026.

## Evidencia y límites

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

## Comprobaciones para esta entrega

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

## Cómo se preparó Studio 2

1. Abrir la [galería local](../../outputs/OverCut-F1-1988-2026/index.html), el [comparador a escala](../../outputs/OverCut-F1-1988-2026/medidas.html) o [el antes y después](../../outputs/OverCut-F1-1988-2026/comparar.html). Para los ángulos de las referencias hay accesos al [Ferrari F2004M](../../outputs/OverCut-F1-1988-2026/comparar.html#2005-ferrari-f2004m,match-f2004m), [RB5](../../outputs/OverCut-F1-1988-2026/comparar.html#2009-red-bull-rb5,match-rb5) y [W12](../../outputs/OverCut-F1-1988-2026/comparar.html#2021-mercedes-f1-w12,match-w12f). Las páginas necesitan las carpetas de producción locales. El [resumen de secciones](validation/monoplazas-secciones.png) sí se incluye en el repositorio.
2. En un equipo nuevo, seguir [las instrucciones de instalación y generación](../../tools/assets/formula/README.md). Para jugar bastan los cinco ZIP Web junto con los activos previos. La caché `tools/assets/.cache/formula/build/` contiene las escenas de Studio 2 y `check/` los renders anteriores. Comprobar los puertos antes de arrancar los servicios para una prueba manual.
3. Ante otra corrección registrar coche, variante, fecha de la foto, vista y margen de medida. Cambiar primero la ficha o el módulo de pintura y regenerar todos los chasis afectados. Repetir las mediciones y las pruebas de carga antes de publicar una nueva edición. Mantener el manifiesto original y los cascos intactos.
4. Si hay que recuperar la [vista previa](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261213-1988-2026-preview), su código está en [87ebf3e26](https://github.com/heg15220/OverCut/commit/87ebf3e267cd2a8ce01b078f9a1a38f08e6b8bbc) y su índice es `897be655049a6eb0`. El borrador parcial del día 14 es anterior al lote completo. El trabajo independiente de circuitos continúa en [el registro del Atlas](ATLAS-REANUDAR.md).
