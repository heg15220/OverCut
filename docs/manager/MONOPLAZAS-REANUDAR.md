# Monoplazas de F1 · punto de reanudación del 15 de diciembre de 2026

## Objetivo y alcance

Mejorar los monoplazas nuevos del Manager entre 1988 y 2026 a partir de sus dimensiones, reglamentos y fotografías de época. El objetivo visual es reproducir la caída entre el habitáculo y la punta, el volumen de la tapa motor, los alerones, las ruedas y la decoración de cada variante. Se conservan los coches que ya estaban modelados, los cascos y el cálculo de la simulación.

El plan aplica [SRS, apartados 7.2 y 7.3](SRS.md) y [ADR-001](ADR-001-pila-3d.md). RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05 y RF-3D-06 cubren la representación y sus vistas. RNF-02, RNF-03 y RNF-04 guían los controles de integración, peso y rendimiento.

## Estado de Studio 2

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

## Cómo continuar

1. Abrir la [galería local](../../outputs/OverCut-F1-1988-2026/index.html), el [comparador a escala](../../outputs/OverCut-F1-1988-2026/medidas.html) o [el antes y después](../../outputs/OverCut-F1-1988-2026/comparar.html). Para los ángulos de las referencias hay accesos al [Ferrari F2004M](../../outputs/OverCut-F1-1988-2026/comparar.html#2005-ferrari-f2004m,match-f2004m), [RB5](../../outputs/OverCut-F1-1988-2026/comparar.html#2009-red-bull-rb5,match-rb5) y [W12](../../outputs/OverCut-F1-1988-2026/comparar.html#2021-mercedes-f1-w12,match-w12f). Las páginas necesitan las carpetas de producción locales. El [resumen de secciones](validation/monoplazas-secciones.png) sí se incluye en el repositorio.
2. En un equipo nuevo, seguir [las instrucciones de instalación y generación](../../tools/assets/formula/README.md). Para jugar bastan los cinco ZIP Web junto con los activos previos. La caché `tools/assets/.cache/formula/build/` contiene las escenas de Studio 2 y `check/` los renders anteriores. Comprobar los puertos antes de arrancar los servicios para una prueba manual.
3. Ante otra corrección registrar coche, variante, fecha de la foto, vista y margen de medida. Cambiar primero la ficha o el módulo de pintura y regenerar todos los chasis afectados. Repetir las mediciones y las pruebas de carga antes de publicar una nueva edición. Mantener el manifiesto original y los cascos intactos.
4. Si hay que recuperar la [vista previa](https://github.com/heg15220/overcut-manager-assets/releases/tag/formula-20261213-1988-2026-preview), su código está en [87ebf3e26](https://github.com/heg15220/OverCut/commit/87ebf3e267cd2a8ce01b078f9a1a38f08e6b8bbc) y su índice es `897be655049a6eb0`. El borrador parcial del día 14 es anterior al lote completo. El trabajo independiente de circuitos continúa en [el registro del Atlas](ATLAS-REANUDAR.md).
