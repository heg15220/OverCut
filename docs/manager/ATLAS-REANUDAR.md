# Atlas de OverCut · reanudación del 13 de diciembre de 2026

## Objetivo y alcance

Reconstruir en Blender todos los trazados geográficos del catálogo a partir de datos contrastables. La lista de iRacing se usa para los nombres y el contexto. Las escenas, el trazado de simulación, el relieve y la ubicación del entorno se generan a partir de fuentes independientes. Aplican [CLAUDE.md](../../CLAUDE.md), [SRS §7.2](SRS.md), [ADR-001](ADR-001-pila-3d.md), RF-3D-01 a 05, RF-SIM-10/11/12, RF-CAR-02/03 y RNF-02 a 09.

## Punto de control del 13 de diciembre

El trabajo de producción está en `wp/overtake-ai`. El primer lote geográfico quedó en `4cb599ee8`. La revisión de fuentes, Blender y geometrías quedó en `d93d599f4` y la integración del motor y el render de boxes en `b95d1aa1b`. La [etiqueta de código](https://github.com/heg15220/OverCut/tree/atlas-20261213-survey) y la [versión preliminar privada de modelos](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261213-survey) comparten el nombre `atlas-20261213-survey`. La versión estable anterior se conserva.

- El visor admite los 150 recorridos y el calendario personalizado admite 149. Mount Washington (55) es una subida abierta. Las dos referencias ficticias (56 y 148) carecen de reconstrucción geográfica. Las últimas cinco entradas pendientes de la pausa anterior eran Daytona Rallycross, Pocono 2009, Michigan 2009, Long Beach y New Jersey.
- Los 150 GLB web suman 4.046.190.924 bytes y 2.264 imágenes KTX2. Hay también 150 maestros GLB con imágenes PNG y 150 escenas Blender 5.2 con sus texturas. Se entregan en seis intervalos por formato junto a los recortes geográficos y los documentos. `OverCut-Atlas.html` permite revisar sin conexión tres vistas de cada circuito, el recorrido, la elevación, las fuentes y las licencias.
- La cobertura de relieve incluye 100 trazados con 3DEP, 42 con Mapterhorn y 8 con otros modelos regionales. Las mallas exteriores tienen entre 11 y 27,1 km de lado. Se modelaron 1.278 superficies de agua en 140 sedes y 41.907 volúmenes del entorno exterior en 124. Las alturas de 7.474 de esos volúmenes se apoyan en datos de superficie, 13.383 son cartográficas y 21.050 son estimadas. El recuento incluye variantes del mismo recinto y partes de edificios.
- Las 149 calles de boxes ya comparten revisión con el recorrido y su malla. Hay 117 recorridos documentados con cartografía, fotografías o planos y 32 soluciones provisionales. La calibración de Winton conserva las coordenadas horizontales y ajusta 35 cotas a los cruces de ICESat-2. También se revisaron las rasantes de tierra, la posición de meta de Crandon, la variante de Firebird, el paddock de Adelaida, las alturas noruegas, las colinas de espectadores y los entornos de Chicago, Montreal, México, Nürburgring y Rudskogen.

La edición incluye 31 archivos y 19.078.543.802 bytes. El SHA-256 de `SHA256SUMS.txt` es `02fc81446a2a2c7253a099e91f0001bb50fea2e55474b4422da5061b4edff2b6`. Las 31 huellas se contrastaron con el repositorio de modelos. El archivo de sumas permite validar las otras 30 descargas.

## Comprobaciones de la revisión `d3b8a72f0509145a`

- Las 150 escenas se volvieron a abrir y verificar en Blender 5.2.3. El máximo de exportación en el eje del GLB fue 0,0003 m respecto a su referencia digital. Pasaron 101 pruebas de integración de mallas, 30 pruebas de fuentes en Node y 63 en Python, además de los controles de los modelos locales y los acabados en Blender.
- Se comprobaron 745.966 posiciones en las 149 calles y 2.983.864 apoyos de rueda sobre los GLB. No hubo posiciones sin firme, intersecciones de carrocería con obstáculos ni errores de rueda superiores a 5 cm. La repetición de tráfico con nueve equipos acumuló 10.278.925 poses, 4.996 servicios y 672 esperas seguidas de avance. No se detectaron solapes. En dos sedes el escenario no produjo una doble parada simultánea.
- Pasaron 763 pruebas en 67 suites del Manager. Con `ATLAS_RACE_ALL=1`, la prueba `engine/atlas.universe.test.js` completó las 149 carreras de una vuelta con cuatro inscritos tras guardar y cargar. Se comprobó que la partida, el motor y cada modelo usan la misma huella de calle.
- Chrome con una RTX 5070 Ti cargó los 150 GLB, 300 encuadres y una lectura de caché. Los contadores de geometrías, texturas y programas quedaron a cero tras liberar cada escena. Se comprobó la parrilla de 23 sedes modificadas en cuatro proporciones de pantalla y se validaron las 450 imágenes de la galería. En las sedes 6, 41, 44, 49, 54, 67, 68, 47 y 98 se comprobó también el arranque en navegador con el Worker, diez equipos y 20 coches de 2014.
- La selección del Manager cubre el Atlas y las funciones relacionadas. En las pruebas históricas aparte se reprodujeron ocho fallos preexistentes también en la base `fe04fbb06`, en `calibratedCircuit`, `raceWorker.hudPit`, `pitEntry` y `pitPathAudit`. Se mantienen los resultados esperados originales para su diagnóstico independiente.

## Dónde retomar

1. Tras recuperar la etiqueta, seguir la [guía de instalación](../../tools/assets/atlas/INSTALL.md). Para editar, usar la [guía del proceso](../../tools/assets/atlas/README.md) y los seis ZIP Geo. La caché local es `tools/assets/.cache/atlas-stage`. Mantener los datos de autoría separados de los paquetes históricos del juego.
2. Priorizar el contraste de las ocho trazadas aproximadas, la mejora de las siete ortofotos de resolución satélite y las vías `apron`. El fichero `data/atlasPitLanes.json` del Manager permite enumerarlas por `kind`. Los controles del centro de Adelaida están en [ADELAIDE.md](../../tools/assets/atlas/context/ADELAIDE.md). Se descartó la sustitución automática por el modelo de 2016.
3. Revisar la anticipación en las frenadas de cola en boxes con [la auditoría de tráfico](../../tools/assets/atlas/pit/traffic.md). Separar suavidad de movimiento, colisiones y tiempos de servicio. Los casos 34 y 84 con nueve equipos cubren el ángulo final del coche y el arrastre lateral al entrar. Evitar tocar las huellas de temporadas históricas para hacer pasar pruebas del Atlas.
4. Si cambia un trazado, regenerar sus secciones y calle, comprobar las ruedas con `pit/check.py --strict --strict-wheels`, actualizar los modelos y las tres vistas de las sedes afectadas y repetir las pruebas. Emitir una nueva versión con nuevas sumas. Conservar este corte reproducible.

## Límites de fidelidad

Ocho trazados conservan la indicación de aproximación (4, 6, 43, 47, 68, 74, 145 y 147). La fotografía de 6, 8, 37, 40, 41, 54 y 105 conserva la resolución de Sentinel en zonas sin ortofoto reutilizable. Las campañas de imagen, alturas, huellas y el año de competición pueden diferir. El control de exportación mide la coincidencia entre malla y eje digital. El catálogo no acredita un levantamiento láser integral. Mantener `tools/assets/.cache/` en local y las licencias por sede en cada entrega.
