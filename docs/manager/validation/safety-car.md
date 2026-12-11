# Coche de seguridad con la librea de OverCut (2026-12-09)

Requisitos: RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-03, RNF-04, RNF-07, SRS §3.3 y §7.3, criterio 7.2.
Rama `wp/sc-model`.

Petición del usuario: usar el modelo "mercedes_sls_safety_car.glb" como coche de seguridad y cambiar su librea para
poner el logo de OverCut (`overcut/frontend/public/LogoOverCut.png`) "de la mejor manera posible". Hasta ahora la vista
dibujaba un coche de seguridad procedural (una caja con cabina y barra de luces, `Race3D.js buildSafetyCar`).

## Origen y licencia

- "Mercedes SLS Safety Car" de Dave Love (https://sketchfab.com/Tyler_Dave), CC BY 4.0
  (https://sketchfab.com/3d-models/mercedes-sls-safety-car-1c7ce092d4e4410dab3d7d02dc87a6a2). El original está en la
  caché del pipeline (`<caché>/sources/safety-car/`), no en el repo.
- Modificado: librea propia, todas las marcas de terceros quitadas, sin cristales rotos ni interior de alto detalle.
  Atribución en `data/safety-car.json` y en el showroom (`Showroom.js SafetyCarCredit`, desde 1993).
- **`riskRipped: true`**: es del mismo autor que los coches del manifiesto ya marcados así (su perfil dice que
  reutiliza y repinta modelos de otros) y conserva nombres internos de un mod (`int_cuciture`, `griglia`). Las builds
  públicas no lo cargan y siguen con el procedural (SRS §3.3, `manifest.js allowed`).

## Librea (pintada en 3D)

`tools/assets/blender/safety_car_texels.py` guarda, para cada texel de la textura de la carrocería (`carpaint`, 2048 px),
su punto 3D y su normal; `tools/assets/safety_car_livery.py` decide el color de cada texel por su sitio en el coche, así
que no hay que adivinar cómo están giradas las islas UV y ninguna marca del original puede transparentarse (de la
textura original no se usa nada). Parámetros en `tools/assets/assets.config.json safetyCar` (RNF-07):

- Azul marino del logo delante y dorado detrás de un plano diagonal (el corte del logo), con un filete hueso de 1,8 cm
  a cada lado; bajos en tinta; las caras que miran al suelo, más oscuras.
- Logo de OverCut de 0,85 m en el capó (legible desde delante) y de 0,34 m en la tapa del maletero (desde detrás),
  proyectados como pegatinas sobre su cara.
- «SAFETY CAR» en los dos costados en Archivo (OFL, la tipografía de la interfaz; `<caché>/fonts/Archivo.ttf`), con
  el color que cambia con el fondo como en el logo: hueso sobre azul, azul sobre dorado.

Marcas de terceros eliminadas (SRS §7.3): las de la textura (Allianz, F1, AMG, "Online Super Racing Weekend", la
estrella del capó y del morro) desaparecen al repintar; la mitad de la textura `details` con la estrella y el emblema
pasa a un gris liso; las insignias que son geometría se borran por cajas de `safetyCar.badges` (estrella de la parrilla,
estrella y letras del maletero, letras de las aletas) o, donde tapan un hueco, se pintan lisas (insignia del capó).

## Modelo para el juego

`tools/assets/blender/prepare_safety_car.py` (etapa `python build_assets.py safetycar`):

- Convenio de los coches: metros, Y arriba, morro a -Z, origen en el eje trasero a ras de suelo; ya venía a escala
  real (4,67 m; el SLS mide 4,64 m), batalla 2,70 m (real 2,68 m).
- Nodos `body`, `lightbar_lens` y `wheel_fl/fr/rl/rr` (origen en el buje; rodar = girar su X local).
- La barra de luces en dos materiales emisivos, `sc_light_l` y `sc_light_r`, uno por mitad del coche (con un `extras`
  distinto: si no, el `dedup` de gltf-transform los fundía en uno).
- Fuera `DAMAGE_GLASS_*`, `COCKPIT_HR` y las 2 104 caras de cristal roto que llevan las puertas en su propia malla.
- LOD 83 715 / 33 525 / 10 104 triángulos (el original, 174 203); comprimidos con Meshopt y KTX2 a 2048 / 1024 / 512 px:
  1,6 / 1,2 / 0,7 MB (RNF-03: ≤ 8 MB).
- Salida en `public/manager-assets/safety-car/` (no versionado; release `safety-car-20261209` del repo de assets) y
  `data/safety-car.json` (esquema `engine/packs/schema/safety-car.schema.json`).

## Vista

`three/assets/safetyCarAsset.js createSafetyCarAsset` envuelve al procedural como `createAssetCar` a un F1: el procedural
se ve hasta que llega el GLB (y se queda si no llega), y `setLights([izquierda, derecha])` y `roll(metros)` mueven los
dos; cada mitad de la barra se enciende con los colores de `broadcast.json scView.model`. `Race3D.js` lo usa cuando
`safetyCarAsset()` lo permite.

## Comprobado

- Renders del pipeline: `safety-car/render-*.jpg` (morro sin estrella, capó con el logo, zaga, costados); el original
  en `safety-car/original-*.jpg`.
- En la app (puerto propio, `hudPit.mjs --scenario setup`, Albert Park 2013, carrera en pausa antes de la salida, cámara
  de desarrollo): `safety-car/app-melbourne-2013-{front,rear,top}.jpg`, aparcado tras la parrilla, los 3 LOD cargados.
- Tests: `three/assets/safetyCarAsset.test.js` (esquema, licencia y build pública, carga con el procedural de respaldo,
  luces y ruedas, crédito del showroom), `tools/assets/test_build_assets_stages.py`.

## Abierto

- La barra encendida no se ha visto en la app (antes de la salida está apagada); el parpadeo por mitades está cubierto
  por los tests.
- El disco de rejilla de la parrilla, donde estaba la estrella, queda como un sensor oscuro.

## PF-3: el SC se mueve como un SLS (11/12/2026)

Requisitos: RF-SIM-10, RF-SIM-01, RF-3D-04, RNF-02, RNF-05, RNF-07 (docs/manager/PISTA-FLUIDA.md, PF-3). Rama `wp/pf-safetycar`.

**Antes.** El motor llevaba al SC por la forma de la traza de un F1 escalada a su vuelta (`lapFactor`), con las rectas
cortadas a la punta del coche de la era: frenadas instantáneas de hasta 41 m/s², 6 g laterales en Monza, 5 m/s² de
aceleración a cualquier velocidad, salida del pit lane dibujada sobre el eje de la pista y desaparición en seco en la línea
de entrada. El tren lo sujetaban un tope de ritmo fijo y pinzas de posición. La vista interpolaba en línea recta entre
instantáneas y, en la app, el SC solo llegaba con el tick: quieto durante 0,2-0,4 s y salto de 6-20 m.

**Ahora.**

- `data/balance/safety-car-dynamics.json` (+ `engine/packs/schema/safety-car-dynamics.schema.json`): ficha del SLS AMG
  (fuente: prensa de Mercedes-Benz 2009 para potencia, Cx, punta, 0-100 y batalla; NV para masa con equipo, tracción,
  frenada, agarre lateral, área frontal, rodadura y rendimiento de transmisión), ritmo, conductor, pit lane, lateral, tren y
  carrocería.
- `engine/sim/safetyCar.js`: perfil por distancia sobre la curvatura de la trazada (√(agarre/κ), pasada adelante con
  tracción y potencia contra resistencia, pasada atrás con frenos, círculo de fricción), fracción `share` de sus límites
  buscada por bisección con la misma dinámica que se integra para que la vuelta dure `lapFactor` × vuelta base (SRS 4.2;
  si ni al límite llega, va al límite); `driveToward` con subpasos, anticipación y tirón acotado; salida parado del final del
  limitador, incorporación desde el borde del lado del box, vuelta de entrada hacia ese borde, calle hasta el limitador y
  aparcado (`homeStep`, `sim.scHome` tras la bandera verde en las eras «sc1»). El tren y la reanudación siguen al de delante
  (el líder al SC) con el término de interacción del IDM (`trainFollow`).
- `components/raceClock.js liveSafetyCarAt`: Hermite con las velocidades del motor; `a`, `lat`, `latV`, `laneS` suavizados y
  el cambio calle ↔ pista llevado por los metros recorridos. `engine/worker/raceSession.js`: el SC en cada paso del rastro.
  `three/Race3D.js`: lo lee a la hora de cada fotograma (`scSample`), balanceo, cabeceo y dirección filtrados por la
  suspensión. `three/safetyCarView.js`: trazada + lateral del motor, calle de boxes dibujada, unión con los extremos de la
  calle, `scAttitudeOf`. `three/assets/safetyCarAsset.js`: carrocería y barra en un pivote (`chassis`), ruedas delanteras
  que giran (`poseLevel`).

**Medidas** (motor: Albert Park 2012, Baréin, Monza y Mónaco 2024, un SC a los 900 s; dibujado a 60 fps con las funciones de
la vista; app: Baréin 2024 a x4, `window.__ocScTrace`):

| Medida | Antes | Después |
|---|---|---|
| Frenada máxima del SC (motor) | 21-41 m/s² | 10,6-11,6 m/s² (frenos 11,2 + resistencia) |
| Lateral máxima v²κ en la trazada | 28-62 m/s² | ≤ 10,1 m/s² (agarre 9,8) |
| Aceleración | 5 m/s² fija | ≤ 6,6 m/s², cae con la velocidad |
| Tirón | 80-120 m/s³ | ≤ 25 m/s³ |
| Vuelta del SC frente a `lapFactor` | exacta (forma de F1) | Mónaco exacta (share 0,98); Albert Park +2,7 %, Baréin +1,4 %, Monza +3,6 % al límite |
| Dibujado: aceleración por fotograma | 320-380 m/s² máx. | p99 en ventana de 0,1 s 11-12 m/s² |
| Dibujado: salto calle ↔ pista | 6-10 m | ≤ 0,21 m por encima de v/60 |
| Tren: p99 de \|Δv/Δt\| entre pasos | 45-55 m/s² | 13-19 m/s² |
| Tren: pasos retenidos por pinza | 900-3400 | 0-1 |
| Duración del SC (despliegue → reanudación) | 404-756 s | 418-768 s |
| App: aceleración dibujada (0,2 s) p99 / máx. | quieto la mitad de los fotogramas, saltos de 6-20 m | 11,4 / 14,1 m/s²; balanceo ≤ 2,3°, cabeceo ≤ 1,4°, dirección ≤ 17,5° |

Capturas: `pista-fluida/pf3-onboard-1920x1080-*.jpg` (salida del pit lane, costado, detrás, delante, tren, TV).
Para forzar un SC en desarrollo: `window.__ocRaceCommand("devSafetyCar")` (solo builds de desarrollo).

**Abierto.** Todas las eras se mueven como el SLS (el GLB es el SLS; los modelos reales por época en `race-sim.json
safetyCar.sc.cars` quedan para cuando haya GLB). En tres circuitos el SLS al límite no llega a `lapFactor` (vuelta medida
con los SC de 2023-2025, más rápidos): el tren va 1-4 % más lento esas vueltas que el modo rápido (equivalencia 4.2 en
verde). Ruido de rumbo de las splines en la meta y en los recortes de los pianos (picos aislados de un fotograma).
