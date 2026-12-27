# Mi equipo

Modo de equipo propio de OverCut Manager. Requisitos: RF-CAR-06 (equipo propio), RF-3D-01/02/05/06, RF-FIN-01/05,
RF-HQ-03, RF-STF-01, RF-DEV-01, RNF-02/03/05/06/07/08/09, criterio 7.2 (coche visible para todo equipo).

## Enmienda propuesta al SRS

- RF-CAR-06 pasa de C a S y se amplía con identidad completa, coche por piezas, librea, equipación y perfil del fundador.
- §1.1 excluye el editor de librea de la v1. A petición del usuario (26/12/2026) entra solo para el equipo propio. Las
  libreas de los equipos reales siguen fijas.
- Los patrocinadores son ficticios (RF-FIN-05). Ninguna marca, logotipo ni recurso ajeno.

## Contrato de datos

`engine/ownTeam/brand.js` define `brand`, su catálogo (`data/own-team.json`) y `normalizeBrand`. El equipo creado guarda
`team.brand` además de `name`, `short`, `color`, `color2` y `country`, que el resto del juego ya lee. Todo consumidor
pasa por `brandOf(team)`: devuelve la marca normalizada, o `null` si no es un equipo propio.

## Contrato del coche

- Un GLB original de OverCut por época (`data/own-team.json eras`) y nivel: `cars/own/<era>.lod0|lod1|lod2|hero.glb`,
  dentro de `public/manager-assets/`. Índice versionado: `data/own-car.json`.
- Mismos ejes, origen, nodos de rueda, volante, alerones móviles y cuello del piloto que los coches de `formula/`
  (`three/assets/formulaCars.js expandFormulaCar`), para que `createAssetCar` lo trate igual.
- Piezas pintables: malla `p_<zona>` fija o `p_<zona>_<a|b|c>` intercambiable, con material `own_paint`. Zonas y piezas
  con variantes en el catálogo. Las variantes de una pieza comparten unión y cotas de reglamento de su época. Los tres
  juegos van en el mismo GLB y la vista oculta los que no se usan. Carbono en `own_carbon`, resto con materiales propios.
- La pintura no usa las UV: el material proyecta en espacio del coche una lámina lateral por lado y otra superior
  (`three/ownCar/liveryCanvas.js`). La misma lámina vale para el coche procedural si falta el GLB (RF-3D-02).
- Presupuesto: ≤ 8 MB por nivel (RNF-03); triángulos visibles por nivel como los de `formula/`.

## Reparto

| Paquete | Archivos propios |
| --- | --- |
| ME-1 Coche en Blender | `tools/assets/formula/ownteam*.py`, `tools/assets/own_car_*.mjs`, `data/own-car.json`, `public/manager-assets/cars/own/` |
| ME-2 Coche en el juego | `three/ownCar/`, enganches en `three/Race3D.js`, `Showroom.js`, `Podium.js`, `three/assets/manifest.js`, `components/atoms.js Livery`, `components/Car.js` |
| ME-3 Motor | `engine/ownTeam/` salvo `brand.js`, `engine/career.js`, `save.js`, `offseason.js`, `data/balance/own-team.json` y esquema |
| ME-4 Logotipo | `components/ownTeam/logo/`, `components/atoms.js TeamBadge` |
| ME-5 Estudio | `components/ownTeam/` salvo `logo/`, `components/Setup.js`, `Hub.js`, `styles/ownTeam.css` |
| ME-6 Equipación | `three/pitCrewRig.js`, `pitGarages.js`, `three/assets/helmets.js`, `helmetPick.js`, `three/ownKit/` |

`brand.js` y `data/own-team.json` son comunes: solo se les añaden campos opcionales con valor por defecto.

## Qué hay construido (26/12/2026)

- **Estudio** (`components/ownTeam/Studio.js`). Al crear partida con equipo propio se eligen estilo de partida, nombre,
  siglas, nacionalidad, sede, lema, logotipo, piezas, pintura por zonas, patrocinadores ficticios, dorsales, mono, casco
  y proyecto (fundador, filosofía, reparto del presupuesto y ambiciones). Hay deshacer, diseño al azar, código para
  copiar un diseño y borrador local.
- **Coche.** Diez modelos propios, uno por época de 1976 a 2026, con tres variantes de morro, pontones, tapa motor y
  alerones. Se pintan en el juego y se ven en el estudio, en `Coche e I+D`, en pista y en el podio. Si falta el GLB sale
  el coche procedural con la misma librea.
- **Dorsales.** `brand.livery.numbers` guarda uno por coche, de 1 a `limits.number`. Un `null` usa los de
  `data/own-livery.json`.
- **Logotipo.** Se ve en la cabecera, las clasificaciones, el menú, el coche, el garaje y la ropa.
- **Equipación.** Pilotos y mecánicos visten la marca. El garaje, el muro y el equipo de la parada también.
- **Mi equipo** (`components/ownTeam/MyTeam.js`). Historia por temporadas, hitos, ambiciones, afición, tienda y cambio de
  imagen. Cada temporada, al empezar el año, se ofrece rediseñar el coche (RF-CAR-06): piezas, colores, logotipo, pintura,
  patrocinadores y equipación son gratis hasta la primera carrera, también con deudas (`own-team.json` `rebrand.seasonDesign`).
  Solo cuestan el nombre y la nacionalidad. En temporada solo se cambian pintura, patrocinadores y datos.
- **Noticias** en `components/ownTeam/news.js`. `components/locale.js` tiene el idioma y `t(es, en)`. Están aparte para que
  `texts.js` no se importe en círculo. Los países van en `countries.js`.
- **Guardado** en versión 9. Las partidas sin marca reciben una con sus dos colores.

## Regenerar el coche

Los pasos de Blender están en la [guía de fórmula](../../tools/assets/formula/README.md), apartado de `ownteam.py`. Después,
desde `tools/assets`:

```text
node own_car_pack.mjs all --install    comprime, copia a public/manager-assets/cars/own y escribe data/own-car.json
node own_car_check.mjs all             comprueba lo instalado contra el índice
node own_car_view.mjs all --pick bcabc capturas con el cargador y la pintura del juego
```

## Comprobado en el juego

- Partidas de 1988, 2008 y 2024: creación completa, fichajes, contrato, central y carrera con el coche pintado.
- 2024: parada en boxes, con mecánicos, garaje y muro del equipo.
- Paso de 2024 a 2025: temporada simulada fuera del navegador, cambio de imagen en invierno, recarga y libres en Australia.
- Ferrari 2012: central y carrera sin cambios a la vista y sin la entrada `Mi equipo`.

## Límites y puntos abiertos

- Los GLB están ignorados por git. Hace falta una release privada, como las demás, para usarlos en otra máquina. Sin ellos
  se ve el coche procedural.
- Los fotogramas por segundo no se han medido (RNF-02). Tampoco se han mirado en el juego una carrera en mojado, el podio
  propio tras una carrera jugada ni el cambio entre niveles de detalle.
- El garaje y el muro propios no se han comprobado contra las cámaras de TV.
- El mercado ya no ofrece pilotos fallecidos (`engine/availability.js`, RF-HIS-00).
- En los libres de Australia 2025 el coche espera sobre hierba, entre dos muros grises y con el panel del equipo detrás. No
  se ha comparado con un equipo real en el mismo circuito.

## Dónde retomar (27/12/2026)

El juego usa todavía los diez coches antiguos (`data/own-car.json`). El usuario los rechazó por parecidos entre sí. Se
sustituyen por quince, uno por normativa, con ocho piezas y tres variantes por pieza (se añaden `bargeboards`, `floor` y
`diffuser`). El trabajo se paró a medias y **nada de lo nuevo está instalado**.

- **Fichas con medidas y escuelas:** `docs/manager/own-car/e1976-e1994.md`, `e1998-e2014.md` y `e2015-e2026.md`.
- **Generador nuevo:** `tools/assets/formula/ownform.py` y `own_forms/` (`kit.py`, `chassis.py` y un módulo por normativa).
  Falta la guía `OWN-FORMS.md`. Los renders y GLB salen en `tools/assets/.cache/formula/own2/` (copia en la release
  privada `own-car-20261227`, `own-cars-new-forms-wip.zip`).
- **Estado:** 14 de 15 con forma completa (`own-car/avance-20261227.jpg`). Falta e1983. Hay GLB de e1976, e1978, e1989,
  e2022 y e2026, y alguno de e2009. Los módulos se pararon en mitad de la edición: volver a generar antes de fiarse.
- **Crítica independiente:** solo la de e2026, 6,3 de 10 (`own-car/critica-e2026.json`). Su corrección quedó a medias. El
  fallo grave son los flaps delanteros izquierdos montados al revés. La meta es un 8 por pieza.
- **Fallos vistos en la lámina:** las láminas del difusor cuelgan como un peine de e1989 a e2019; los deflectores de e1998
  y e2005 son placas lisas; la zaga se repite de e2009 a e2014; las tapas motor a/b/c se parecen demasiado; los niveles
  lejanos pasan del presupuesto (75.000 y 22.000 triángulos frente a 60.000 y 15.000).

Pasos: terminar e1983, detallar, criticar y corregir cada grupo; empaquetar e instalar; pasar `own-team.json`, el estudio y
`own-car.json` a quince normativas y ocho piezas, con las partidas guardadas; repetir las pruebas de nombres y patrocinadores
sobre las formas nuevas; y probarlo en el navegador.

Pendiente aparte:

- El verificador independiente de las correcciones no terminó. El rediseño de cada temporada tiene tests, pero no se ha
  probado en el navegador.
- Cámara de TV tapada mientras el coche seguido está en el garaje (visto en 2009 y 2026).
- Choques al adelantar de 2014–2021 al 75 % de lo real: subir `collision` de 1,6319 a unos 2,17 en
  `race-reliability.json` y repetir `incidents.test.js`, cuyo caso de 2018 falla desde `553b01b67`.
- Estudio: avisar del patrocinador que no cabe (`displacedSponsors`), límites del control de posición (`offsetRange`), año
  de fundación solo de lectura tras correr y contraste con `numberInks`.
- Boxes con pilares y muros: cambios a medias en `tools/assets/atlas/` (`pit/service.py`, `crew-audit.mjs`), sin instalar
  ni revisar. Son 76 sedes por reconstruir. La comparación entre GLB histórico y Atlas no dejó conclusiones.
