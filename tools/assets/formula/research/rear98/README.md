# Ala, escapes y fondo trasero de 1998 a 2009

Estas doce fichas cubren los 93 chasis de creación propia de la serie. Las 53 referencias de [Sketchfab instaladas](../chassis/README.md) sirven para inspeccionar cortes del perfil y de las salidas. Las fotos de cada chasis se encuentran en la ficha [de la temporada](../v10/README.md). El propósito es reproducir una configuración reconocible de cada coche, con piezas conectadas y pintura legible en las cámaras del juego. Los cambios de puesta a punto entre carreras, los túneles interiores y la rigidez de las piezas quedan fuera de esta reconstrucción.

## Criterios de forma

Las cotas se expresan en milímetros. El eje trasero es el origen longitudinal. Las distancias a popa son positivas en las fichas y se representan con Y negativa en Blender. Las alturas del fondo parten del plano de referencia. Se aplica la silueta reglamentaria antes de ajustar la incidencia local, las fijaciones y la colocación de la publicidad.

| Campo | Lectura, en orden |
| --- | --- |
| `upper` | Número de planos altos, espesor del principal en milésimas de cuerda, fracción porcentual de subida, flecha vertical del centro, descenso en la punta y profundidad del recorte en V |
| `panel` | Longitud y caída del recorte trasero, familia de curva, radio superior delantero, altura y retirada del talón delantero y elevación de la esquina trasera inferior |
| `vents` | Número de ranuras, longitud de referencia y caída. Cada ranura se sustrae del polígono y queda limitada por la superficie que necesitan las láminas |
| `beam` | Cuerda del plano inferior, subida de los extremos y posición transversal de los anclajes |
| `marks` | Cantidad de planos que comparten un rótulo trasero y uno delantero y tratamiento del plano bajo. La inscripción atraviesa el cambio de lámina mediante una proyección común |
| `diffuser` | Alcance a popa, altura central y lateral, número de canales por lado y caída del borde |
| `deck` | Semiancho, elevación central y exterior, salida y retranqueo lateral del canal superior cuando lo hay |
| `stay` | Articulación del soporte superior del túnel central bajo la estructura de impacto |
| `outlet` | Semiseparación, distancia a popa, elevación mínima sobre el fondo, diámetro y ángulo en grados de las dos salidas bajas |

- El [reglamento de 1998](https://historicdb.fia.com/sites/default/files/regulations/1728484315/formula_one_techical_regulations_1998.pdf) condiciona la proyección de las placas. Las [reglas de 2001](https://www.jomenvisst.de/fia/2001TechnicalRegulations/F1-technique-2001-a.pdf) y de [2004](https://www.jomenvisst.de/fia/2004TechnicalRegulations/612539919__F1_Tech_Reg_a.pdf) separan el plano bajo y la zona superior y limitan el número de superficies. Hay 47 conjuntos de tres elementos superiores y 46 de dos. Las aletas de 31 chasis tienen ranuras caladas.
- La [edición de 2005](https://jomenvisst.de/fia/2005TechnicalRegulations/1368441606__2005F1TechnicalRegulations.pdf) adelanta la zona superior. En la de [2008](https://argent.fia.com/web/fia-public.nsf/67078D7E603750CCC12573DE003F2482/%24FILE/1-2008%20F1%20TECHNICAL%20REGULATIONS%2021-01-2008.pdf) se comprueba la distancia entre los perfiles y los separadores rígidos. En el [reglamento de 2009](https://argent.fia.com/web/fia-public.nsf/E280B4702B22A1E9C125753C0056FF76/%24FILE/Formula%20One%20Technical%20regulations%20Sum.pdf) el ala es más estrecha y alta. El RB5 necesita un rebaje entre ambos extremos para respetar el contorno cóncavo de sus placas.
- Hasta 2008 el túnel central se prolonga por detrás del eje y las rampas laterales acaban en el eje. En 2009 el extractor cambia a una salida a todo lo ancho de la zona permitida y puede tener un segundo volumen. La arista del fondo se repliega hacia el morro con el estrechamiento de la norma de ese año. El patín conserva su ancho.
- Para 2009 se eligieron las configuraciones de temporada del [Toyota TF109](https://www.f1technical.net/development/20706/a-closer-look-onto-toyotas-diffuser), el [Williams FW31](https://www.autosport.com/f1/news/technical-analysis-diffuser-debacle-4426145/4426145/), el [McLaren MP4-24](https://www.autosport.com/f1/news/technical-analysis-mclarens-new-floor-4428031/4428031/) y el [Force India VJM02](https://indianexpress.com/article/news-archive/print/force-india-to-introduce-improved-diffuser-in-barcelona/) con dos alturas. El [RB5 anterior a Mónaco](https://www.autosport.com/f1/news/newey-no-double-diffuser-until-monaco-4429037/4429037/) utiliza una sola.
- Hay 30 chasis con salidas bajas, cada una con su labio, pared interior y garganta. Las superiores se acoplan a la carrocería lateral. La [reseña técnica de Peter Wright](https://www.grandprix.com/features/peter-wright/technical-exhaust-pipes.html) y la [cronología de Craig Scarborough](https://scarbsf1.wordpress.com/2011/06/17/history-periscope-exhausts/) permiten distinguir las dos soluciones. En el BAR 003 se representa el comienzo del año. [Honda](https://global.honda/en/POWEREDbyHONDA/2001_ra001e/) sitúa el cambio a las salidas superiores en España, la quinta carrera.

## Comprobación reproducible

Para RF-3D-01/02/04/05/06, RNF-02/03/04, SRS §§7.2–7.3 y ADR-001, ejecutar desde `tools/assets/formula` con Blender 5.2 en modo de fondo.

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python research/rear98/check.py -- all
```

El control construye tres versiones por coche. Comprueba los perfiles y sus márgenes respecto a las placas, la fijación de las puntas, las ranuras, la continuidad del fondo, la altura de los canales y la luz de lluvia. Lanza rayos por las bocas de los escapes inferiores. Guarda el detalle en `../.cache/formula/rear98-audit.json`. La prueba integral de `probe.py` añade ruedas, apoyos y niveles del conjunto completo. Las verificaciones de juego y tamaño se hacen después de la compresión. Las cotas deducidas de imágenes tienen incertidumbre y las pruebas geométricas no certifican homologación ni rendimiento aerodinámico.
