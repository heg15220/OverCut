# QUALI-DRIVERS — modelo de pilotos entrenado, HUD de clasificación y simulación de sesiones (2026-12-10)

Requisitos: RF-STF-02, RF-STF-03, RF-SIM-02, RF-WKD-01, RF-WKD-02, RF-WKD-03, RF-WKD-07, RF-SIM-01, RF-SIM-12,
RF-3D-03, RF-3D-04, RNF-05, RNF-07, RNF-08, RNF-09, criterio 7.2.

Petición del usuario (2026-12-10): (1) entrenar un modelo para que el juego dictamine las medias de los pilotos y su
nivel de pilotaje, y que el piloto extraiga algo más (o menos) de lo que da el coche según las estadísticas de la gráfica
«Breakdown de rendimiento» de F1Hub; (2) un HUD propio de la clasificación, distinto del de carrera; (3) arreglar la
simulación de las clasificaciones: los pilotos no salen bien del pit lane, en algunos circuitos la línea de meta está en la
**recta equivocada** (el usuario insiste) y en la vuelta de salida y en la lanzada el piloto acelera y frena constantemente.

Rutas relativas a `overcut/frontend/src/modules/overcutManager/` salvo `tools/`, `docs/`, `overcut/`, `f1Hub/`.

## 1. Referencia: la gráfica Breakdown de F1Hub

Vive en la rama `origin/feature/NewMiniGames` (no en `wp/overtake-ai`): `f1Hub/src/main/java/com/overcut/f1hub/model/
service/AdvancedStatsServiceImpl.java getDriverPerformanceBreakdown2`, `rest/dtos/DriverPerformanceBreakdownDTO.java`,
`f1Hub/frontend/src/modules/charts/components/ChartCardPerformanceBreakdown2.js` (leer con `git show`). Por piloto y año:
fuerza del equipo 0-1 desde el hueco en segundos al mejor coche (carrera + clasificación, escala robusta p90, curva con
codo), posición esperada con esa fuerza (y la trayectoria del constructor), **residuo** = posScore − esperado (lo que el
piloto saca por encima del coche), ritmo en clasificación frente al compañero (desde 2003), duelos ganados al compañero
(con penalización por perderlos), consistencia (desviación de la posición), cuota de podios del equipo, tasa de llegadas
y un residuo frente a lo esperado por el compañero; índice 0-100 combinado. Se toman sus **ideas y componentes**, no su
código Java (el motor es JS y el pipeline Python).

## 2. Paquetes

| Paquete | Contenido | Toca | Puerta |
|---|---|---|---|
| **DRV-ML** Modelo de pilotos | Modelo entrenado sin conexión sobre f1db (`overcut/src/main/resources/scripts/*.json`): descomposición coche/piloto por carrera (efectos de coche-temporada y de piloto-temporada sobre huecos de clasificación en segundos y posiciones de carrera, con suavizado entre temporadas del piloto y regularización), validada en datos apartados (temporadas o carreras fuera del entrenamiento) frente a una línea base (el índice del Breakdown y los atributos actuales). Salidas por piloto y año: **media** 0-100 (la que ve el juego), nivel de pilotaje, y **extracción** del coche (cuánto por encima o por debajo del coche rinde, en segundos o fracción de ritmo) con su incertidumbre. Generador Python reproducible (semilla), datos en los packs o en `data/` con esquema (RNF-07); los packs no se editan a mano. Motor: la media y la extracción entran en el ritmo (`car.js`/`skills.js`/`race.js`, ambos modos y sesiones) sin cambiar la media del campo. UI: la media y los componentes del breakdown en la ficha del piloto y el mercado | `tools/` o `overcut/src/main/resources/scripts/`, `driver_attributes.py`, generadores de packs, `data/balance/driver-attributes.json`, `engine/drivers/*`, `engine/car.js`, `engine/race.js`, `engine/sessionSim/*`, componentes de piloto | métricas de validación del modelo; criterio 7.2 (≥ 34/38, Spearman ≥ 0,9; antes 35/38 y 0,918); golden regenerado a propósito; tests |
| **Q-HUD** HUD de clasificación | HUD propio de las sesiones de clasificación (Q1-Q3, shootout, vuelta única, sesiones antiguas por era; libres pueden compartirlo) que no sea el de carrera: torre por mejor vuelta con hueco a P1, zona de eliminación y línea de corte, sectores morado/verde/amarillo, estado de cada coche (en boxes, vuelta de salida, lanzada, vuelta de enfriamiento, abortada), reloj de la sesión y bandera a cuadros (vuelta en curso tras el reloj), delta en directo de la vuelta lanzada frente a la mejor propia y a la pole, rótulo de «nueva pole»/«eliminado», neumático y juegos restantes. Con la skill **unslop** y la dirección de DESIGN.md (oro/marino/hueso, Archivo + Chivo Mono, corte a 45°), coherente con HUD-R2 pero reconocible como clasificación. Textos por `texts.js` (RNF-08), contraste (RNF-09), datos en `hud.json` | `components/SessionLive.js`, `tower.js`, `Broadcast*`, `hudLayout.js`, `styles/*`, `texts.js`, `hud.json`, `DESIGN.md` | tests del HUD; capturas 1920 y 1366 en la app |
| **Q-SIM** Simulación de sesiones | (a) **Salida del pit lane** en sesiones: el coche sale del box por la calle de boxes real (como en carrera, `race-pit.json`, `review.pit`) hasta incorporarse a la pista. (b) **Línea de meta**: auditar en todos los circuitos (35 GLB + procedurales) que la cuota 0 del motor y del cronometraje esté en la recta de meta real (junto a la calle de boxes, pórtico/parrilla) en carrera y en sesiones; donde no, corregir el dato (spline/`review` en `tools/assets/assets.config.json`, nunca a mano en `data/splines.json`) — Sepang ya se sabía con la meta en la recta de atrás; buscar los demás con una medida (meta fuera del tramo de la calle de boxes, lejos del pórtico/parrilla pintada) y revisar con render. (c) **Ritmo en la vuelta de salida y en la lanzada**: el coche no debe acelerar y frenar constantemente; vuelta de salida a ritmo de salida estable (calentando, con la separación), lanzada a fondo con la traza física de la era (`physics.js`) igual que en carrera | `engine/sessionSim/*`, `engine/sim/pitLane.js`, `engine/trackData.js`, `engine/venue.js`, `tools/assets/*`, `data/balance/sessions.json` | tests de sesiones; velocidad sin oscilaciones (medida), meta en su recta en todos los circuitos (test), salida de boxes por la calle; capturas en la app |

Los tres en paralelo. Cada paquete: commit en español citando requisitos, fila en §3, tests citados.

## 3. Estado

| Paquete | Estado | Notas |
|---|---|---|
| DRV-ML | Pendiente | |
| Q-HUD | Hecho (2026-12-10, rama `wp/q-hud`), sin fusionar | HUD propio de las sesiones (DESIGN.md §6.6, skill unslop en modo completo: «tenso, exacto, a contrarreloj»; firma: el corte de 45° del logo como pestaña de la línea de corte). `components/qualiModel.js` (puro, solo lee la instantánea del motor de sesiones: variante por formato knockout/final/shootout/vuelta única/sesión abierta/libres, estado de cada coche en garaje/sale/salida/prepara/lanzada/enfría/aborta/entra/calle, luces de sector morado/verde/amarillo de la vuelta en curso y de la recién hecha, **delta en directo** exacto en cada línea de sector y repartido entre líneas con la traza del circuito, a su mejor y a la pole, con el puesto que vale la vuelta, torre con corte y zona de eliminación, plegado que siempre enseña el corte, reloj con tensión y bandera a cuadros con coches en vuelta, banners de pole provisional/mejora/anulada/eliminados, juegos de neumáticos), `components/QualiHud.js` (`QualiTower`, `QualiPlate`, `QualiBanner`, `TyreSets`, `SectorLights`), `styles/qualiHud.css`, `SessionLive.js` (clasificación, shootout y libres usan el HUD nuevo; tarjetas de tanda con el mismo lenguaje y los juegos que quedan), `hud.json quali` con esquema (RNF-07), textos ES/EN (RNF-08). La carrera no cambia. Ningún campo nuevo del motor. Tests: `components/qualiHud.test.js` (26) y las 23 suites del HUD (395/395). Capturas antes/después a 1920×1080 y 1366×768 en `docs/manager/validation/q-hud/`. **Abierto**: shootout no capturado en la app (mismo código que knockout, cubierto por tests); el delta entre líneas depende de que los sectores del motor coincidan con `circuit.sectors`; el rótulo inferior de la carrera tampoco tenía nombre (`airCar.name`), corregido solo en la placa de clasificación. |
| Q-SIM | Pendiente | |
