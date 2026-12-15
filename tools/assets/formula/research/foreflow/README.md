# Morros y alas delanteras de 2022 a 2026

Estas fichas describen los 30 coches construidos por OverCut en estas temporadas. Las notas identifican la versión de referencia de cada coche y los índices de `refs` apuntan a las fotografías de `research/modern/<temporada>.json`. Los delanteros cambian incluso entre entrenamientos del mismo fin de semana. Cuando las fotos difieren se toma una configuración reconocible y se comprueba la geometría con las vistas compatibles.

## Construcción

* En `forms`, cada fila de `noseTrace` indica distancia hacia atrás desde la punta, ancho completo, altura inferior y superior sobre el plano de referencia, en mm, y exponente transversal. Las alturas cierran en una sección de control a 50 mm y un radio terminal en los últimos 11 mm. Las pendientes se conservan hasta el labio.
* En las fichas de este directorio, `cheek` describe exponentes del dorso, el vientre y la punta y el relieve y la altura del hombro en mm. `cooler` especifica la luz frontal en mm y el número de separadores. `cameras` indica avance, altura del perfil, cota y flecha de las cámaras. `foreflow.py` evalúa las secciones y encaja las piezas en el propio morro.
* De 2022 a 2025, `lead` y `exit` trazan en mm sobre el suelo la altura de los perfiles en las doce estaciones de `front22.SPAN`. `main` fija cuatro cuerdas y tres incrementos de altura. `loads` gobierna el reparto de cuerdas y de carga entre hojas al desplazarse hacia el exterior, en porcentajes. `gaps` expresa separaciones de las pieles en mm. `studs` sitúa las fijaciones laterales en mm desde el eje. `flap` da extremos y altura del Gurney e inclinación del regulador. La marca `first-slot` deja la primera hoja libre y une la punta a la segunda.
* `turn` controla el radio lateral, elevación del codo, fracciones de unión de los tres flaps en porcentaje, posición del centro del contacto, retroceso del borde y tipo de cabeza del regulador. En `probe.py` se verifica la inserción de las dos pieles en la placa y se buscan cruces entre las cuatro piezas curvadas por intersección de triángulos.
* En 2026, `bearings` controla los apoyos del morro en el ala activa de `aero26.py`. Las verificaciones del ala se hacen también en posición abierta. El reglamento acota las superficies exteriores. La reconstrucción visual no certifica homologación, estructura interna ni rendimiento aerodinámico.

## Elección de configuraciones

Contrastamos las fotografías con los [anclajes de 2022](https://www.the-race.com/formula-1/how-f1-2022s-varied-front-wing-designs-work/), el [cambio del C43](https://www.the-race.com/formula-1/alfa-romeos-new-f1-nose-design-explained/), la [transición a las placas laterales de 2023](https://www.the-race.com/formula-1/how-mercedes-managed-to-make-its-2023-f1-front-wing-legal/), la [evolución del VF-24](https://scuderiafans.com/updated-front-wing-for-haas-vf-24-in-austin-a-preview-of-ferrari-677-f1/) y las [dos variantes de Bahréin del W16](https://www.planetf1.com/news/f1-2025-testing-mercedes-w16-nose-solutions). Para límites de las superficies, su posición respecto a los ejes y los volúmenes de cámaras se consultaron las normas de la FIA de [2025, art. 3.9 y apéndice 1](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=25) y [2026, sección C](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf).

## Modelos visuales complementarios

Se contrastaron los [cortes de la colección instalada de Sketchfab](../chassis/README.md) con las vistas públicas de estos modelos. Sirven para detectar diferencias de silueta y localizar piezas. La resolución, la exactitud y el gran premio representado varían según el autor. Se ha dado prioridad a las fotografías del coche y a sus cotas. Ninguna de estas mallas o miniaturas se incorpora a la exportación.

| Chasis de OverCut | Modelo y autor en Sketchfab |
| --- | --- |
| `2022-alfa-romeo-c42` | [F1 2022 Alfa Romeo Orlen C42](https://sketchfab.com/models/d4b237be04dc4d43ab724d2239a5cb01) · @excalibur |
| `2022-alphatauri-at03` | [gp\_2022\_at03](https://sketchfab.com/models/b2f594245b72490596cdd5e954ecffe8) · @MattDoesBlender |
| `2022-alpine-a522` | [gp\_2022\_a522](https://sketchfab.com/models/e57b04f9845d4414a6d602cf3f194792) · @MattDoesBlender / [A522 de alpine](https://sketchfab.com/models/9f0aa5985eb34a81b00487208652210d) · @pablo.tain.santiag |
| `2022-aston-martin-amr22` | [F1 2022 Aston Martin Cognizant AMR22 v2](https://sketchfab.com/models/fd06e59fbf1a41cc9012db58ac98edc0) · @excalibur |
| `2022-haas-vf-22` | [gp\_2022\_vf22](https://sketchfab.com/models/0e0ef57792aa41d4a7ab2aa586b7f876) · @MattDoesBlender |
| `2022-mclaren-mcl36` | [Mclaren Mcl36](https://sketchfab.com/models/273d819de35d41a09a16213863ed0936) · @The\_3D\_Dude / [F1 Mclaren MCL 36 2022 Textured](https://sketchfab.com/models/50ed23d77ad54cb2a07037868179e742) · @Federico.Oviedo |
| `2022-mercedes-f1-w13` | [2022 Mercedes W13](https://sketchfab.com/models/3bfe6eb0eaeb454d858fd26f42c8fc28) · @jordansingh2008 |
| `2022-red-bull-rb18` | [F1 car Verstappens 2022 Red Bull - Opera house o](https://sketchfab.com/models/f19a9d20fc094141a2183cefba727fa2) · @Phuket909090 |
| `2022-williams-fw44` | [gp\_2022\_fw44](https://sketchfab.com/models/89831791cf99481685066d6813b9cf7e) · @MattDoesBlender |
| `2023-alfa-romeo-c43` | [F1 2023 Alfa Romeo Stake C43](https://sketchfab.com/models/9212bee9448b4e5d876eae8ea8698a82) · @excalibur / [F1 Alfa Romeo C43 Front End Prop](https://sketchfab.com/models/afc811296a034ba298d579137ac4418e) · @snubben |
| `2023-haas-vf-23` | Sin referencia adicional del VF-23. Se usaron las fotos del VF-23 y las proporciones de sus dos vecinos de la familia Haas. |
| `2023-williams-fw45` | [Williams FW45](https://sketchfab.com/models/ec1d6a154da64eb3ac115336f18f15fc) · @P212 |
| `2024-alpine-a524` | [Alpine A524](https://sketchfab.com/models/fb7ad6c5bd9645749a73f048a055da71) · @MattDoesBlender / [F1 Alpine A524 3D Model](https://sketchfab.com/models/972f3089461b41c18bbf1eed97919ea8) · @jotkeis |
| `2024-aston-martin-amr24` | [F1 Aston Martin AMR-24 2024](https://sketchfab.com/models/1152c136adb84bf28e388dd9de1ef5bf) · @sarvesh903 |
| `2024-ferrari-sf-24` | [F1 2024 Ferrari SF-24 Evo](https://sketchfab.com/models/f1d0bc3eb28144efab3d60d67a9a890c) · @excalibur |
| `2024-haas-vf-24` | [F1 HAAS VF-24 2024](https://sketchfab.com/models/90fb9bf749804fbcaf240f6815758e67) · @sarvesh903 |
| `2024-kick-sauber-c44` | [F1 Sauber C-44 2024](https://sketchfab.com/models/f037d1e692984180a73137e12e733a35) · @sarvesh903 |
| `2024-mclaren-mcl38` | [F1 McLaren MCL38](https://sketchfab.com/models/ccc051d7204843918443de4069c77472) · @P212 |
| `2024-mercedes-f1-w15` | [F1 Mercedes W15](https://sketchfab.com/models/3744cae78d4645029637077695263895) · @P212 / [F1 Mercedes W-15 2024](https://sketchfab.com/models/1abb9746438f45cf8829fe56dfc3374a) · @sarvesh903 |
| `2024-williams-fw46` | [Williams Fw46](https://sketchfab.com/models/52418bf2132a4dc6b85aac0846630fc2) · @MattDoesBlender |
| `2025-haas-vf-25` | [gp\_2025\_vf25](https://sketchfab.com/models/b211ec88d4884ffbb7c4133054d1bd2d) · @MattDoesBlender |
| `2025-kick-sauber-c45` | [gp\_2025\_c45](https://sketchfab.com/models/39d08c4788e244de870dd4b9540d8bda) · @MattDoesBlender |
| `2025-mercedes-f1-w16` | [gp\_2025\_w16](https://sketchfab.com/models/0ffecbff3b814d308f30abba8b5fd8e7) · @MattDoesBlender |
| `2025-racing-bulls-vcarb-02` | [2025 Racing-bulls F1 car.](https://sketchfab.com/models/39cedcf2f8d845c09f2a72d0a873622f) · @abuhossain844 |
| `2026-alpine-a526` | [Formula 1 Alpine 2026 (Ready For Game)](https://sketchfab.com/models/18c8bf91a4ae432eab8f1c6971b90078) · @IgnacioRamallo\_3D |
| `2026-aston-martin-amr26` | [2026 Aston Martin AMR-26](https://sketchfab.com/models/08d942c6b3fd4c51bda243feda3678e2) · @abuhossain844 |
| `2026-haas-vf-26` | [2026 Haas VF-26](https://sketchfab.com/models/1f41e03886724bc6acd16c92402989bc) · @Tyler\_Dave |
| `2026-mclaren-mcl40` | [McLaren MCL40](https://sketchfab.com/models/e0c586a0323d4fcabc48d098bac080b9) · @GreenDude. |
| `2026-racing-bulls-vcarb-03` | [Formula 1 Racing Bull 2026 (Ready For Game)](https://sketchfab.com/models/247fbc7dc3df4114a3bd0362fb6b3ed0) · @IgnacioRamallo\_3D |
| `2026-williams-fw48` | [2026 Williams FW48](https://sketchfab.com/models/4efa51e6d64a4192a83418f1b715c671) · @Tyler\_Dave |
