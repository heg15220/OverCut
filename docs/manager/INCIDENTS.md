# INCIDENTS — trompos, choques, daños, fiabilidad, forma del piloto y su presentación (2026-12-09)

Requisitos: RF-SIM-01, RF-SIM-09, RF-SIM-10, RF-SIM-12, RF-SIM-14, RF-SIM-15, RF-DEV-08, RF-STF-05, RF-CMD-03,
RF-3D-02, RF-3D-04, RF-3D-05, RNF-02, RNF-05, RNF-07, RNF-08, RNF-09, SRS §6, criterio 7.2.

Petición del usuario (2026-12-09): analizar en los vídeos de F1 Manager 24 la física de accidentes, errores y trompos
y su movimiento en el mundo; implementar un sistema robusto, natural y fluido; problemas de fiabilidad y humo de
motor de mucha calidad; accidentes, colisiones y averías en función de las piezas usadas y su desarrollo durante la
temporada, y de la racha, el ánimo y los resultados del piloto; daños de suspensión contra el muro, de alerón
delantero, etc. Y mejorar RADICALMENTE las animaciones y el HUD (más iconos y símbolos, animación de calidad,
personalidad propia) con la skill unslop.

Rutas relativas a `overcut/frontend/src/modules/overcutManager/` salvo las que empiezan por `tools/`, `docs/` u
`overcut/`. NV = valor de diseño sin medir (`status: "pending"` en datos); V = visto en vídeo o medido; S = fuente
secundaria (reglamento, prensa técnica).

## 1. Lo que muestran los vídeos (V)

Banderas amarillas detectadas leyendo la cabecera de la torre segundo a segundo
(`scratchpad/vid/scripts/yellow.py`): Baréin 58:08, 59:20, 59:42, 75:02, 75:19, 91:37, 104:29, 108:22; China 19:09,
24:27, 27:38, 39:37 → SC 40:20–43:10, 47:42.

| Caso | Observado (fotograma a fotograma) |
|---|---|
| Trompo de OCO, Baréin 104:29, repetición 104:38–104:47 | Sale ancho al piano de salida; la trasera se va y gira ≈ 180° en 0,8–1,0 s (≈ 200°/s), sigue girando mientras desliza hasta ≈ 360°. Humo blanco a bocanadas de las traseras ≈ 2 s, se disipa ≈ 1 s. Para casi del todo atravesado ≈ 1 s en la escapatoria de asfalto, gira hacia la pista, cruza el piano despacio (≈ 2 s) y acelera. Total ≈ 5 s. Panel de comisario amarillo parpadeando. Sin daños. |
| Toque GAS–Sauber, Baréin 91:50 | Rueda con rueda en la frenada; en el contacto saltan fragmentos oscuros pequeños y polvo (91:50.6); 0,5 s después la trasera del Sauber se va: trompo con estela de humo ≈ 2 largos, ≈ 360° en 0,8–1 s, sale del vértice deslizando y sigue. GAS continúa; los daños solo se cuentan por radio. |
| Choque múltiple, China 39:50–39:56 → SC | Toque por detrás en la recta (estela de restos); en la frenada de la horquilla, choque en cadena: nube de fragmentos claros y polvo, varios coches trompean y quedan parados mirando a sitios distintos, uno al revés en la escapatoria. Rótulo de dirección de carrera «SC desplegado», cabecera que alterna «incidente» / «SC», plano del garaje con la reacción. |
| Toque de MAG, China 27:57 | Dos coches en paralelo en la horquilla; uno se va a la escapatoria y vuelve. |
| Presentación | Banner del incidente con «ver repetición»; repetición con cortinilla de 1,8 s, 1–3 ángulos altos de 3–5 s, plano del garaje del equipo; radio del piloto («Had a wheel spin», «Argh»). |

**No aparecen** (ni en Baréin ni en China): humo de motor, averías vistosas, piezas sueltas, alerones rotos, ruedas
fuera, golpes contra el muro, fuego, comisarios en 3D. Para eso la referencia es la F1 real (S): avería de motor con
humo blanco denso (agua/glicol) o azulado (aceite), a veces llama corta en el escape o en el pontón; el coche pierde
potencia, se arrastra y aparca en una escapatoria; comisarios con bandera amarilla agitada y extintor; restos de
alerón en la trazada que obligan a VSC/SC; suspensión rota tras un golpe: rueda caída en camber, coche que cojea o
se para. Las frecuencias salen de f1db (`reliability_from_f1db.py`), nunca del juego.

## 2. Estado de partida (inventario del 2026-12-09)

- Error: se tira por vuelta (`race.js rollMistake`), se coloca en una curva (`stepRace.js mistakeTau`); trompo =
  `v = 0` durante 0,3 × la pérdida (1–1,5 s) **en la trazada**, luego `slowFactor` 0,35. `offM` solo va a la
  instantánea. No hay orientación del coche separada de la trazada; la vista la limita a ±6° (`drawnYaw.js`).
- Choques: `failureOf` (`accident`, crash desde el error) y contacto de duelo (`contactOutcome`: retire / suspension
  / puncture / wing / loss). El coche retirado se congela en `P`; la vista lo salta 10 m a un lado y lo esconde.
- Daño en carrera: `car.damage` (alerón, s/vuelta), `car.floorDamage`, `car.puncture`. Suspensión = retirarse en la
  línea. Tras la carrera, `development/damage.js` lo pasa a piezas (solo el jugador).
- Fiabilidad: probabilidad por grupo (`race-reliability.json mechanical`) a partir de **un escalar** de fiabilidad
  del coche (`car.js reliabilityOf`) × desgaste de unidades (`units.js`).
- Forma: `driver.morale` solo mueve el ritmo; `practice.confidence` mueve el control. No hay racha.
- Vista: `three/fx/sparks.js` (chispas y humo de bloqueo plano); nada de humo de motor, restos, fuego, comisarios ni
  piezas separadas (el GLB es `body` + ruedas + alerón trasero).

## 3. Contrato motor → vista (fijo; todos los paquetes lo respetan)

Nada de esto cambia el modo rápido salvo INC-3/INC-4 (§6). Flujos nuevos del modo por pasos: `${seed}::step::crash`
(física de incidentes) y `${seed}::step::failure` (síntomas de avería); nunca se reutiliza un flujo existente.

### 3.1 Por coche, en la instantánea (`stepRace.js` snapshot) y en el rastro del worker (`raceSession.js`)

| Campo (snapshot / rastro) | Tipo | Significado |
|---|---|---|
| `yaw` / `yw` | rad, centi-rad en el rastro | Ángulo del coche respecto a la tangente de la carretera en su punto (0 = recto; ± hacia la izquierda/derecha del sentido de carrera). Solo ≠ 0 en `motion` ≠ NORMAL |
| `motion` / `mo` | entero | 0 NORMAL, 1 SLIDE (trompo o derrape en curso), 2 OFF (fuera de pista circulando, va o vuelve), 3 STOPPED (parado, va a seguir), 4 CRASHED (parado contra la barrera o en la grava, fuera), 5 LIMP (dañado o averiado, lento, va a boxes o a aparcar), 6 PARKED (retirado y apartado en un sitio seguro) |
| `lateral` / `l` | m | Como hoy, pero puede salir de la carretera: hasta el muro o la grava (`edge` + escapatoria) |
| `surface` / `sf` | entero | 0 asfalto de pista, 1 piano, 2 hierba, 3 grava, 4 escapatoria de asfalto |
| `smoke` / `sk`, `skr` | `{kind, rate}`; kind entero, rate 0–100 (en el rastro `skr`, no `sr`: `sr` ya es el ángulo de rueda de `steering.js`; ver §8 INC-1) | kind: 0 ninguno, 1 neumático (trompo, bloqueo, quemar rueda), 2 vapor (refrigeración: blanco), 3 aceite (azulado), 4 fuego (llama + humo negro), 5 polvo (hierba/grava), 6 frenos (humo fino de disco) |
| `damage` / `dm` | objeto; entero empaquetado en el rastro | `{frontWing 0–3, rearWing 0–3, floor 0–2, susp [fl,fr,rl,rr] 0–2, puncture [fl,fr,rl,rr] bool, lossSecPerLap}`; 0 ok, 1 leve, 2 grave, 3 perdido (RF-DEV-08: perfecto/leve/grave/destruido) |
| `limp` / `lp` | 0–1 | Fracción de potencia o agarre que queda (LIMP) |

Empaquetado de `dm` en el rastro: bits `fw(2) rw(2) fl(2) sfl(2) sfr(2) srl(2) srr(2) pfl pfr prl prr` (20 bits).

### 3.2 Eventos (lista `events` del paso, como hoy)

| Evento | Campos | Uso |
|---|---|---|
| `impact` | `carId, other?, kind: "wall"\|"car"\|"gravel", speedKmh, s, lat, nx, nz, severity 0–1` | Ráfaga de restos y chispas, sonido, cámara, repetición |
| `partLost` | `carId, part: "frontWing"\|"rearWing"\|"wheel_fl"…, s, lat, vx, vz` | La vista suelta la pieza (cae y se queda en pista) |
| `failure` | `carId, component, mode: "sudden"\|"progressive", smoke kind, phase: "symptom"\|"stop"` | Humo, radio, banner |
| `debris` | `id, s, lat, pieces, part, until` | Restos persistentes en la pista hasta que los recoge la dirección de carrera |
| `marshals` | `post, s, side, flag: "yellow"\|"double"\|"blue"\|"none", carId?` | Comisarios en 3D con su bandera y el coche que retiran |

Lo existente (`mistake`, `contact`, `dnf`, `yellowZones`, `cars.debris`) sigue; los nuevos lo completan.

## 4. Diseño del motor (modo por pasos)

### 4.1 Movimiento de un coche fuera de control (INC-1)

Estado por coche nuevo en `engine/sim/crash.js`*: `yaw`, `yawRate`, `vx`, `vy` (marco de la carretera: a lo largo y
de lado), `motion`, `surface`, `stopUntil`. Integración en subpasos fijos de `crash.subStepSec` (NV 0,05 s) dentro
del paso de 0,25 s, solo para coches en `motion` ≠ NORMAL (coste nulo en carrera limpia, RNF-01).

- **Inicio del trompo** (en `mistakeTau`, con `kind = spin`): el coche conserva su velocidad y su dirección (no sigue la
  curva: la carretera gira por debajo, así que sale hacia el exterior por geometría). `yawRate` inicial de la tabla
  `crash.spin.yawRateDegS` (NV 200 °/s, V) con signo hacia el exterior; decae con `yawDamping`.
- **Fricción**: deceleración por superficie `crash.surfaces.<k>.mu × g` (asfalto deslizando ≈ 0,8–1,0; hierba ≈ 0,35;
  grava ≈ 0,6 con hundimiento creciente; S: estudios de escapatorias FIA) mientras desliza; el giro se frena con
  `yawFriction`.
- **Escapatoria y muro**: ancho de escapatoria por lado y por zona de la vuelta en datos del circuito
  (`data/circuits/<splineId>/runoff.json`* desde la malla: distancia del borde pintado a la primera barrera, y el tipo
  de superficie; `tools/assets/runoff.mjs`*); sin medir: `crash.runoffDefault` por tipo de curva (NV).
- **Parada**: v < `stopKmh` → STOPPED `crash.stopSec` (NV 0,8–1,5 s, V ≈ 1 s). En grava, probabilidad de quedar
  varado (`beachedChance` por velocidad de entrada) → CRASHED.
- **Reincorporación**: gira hacia el sentido de la pista a `rejoin.yawRateDegS` (NV 60 °/s), avanza a
  `rejoin.speedKmh` (NV 25) hacia el borde, **espera hueco** (nadie a menos de `rejoin.gapSec` detrás en su carril),
  entra en el borde y vuelve a NORMAL con `recoverySec` de ritmo reducido. Total V ≈ 5 s en asfalto, más en grava.
- **Muro**: si la trayectoria llega a la barrera con velocidad normal `vn`: `severity = f(vn, ángulo)`; rebote con
  `restitution` (NV 0,2) y giro; daños por §4.3 según la parte que toca (morro de frente → alerón delantero; lateral →
  suspensión de ese lado; trasero → alerón trasero y suspensión trasera). `severity > crash.retireAbove` → CRASHED.
- **La pérdida de tiempo es la del movimiento** (ya no `pendingMistake` fijo): el presupuesto por error del modo
  rápido sigue siendo el objetivo medio; se calibra `crash.spin` para que la pérdida media por trompo del modo por
  pasos quede dentro de ±15 % de la del rápido (test de equivalencia de errores existente, `mistakes.test.js`).
- **Salida ancha** (`wide`): igual con `yawRate` pequeño y sin trompo; recorre la escapatoria y vuelve.

### 4.2 Choques entre coches (INC-1)

En el contacto de un duelo (`duel.js contact`) o en la cadena de la primera curva, el reparto de quién y qué deja de
ser 50/50 a ciegas: sale de la geometría del par (solape, quién va delante, lado), con la misma tasa total de toques
y de abandonos por choque (calibrados contra f1db, SIM-C3):
- morro contra trasera → el de detrás pierde alerón delantero (`frontWing` 2–3), el de delante pinchazo o trompo (giro
  inducido: `yawRate` por el impulso);
- rueda con rueda → suspensión o pinchazo del lado tocado, posible trompo de uno de los dos;
- apretón contra el muro → el apretado al muro (§4.1).
El impulso se aplica a `vy`/`yawRate` de los dos y cada uno sigue con §4.1. Evento `impact` con su sitio.

### 4.3 Daños por pieza en carrera (INC-2)

`car.parts` en carrera: `frontWing, rearWing, floor, sidepod, susp[4], tyre[4]` con estado 0–3. Efectos (datos
`race-damage.json`* con esquema; NV con fuente):
- Alerón delantero leve: −carga delantera ⇒ subviraje (pérdida en curva lenta y media, `aero` de `physics.js`);
  grave: más; perdido: pieza en pista (`partLost`), pérdida grande y obligación de parar (cambio de morro, etapa
  `wing` de `pitStop.js`).
- Suspensión doblada: pérdida por vuelta + riesgo de rotura por vuelta; rota: el coche cojea (LIMP, rueda caída en la
  vista) a boxes si está cerca o aparca (PARKED); retirada.
- Pinchazo: LIMP a boxes con chispas y goma; si está lejos, riesgo de dañar suelo y suspensión.
- Suelo/pontón: pérdida por vuelta.
Toda pieza dañada va al evento de carrera que `development/damage.js` ya lee para pasarla a las piezas del coche
tras la carrera (RF-DEV-08), para todos los equipos (la IA paga sus repuestos en su presupuesto).

### 4.4 Averías con síntomas (INC-3)

`car.failure = {component, mode, smoke, symptomSec}`: el componente que falla elige el modo y el humo (tabla
`race-reliability.json failures`*): motor (vapor si es refrigeración, aceite si es interno, fuego raro), turbo/MGU-H
(humo negro y azul), caja (súbita o se queda en una marcha), hidráulica (pérdida de cambio o dirección), ERS (pérdida
de potencia, `limp`), frenos (humo de disco), electrónica (súbita). Progresiva: `symptom` durante `symptomSec`
(pierde potencia con `limp`, humo creciente), luego busca la escapatoria segura más próxima en datos (`runoff`) y
aparca (PARKED), humo que se apaga; súbita: se para donde está (STOPPED → PARKED si puede rodar, si no CRASHED, lo que
escala a VSC/SC como hoy). Tasas por grupo calibradas por era contra f1db (`measured.eras[].mechanicalByGroup`).

### 4.5 Fiabilidad por pieza y desarrollo (INC-3, modo rápido también)

La probabilidad por grupo deja de salir de un escalar: cada grupo lee su pieza (`development/parts.js`: estado,
desgaste en carreras, versión) — motor y caja de `units.js`, el resto de las piezas de `development`:
- **Madurez**: una pieza nueva o recién mejorada empieza con `immaturity` (NV) que baja con las vueltas (fallos de
  juventud); un desarrollo «Intenso»/«Emergencia» (RF-DEV-02) deja más inmadurez.
- **Desgaste**: `wear` sobre su vida (ya existe para unidades) sube el riesgo con la curva actual.
- **Daño arrastrado**: una pieza en estado leve/grave tras un golpe falla más.
- **Calor**: temperatura ambiente sobre la refrigeración del coche.
- Los rivales evolucionan igual (sus piezas y su desarrollo), sin trampas. La media por era y grupo se renormaliza a la
  de f1db (el 7.2 y `incidents.test.js` siguen siendo la puerta).

### 4.6 Forma del piloto (INC-4, modo rápido también)

`driver.form` en la carrera deportiva (guardado v6 con migración): `streak` (resultados frente a lo esperado en las 5
últimas carreras, con decaimiento), `morale` (ya existe), `incidents` recientes, `pressure` (compañero, contrato,
junta, carrera de casa). Efectos, normalizados para que la media del campo no cambie (calibración f1db intacta):
- errores: ánimo bajo o racha mala → más errores; confianza alta → menos (con techo);
- toques: piloto bajo presión o desesperado → más riesgo en el ataque y en la defensa;
- un incidente reciente sube el riesgo de otro en la misma carrera (tilt), y baja con las vueltas.
Datos en `driver-attributes.json effects.form`* con esquema. RF-STF-05 (moral por eventos con decaimiento).

## 5. Vista (INC-5, INC-6)

- **Pose**: `drawnYaw.js` deja pasar `yaw` del motor cuando `motion` ≠ NORMAL (fuera de pista, sin el tope de 6°);
  `raceClock` interpola `yaw` con el giro más corto; el lateral puede salir de la carretera y la altura sale del
  terreno fuera de ella (`roadSurfaceSampler` + `heightAt` de la malla).
- **Humo** (`three/fx/smoke.js`*): partículas en billboard con textura procedural (ruido), crecen, se aclaran y se
  desvían con el viento del clima; iluminadas por la luz de la escena (de noche, más oscuras); emisión por rueda en
  trompos y bloqueos, estela de motor según `smoke.kind` (vapor blanco que se disipa rápido, aceite azulado denso,
  fuego con llama aditiva corta y humo negro), polvo marrón y piedras en hierba/grava. Presupuesto por calidad
  (`view-look.json fx.smoke`*), pool fijo, determinista por semilla y reloj de carrera (como `sparks.js`).
- **Restos**: ráfaga en `impact` (fragmentos de fibra de carbono instanciados, con giro y rebote en el suelo),
  restos persistentes de `debris` en la pista; chispas del suelo y de la caja contra el asfalto.
- **Piezas**: el pipeline separa el **alerón delantero** como nodo `front_wing` (etapa `frontwing` de
  `build_assets.py`, como `split_flaps.py`; nunca en modelos ND, `carFlaps.js noDerivatives`); daño leve = placa
  lateral fuera, grave = ladeado, perdido = escondido y una copia cae como resto; suspensión rota = rueda con camber y
  arrastrada; pinchazo = goma deshecha y chispas de la llanta. En el coche procedural, lo mismo con sus mallas.
- **Coche retirado**: rueda hasta su sitio (PARKED) en vez de saltar; **comisarios** (figura del mecánico con mono
  naranja, `pit-crew` figura) en el puesto más cercano con bandera amarilla agitada, extintor si hay fuego, y
  empujando el coche detrás de la barrera; restos recogidos cuando la dirección de carrera lo decide.
- **Realización** (INC-6): secuencia `incident` en `broadcast.json sequences` (corte en directo a la cámara que ve el
  sitio, mantener mientras el coche se para, repetición con 2–3 ángulos y plano del garaje), con las reglas de ritmo de
  corte de TV-DIRECTOR.md.

## 6. Paquetes (en paralelo salvo donde se indica)

| Paquete | Contenido | Toca | Puerta |
|---|---|---|---|
| **INC-1** Física de incidentes | §3 contrato en el motor, §4.1, §4.2, rastro del worker | `engine/sim/crash.js`*, `stepRace.js`, `duel.js`, `lateral.js`, `worker/raceSession.js`, `race-physics.json crash`* + esquema | golden del modo rápido intacto; `mistakes`, `tacticsDamage`, `equivalence`, `orderWatch`, `incidents.test` (abandonos por choque ±25 % de f1db) |
| **INC-2** Daños por pieza | §4.3 en carrera, pit con cambio de morro, eventos a `development/damage.js` para todos | `stepRace.js` (después de INC-1), `race.js` solo lectura, `race-damage.json`* | ídem |
| **INC-3** Averías y fiabilidad por pieza | §4.4, §4.5 | `incidents.js`, `race.js failureOf`, `car.js`, `development/*`, `units.js`, `race-reliability.json` | golden regenerado a propósito; `incidents.test` y `measureIncidents` por era y grupo dentro de su banda; 7.2 rápido (≥ 34/38, Spearman ≥ 0,9) |
| **INC-4** Forma del piloto | §4.6 | `career.js`, `save.js` (v6), `skills.js`, `race.js mistakeChanceOf/incidentChanceOf`, `driver-attributes.json` | ídem INC-3; media del campo intacta |
| **INC-5** Efectos y piezas en la vista | §5 humo, restos, piezas, pose, comisarios; pipeline `frontwing` | `three/fx/*`, `Race3D.js`, `drawnYaw.js`, `raceClock.js`, `three/marshals/*`*, `tools/assets/blender/split_frontwing.py`* | RNF-02 (fps con 20 coches y un incidente grande), capturas en la app |
| **INC-6** Realización y HUD de incidentes | §5 secuencia, banners de daño y avería con iconos, radio | `components/director/*`, `broadcast.json`, `hudBanners.js`, `texts.js` | tests del director |
| **HUD-R** HUD rediseñado (unslop) | §7 | `components/*Hud*`, `tower.js`, `DriverCard.js`, `FlagBanner.js`, `styles/*`, `icons.js`, `DESIGN.md` | tests del HUD, capturas en la app 1920 y 1366 |

Orden: INC-1, INC-3+INC-4 (un carril), INC-5 (contra el contrato §3, con datos de prueba) y HUD-R en paralelo; INC-2
tras INC-1; INC-6 tras INC-1 y HUD-R. Cada paquete: commit en español citando requisitos, fila en §8, tests citados.

## 7. HUD rediseñado (HUD-R, skill unslop)

Dirección (5 líneas, unslop):
- **Producto**: un manager de F1 de todas las épocas que se juega viendo la carrera como en la tele y dando órdenes
  desde el muro.
- **Carácter**: exacto, nocturno, con nervio.
- **Mundo**: el muro de boxes de noche: pantallas de telemetría, cinta de cronometraje, banderas de comisario, el
  amarillo de las luces del SC.
- **Momentos**: (1) la torre de tiempos, que se mueve de verdad al cambiar de posición (las filas se deslizan, el
  hueco hace tween) y marca los incidentes con iconos de lo que pasó; (2) la tarjeta del piloto propio, con el coche en
  planta y sus daños por pieza encendidos en su sitio (alerón, ruedas, suspensión, motor).
- **Firma**: el corte a 45° del logo (`--mn-cut`), usado en los bordes de los elementos que entran, y nada más.

Reglas: tokens de `DESIGN.md` (oro/marino/hueso, Archivo + Chivo Mono); iconos de una sola familia (`components/
icons.js`, 24 de rejilla, trazo 1,6) ampliada con los del incidente (trompo, choque, alerón, suspensión, pinchazo,
humo de motor, fuego, vapor, caja, frenos, comisario, bandera doble, restos); fuera los bucles infinitos sin vida
(`flagBanner.css` pulso, rayas y barrido; `broadcast.css` onda de radio cuando no habla nadie); movimiento que explica
(entrada con el corte, números que hacen tween, filas que se deslizan); una curva y tres duraciones
(`--mn-ease`, `--mn-dur-1..3`); nada animado en width/height/top/left; `prefers-reduced-motion`; textos por
`texts.js` (RNF-08); contraste RNF-09.

## 8. Estado

| Paquete | Estado | Notas |
|---|---|---|
| INC-1 | Hecho (2026-12-09, rama `wp/inc-physics`) | `engine/sim/crash.js` (flujo `${seed}::step::crash`, subpasos de 0,05 s solo para coches fuera de NORMAL) + `race-physics.json crash` con esquema (`enabled: false` = modo por pasos de antes byte a byte). **Trompo**: conserva velocidad y dirección, sale por fuera por la curvatura de la trazada (signo de las curvas), frena con μ·(g + carga·v²) + arrastre·v² por superficie (pista, piano de `trackKerbs`, hierba, grava que se hunde, escapatoria de asfalto), 200 °/s con la trasera fuera frenado a 360° (V), para (STOPPED 1 s, V), gira hacia la pista, avanza al borde (OFF), **espera hueco** (nadie que le alcance en 1,5 s a su velocidad relativa; en el asfalto sale ya) y vuelve con la ley de tracción de la salida del pit lane. **Salida ancha**: sigue el 85 % de la curva frenando, hasta 3 m fuera, vuelve cediendo a lo largo del borde. **Muro** al final de la escapatoria (`runoffDefault` por tipo de curva hasta tener `runoff.json` por circuito): `impact` con severidad, rebote, giro; un error o un toque nunca abandona por el golpe. **Toques §4.2**: mismas tiradas del flujo de duelos en el mismo orden; con `contact.geometry` quién se lleva qué sale de la pareja (morro contra trasera: alerón al de detrás, pinchazo o trompo al de delante); la mitad de los «loss» acaban en trompo (flujo crash) que paga esos segundos. **Abandonos**: `retire` en el mismo paso (mismo número y momento); luego el accidente/choque sigue deslizando hasta la barrera o parar (CRASHED) y la avería/combustible/suspensión se aparta a la escapatoria más ancha (PARKED), solo para la vista. Instantánea y rastro §3.1 (`yw mo sf sk skr dm lp`, solo cuando algún coche no está en su valor por defecto), eventos §3.2 `impact`, `debris`, `marshals` (puesto = curva más cercana, bandera de `yellowZones`). `scenarioKit` gana `onStart` y `motion/yaw` en las instantáneas. **Medido** (24 carreras de `mistakes.test.js`, Baréin 2024): trompo, pérdida del movimiento 6,83 s frente a 4,05 s del modo rápido (+69 %), neta 4,07 s tras la liquidación; salida ancha 1,52 s de movimiento, neta 2,71 s frente a 2,86 s. Toques de duelo en 32 carreras de `orderWatch`: 56 (antes 53; rápido 67); abandonos por choque 21/640 = 0,89 de f1db (antes 19/640 = 0,81); cambios de orden sin causa 0 (antes 1). `equivalence.test.js`: media 1,0005 / 0,9997, dispersión del campo 1,0138; toques 164 frente a 234 del rápido. `incidents.test` y golden del modo rápido intactos. RNF-01: sin coste medible (6 carreras con y sin la física: 156 s frente a 161 s); el test de 4000 ms falla en esta máquina cargada ya antes del cambio (5,6 s en la línea base, 13,4 s en esta tanda con decenas de procesos de otros agentes). **Desviaciones**: (1) el trompo físico cuesta de media más que el presupuesto del modo rápido (`race-eras.json mistake.costSec` 1,2-5 s, de memoria): el exceso se devuelve en el resto de la vuelta y siguientes como el arranque (`crash.loss.giveBackShare` 1, a lo sumo +4 % de ritmo, `shapeDrive`); se propone recalibrar `costSec` del trompo (≈ 6-7 s, V: ≈ 5 s solo de maniobra en Baréin 104:29) cuando INC-3/INC-4 regeneren el golden a propósito; (2) el rastro usa `skr` para el ritmo del humo porque `sr` ya es el ángulo de rueda de `steering.js` (§3.1 corregido); (3) `snapshot.damage` conserva su forma de SIM-7 (palabras, para `tacticsHud.js`/`DamageRow`) y añade los enteros de §3.1 en `damage.states`; el rastro `dm` es el de §3.1 (18 bits, `crash.js packDamage/unpackDamage`); (4) un coche fuera de control sale del anillo de coches en carretera: los demás no lo esquivan mientras desliza (en la práctica ya está fuera de la pista); al volver espera hueco. **Abierto**: `runoff.json` por circuito desde la malla (`tools/assets/runoff.mjs`), quedar varado en grava (solo para abandonos), comisarios que retiran el coche, el SC/VSC que espera a que el coche vuelva, la vista (INC-5). |
| INC-2 | Hecho (2026-12-09, rama `wp/inc-physics`, tras INC-1) | `engine/sim/raceDamage.js` + `race-damage.json` con esquema (`raceDamage.test.js`): `car.parts` en carrera para todos los coches (`frontWing, rearWing, floor, sidepod` 0-3, `susp[fl,fr,rl,rr]` 0-2, `tyre[4]` 0-3). **Origen**: los toques de siempre (consecuencia «wing» = `car.damage` como estado; pinchazo y suspensión rota en la rueda que da la geometría de la pareja: el de delante la trasera, el de detrás la delantera, del lado del otro coche) y los golpes de INC-1 contra la barrera (la parte que toca por el ángulo del golpe en el marco del coche: morro → alerón delantero, cola → alerón trasero y suspensión trasera, lado → suspensión de ese lado y pontón; estado por severidad; un coche que sigue en carrera se queda como mucho con la suspensión doblada). **Efectos**: el alerón dañado gasta su pérdida donde manda el agarre (sensibilidad de la traza, como el neumático: subviraje en lentas y medias) en vez de en `physics.js aero` (desviación: la carga por eje no está separada en la traza); suspensión doblada (0,6 s/vuelta) y pontón cuestan en el presupuesto del modo por pasos y la doblada se rompe con 1 %/vuelta (flujo crash); rota, cojea (LIMP, 45 % del ritmo) hasta la línea o como mucho 15 s y se aparta y abandona en esa vuelta como antes (`retireAtLine`, sin abandonos nuevos salvo esa rotura; cojear la vuelta entera desde la primera curva metía a todo el campo en un tren a 40 km/h y daba cambios de orden sin causa en `orderWatch`); pinchazo = LIMP con `sparks` y, si da una vuelta entera, riesgo de suelo (`car.floorDamage`) y de doblar esa suspensión; un alerón perdido da `partLost`. **Boxes**: la etapa `wing` de `pitStop.js` (cambio de morro: `car.damage` a 0) deja el alerón en 0 y los neumáticos nuevos borran el pinchazo; la suspensión no se repara (abandona en la línea). **Desarrollo**: eventos `partDamage` de todos los equipos; `development/damage.js raceIncidents` los da como `kind: "parts"` con la pieza y el estado de `development.json` y `rollDamage` los aplica como impactos medidos sin volver a tirar los toques ni los trompos de ese piloto (las retiradas se siguen tirando). La instantánea conserva `damage` de SIM-7 y añade `damage.states` (con pontón), `limp`, `motion` 5 y `sparks`; el rastro `dm`. Con la física apagada `sim.crash` no existe y el hash del motor es el de antes (comprobado contra el árbol de `a976a085`). **Medido**: 32 carreras de `orderWatch` (Baréin 2024): abandonos por choque 25-26/640 ≈ 1,06-1,10 de f1db (INC-1: 0,89; banda ±25 %: la rotura de la suspensión doblada añade unos pocos), toques 59 (rápido 67), cambios de orden sin causa 0 y pases invertidos 0 (un coche que cojea cuenta como «incidente» en el vigilante); hashes del motor de `raceWorker.hudPit.test.js` regrabados (los anteriores ya no correspondían a `a976a085`); `mistakes.test`: trompo neto 4,15 s / rápido 4,05 s (movimiento 6,58 s), salida ancha 2,68 / 2,86 s; escenario de muro (Baréin, curva más rápida, escapatoria 0,5 m): golpe de severidad 0,63 → alerón trasero grave y suspensión trasera doblada, el coche sigue. `incidents.test`, golden rápido y `development.test` en verde. **Abierto**: «cojear a boxes si está cerca» (hoy abandona en la línea), la IA pagando sus repuestos con su presupuesto (los eventos están; falta el lado de la carrera deportiva de los rivales), daño de pontón/suelo por pianos en el modo por pasos más allá del de siempre, la vista (INC-5) de las piezas. |
| INC-3 | Hecho (2026-12-09, `wp/inc-reliability`) | `incidents.js partFactorsOf`: cada grupo lee desgaste de unidades × daño × inmadurez × calor (refrigeración de los pontones frente a la parrilla con la pista caliente), renormalizado por carrera y grupo a media 1 (`race-reliability.json mechanical.byPart/maturity/heat`, NV). `failureDetailOf` + tabla `failures` (componente, súbita/progresiva, humo 2/3/4/6, `symptomSec`, `limp`; turbo solo turbo o ≥ 2014, MGU-H 2014-2025, ERS solo con energía) → `car.failure` en `failureOf` (flujo `seed::failure::<coche>::<vuelta>`), dnf con `failure/mode/smoke`, radio `failure` y comentario ES/EN. Madurez en `development/maturity.js` (pretemporada × reset, mejoras por punto × ritmo, vida media en vueltas; rivales igual en `rivalDevelopmentStep`). `calibration` 2006-2013 `mechanical` 1,2161 → 1,10 (la renormalización quita el desgaste medio bajo de las unidades de dos carreras). measureIncidents rápido, averías por coche y carrera sim/real antes → después: 76-79 0,91 → 0,90; 80-88 1,06 → 1,07; 89-93 0,99 → 0,98; 94-99 1,08 → 1,06; 00-05 0,96 → 0,94; 06-13 1,03 → 1,01; 14-21 1,09 → 1,04; 22-26 0,98 → 0,99 (accidentes+choques después de la apertura y apertura sin cambios fuera de ±0,1). `incidents.test` en verde (2012: 0,0965/0,1018). Golden rápido regenerado con WRITE_GOLDEN=1. Tests `reliabilityParts.test.js`. measureIncidents `--mode step --seasons 1 --years 1997,2012,2024` (17-24 carreras por era, muestra pequeña): averías sim/real antes → después 1,07 → 1,01, 0,90 → 1,00, 0,91 → 0,74 (≈ 26 averías en 2024: dentro del ruido de la muestra, pendiente de una medida con más temporadas). Modo por pasos: los síntomas (LIMP, humo, aparcar) son de INC-1, que lee `car.failure`; aquí el coche sigue retirándose en `failTau`. **Síntoma en el modo por pasos (2026-12-10, al fusionar con INC-1/INC-2)**: una avería progresiva empieza a verse `symptomSec` antes de `failTau` en la misma vuelta (más corta si la avería cae pronto en la vuelta): `motion` LIMP, ritmo × `car.failure.limp`, humo de su tipo que crece desde `crash.smoke.symptomStartShare` × `failureRate` hasta el máximo al pararse y se apaga en `failureFadeSec` (el fuego, el doble) donde aparca; eventos §3.2 `failure` con `phase` `symptom` y `stop` (`crash.js failurePhase/failureSmokeRate`). Antes de esto el humo de `car.failure` salía desde el principio de la vuelta. Abandono en la misma vuelta y en el mismo punto que antes. Test en `crash.test.js`. Desviación: el SC del test `safetyCar` puede adelantar a un coche en trompo bajo SC (art. 55.8 FIA, «coche con un problema evidente»); el test ya no cuenta a los coches fuera de NORMAL, como no cuenta a los que están en boxes |
| INC-4 | Hecho (2026-12-09, `wp/inc-reliability`) | `drivers/form.js`: `driver.form {streak, incidents, pressure}` para todos los pilotos tras cada carrera (racha frente a la parrilla con decaimiento 0,8, abandono propio −0,6; incidentes propios con decaimiento 0,6; presión por compañero en mejor racha, último año de contrato, junta < 30 y carrera de casa); ánimo que vuelve a 70 un 8 % por carrera (RF-STF-05). Riesgo de error y de toque (ataque y defensa) normalizado a media 1 en la parrilla en `createRace`; tilt tras trompo, salida o toque (+0,5, × 0,8 por vuelta, sin sorteos, igual en los dos modos) con `norm` 0,988 medido (0,003802 errores por vuelta-coche sin tilt, 0,003846 con él). Datos `driver-attributes.json effects.form.driverForm` + esquema; guardado v6 con migración v5 → v6. Tests `drivers/form.test.js`; `mistakes`, `tacticsDamage`, `equivalence`, `skills`, `development`, `seasonValidation` en verde. Criterio 7.2 rápido (100 ejecuciones por temporada): antes 34/38 y Spearman 0,920 → después 35/38 y 0,918 (1994 pasa a 54 % con el campeón real primero; 1976, 2000 y 2006 siguen segundos). `orderWatch` falla igual antes y después (0 cambios sin causa en Bahréin 2024), ajeno a estos paquetes |
| INC-5 | Hecho (rama `wp/inc-view`, 2026-12-09), sin fusionar | Pose: `drawnYaw.js engineYawOf` (yaw del motor sin tope de 6° fuera de NORMAL), `raceClock.incidentAt` (mo/yw por el giro más corto/sf/sk/dm/lp), `racingLine.offRoadMotion` (fuera del asfalto sin recorte), suelo de la malla fuera de pista; retirado sin contrato rueda hasta el lado (`retiredRollOf`, `fx.retired`). `three/fx/smoke.js` (billboard con ruido sembrado, viento, luz de la escena, pools por calidad; sustituye `fx.lockupSmoke`), `debris.js` (impact, debris, partLost), `carDamage.js` (GLB y procedural), chispas de impacto y llanta en `sparks.js`, `three/marshals/marshals.js` (figura del mecánico, bandera, empujar, extintor). Pipeline `frontwing` (`split_frontwing.py`, `data/car-frontwing.json`). Gancho de desarrollo `window.__ocInjectIncident`. Capturas en `docs/manager/validation/incidents/` (Albert Park 2002 con GLB). **Desviaciones del contrato §3** a cerrar con INC-1: `sr` ya es el giro de rueda del rastro (`steerAt`), la vista lee la tasa del humo de `skr`; `dm` se desempaqueta LSB primero en el orden de la tabla (18 bits, no 20; `raceClock.packDamage/unpackDamage`); `s` de los eventos como fracción de vuelta (≤ 1) o metros. Abierto: fps (RNF-02) medidos con la máquina cargada por el pipeline; revisión humana de los cortes de alerón (`car-frontwing.json`); 2023 en fallback por triángulos. **Fusión con INC-1/INC-2 (2026-12-10)**: la etapa `frontwing` terminó (147 coches separados, 10 en fallback; disco = manifiesto). `liveStartView`/`raceView` cuentan aparte los coches en incidente (`liveViewWatch sunkAfterYawIncident/offBodyIncident`; el desvío de yaw solo para los que corren): en 3 salidas por circuito, 0 solapes y 0 coches fuera entre coches normales; los fuera de pista (Melbourne 1373 fotogramas, Monza 1388) y 18 solapes en Monza son todos de un coche en trompo o accidentado. Abierto: un coche que desliza atraviesa a los que pasan a su lado (desviación (4) de INC-1). |
| INC-6 | Hecho (2026-12-10, rama `wp/inc-director`), sin fusionar | **Realización** (`components/director/incidentSequence.js`, datos `broadcast.json sequences.incident` con esquema, `status: pending`): candidatos = `impact` con `severity` ≥ 0,3, `partLost`, `failure` (symptom/stop) del jugador o de los 6 primeros, `mistake` spin/wide de los 6 primeros o del jugador, abandono del jugador, y del rastro el coche que **entra** en SLIDE (top/jugador: el trompo de un toque no tiene `mistake`) o en CRASHED; gana el de más puntos (`relevance.score` + `userBonus`); nada sin `at` (modo rápido), ni de hace más de 4 s de carrera. Fases: **live** = corte a la cámara de pista que cubre el sitio (la elección por zonas de `cameraZones.zoneChoice` con la semilla; en la app, sin rig en el realizador, la TV de zonas de `Race3D` elige de nuevo para el nuevo sujeto), sujeto = el coche del incidente, ≥ 4,5 s **reales** (el `minShotSec` de TV-DIRECTOR) y mientras `motion` ∈ {1,2,3,5}, como mucho 12 s de carrera (la repetición cabe en el buffer de 25 s) o 10 s reales; **replay** = la pide al acabar el directo (`incident.request`) y `LiveRace` la pone con `planReplay` y `incidentReplayConfig` (4 s antes, 6 s después, 2-3 ángulos de ≥ 3 s, sin onboard, ángulos de pista de tipo `highWide/grandstand/corner` si cubren el sitio: `tracksideFor(..., types)`); espera hasta 1,5 s reales a que empiece; **garage** = cámara `garage` de `pitRig` sobre el box del equipo (`pitCameras.teamBoxOf`, por `boxSlot`) 3-5 s reales sacados con la semilla, solo jugador o top 6 y nunca con el SC fuera. Sin ping-pong: 6 s reales entre secuencias y 30 s de carrera por coche. **Prioridades**: no entra bajo los guiones de salida/meta, la parada del coche seguido ni una secuencia del SC ya en el aire; mientras corre, `scDeploy`/`scRestart` no avanzan, así que el SC desplegado por el incidente se filma justo después (test). Clase `incident` = `pitSeq` en `directorPriorities`, corte `top` en `pacing.events` (corta al instante, uno cada 12 s); en `Race3D` el plano `incident` se ritma y se mantiene como los demás. Las repeticiones de la cola esperan mientras corre y descartan lo ya mostrado. Determinista (sin `Math.random`; misma carrera y semilla = mismos estados). **HUD con el motor real**: tarjeta, mapa de daños y marca de la torre leen el rastro en el reloj de la imagen (`incidentModel.carAtPose`: `motion`, humo de `skr`, `lp`, `dm` de 18 bits LSB primero vía `raceClock.incidentAt`; antes leían la instantánea del motor, por delante de la imagen); `damageMapOf` lee `damage.states` de la instantánea (antes se perdían suspensión y alerón trasero); `mirrorIncident` leía el ritmo del humo de `sr` (el giro de rueda): ahora `skr`. Banners: el `impact` coche-coche nombra al otro (`other`), un roce (< `byKind.crash.minSeverity` 0,15) no es accidente, avería y abandono dicen la pieza con los nombres de `race-reliability.json` (`FAILURE`). Radio: `incidentModel.incidentRadioOf` (trompo, salida, golpe, pieza perdida, síntoma de avería, abandono por accidente; `hud.json incidents.radio`) con textos ES/EN en `texts.js incidentRadioText`; «ver repetición» de accidente/daños/avería/abandono usa la repetición de incidente; rótulo «Incidente» en la repetición. **HUD-R2 abiertos cerrados**: (1) la placa de radio vacía eran mensajes sin texto (`battle-*` del duelo y `spray`): `radioLines.radioLine` junta `radioText` y `battleRadioText`, `spray` tiene texto y `worded` quita de la placa y del feed lo que nadie dice; (2) a bordo no había rótulo inferior: `hud.json broadcast.plate.views` + `onboard`, el rótulo va encima de la banda en la misma zona (`hudLayout centrePlate`, `.bc-stack`), también en el inserto onboard del realizador. Tests: `director/incidentSequence.test.js` (25) y 7 nuevos en `hudR.test.js`; `hudR` corregido (el humo se leía de `sr`). Medido: 42 suites (director, replay, hud*, broadcastHud, flagBanner, tower, driverCard, raceClock, playback, raceView, energy, weekendLive, sessionFlow, three/cutPacing, tvPacing, liveStartView, cameras, pit*, engine/worker) con 663/664 en verde; el único rojo es el ya conocido de `three/cameras.test` (zonas 21 frente a 35). **Desviaciones**: la cortinilla queda en `replay.stingSec` 1,7 s (una sola cortinilla, test de VIEW-13) en vez de los 1,8 s del vídeo; el plano en directo no tiene cámara propia nombrada en la app (la TV de zonas la elige para el sujeto nuevo); el garaje enseña el box vacío (los mecánicos solo están en una parada). **Abierto**: revisión en la app con una carrera real (trompo, muro, toque, avería con humo) y capturas; el plano «ángulo alto» depende de que el rig tenga esos tipos en la zona. |
| HUD-R | Hecho (2026-12-09, rama `wp/hud-r`) | Auditoría unslop sobre capturas reales (`docs/manager/validation/hud-r/before-*`) y rediseño del HUD en directo con la dirección del §7. Torre: filas que se deslizan (FLIP con `transform`), huecos con *tween* (`motion.js`), una marca por coche con icono y palabras (`incidentModel.rowMarkOf`, `hud.json incidents.marks`). Tarjeta: coche en planta (`CarDamageMap.js`) mini en la cabecera y grande en la fila de daños, con cada pieza del §3.1 encendida (alerones 0-3, fondo 0-2, suspensión por esquina, pinchazo, humo de motor, cojera); `damageOf` lee el contrato §3 y el `dm` empaquetado. Banners `damage`/`failure`/`dnf`/`crash` (eventos `partLost`/`failure`/`dnf`/`impact`) con icono. Bandera sin bucles (entrada con barrido de corte a 45°, un golpe, quieta), radio con onda solo mientras se habla, 18 iconos nuevos en `icons.js` (`ICONS_INCIDENT`), textos en `texts.js INCIDENT`. Herramienta de desarrollo `window.__ocHud` (`hudPreview.js`). Tests `hudR.test.js` y los del HUD; capturas `after-*` a 1920×1080 y 1366×768. **Enmienda propuesta al §3.1**: el empaquetado de `dm` que se lista suma 18 bits, no 20 (`hud.json incidents.damagePacking`). Abierto: la flecha de sentido de `energyGauge.js` sigue siendo un glifo de texto; el mapa de daños espera a INC-1/INC-2 para datos reales (hoy, el daño SIM-7 y el gancho). |
| HUD-R2 | Hecho (2026-12-09, rama `wp/hud-r2`) | HUD-R dejaba la carrera casi igual que antes (mismas cajas, misma composición). Rediseño radical con unslop en modo completo (DESIGN.md §6.5 «HUD-R2»): **composición de marco** (bloques pegados al borde, `hud.json layout.edgePx` 0, cada uno con el corte de 45° hacia la imagen) y **una anatomía de placa** para todo (tinta, losa de color con cifra o icono en tinta, códigos y cifras en Archivo al 125 %; `styles/hudR2.css`). Torre como pizarra de boxes: pizarra de vuelta con cuenta atrás en oro, losa de posición (oro = tuyo; verde/rojo 3 s al ganar/perder puesto), regla del hueco (`tower.ruler`), neumático con vueltas en cada fila, corchete de lucha, DRS abierto con palabra (solo 2011-2025), retirados bajo línea discontinua. Gráfico de lucha con tendencia del hueco (`BroadcastHud.BattleGraphic`, `broadcastModel.battleTrendOf`, `broadcast.battle`) sobre el rótulo inferior. Tarjeta: losa de oro, columnas como ranuras, neumático como instrumento (`DriverCard.TyreGauge`), coche en planta de 72 px en la fila de daños. 8 iconos nuevos (`ICONS_BROADCAST`). Rótulo inferior, radio, banners, temporizador de boxes, etiquetas 3D y placa de bandera con la misma anatomía y la misma entrada (placa, losa, palabras). `__ocHud.lapsLeft` para revisar la cuenta atrás. Tests `hudR2.test.js`; capturas y hojas antes/después en `docs/manager/validation/hud-r2/`. |
