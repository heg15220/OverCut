# Atlas de OverCut · reanudación del 13 de diciembre de 2026

## Objetivo y alcance

Reconstruir en Blender todos los trazados geográficos del catálogo a partir de datos contrastables. La lista de iRacing se usa para los nombres y el contexto. Las escenas, el trazado de simulación, el relieve y la ubicación del entorno se generan a partir de fuentes independientes. Aplican [CLAUDE.md](../../CLAUDE.md), [SRS §7.2](SRS.md), [ADR-001](ADR-001-pila-3d.md), RF-3D-01 a 05, RF-SIM-10/11/12, RF-CAR-02/03 y RNF-02 a 09.

## Grandes premios y boxes · 4de9977a0f43e1c1

La [etiqueta de código](https://github.com/heg15220/OverCut/tree/atlas-20261213-grand-prix) de `wp/overtake-ai` y la [release privada de modelos](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261213-grand-prix) comparten el nombre `atlas-20261213-grand-prix`. El commit `decf75dde` reúne la reconstrucción y los cambios del motor. El manifiesto registra 155 GLB y 154 circuitos cerrados. Hay 127 calles registradas y 27 provisionales. La subida 55 sigue disponible en el visor. Se comprobaron los 155 SHA-256. El intervalo 7 contiene las cinco altas de 153 a 157. Respecto de `atlas-20261213-survey` hay además 65 modelos modificados y 85 sin cambios. Los 155 GLB web suman 4.211.158.680 bytes. La entrega incluye siete ZIP por formato (Web, GLB-PNG, Blender y Geo) y una galería con 465 vistas.

Se verificaron los tamaños y SHA-256 de los 35 adjuntos de GitHub (19.635.259.276 bytes). La huella de `SHA256SUMS.txt` es `8422d2c4d517f22e1b8a020b516b6ebb8d9b2d77dfbf58c2506784bcd23bf018`. La copia local está en `tools/assets/.cache/atlas-stage/atlas-20261213-grand-prix/`. Consulta [dónde retomar](#dónde-retomar) para continuar desde este punto.

| Sede | Variante de campeonato personalizado | Modelo |
| --- | --- | --- |
| MADRING | madring-1 | Atlas 153 |
| Bakú | baku-1 | Atlas 154 |
| Marina Bay desde 2023 | marina-bay-4 | Atlas 155 |
| Buddh | buddh-1 | Atlas 156 |
| Lusail | lusail-1 | Atlas 157 |
| Korea International Circuit | yeongam-1 | Histórico |
| Marina Bay de 2008 a 2012 | marina-bay-1 | Histórico |

Los filtros Urbanos y Permanentes incluyen las categorías de F1DB. Las variantes intermedias de Singapur conservan el trazado generado. El calendario histórico ordinario no se ha modificado. Consulte [datos geográficos y límites](../../tools/assets/atlas/README.md), [entorno y boxes](../../tools/assets/atlas/context/GP.md) y [arquitectura de Singapur](../../tools/assets/atlas/venues/FLYER.md). En Yeongam se corrigió el apoyo de los coches y el montaje de las luces de salida. En el Atlas la iluminación de Lusail y Marina Bay sigue la época del trazado aunque se use una parrilla anterior.

La galería local `tools/assets/.cache/atlas-stage/qa/Atlas-GP.html` enlaza 22 vistas. Se probaron siete transiciones de la ficha a la parrilla de 20 coches en Chrome. En los cinco GLB nuevos se comprobaron 111.692 apoyos, 177 servicios y 25 esperas. Pasaron 32 pruebas de las herramientas y 939 de Jest con simulación del calendario completo.

### Corrección de trazadas y entrada a boxes · 13/12/2026

En `b924efcbb` el filtro de la trazada desplazaba algunos vértices más allá del redondeo de los datos. Al evaluar los 35 trazados sin detenerse en el primer fallo, 34 incumplían la prueba de curvatura y dos la de vértices. El motor limita ahora el desplazamiento del filtro a 5 cm por muestra y da prioridad al margen del coche. Los 35 trazados calibrados cumplen las tolerancias originales de `engine/calibratedCircuit.test.js` (RF-3D-03, RF-SIM-01, RNF-05/07, SRS §7.2). Se conservan las coordenadas y la curvatura calculada antes de redondear.

| Trazado | Muestras con error de curvatura superior a 0,002 m⁻¹ antes y después | Vértices por el interior antes y después |
| --- | --- | --- |
| Monza-7 | 7,08 % → 0 % | 88,89 % → 100 % |
| Silverstone-7 | 17,77 % → 0,59 % | 78,57 % → 100 % |
| Spa-Francorchamps-2 | 7,64 % → 0,44 % | 80 % → 100 % |

El motor descontaba el movimiento de la referencia lateral únicamente durante los duelos con suavizado. Ahora lo descuenta también al seguir el borde de entrada a boxes (RF-SIM-12). Se han comprobado Baréin, Shanghái y Mónaco con el límite original de 0,5 m y se han actualizado las huellas deterministas de 2012, 2024 y 2026 con y sin clima dinámico.

En la prueba de separación (RF-SIM-07/09), los 32 ensayos de Baréin 2024 y otros 32 con coches de 1988 terminaron sin solapamientos ni correcciones de la vista entre coches bajo control. Se mantiene la comprobación de velocidad en el paso que inicia un trompo o una salida. Durante la pérdida de control se comprueba la posición contra la integración de `crash.js`, que tiene en cuenta la curva y el desplazamiento lateral. La separación se vuelve a comprobar en el mismo paso de reincorporación. En las cuatro carreras de Shanghái 2024, el 17,75 % de las parejas que entraron en paralelo llegó así al vértice de una curva lenta sin lucha activa (límite del 20 %).

Validación local de la corrección con 1.076 pruebas superadas en 84 suites de Jest. Incluye la simulación de una vuelta por cada uno de los 154 circuitos cerrados del calendario personalizado. ESLint pasó en los ocho archivos JavaScript modificados.

## Tanda incorporada de las 43 sedes restantes · 69e24c9c2e3c4efc

La edición local `atlas-20261213-infield` incorpora las 22 reconstrucciones de la tanda anterior y otras 43. Los 150 GLB instalados suman 4.075.470.152 bytes. Se comprobaron los 150 SHA-256 y las 149 calles. La subida abierta queda reservada al visor. El informe está en `tools/assets/.cache/atlas-stage/atlas-20261213-infield/Atlas-audit.json`. La galería local `tools/assets/.cache/atlas-stage/qa/Atlas-43.html` usa las carpetas contiguas `review` y `weekend`. La entrega de grandes premios incorpora estas revisiones.

- Se modelaron [seis rectas con paddocks abiertos](../../tools/assets/atlas/venues/OPEN_PITS.md) y [cinco complejos de boxes](../../tools/assets/atlas/venues/EAST_PITS.md). En [Tsukuba](../../tools/assets/atlas/traces/README.md) se separaron recta y boxes y se recuperó la variante de automóviles. Se mantiene la diferencia de 2.120 m de eje frente a 2.045 m nominales. Conviene contrastar la longitud con un levantamiento independiente.
- Las otras 32 sedes recibieron [acabados y elementos de servicio](../../tools/assets/atlas/pit/INFIELD.md). Se registraron cinco vías sobre ortofotos. Hay 122 calles registradas y 27 provisionales en todo el catálogo. Las [fuentes y limitaciones por sede](../../tools/assets/atlas/pit/PHOTO_EXTRA.md) indican dónde faltan accesos verificables o el montaje temporal de carrera. Para nuevas revisiones buscar planos del evento o imágenes de esa variante. Una partida iniciada con una vía incompatible conserva la geometría de respaldo.
- Pasaron 779 pruebas de Jest con `ATLAS_RACE_ALL=1` y 31 pruebas de las herramientas del Atlas. Sobre las 43 mallas instaladas se comprobaron 782.596 apoyos de rueda, sin muestras ausentes ni desvíos de más de 5 cm. En la simulación de paradas dobles hubo 1.476 servicios completos, 193 esperas y cuatro abandonos, sin solapamientos detectados.
- Se revisaron 129 vistas de Blender y se validaron 86 vistas WebGL y cuatro formatos de parrilla por sede. En los 43 fines de semana personalizados se pasó de la vista previa a los semáforos con 20 coches y una sola descarga del circuito. Para repetir las pruebas con `check_web.mjs`, usar estos identificadores con las opciones por separado `--grid`, `--weekend` y sin opción.

```text
4 10 14 15 17 20 22 25 26 27 30 34 35 36 39 42 43 44 46 49 50 54 62 65 67 68 73 74 77 79 80 88 90 91 92 96 101 103 124 135 137 140 147
```

## Tanda incorporada de arquitectura · 154a35e457d746e9

La edición local `atlas-20261213-paddock` conserva los recorridos y las 149 calles de servicio. Cambian 22 GLB y sus escenas de Blender. El manifiesto y los créditos se regeneraron con `release_data.py --install`. La auditoría queda en `tools/assets/.cache/atlas-stage/atlas-20261213-paddock/Atlas-audit.json`. La carpeta `release` conserva el corte anterior. La entrega de grandes premios incorpora esta tanda.

- En [Jerez](../../tools/assets/atlas/venues/JEREZ.md) la huella conjunta sobre el OVNI ocultaba los boxes. Se modelaron por separado los 303,31 m del edificio y la torre, con filtrado de copas inferidas, y los 163,02 m de la [tribuna de meta](../../tools/assets/atlas/venues/JEREZ-STANDS.md). Escoger «GLB Atlas» en el calendario. Los dos recorridos históricos conservan su propio tratamiento.
- En las [otras 21 sedes](../../tools/assets/atlas/pit/README.md) se adaptaron 31 frentes a sus edificios. Identificadores de la tanda completa para las herramientas de prueba `7 13 16 18 29 31 33 40 41 45 48 72 78 81 95 99 106 109 110 118 122 143`.
- Se verificaron los 150 SHA-256, 778 pruebas de Jest, seis pruebas de Blender para Jerez y tres de fachadas. En la tanda se comprobaron 44 vistas en WebGL, cuatro formatos de parrilla y 458.516 apoyos de rueda en boxes sin incidencias superiores a 5 cm. En 18, 29, 31 y 48 se verificó la transición de la ficha 3D a la parrilla de 20 coches con una sola descarga por sede.
- En esta primera tanda, los circuitos de carretera con calle registrada y sin garajes ni hitos identificados por los contadores genéricos eran 10, 14, 17, 20, 26, 30, 36, 73, 92, 124 y 140. Contrastar las ortofotos y la época de cada trazado antes de añadir edificios. Una calle de boxes puede estar abierta al paddock. Después de la revisión de las 43 sedes quedaron 27 carriles provisionales.

## Punto de control anterior · atlas-20261213-survey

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
- La selección del Manager cubre el Atlas y las funciones relacionadas. En las pruebas históricas aparte se reprodujeron ocho fallos preexistentes también en la base `fe04fbb06`, en `calibratedCircuit`, `raceWorker.hudPit`, `pitEntry` y `pitPathAudit`. La revisión posterior de trazadas y boxes se detalla arriba. El resultado histórico de `pitPathAudit` queda pendiente de una nueva comprobación.

## Dónde retomar

1. Tras recuperar la etiqueta `atlas-20261213-grand-prix`, seguir la [guía de instalación](../../tools/assets/atlas/INSTALL.md). Para editar, usar la [guía del proceso](../../tools/assets/atlas/README.md) y los siete ZIP Geo. La caché local es `tools/assets/.cache/atlas-stage`. Mantener los datos de autoría separados de los paquetes históricos del juego.
2. Priorizar el contraste de las ocho trazadas aproximadas, la mejora de las once imágenes basadas únicamente en Sentinel-2 y las 27 calles provisionales `apron`. Empezar por Coronado (4), LA Coliseum (43), Wild West (68), Chili Bowl (74) y Daytona Rallycross (147), donde coinciden una geometría aproximada y una calle provisional. En Madrid falta contrastar la imagen con una campaña posterior a las obras. El fichero `data/atlasPitLanes.json` del Manager permite enumerarlas por `kind`. Los controles del centro de Adelaida están en [ADELAIDE.md](../../tools/assets/atlas/context/ADELAIDE.md). Se descartó la sustitución automática por el modelo de 2016.
3. Revisar la anticipación en las frenadas de cola en boxes con [la auditoría de tráfico](../../tools/assets/atlas/pit/traffic.md). Separar suavidad de movimiento, colisiones y tiempos de servicio. Los casos 34 y 84 con nueve equipos cubren el ángulo final del coche y el arrastre lateral al entrar. Evitar tocar las huellas de temporadas históricas para hacer pasar pruebas del Atlas.
4. Si cambia un trazado, regenerar sus secciones y calle, comprobar las ruedas con `pit/check.py --strict --strict-wheels`, actualizar los modelos y las tres vistas de las sedes afectadas y repetir las pruebas. Emitir una nueva versión con nuevas sumas. Conservar este corte reproducible.

## Límites de fidelidad

Ocho trazados conservan la indicación de aproximación (4, 6, 43, 47, 68, 74, 145 y 147). La fotografía de 6, 8, 37, 40, 41, 54, 105, 154, 155, 156 y 157 conserva la resolución de Sentinel en zonas sin ortofoto reutilizable. Las campañas de imagen, alturas, huellas y el año de competición pueden diferir. El control de exportación mide la coincidencia entre malla y eje digital. El catálogo no acredita un levantamiento láser integral. Mantener `tools/assets/.cache/` en local y las licencias por sede en cada entrega.
