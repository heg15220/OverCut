# Atlas de OverCut · reanudación del 26 de diciembre de 2026

## Objetivo y alcance

Reconstruir en Blender todos los trazados geográficos del catálogo a partir de datos contrastables. La lista de iRacing se usa para los nombres y el contexto. Las escenas, el trazado de simulación, el relieve y la ubicación del entorno se generan a partir de fuentes independientes. Aplican [CLAUDE.md](../../CLAUDE.md), [SRS §7.2](SRS.md), [ADR-001](ADR-001-pila-3d.md), RF-3D-01 a 05, RF-SIM-10/11/12, RF-CAR-02/03 y RNF-02 a 09.

## Todas las sedes y sus versiones históricas · e925f346b9fdc42d · 26/12/2026

Edición `atlas-20261226-history` en la rama `wp/urban-rebuild`. El catálogo tiene 278 modelos: 198 sedes y 80 trazados históricos. 277 son circuitos cerrados. La [release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261226-history) y la etiqueta de código comparten el nombre. Requisitos RF-CAR-02, RF-3D-01/02/03/04, RF-SIM-12, RNF-03/04/05/07 y SRS §6.1 y §7.2.

- **Muros y vallas.** Se revisaron los circuitos del Atlas que no son urbanos. En 137 sedes se añadieron muros medidos en datos láser abiertos (606 km) y en 32 se revisaron tramos sobre la ortofoto. Método en `trackside/barrier_audit.py`, `laser_walls.py` y `wall_review.json`. Los urbanos ya tenían ficha medida.
- **Sedes que faltaban.** [38 sedes](../../tools/assets/atlas/periods/courses/README.md) que solo tenían trazado generado o un GLB ajeno (ID 218 a 254 y 262), de Bremgarten y Pescara a Sepang y Baréin.
- **Versiones históricas.** [80 trazados](../../tools/assets/atlas/periods/layouts/README.md) (ID 164 a 217 y 255 a 283), incluido Monza de 10 km con peralte y paso elevado. Sochi sigue fuera del Atlas por decisión del usuario.
- **En el juego.** Desde el 26 de diciembre, por decisión del usuario, todas las temporadas usan por defecto la versión del Atlas de cada trazado (900 de los 908 GP desde 1976; los otros 8 son de Sochi). El GLB anterior queda de respaldo en los datos. Las partidas guardadas adoptan el Atlas en las carreras sin empezar (`adoptAtlasRounds`). Indianápolis 2000–2007 (177) rodaba al revés y se reconstruyó en el sentido real. En 2010 Silverstone usa la salida y los boxes de 2011. Los límites de velocidad de boxes del Atlas son estimados: en Baréin la pérdida queda 3 s por debajo de la real, y en Montreal, Barcelona y Spa se acerca más que antes. La velocidad de vuelta usa ya la trazada de mínima curvatura que recorren los coches (`venue.js`): la vuelta simulada queda de mediana a un 1,5 % de la pole real, frente al 7,7 % con la trazada aproximada. §7.2 con 40 simulaciones: 46 de 51 campeones (1977, empatado al 50 %) y Spearman 0,902. El banco de curvas de `speeds.test.js` sigue sobre la malla con la que se calibró la física y queda por medir curva a curva sobre el Atlas.

### Pianos por trazado y época (26/12/2026)

RF-3D-02, RF-3D-03, RF-SIM-07, RNF-07. `trackside/kerb_sheets.json` recoge 102 trazados con fuentes. Se han reconstruido 87 permanentes y 9 urbanos de época, publicados en la edición incremental `atlas-20261226-kerbs` (95 modelos web, sobre `atlas-20261226-history`). El motor lee la posición de los pianos de `data/atlasKerbs.json`, que `trackside/kerb_zones.py` genera desde las mallas. Repetirlo tras cada reconstrucción.

Pendiente:

- Mónaco 1976–1985 (190) y 1986–2002 (191): la reconstrucción falla en `pit/check.py` por un escalón en la entrada de boxes, cerca del metro 54 de la calle. Conservan el modelo anterior.
- Indianápolis (177): el constructor de óvalos no pone pianos.
- Sin fotografías de pianos: Detroit 1983–1988, Aida, Jacarepaguá y Magny-Cours 1991. Un solo esquema por trazado donde la pintura cambió con los años.
- Formas curva a curva. La primera chicane de Monza se pasa a 98 km/h (real, 83).
- Bahréin: parar cuesta unos 3 s menos que en la realidad y un 12 % de los adelantamientos de clasificación se dibujan solapados. Albert Park 2012, curva 3: ataques por dentro en el 42 % de las frenadas (la prueba pide el 50 %). Mónaco 2012: el grupo queda detenido tras un coche cruzado. Las temporadas anteriores a 1976 no tienen pack, así que sus trazados se usan en el calendario personalizado.
- **Controles.** Los 118 modelos nuevos pasaron calle de boxes sin obstáculos ni desvíos de rueda superiores a 5 cm, un fin de semana de carrera, el límite de 60 MB y los SHA-256. En Chrome se comprobó la parrilla de 8 sedes nuevas y carreras en Spa 1950, Monza 1955, Mónaco 1950 y Buenos Aires 1974. §7.2 con 40 simulaciones por temporada: 45 de 51 campeones y Spearman 0,902 (la edición anterior dio 45 y 0,899). Falta la pasada de 1.000. La referencia `quickRace.golden.json` se regeneró: solo cambian las 8 carreras de 1976 y 1988.
- **Límites.** Edificios, árboles y foto son actuales. 56 de las 277 calles de boxes son provisionales. Longitudes que se apartan más de un 3 % y fotos de 10 m, en los dos README. Pruebas que ya fallaban desde la edición urbana del 24 y siguen pendientes: `pit/test_gp.py` (153–155), `pit/test_infield.py` (4), `pit/test_front.py` (7), `traces.test.mjs` (salida de Chicago) y `venues/urban.integration.mjs` (Chicago y St. Petersburg). La suite de Jest del Manager falla en los mismos casos que el commit anterior (`fbfa57622`), casi todos de simulación tras los cambios de ritmo y de pilotos del 24 y el 26 de diciembre: `speeds`, `steering`, `physics`, `pitLane`, `stepRace`, `kersDeploy`, `orderWatch`, `tactics.defence`, `tactics.scaffold`, `contact`, `trackLimits`, `duelGeometry`, `lateral.smooth`, `insideAndChicane`, `incidents` (2018), `session`, `raceWorker.hudPit`, `seasonValidation` (prueba corta), `hud7`, `drawnFlow`, `finishLine`, `managerRender`, `pitHooks.contract` y `pitPathAudit`. Sin comparar con el commit anterior quedan `equivalence` (lluvia en Silverstone, 0,0218 frente al límite de 0,02) y `tactics.geometry` (seis casos). Las rutas de los 12 circuitos que ya usaban el Atlas se han sincronizado con sus modelos del 24 de diciembre. En Mónaco la vuelta de salida tiene menos tramos a velocidad constante y el umbral de `qsim` baja de 0,3 a 0,2.
- **Copia previa.** Datos anteriores en `tools/assets/.cache/atlas-stage/atlas-20261224-permanent/before-courses/` y `before-walls/`.

Para continuar: buscar ortofoto reutilizable para las sedes con Sentinel-2, fuentes de los boxes provisionales y edificios de época.

## Entrega integrada del 24/12/2026

La [release privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261224-permanent) acompaña a la etiqueta `atlas-20261224-permanent` de OverCut. Reúne las revisiones parciales descritas más abajo. Frente al inventario del 19 de diciembre cambian 160 GLB del Atlas y ocho trazadas. Para actualizar el juego, extraer los ocho ZIP Web y `OverCut-Manager-Splines-20261224.zip` en `overcut/frontend/public/`. Conservar los demás recursos de la instalación anterior. Para reconstruir los modelos, consultar [INSTALL.md](../../tools/assets/atlas/INSTALL.md).

El inventario web abarca 7.115 archivos, entre ellos 5.399 GLB. Los registros de exportación quedan fuera del inventario. La validación del motor de estrategia figura en [estrategia de carrera](validation/estrategia-carrera.md).

## Permanentes de asfalto · 991f2fab9581ee33 · 24/12/2026

Edición local `atlas-20261224-permanent` sin publicar. Se sustituyeron 66 de los 160 GLB, todos los circuitos disponibles de tipo `road`, incluidos Le Mans y Nordschleife. Se mantienen los otros 94 GLB, los históricos independientes, los ejes, los recorridos de boxes y las correspondencias de Gran Premio. Los materiales compartidos de Three.js también afectan a los modelos que los utilizan fuera de este lote.

- Blender generó 89 464 piezas de piano, con 84 493 m de entrada y vértice y 53 083 m de salida sumando ambos lados. Los perfiles se adaptan al peralte y al espacio disponible. Los muros, la protección metálica, los neumáticos y las protecciones deformables se eligen según los datos disponibles y el perfil de la sede.
- En 16 sedes se remuestreó el corredor con ortofotos de detalle. En el resto se usaron las fuentes de base. La confianza del color es visual o indirecta en 40 sedes y estimada en 26. La longitud, la altura, la distribución de los materiales, las protecciones y la vegetación conservan tramos inferidos. La ortofoto y el año de la carrera pueden diferir. Ver [fuentes y criterios](../../tools/assets/atlas/trackside/SOURCES.md).
- Los 66 modelos web pasan de 2 609 113 588 a 2 423 583 268 bytes. Nordschleife ocupa 59 980 340 bytes. Revisar el margen antes de añadir más geometría. Se verificaron los SHA-256 y cabeceras de los 160 instalados. Las copias anteriores están en `tools/assets/.cache/atlas-stage/atlas-20261224-permanent/before/`.
- Pruebas locales superadas en 30 suites de Jest (257 pruebas) y 4 pruebas de empaquetado. El control de boxes cubrió 1 389 800 contactos de rueda sin pérdidas ni errores superiores a 5 cm. La auditoría de cuatro vueltas por circuito registró 1 469 pasos, 1 461 completos y ocho abandonos, sin errores de servicio, retrocesos ni excesos de velocidad imprevistos.
- Chrome verificó 136 vistas en 66 sedes y dos óvalos de control. Las capturas de curva y `permanentes.html` se guardan en `tools/assets/.cache/atlas-stage/qa/browser/`. Se probó la carga de parrilla de Jerez, Spa y Bahrein histórico. La prueba en mojado de Jerez con 22 coches, 1080p y calidad media dio 59,4 FPS en una RTX 5070 Ti. Es una medición local.

En la revisión visual se corrigió el muro interior de Jerez entre los metros 3444 y 3525. Se comprobaron la continuidad del tramo y la nueva captura, y se repitieron los controles de boxes y la descarga local. Para continuar, contrastar las sedes con color estimado y revisar por curva las transiciones de grava, muros y vegetación. Las capturas automáticas cubren un vértice por circuito. Consultar las [instrucciones de reproducción](../../tools/assets/atlas/README.md).

## Valencia Street Circuit · b51d61d3e5b3b760 · 24/12/2026

Edición local `atlas-20261224-valencia` sin publicar. El catálogo contiene 160 modelos y 159 circuitos cerrados, con 133 calles de boxes registradas y 26 provisionales. El nuevo ID 163 no reutiliza el 162. En el GP de Europa 2008–2012 (`valencia-1`) y en el catálogo de asfalto (`atlas-163`) se carga la misma reconstrucción de 2012, revisión `e3fe4f5e9ce7932b`. Para probarla, iniciar un fin de semana nuevo.

- El [programa de la FIA](https://www.fia.com/race-preview-6) fija 5.419 m y 57 vueltas. El calendario conserva esas cifras. El eje digitalizado mide 5.389,23 m, unos 30 m menos (0,55 %). No se ha escalado el puerto para ajustar la longitud.
- Se usaron [ortofotos históricas del IGN](https://www.ign.es/wms/pnoa-historico?SERVICE=WMS&REQUEST=GetCapabilities) con base PNOA 2010, referencias de época y las [dimensiones del puente](https://circuitourbanovalencia.es/2008/05/31/el-puente-del-circuito-esta-listo/). La altura del tablero cerrado se interpola entre ambos accesos. La cartografía de edificios y el relieve actuales pueden diferir del GP. Las protecciones, alturas, gradas temporales y detalles portuarios incluyen estimaciones. Las fuentes y la confianza constan en `tools/assets/atlas/fieldwork/163/`.
- El modelo incorpora los tinglados 2, 4 y 5, 24 puertas de garaje, el edificio del Reloj, Veles e Vents, la marina, el puente, grúas y embarcaciones. La calle de boxes mide 752,104 m con enlaces. La tabla solar usa Europe/Madrid. El [procedimiento de exportación](../../tools/assets/atlas/README.md) incluye la regeneración de la ficha.
- GLB web de 56.907.416 bytes. Se comprobaron cabeceras, tamaños y SHA-256 de los 160 modelos y la respuesta HTTP local del 163. Las entradas previas de modelos, boxes y rutas de GP se conservaron. La copia de datos anterior se encuentra en `tools/assets/.cache/atlas-stage/atlas-20261224-streets/before-valencia/`.
- Pruebas de parrilla en cuatro proporciones de pantalla y de salida en Chrome con 20 coches de prueba. Captura en `tools/assets/.cache/atlas-stage/qa/weekend/163-weekend.jpg`. Auditoría de boxes con 5.207 poses y 20.828 apoyos sin desviaciones superiores a 5 cm. En cuatro vueltas se completaron 24 pasos por boxes y hubo un abandono. Tras corregir la hora solar pasaron las 233 pruebas de Atlas, temporadas personalizadas e iluminación, incluido el calendario completo. También pasaron las pruebas históricas de los cinco años y las cuatro de exportación.

## Circuitos urbanos y entorno de pista · 7d46c24a37a95fe9 · 24/12/2026

Edición local `atlas-20261224-streets` en la rama `wp/urban-rebuild`. Sin publicar en la release privada. Hay 159 GLB y 158 trazados cerrados. Los 14 urbanos tienen calle de boxes registrada. En el conjunto de circuitos hay 132 registradas y 26 provisionales. Sochi (162) se retiró del Atlas por decisión del usuario. Sus GP de 2014 a 2021 siguen en el calendario con trazado generado.

### Qué probar en el mánager

- Coronado (4), St. Petersburg (5), Adelaida (6), Miami (7), Chicago (47), Detroit Belle Isle (82), Long Beach (151), Madrid (153), Bakú (154), Marina Bay (155), Mónaco (158), Yeda (159), Las Vegas (160) y Albert Park (161).
- En Singapur, la entrada de GP 2023–2026 (`marina-bay-4`, 4,927 km de catálogo) y la de asfalto (`atlas-155`, 4,903 km medidos sobre el eje del juego) cargan la misma escena de la edición 2025 y los mismos boxes. Las tres variantes anteriores mantienen sus propios recorridos. Para probar los cambios, empezar un fin de semana nuevo.
- En Las Vegas y Yeda, comprobar la iluminación nocturna también con parrillas anteriores a la creación del circuito. Los focos se seleccionan por el trazado moderno.

### Reconstrucción y controles

Las [fichas de campo](../../tools/assets/atlas/fieldwork/README.md) contienen 6.598 muestras de bordes, 942 tramos de muro, 213 de piano, 643 polígonos de superficies y 1.029 estructuras. La [guía de Blender](../../tools/assets/atlas/README.md) describe la regeneración. Cada sede tiene su propio módulo en `venues/city`. Se separaron las mallas de infraestructura compartida, se corrigieron obstáculos en boxes, se ajustó la orientación de los rótulos y se redujo el peso web sin modificar las escenas maestras para Blender.

- Los 159 GLB instalados pasaron las comprobaciones de tamaño, cabecera y SHA-256. Los 14 urbanos se exportaron con el límite de 60 MB por archivo. El resto de los modelos mantiene sus huellas.
- En los 14 urbanos, 75.210 muestras y 300.840 apoyos de rueda en boxes sin huecos, obstáculos ni desvíos de más de 5 cm. En 14 simulaciones de cuatro vueltas hubo 349 pasos por boxes, 347 completos y dos abandonos, sin servicios omitidos ni circulación marcha atrás.
- Jest con `ATLAS_RACE_ALL=1` dio 255 pruebas correctas en 28 suites. En Chrome se comprobaron las salidas con 20 coches y la vista de los semáforos en cuatro proporciones de pantalla. Las capturas locales están en `tools/assets/.cache/atlas-stage/qa/weekend/`.
- La copia previa a la instalación, con huella `2a65e5ab11b748f3`, está en `tools/assets/.cache/atlas-stage/atlas-20261222-urban/before-streets/`. Incluye los 14 GLB sustituidos, los datos y los créditos.

### Límites y próximos pasos

- Las medidas con confianza NV siguen siendo estimaciones. Hay 1.032 muestras de borde, 136 tramos de muro, 33 pianos, 111 superficies y 137 estructuras con esa marca. No se ha realizado un escaneo láser integral.
- Contrastar los grupos de posiciones que quedan a más de 2,5 m de los bordes. Las distancias son el inicio de intervalos de 50 m sobre la regla de cada ficha. Miami (50 y 1.450 m), Madrid (1.850 y 1.900 m), Mónaco (1.600–1.800 m, zona del túnel), Las Vegas (400, 450 y 2.100 m) y Albert Park (350, 1.150, 1.200, 1.450, 1.500 y 4.700 m). Verificar la alineación de las fuentes antes de mover los bordes. El control de exportación solo compara la malla con el eje digital.
- Se conserva el trabajo anterior sobre 64 permanentes. La mediana de barrera cartografiada es del 28 %, en 22 circuitos baja del 10 % y unos 236.000 m² de grava son estimados. Quedan fuera de esa mejora óvalos, tierra, Le Mans y Nordschleife. Valencia se incorporó en la edición posterior.
- El ensayo reducido de §7.2 con 40 simulaciones por temporada pertenece a la edición anterior. Cumplió el criterio en 45 de 51 temporadas, con Spearman de 0,899 frente a 0,900 de la base. Sigue pendiente la validación completa de 1.000 simulaciones por temporada de esta edición.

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

Para el trabajo local del 24 de diciembre, seguir los límites y próximos pasos de la primera sección. Lo que sigue describe el corte publicado el 13 de diciembre y sus cifras de entonces.

1. Tras recuperar la etiqueta `atlas-20261213-grand-prix`, seguir la [guía de instalación](../../tools/assets/atlas/INSTALL.md). Para editar, usar la [guía del proceso](../../tools/assets/atlas/README.md) y los siete ZIP Geo. La caché local es `tools/assets/.cache/atlas-stage`. Mantener los datos de autoría separados de los paquetes históricos del juego.
2. Priorizar el contraste de las ocho trazadas aproximadas, la mejora de las once imágenes basadas únicamente en Sentinel-2 y las 27 calles provisionales `apron`. Empezar por Coronado (4), LA Coliseum (43), Wild West (68), Chili Bowl (74) y Daytona Rallycross (147), donde coinciden una geometría aproximada y una calle provisional. En Madrid falta contrastar la imagen con una campaña posterior a las obras. El fichero `data/atlasPitLanes.json` del Manager permite enumerarlas por `kind`. Los controles del centro de Adelaida están en [ADELAIDE.md](../../tools/assets/atlas/context/ADELAIDE.md). Se descartó la sustitución automática por el modelo de 2016.
3. Revisar la anticipación en las frenadas de cola en boxes con [la auditoría de tráfico](../../tools/assets/atlas/pit/traffic.md). Separar suavidad de movimiento, colisiones y tiempos de servicio. Los casos 34 y 84 con nueve equipos cubren el ángulo final del coche y el arrastre lateral al entrar. Evitar tocar las huellas de temporadas históricas para hacer pasar pruebas del Atlas.
4. Si cambia un trazado, regenerar sus secciones y calle, comprobar las ruedas con `pit/check.py --strict --strict-wheels`, actualizar los modelos y las tres vistas de las sedes afectadas y repetir las pruebas. Emitir una nueva versión con nuevas sumas. Conservar este corte reproducible.

## Límites de fidelidad del corte del 13 de diciembre

Ocho trazados conservan la indicación de aproximación (4, 6, 43, 47, 68, 74, 145 y 147). La fotografía de 6, 8, 37, 40, 41, 54, 105, 154, 155, 156 y 157 conserva la resolución de Sentinel en zonas sin ortofoto reutilizable. Las campañas de imagen, alturas, huellas y el año de competición pueden diferir. El control de exportación mide la coincidencia entre malla y eje digital. El catálogo no acredita un levantamiento láser integral. Mantener `tools/assets/.cache/` en local y las licencias por sede en cada entrega.
