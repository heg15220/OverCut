# Entradas del suelo y paneles laterales de 2022 a 2026

Las treinta fichas corresponden a chasis propios. `refs` enlaza por índice con el campo `sources` del [archivo fotográfico](../modern/README.md). Las estimaciones visuales se expresan en mm y se aplican a las superficies que calcula Blender. La posición longitudinal XF se mide hacia atrás desde el eje delantero. Las alturas se miden desde el plano de referencia. Se conservan las dimensiones del modelo al cambiar el nivel de detalle.

## De 2022 a 2025

- `vanes` ubica los tres tabiques interiores por distancia lateral y XF de su entrada y salida. Se ajustan por debajo a la sección del túnel del mismo coche. El cuarto tabique describe la boca exterior. El del RB18 se ha acercado a su vecino para representar el par de la primera parte de 2022.
- `outer` indica el inicio de la pieza, desplazamiento longitudinal del borde superior, cinco alturas, extremo trasero e inclinación. Incluye la prolongación sobre la esquina del canal, el labio y la rotulación independiente de la cara visible.
- `edge` fija el inicio por delante del eje trasero, límite en XF, dos anchos, elevación del borde, número de soportes y de pequeñas aletas inclinadas. La pieza es independiente, con una ranura abierta y un recorte correspondiente en el suelo. El McLaren de 2022 tiene un escalón en planta. El Williams de 2024 lleva una repisa delantera a dos alturas.

## Temporada 2026

- `board` contiene extremos, cuatro cotas de altura y curvatura de la zona delantera. Los surcos en la superficie siguen los quiebros indicados en `forms`. La unión de las caras forma un panel cuya proyección cubre la plantilla lateral.
- `channels` sitúa las láminas cortas sobre el borde de entrada. Especifica el inicio, final, cantidad, elevación y caída lateral y longitudinal. `brace` da las coordenadas del tirante y el tamaño de su sección.
- La altura de la quilla y el soporte situado bajo las piernas se obtienen de la sección real del morro. El patín inferior conserva taladros, rebajes y superficies de desgaste.

## Verificación y límites

`probe.py` evalúa ambos extremos de las placas, la cobertura de las plantillas en 151 cortes longitudinales, la separación entre guías, la abertura lateral del ala del suelo y sus límites de altura y anchura. En 2026 compara además las caras del panel con el polígono en planta y el techo inclinado del volumen. Se ensayan los tres niveles de detalle. Estos controles caracterizan un modelo visual. Los conductos internos, radios y anclajes parcialmente ocultos se han interpretado sin disponer del CAD de la escudería.

Se revisaron las normas FIA de [2025, art. 3.5 y apéndice 1](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=145) y [2026, C3.5 y apéndice C2](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf#page=208), el [análisis de las ondulaciones en 2022](https://www.formula1.com/en/latest/article/tech-tuesday-why-ripples-and-curls-adorn-the-floors-of-the-2022-cars.1OHf3EXwhbt521IpbXUtVt), la [evolución de las entradas de 2022](https://www.autosport.com/f1/news/the-key-floor-trends-that-have-defined-f1-2022/10357490/), los [soportes del fondo del RB18](https://www.motorsport.com/f1/news/red-bull-key-f1-design-choices-dominate-2022/10375323/) y el [repaso fotográfico técnico de 2024](https://www.motorsport.com/f1/news/how-tech-evolved-during-the-2024-f1-season/10684872/).
