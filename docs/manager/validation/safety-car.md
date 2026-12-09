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
