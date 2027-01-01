# TV-DIRECTOR — ritmo de corte de la realización en directo

- Fecha: 2026-12-08 · Requisitos: RF-3D-04 (cámaras TV), RF-CMD-04 (velocidades ×1–×16), RNF-02, RNF-05, RNF-07
- Petición del usuario: «la retransmisión corta demasiado en muy poco tiempo. Debe seguir al coche: el coche
  LLEGA al plano, PASA por la zona, se le ve SALIR y solo entonces se corta al siguiente plano».
- Datos: `data/balance/broadcast.json zonesPolicy.pacing` (esquema en `engine/packs/schema/broadcast.schema.json`).

## 1. Causas medidas

Medido en la app (`hudPit.mjs`, carrera de 2024 con Ferrari, 70–90 s de reloj real por velocidad; la velocidad
de carrera por defecto es ×4, `live-view.json defaultSpeed.race`):

| | cortes/min | mediana del plano | plano más corto | planos < 2 s |
| --- | --- | --- | --- | --- |
| ×4, antes | 22,0 | 2,99 s | 0,65 s | 6 |
| ×1, antes | 15,1 | 3,84 s | 1,26 s | 4 |

1. **Gramática por zonas copiada de la referencia** (CAM-2, CAM-C1): la vuelta se parte en zonas de ~250 m y
   el plano acababa en la frontera de su zona en cuanto pasaban los `minSec` del tipo (2–3,5 s), aunque el
   coche siguiera dentro del plano. Los tests fijaban 18–24 planos por vuelta en Baréin y 22–32 en Shanghái.
2. **Cesiones a mitad de zona**: `passPan` acababa a los 5 s, `lateralTrack` a los 3,5 s, teles y frontales en
   cuanto el coche se alejaba, con el coche aún en su zona.
3. **Avance rápido (×4, la velocidad por defecto)**: la torre se cedía a los 3 s; perderla por distancia (600 m,
   que a ×4 el coche recorre en 2 s reales) o por un instante de oclusión (dos fallos de visión seguidos, 0,2 s)
   era un corte inmediato y en cadena. Medido tras el primer arreglo: el 80 % de los cortes a ×4 eran
   `ff:hidden`.
4. **Secuencias en reloj de carrera**: boxes, salida, meta y coche de seguridad corren en tiempo de carrera
   (RNF-05: una carrera repetida se filma igual), así que a ×4 un plano de 1,5 s duraba 0,4 s en pantalla.
5. **Repeticiones automáticas**: su enfriamiento (`replay.cooldownSec` 40 s) es de carrera: 10 s reales a ×4.
6. El contador de cortes de QA contaba como corte el cambio de la etiqueta `:ff` con la misma cámara.

## 2. Decisión: tiempo real para el corte, tiempo de carrera para el paso del coche

El espectador juzga el ritmo de corte en segundos de reloj: un plano de 6 s de carrera a ×8 dura 0,75 s en
pantalla. Por eso todos los umbrales de `pacing` son **segundos reales**, mientras que lo que decide el final
de un plano es **geométrico** (dónde está el coche respecto a la cámara), que no depende de la velocidad. Las
secuencias siguen avanzando en reloj de carrera (RNF-05, nada cambia en el motor ni en la carrera); lo que se
paga en tiempo real es la conmutación de la vista entre fuentes.

## 3. Reglas

Torre de pista (`three/cameras.js frame`, `shotVerdict`, `hasLeftShot`):

- Ningún plano dura menos de `minShotSec` (4,5 s) reales, ni del `minSec` de su tipo si es mayor.
- El plano de una torre fija acaba solo cuando el coche **ha salido** de él: se aleja de la cámara (coseno ≥
  `recedeCos` del tipo con `recedeCut`, si no `leaveRecedeCos`) y está a más de `leaveM` (teles) o
  `wideLeaveM` (generales), o es más pequeño que `minScreenShare` alejándose, o está a más de `holdMaxM`. Un
  coche que se acerca no ha salido, por pequeño que sea: está llegando. Fuera de su zona el plano se mantiene.
- Techo `maxShotSec` (16 s) con el coche aún en el plano: se cede a otra cámara de la zona.
- Las cámaras móviles (cable, seguimiento lateral) conservan su `maxSec` de tipo como techo.
- Siguiente cámara: primero las de la zona actual y después las de la siguiente a las que el coche **se acerca**
  (coseno < `arriveRecedeCos`: entra en el plano), luego las que aún no ha dejado atrás.
- Excepción al mínimo: el coche perdido tras un obstáculo, pero solo si sigue oculto `hiddenHoldSec` (1 s) de
  reloj, o la máscara de visión de la torre (`fitRig`) dice que el tramo siguiente es ciego.
- Avance rápido: `fastForward.reachM` 900 m, la torre conserva al coche hasta `holdReachX` × reachM antes del
  mínimo, `aheadSec` = 4,5 s (la torre elegida ve al coche durante todo el plano), vuelta del plano de respaldo
  solo tras `minFallbackSec` (4,5 s).

Fuentes de la vista (`three/cutPacing.js paceCut`, llamado desde `three/Race3D.js`): TV de pista, secuencia de
boxes, guiones (salida, meta, relanzamiento) y coche de seguridad.

- El cambio de fuente espera a que el plano en el aire lleve `events.minShotSec` reales (la TV de pista: su
  propio reloj de plano); mientras tanto el plano anterior se sigue dibujando. Los planos intermedios de una
  secuencia que no caben se saltan.
- Clase `top` (`start`, `finish`, `sc`): corta al instante al entrar, pero solo uno cada `cooldownSec` (12 s):
  los cortes por evento no se encadenan. El garaje (coche parado en él) se toma siempre.
- Repeticiones automáticas: ninguna hasta `replayGapSec` (30 s) reales después de acabar la anterior.

Las peleas y los adelantamientos no cortan: abren el encuadre para dos (CAM-2) sin cambiar de cámara, así que
respetan el mínimo por construcción.

## 4. Resultado

Ver §5. Tests: `three/tvPacing.test.js` (máquina de estados de la torre en
Shanghái, Monza y Baréin a ×1 y ×4: ningún plano bajo el mínimo, cada plano acaba con el coche fuera y el
siguiente lo ve llegar, oclusión), `three/cutPacing.test.js` (gobernador de fuentes), `three/cameras.test.js`
(gramática actualizada).

## 5. Medición final

En la app (mismo recorrido que la §1; capturas `validation/tv-director/before-x4.png` y `after-x4.png`; el
contador cuenta los cambios de `data-cuts` de `Race3D` y, desde este cambio, el motivo en `data-cut-why`):

| | cortes/min | mediana del plano | plano más corto | planos < 2 s |
| --- | --- | --- | --- | --- |
| ×4, antes | 22,0 | 2,99 s | 0,65 s | 6 |
| ×4, después | 14,7 | 4,50 s | 2,29 s | 0 |
| ×1, antes | 15,1 | 3,84 s | 1,26 s | 4 |
| ×1, después | 9,7 | 5,49 s | 2,19 s | 0 |

Sin cámara (`three/tvPacing.test.js`, visión libre, 120 s): antes 14,5–23 cortes/min con mediana ~3 s y mínimo
0,2 s; después 10–12,5 cortes/min, ningún plano bajo 4,5 s a ×1 ni a ×4 en Shanghái, Monza y Baréin.

Por debajo del mínimo solo quedan, en la app, las pérdidas de visión (la torre deja de ver al coche más de
`hiddenHoldSec`, o su máscara dice que el tramo siguiente es ciego) y los ángulos de las repeticiones
(`replay.angles.minSec` 3 s, sin tocar).

## 6. Abierto

- La elección de la siguiente torre mira la visión 40 m por delante (`sightAheadM`): a veces elige una que
  pierde al coche tras un obstáculo a los 2–3 s. Mirar la máscara de la torre en todo el tramo que cubrirá.
- Las repeticiones mantienen sus ángulos de 3 s (`replay.angles`), pensados en tiempo de contenido.
- Valores `pending`: diseño propio a partir de la petición del usuario; revisar viéndolo en la app.

## 7. Ángulos tapados y la salida (2026-12-08, segunda petición)

Petición: en Albert Park 2013 la TV eligió una cámara a ras de suelo en la hierba, detrás del muro de hormigón y la
valla, con el coche como un punto al fondo («evita este tipo de ángulo»); y tras el apagado de los semáforos la
salida cortaba a un plano trasero («ese ángulo es MUY MALO»).

Causas:

1. Las cámaras móviles (seguimiento lateral a 2 m de altura y 16 m de la pista, cable) no se comprobaban nunca:
   `fitRig` las dejaba pasar y `clear()` las daba por visibles. El seguimiento lateral corre detrás del muro y la
   valla: era la mitad de los fotogramas tapados a ×1.
2. `field.sight()` salta los primeros 2 m de la cámara: una valla pegada a una cámara baja no contaba.
3. `fitRig` aceptaba una torre que viera el coche en el 60 % de su tramo, con 9 muestras.
4. En avance rápido `towerAhead` muestreaba el camino por delante cada ~250 m (6 puntos), y el coche oculto se
   toleraba 1 s.
5. La salida: tras el frontal (`startEnd`) venía `startHigh`, alto desde la línea mirando al pelotón de
   espaldas mientras se aleja, hasta 12 s, y un corte de 0,8-2 s a `rig:corner`.

Cambios (`broadcast.json zonesPolicy.fit`, `pacing.hiddenHoldSec`, `fastForward.samples`, `sequences.start`):

- Las cámaras móviles se prueban sobre todo su tramo desde donde estarán de verdad (`movingCamAt`), a las alturas
  `fit.rise.moving` (0, 3, 6 m), y se quedan con la más baja que ve `minSeenMoving` (80 %); si ninguna, fuera del
  rig. En el aire se comprueban como las fijas.
- `lensBlocked` (`fit.lensClear`): en los primeros 14 m hacia la pista nada de la malla puede pasar de la altura del
  objetivo menos 0,4 m; si no, se prueba más alta (`rise.low` hasta 6 m) u otra posición, o se descarta.
- `minSeen` 0,6 → 0,8 con 17 muestras; `fastForward.samples` 6 → 12; `hiddenHoldSec` 1,0 → 0,5 s.
- Salida: `startEnd` aguanta la arrancada (hasta el apagado + `holdShotSec`) y después `rig:highWide`: la torre
  alta y abierta a la que el pelotón se acerca (`rigCamOfType` ya no elige la más cercana aunque quede detrás).
  `startHigh` y `rig:corner` salen del guion.

Medición: sonda de desarrollo `window.__ocTvProbe` en `Race3D` (cada 20 fotogramas de TV, longitud del coche en
píxeles y un rayo de la cámara al coche contra la malla del circuito, valla incluida). Ver §8.

## 8. Medición (2026-12-09)

En la app (`hudPit.mjs --scenario onboard --year 2013 --team "Red Bull"`, Albert Park 2013, 90 s reales desde que
empieza la carrera en directo, velocidad por defecto ×4, sonda cada 20 fotogramas de TV; «antes» = cámaras, guion y
`broadcast.json` de 41368a6f con la misma sonda; capturas en `validation/hud-pit/tv-measure-before/` y `-after/`):

| | fotogramas medidos | tapados por la malla | coche < 24 px | plano trasero tras el apagado |
| --- | --- | --- | --- | --- |
| Antes | 222 | 86 (38,7 %) | 0 | sí (`startHigh`) |
| Después | 152 | 42 (27,6 %) | 22 | no |

En la pasada de «después» salió el coche de seguridad: 22 de los fotogramas malos son de su guion (`script:sc:chase`
y `script:sc:heli`), que este cambio no toca. Casi todo lo demás que queda tapado es avance rápido (`:ff`, sobre todo
`highWide`). Además, una cámara de la zona siguiente perdida antes de que el coche llegase a su tramo salía de la lista
de descartadas al instante y se volvía a ella: ahora sigue descartada hasta que el coche pasa su tramo.

Abierto: los planos generales en avance rápido siguen perdiendo al coche (≈ 1 de cada 4 fotogramas); el guion del
coche de seguridad tiene encuadres tapados y diminutos; el «después» tiene planos más pequeños (las alturas
extra de `fit.rise`).

## 9. Ninguna cámara detrás de un obstáculo (2026-12-26, RF-3D-03, RF-3D-04, RNF-02)

Petición del usuario: que ningún plano quede detrás de un muro, un árbol o un puente.

**Causas.** El director reaccionaba cuando el coche ya estaba tapado, y además esperaba. A ×4 el coche recorre unos
300 m por segundo de reloj. Las copas de los árboles ocupaban en el mapa de visión menos que en el modelo. Las cámaras
fijadas (repeticiones, accidentes y guion de salida) no se comprobaban.

**Cambios** (`three/cameras.js`, `broadcast.json zonesPolicy.view` y `zonesPolicy.relief`):

- `viewOf` calcula al cargar, por cámara y cada 8 m de vuelta, cuántos metros seguidos verá el coche entero.
- El director solo corta a una cámara que lo vaya a ver al menos `minSec`, prefiere la que lo ve `goodSec` y la suelta
  `leadSec` antes de perderlo.
- `reliefTowers` añade torres donde las de plantilla pierden pronto el coche. La búsqueda se reparte en trozos de 6 ms.
- Una cámara fijada que no ve el coche cede el plano a otra que sí lo ve.
- `assetCircuit.js crownShare`: las copas ocupan casi todo su volumen real.

**Medición** sin navegador: dos vueltas a ×4 y una a ×1 con el director real y seis rayos al coche contra la malla del
Atlas, valla de alambre aparte por ser transparente. Un fotograma cuenta como tapado si fallan tres o más rayos. Media
de los 277 trazados cerrados:

| | tapado ×1 | tapado ×4 | peor circuito ×4 | persecución ×4 | duración del plano ×4 |
| --- | --- | --- | --- | --- | --- |
| Antes (240 trazados) | 1,3 % | 7,9 % | 25 % | 1,2 % | 3,9 s |
| Después | 0,1 % | 0,5 % | 6,8 % | 4,6 % | 3,6 s |

En el juego, Albert Park 2013 a ×1: 115 comprobaciones con `__ocTvProbe`, ninguna tapada.

**Límites.** En Mónaco, Bakú, Valencia y Montjuïc hay tramos que ninguna cámara ve el tiempo suficiente a ×4, y entonces
entra la persecución (en Mónaco, alrededor del 60 % del tiempo a ×4 y un tercio a ×1). Las cámaras de boxes y las del
guion de salida conservan su colocación propia.

De paso: un coche que casi no se mueve conserva el rumbo de la pista (`drawnYaw.js drawnYawAtRest`). En una horquilla
lenta se quedaba girado hasta 50°.

## 10. Entrada al pit lane, parada y salida (2026-12-31, RF-3D-04, RF-SIM-12, RF-CMD-04, RNF-05, RNF-07)

Petición del usuario: mejorar la realización de TV de las entradas a boxes, las paradas y las salidas.

**Defectos medidos** en el juego a ×1, fotograma a fotograma, en Baréin 2024 y Melbourne 2005:

- La entrada no se veía: seguía la cámara de pista, con el coche alejándose hasta 218-294 m.
- La salida del box era un solo plano de hasta 15 s, con el coche yéndose hasta 334 m.
- Las cámaras de boxes no comprobaban la malla. En Melbourne el muro tapaba el coche en la parada y en la salida.
- La repetición de la parada de un rival usaba cámaras de pista y una a bordo del coche parado.

**Cambios** (valores en `broadcast.json`: `pitRig.lane`, `pitRig.boxFit`, `sequences.pitStop`, `replay.pit`):

- **Cámara de la calle** (`three/pitCameras.js laneShot`). Se coloca por delante del coche, en el sitio que más tiempo lo
  va a ver según la malla. El coche llega, pasa y se corta a la siguiente antes de que se aleje. Sirve para la entrada, la
  salida y la incorporación, y también para la salida del garaje en las sesiones.
- Si ningún sitio lo ve `minSeeSec`, entra la cámara de persecución durante `minSec` como mínimo.
- **Mecánicos a tiempo.** El plan de la parada dice en qué metro para el coche (`stopPlan.boxS`). El plano entra unos
  `crewLeadSec` antes y puede cortar al anterior a los `punctualMinSec`. Se queda hasta ver arrancar al coche.
- **Parada larga** (repostaje, alerón, sanción): segundo ángulo de los mecánicos si queda tiempo antes de la salida.
- **Cámara del box** ajustada a la malla: sube o se acerca hasta ver el coche entero.
- **Repeticiones de paradas:** llegada, mecánicos y salida con las mismas cámaras. Esperan a tener grabada la parada.

**Medición** en el juego a ×1 con Leclerc en Baréin 2024 (antes y después son dos paradas distintas):

| | Antes | Después |
| --- | --- | --- |
| Entrada | cámara de pista, 54-218 m | cámara de la calle, unos 25 m, tras 1,5 s de cámara de pista |
| Mecánicos en pantalla antes de parar | 1,8 s | 2,5 s |
| Salida del box | un plano de 15 s, hasta 334 m | planos encadenados, coche a la vista, 7-40 m |

En Melbourne 2005 e Interlagos 1994 la parada se vio entera, en directo y en repetición.

**Sin medir en el juego** (la última medición se interrumpió):

- La persecución de respaldo. En la medición anterior el plano saltaba varias veces por segundo en la salida de
  Melbourne 2005 e Interlagos 1994. El cambio que lo corrige solo está probado con tests.
- El plano del box en Baréin 2024 tras corregir su posición: antes de parar el coche salía desde detrás de la valla.
- La secuencia a ×4 y más, el segundo ángulo de las paradas largas y la salida del garaje en sesiones.

## 11. Fluidez de la realización y las repeticiones (2027-01-01)

RF-3D-04/05, RF-WKD-02/03, RF-SIM-15, RF-CMD-04, RNF-02/05/07/09 y SRS §7.2.

- `playbackFrames` toma una marca de tiempo del navegador, avanza el reloj y después dibuja. Al volver del mapa,
  cambiar de fuente o buscar un instante se reinician los filtros. En pausa se mantiene el encuadre. Se conserva
  el límite de 100 ms al reanudar una pestaña. A ×1 el cliente pide el siguiente bloque antes de agotar las dos
  muestras que necesita para interpolar. El motor conserva su paso y la autoridad sobre la carrera.
- La cámara de persecución y el dron giran alrededor del coche. La distancia ya no se estira al acelerar ni se
  comprime al frenar. El helicóptero distingue un pórtico de una cubierta larga. En TV el punto de mira y el
  zoom se amortiguan juntos. Bajo una cubierta se conserva la torre sustituta hasta recuperar visibilidad.
- Los clips conservan las muestras originales. La interpolación de Hermite usa la tangente de la trayectoria
  en planta, respeta las paradas y gira por el arco corto. Los cambios de garaje, calle de boxes y retirada
  siguen siendo discontinuidades. El giro a baja velocidad y la corrección de solapamientos dependen del tiempo
  de carrera. La vista cenital sin WebGL usa el mismo reloj.
- La preparación del render incluye los materiales del público, lluvia, restos y acabados de los alerones cuando
  el controlador permite enlazar programas en paralelo. Se mantiene el nivel de detalle anterior hasta que el
  nuevo está listo. La medición de luminancia es asíncrona cuando está disponible. La máscara del desenfoque se
  limita al coche de la toma actual. El primer fotograma bajo la pantalla de carga prepara la máscara y los
  efectos de lente a intensidad cero. Los planos sin estos efectos omiten los pases de pantalla completa.
  Los retratos de radio se codifican en segundo plano y el visor espera a que se complete la última petición
  antes de liberar su contexto.

### Verificación local

El [informe interactivo de fluidez](TV-FLUIDEZ.html) se puede descargar y abrir en el navegador sin conexión.

Chromium con Playwright en desarrollo, misma parrilla de 22 coches de Melbourne 2026, ×1, 1440 × 864.
Cada intervalo une dos fotogramas de un mismo piloto, fuente y tipo de plano con el reloj avanzando.
Se excluyen pausas y cortes de torre. Se tomaron capturas intermedias en ambas versiones. Se obtiene la media de FPS dividiendo el número de intervalos por
su duración total. Las columnas de tiempo indican el percentil 95 y el máximo entre fotogramas en milisegundos.

| Vista | FPS antes | FPS después | P95 antes y después | Máximo antes y después |
| --- | ---: | ---: | ---: | ---: |
| Libres, salida de boxes | 35,3 | 50,7 | 33,4 → 33,4 | 1383,2 → 66,6 |
| Clasificación, salida de boxes | 35,5 | 51,0 | 33,4 → 33,4 | 1433,3 → 66,6 |
| Carrera, TV en directo | 43,2 | 52,7 | 33,4 → 33,4 | 266,7 → 66,7 |
| Repetición | 37,2 | 49,6 | 49,9 → 33,4 | 83,3 → 83,3 |

La diferencia absoluta entre el incremento del reloj a ×1 y el intervalo del navegador limitado a 100 ms
bajó en el percentil 95 de 17,5 a menos de 0,1 ms en directo y de 15,9 a menos de 0,1 ms en repetición.
Esto mide la regularidad del movimiento cuando el navegador entrega un fotograma. La GPU aún puede tardar
más en dibujar un plano complejo.

En la comprobación final a 1920 × 1080 se leyeron los datos al acabar, sin capturas intermedias.
Se registraron 3041 intervalos en directo (52,9 FPS, P95 de 33,4 ms y máximo de 66,7 ms) y
651 en repetición (50,2 FPS, P95 de 33,4 ms y máximo de 33,5 ms). Son mediciones locales en desarrollo.
La resolución, la GPU y el número de coches encuadrados afectan a los resultados.

### Casos de regresión

- Cambiar de seguimiento a dron, helicóptero y cámaras a bordo durante una recta y una frenada.
  El brazo de persecución mantiene 8,5 m de distancia en planta. Las pruebas incluyen los anclajes
  por época y las cámaras que solo aparecen en una repetición.
- Pausar un clip, buscar el 70 %, volver al 25 % y regresar al 70 %. Verificar la misma posición,
  orientación y distancia focal. Reproducir a ×0,5, saltar al directo y alternar mapa y TV.
- Salir de boxes en libres y clasificación. Recorrer la vuelta de preparación a ×1, ×4 y ×8 y
  volver a ×1 para la vuelta lanzada. Ordenar una parada en carrera, entrar a ×4 y volver a ×1.
- Probar la clasificación sprint en Shanghái y una sprint nocturna en Singapur. Vigilar en especial
  las cubiertas, el coche de seguridad y el primer incidente. Repetir con el mapa sin WebGL y probar
  el giro de pantalla en Chromium con emulación táctil de 390 × 844 y 844 × 390.
- Las pruebas específicas de este cambio están en `playbackFrames.test.js`, `replayMotion.test.js`,
  `cameraMotion.test.js`, `drawnYaw.test.js`, `viewOverlap.test.js`, `loading.test.js`, `radioPortrait.test.js`
  y `post.test.js`. Las verificaciones de cámara, dirección, reloj, repeticiones y HUD pasaron en ambos
  proyectos. En la selección ampliada permanecen tres comparaciones de estado en `raceWorker.hudPit`
  y un umbral de tráfico en `pistaFluida`, también fallidos en el registro previo al cambio.
