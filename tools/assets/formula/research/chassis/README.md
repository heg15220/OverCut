# Monoplazas de 1998 a 2009 y de 2015 a 2026

El alcance de esta revisión son los 93 chasis de creación propia de 1998 a 2009 y los 91 de 2015 a 2026. De ellos, 61 utilizan halo. Se conservan sin cambios los coches originales instalados y los modelos de casco. El trabajo corresponde a RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02/03/04, SRS §§7.2–7.3 y ADR-001.

## Método

1. Contrastar la posición de los componentes y sus proporciones en vistas de planta, de perfil y frontal con los chasis de la colección de Sketchfab ya instalada. Revisar la batalla y los planos de referencia antes de interpretar una medida.
2. Identificar las características propias del chasis en las fotos de la ficha `research/modern/<año>.json`. Los índices de imágenes empiezan en cero y apuntan a `sources`. Para discrepancias entre carreras se escoge una configuración representativa. El reglamento de cada temporada y las fotos de época tienen prioridad sobre la interpretación de otro modelista.
3. Construir en Blender superficies propias con sus uniones y sus UV. Mantener el contrato de materiales, ejes, ruedas, volante, piezas móviles y daño. Revisar la continuidad entre niveles de detalle.
4. Comprobar el coche y al piloto en las coordenadas del juego. En los chasis con halo se usan las mallas reales de casco para contrastar la altura de la coronilla, la visera y la posición de conducción. La altura de una cámara y la de la cabeza se miden por separado.
5. Conservar los resultados de diagnóstico en la caché local. Verificar los archivos GLB comprimidos, la ficha que instala el juego y las sumas de los originales.

## Cómo comparar las secciones

Desde `tools/assets/formula`, ejecutar `python research/chassis/sections.py` con el Python de Blender y las dependencias de assets de Node instaladas. Admite filtros como `2025` o `mclaren`. Verifica el SHA-256 del primer nivel de cada coche y guarda cortes en `../.cache/formula/sketchfab-study`. Los cortes se usan en la inspección visual. La construcción en Blender es independiente de esos archivos.

El eje X mide la distancia lateral, Y avanza hacia el morro y Z es la altura, en milímetros. En morro y ala el origen longitudinal es el eje delantero. En pontones se usa la distancia desde el eje trasero expresada como proporción de la batalla. En el halo los cortes transversales se indexan por desvío respecto a mitad de batalla. Cada sección contiene los segmentos que corta su plano, incluidas superficies internas o de elementos vecinos. Hay que separar los apéndices antes de comparar los extremos. Para los chasis de 1998 a 2009 se guardan cortes del ala trasera y del capó motor en `rear.json` y `engine.json`, con las distancias longitudinales referidas al eje trasero.

## Referencias tridimensionales

El inventario local `manager-assets.json` identifica las siguientes obras de Sketchfab como CC BY 4.0. La atribución y las advertencias de procedencia proceden del inventario. Se usan para inspección, sin redistribuir sus mallas, imágenes ni cortes. Las dimensiones de visualización son orientativas. Por ejemplo, las batallas del Alpine de 2025 y del Ferrari de 2026 en la colección aconsejan descartar la transferencia directa de escala.

| Año | Chasis y ficha | Autor | Uso |
| --- | --- | --- | --- |
| 1998 | [MP4/13](https://sketchfab.com/3d-models/1998-mclaren-mp413-9d5de03c27ee42f498245e810f87af9c) | Dave Love SketchFab | Solo comparación |
| 1999 | [A20](https://sketchfab.com/3d-models/1999-arrows-a20-47fdc5f77e7b4f2591d4156f5181b08a) | Dave Love SketchFab | Revisar procedencia |
| 2000 | [F1-2000](https://sketchfab.com/3d-models/2000-ferrari-f2000-bb2ef06bdc2f43a189547f42cf77a8a2) | Dave Love SketchFab | Revisar procedencia |
| 2001 | [F2001](https://sketchfab.com/3d-models/ferrari-f2001-dafd84748fa44e49bc2bbe9411b52ac6) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [004](https://sketchfab.com/3d-models/2002-bar-004-dc15caec6e864c189749376186a3740f) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [F2001B / F2002](https://sketchfab.com/3d-models/2002-ferrari-f2002-cf638e7ccd4d42a4bcfdbd4de7eaeddf) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [R3 / R3B](https://sketchfab.com/3d-models/2002-jaguar-r3-c092255c5031416e82b6f6c3ef79c2b1) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [EJ12](https://sketchfab.com/3d-models/2002-jordan-ej12-bce93554b3dd46ed9e80b79d299d10b6) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [MP4-17](https://sketchfab.com/3d-models/2002-mclaren-mp4-17-bf74904934284bbbb5e3c69f1650bdba) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [PS02](https://sketchfab.com/3d-models/2002-minardi-ps02-05caa6f052f3475793c704ee12b924c8) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [R202](https://sketchfab.com/3d-models/2002-renault-r202-cbe7eb771ead4589adc2ff3264275a00) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [C21](https://sketchfab.com/3d-models/2002-sauber-c21-1c441316437d43e3b9a4f1b65c0e1547) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [TF102](https://sketchfab.com/3d-models/2002-toyota-tf102-bc7a8682038c46c8adc975f38d3da0d2) | Dave Love SketchFab | Revisar procedencia |
| 2002 | [FW24](https://sketchfab.com/3d-models/2002-williams-fw24-126f423e5bda4361b274bc9e974e5770) | Dave Love SketchFab | Revisar procedencia |
| 2003 | [R23 / R23B](https://sketchfab.com/3d-models/2003-renault-r23-bfc4b8cb1422443b8ea76a9fb172bd49) | Dave Love SketchFab | Solo comparación |
| 2004 | [F2004](https://sketchfab.com/3d-models/2004-ferrari-f2004-827e64acecba4f008759ae30a5bfeecc) | Dave Love SketchFab | Revisar procedencia |
| 2004 | [MP4-19 / MP4-19B](https://sketchfab.com/3d-models/2004-mclaren-mp419-0bd6ab9a9e284de5b103a34be3fff371) | Dave Love SketchFab | Revisar procedencia |
| 2004 | [R24 / R24B](https://sketchfab.com/3d-models/2004-renault-r24-e2e0866d169f4a19bc0feea7d963f301) | Dave Love SketchFab | Solo comparación |
| 2005 | [006](https://sketchfab.com/3d-models/2005-bar-007-271096708f244c5eba56f7a3c53fe375) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [F2004M / F2005](https://sketchfab.com/3d-models/2005-ferrari-f2005-630908b3713e4dde818d5af3e43ebda4) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [EJ15 / EJ15B](https://sketchfab.com/3d-models/2005-jordan-ej15-42587147465547eeba3a80d0fd21d459) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [MP4-20](https://sketchfab.com/3d-models/2005-mclaren-mp4-20-95e5c4c4fc8542bcb98e6b33ecf6c2f2) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [PS04B / PS05](https://sketchfab.com/3d-models/2005-minardi-ps05-d3ff4f90affc49eb92ab0b456bf62c77) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [R25](https://sketchfab.com/3d-models/2005-renault-r25-0d58fe125f5b41a2b8482576723120c4) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [C24](https://sketchfab.com/3d-models/2005-sauber-c24-2422962ebf87496b8497ab19789a88e0) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [TF105 / TF105B](https://sketchfab.com/3d-models/2005-toyota-tf105-ec338073ad854a639636f2e6b8b75698) | Dave Love SketchFab | Revisar procedencia |
| 2005 | [FW27](https://sketchfab.com/3d-models/2005-williams-fw27-4dae6d39b2854884b14b1cfcb2708fbf) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [248 F1](https://sketchfab.com/3d-models/2006-ferrari-f2006-03caa91b72504f9c975b12c1944ebeb2) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [RA106](https://sketchfab.com/3d-models/2008-honda-ra106-f6b9ce724c054b93af6e8acaede6aadf) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [MP4-21](https://sketchfab.com/3d-models/2006-mclaren-mp421-131a0c6ec09743aba9e5b2abf80c83ba) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [M16](https://sketchfab.com/3d-models/2006-midland-m16-ce46bed4535149febd5d7ebb042a4681) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [RB2](https://sketchfab.com/3d-models/2006-redbull-rb2-7832bf9ea39d44c296d5c14bbf85759c) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [R26](https://sketchfab.com/3d-models/2006-renault-r26-23a73ec3a9234017b393362fc58b6c10) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [SA05 / SA06](https://sketchfab.com/3d-models/2006-super-aguri-sa06-c1de968c94ce4a8296c77874c6625725) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [STR1](https://sketchfab.com/3d-models/2006-scuderia-toro-rosso-str1-4b244d24f9b447598917597a6178eb34) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [TF106 / TF106B](https://sketchfab.com/3d-models/2006-toyota-tf106-f7364bc4c6a848ba8b3c56a8b1a0e30d) | Dave Love SketchFab | Revisar procedencia |
| 2006 | [FW28](https://sketchfab.com/3d-models/2006-williams-fw28-9a92ae63616b41019b0059a428d8f6f5) | Dave Love SketchFab | Revisar procedencia |
| 2007 | [F2007](https://sketchfab.com/3d-models/2007-e2e1ba3963f44ded852fe7cf146d7fba) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [F1.08](https://sketchfab.com/3d-models/2008-bmw-sauber-f108-5bf3feb19ea24856af8deae8789c088e) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [F2008](https://sketchfab.com/3d-models/2008-ferrari-f2008-0476bd73b8d84e0e99d5197140bc22d6) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [VJM01](https://sketchfab.com/3d-models/2008-force-india-vjm01-2827f7db24474ee9ae9a1c10286efc0a) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [RA108](https://sketchfab.com/3d-models/2008-honda-ra108-4c33e6f7501041cc99f19c2447732403) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [MP4-23](https://sketchfab.com/3d-models/2008-mclaren-mp423-bf1096b47dab4cefaedb46006125670e) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [RB4](https://sketchfab.com/3d-models/2008-redbull-rb3-29d106867882476da70c3d9164f1bdb3) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [R28](https://sketchfab.com/3d-models/2008-renault-r28-ce19a4094d7c4003ba7adeee79ea0900) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [SA08](https://sketchfab.com/3d-models/2008-super-aguri-sa08-6a2c798d6fc44b57893c04dc74922111) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [STR2B / STR3](https://sketchfab.com/3d-models/2008-toro-rosso-str3-35f64cdaf8cd48b78ae7e0beb41814af) | Dave Love SketchFab | Revisar procedencia |
| 2008 | [FW30](https://sketchfab.com/3d-models/2008-williams-fw30-cc94e533747e4edbb4a5b698a9fc25e2) | Dave Love SketchFab | Revisar procedencia |
| 2009 | [F1.09](https://sketchfab.com/3d-models/2009-bmw-sauber-f109-8a9b80a1a2544537b8917049dc1aa7f5) | Dave Love SketchFab | Revisar procedencia |
| 2009 | [BGP 001](https://sketchfab.com/3d-models/2009-brawn-gp-4c02d48be0104a79b657e732890e6d54) | Dave Love SketchFab | Revisar procedencia |
| 2009 | [F60](https://sketchfab.com/3d-models/2009-ferrari-f60-d16c0497b3f548cd89d1d5d8eb544c60) | Dave Love SketchFab | Revisar procedencia |
| 2009 | [R29](https://sketchfab.com/3d-models/2009-renault-r29-0986bda764f04e3b8c8597186b07cda9) | Dave Love SketchFab | Revisar procedencia |
| 2009 | [STR4](https://sketchfab.com/3d-models/2009-toro-rosso-str4-4f26608bbee54724ac05bd917c7a400f) | Dave Love SketchFab | Revisar procedencia |
| 2016 | [MP4-31](https://sketchfab.com/3d-models/2016-mclaren-mp431-9ae094da549849659a5964f6a6baf0aa) | Dave Love SketchFab | Solo comparación |
| 2016 | [RB12](https://sketchfab.com/3d-models/2016-redbull-rb12-d9b5ce8c5d234deeb9cb57f5029dad57) | Dave Love SketchFab | Revisar procedencia |
| 2018 | [SF71H](https://sketchfab.com/3d-models/2018-ferrari-sf71h-e54b896bd21f478f8309eecf3726700e) | Dave Love SketchFab | Revisar procedencia |
| 2018 | [RB14](https://sketchfab.com/3d-models/2018-redbull-rb14-65e1f548c47247cd932d2c751c413601) | Dave Bored SketchFab | Revisar procedencia |
| 2018 | [R.S.18](https://sketchfab.com/3d-models/2018-renault-rs18-36ff37c900c8472c98da40a7f7256fc7) | Dave Bored SketchFab | Revisar procedencia |
| 2019 | [SF90](https://sketchfab.com/3d-models/ferrari-f1-2019-1b050bffe4e749b586b4782ee7ff4fd0) | valvetin | Solo comparación |
| 2019 | [RB15](https://sketchfab.com/3d-models/2019-redbull-rb15-0658bbd909f840afb8e32274b1e57662) | Dave Love SketchFab | Revisar procedencia |
| 2020 | [F1 W11](https://sketchfab.com/3d-models/mercedec-f1-2020-0d97207d829441ba95952598f84e8d63) | Kevin Love SketchFab | Revisar procedencia |
| 2021 | [A521](https://sketchfab.com/3d-models/2021-alpine-a521-e0641b0906824717af785eaf96c54d2b) | Abu Saif | Revisar procedencia |
| 2021 | [MCL35M](https://sketchfab.com/3d-models/f1-2021-mclaren-mcl35m-967ecec37468412083c40c62b3d7234d) | Excalibur | Solo comparación |
| 2021 | [RB16B](https://sketchfab.com/3d-models/2021-redbull-rb16b-81f071aa2dd04403b0b408c1b0d7b813) | Dave Love SketchFab | Revisar procedencia |
| 2022 | [F1-75](https://sketchfab.com/3d-models/2022-ferrari-f1-75-ce53f6bd404c41ceaebb29813e87cfb9) | asdasfwefsfwsef | Revisar procedencia |
| 2023 | [AT04](https://sketchfab.com/3d-models/alphatauri-at04-2023-a8003f86f7a24dfbad6cbc1c90069eaf) | Redgrund | Solo comparación |
| 2023 | [A523](https://sketchfab.com/3d-models/alpine-a523-2023-e97c2bb620d8461c92a03d007d63188c) | Redgrund | Solo comparación |
| 2023 | [AMR23](https://sketchfab.com/3d-models/aston-martin-f1-amr23-2023-f6ba825a43b146a9b669934a4e1fd529) | Redgrund | Solo comparación |
| 2023 | [SF-23](https://sketchfab.com/3d-models/scuderia-ferrari-f1-sf23-2023-ecb0f812bc454331bbe721655b0780ec) | Redgrund | Solo comparación |
| 2023 | [MCL60](https://sketchfab.com/3d-models/mclaren-mcl60-f1-2023-8340e27c325345e4aa92a6a31cc34b1e) | Redgrund | Solo comparación |
| 2023 | [F1 W14](https://sketchfab.com/3d-models/2023-mercedes-f1-car-1d5f76c72a9c44d2a8515e1323d690da) | Abu Saif | Revisar procedencia |
| 2023 | [RB19](https://sketchfab.com/3d-models/oracle-red-bull-f1-car-rb19-2023-e4afe46f3aab4b23a418da06fc163821) | Redgrund | Solo comparación |
| 2024 | [VCARB 01](https://sketchfab.com/3d-models/visa-cash-app-red-bull-racing-vcarb01-b9fd0d3d26e349cebfceed712b577f97) | bachlamanh406 | Solo comparación |
| 2024 | [RB20](https://sketchfab.com/3d-models/rb20-72731472c2b649eaaaa5b7e0a00761fb) | Abu Saif | Revisar procedencia |
| 2025 | [A525](https://sketchfab.com/3d-models/2025-alpine-a525-5f029644bc2d4eaebbec88712ea46dfa) | Abu Saif | Revisar procedencia |
| 2025 | [AMR25](https://sketchfab.com/3d-models/aston-martin-aramco-amr25-be45a8647a8d4770a85acecfee77e781) | Abu Saif | Revisar procedencia |
| 2025 | [SF-25](https://sketchfab.com/3d-models/ferrari-sf-25-11b53fd8dc324ab7b7fed6b43c62e398) | Abu Saif | Revisar procedencia |
| 2025 | [MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34) | shunqi | Solo comparación |
| 2025 | [RB21](https://sketchfab.com/3d-models/f1-2025-redbull-rb21-418c3b3cdf9d41ea8beb15076d875a86) | Abu Saif | Revisar procedencia |
| 2025 | [FW47](https://sketchfab.com/3d-models/2025-williams-f1-car-36c9e213064741e681b414e40ac3078b) | bachlamanh406 | Solo comparación |
| 2026 | [R26](https://sketchfab.com/3d-models/2026-audi-r26-32bf228264b047669b100b0f1b8769ac) | Dave Love SketchFab | Revisar procedencia |
| 2026 | [CA01](https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e) | Dave Love SketchFab | Revisar procedencia |
| 2026 | [SF-26](https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7) | Dave Love SketchFab | Revisar procedencia |
| 2026 | [F1 W17](https://sketchfab.com/3d-models/2026-mercedes-w17-b806f1e70aa343219e7158169549b97b) | Dave Love SketchFab | Revisar procedencia |
| 2026 | [RB22](https://sketchfab.com/3d-models/2026-redbull-rb22-0a3d24a58e0549d591a5a48c22eec383) | Dave Love SketchFab | Revisar procedencia |

## Halo y habitáculo

La estructura de titanio está normalizada. Las diferencias más visibles entre equipos están en los recubrimientos, el perfil superior, las entradas de los brazos en el habitáculo y el carenado del soporte delantero. Las medidas derivadas de fotografía son aproximaciones para la representación visual. Esta revisión no equivale a disponer de planos de fabricación o una homologación de la FIA.

- [F1, soluciones de los equipos en 2018](https://www.formula1.com/en/latest/article/tech-insight-how-the-teams-are-developing-the-halo.5zjzo4O4oM0k0WeUoOWqac.5zjzo4O4oM0k0WeUoOWqac). Incluye ejemplos de Haas, Sauber y Toro Rosso durante las pruebas.
- [FIA 2021, art. 12.4.2 y 12.5](https://www.fia.com/sites/default/files/2021_formula_1_technical_regulations_-_iss_2_-_2020-03-06_0.pdf).
- [FIA 2025, arts. 3.12.3, 12.4 y 12.5](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=35).
- [FIA 2026, sección C, arts. C3.13 y C12.4–5](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=123).
