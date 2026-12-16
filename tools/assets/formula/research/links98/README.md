# Suspensión y retrovisores de 1998 a 2009

Se usan los ejes y las cotas del [estudio de los chasis](../chassis/README.md) y las fotografías indexadas en [V10](../v10/README.md). El objetivo es que un cambio de forma del morro o de los pontones conserve los anclajes y el campo de visión con el piloto sentado. Aplican RF-3D-01, RF-3D-02, RF-3D-04 a 06, RNF-02 a 04, SRS §7.2 y §7.3 y ADR-001.

## Anclajes delanteros

En `pickups.json`, los ocho valores de `points` están en mm. Las dos primeras distancias parten del eje delantero, una hacia atrás y la otra hacia delante. Siguen las alturas trasera y delantera del triángulo superior, la altura inferior, el avance firmado del actuador, la altura del tirante de dirección y la cuerda de los brazos. Las alturas corresponden al coche en reposo. El código calcula la coordenada transversal de cada toma en la sección real del morro. Los perfiles se estrechan en los terminales y se comprueban contra la mangueta de cada nivel de detalle.

La forma de la quilla se elige con la ficha aerodinámica. Se han contrastado los soportes del [Sauber C19 y el C20](https://www.autosport.com/f1/news/the-twin-keel-car-that-took-sauber-to-new-heights-5113953/5113953/), las variantes de [2003](https://atlasf1.autosport.com/2003/oct22/scarborough.html) y [2004](https://atlasf1.autosport.com/2004/nov03/scarborough.html), el [MP4-19](https://atlasf1.autosport.com/2004/eur/scarborough.html) y el [RB3 de presentación](https://www.autosport.com/f1/news/analysis-newey-surprises-with-twin-keel-4407656/4407656/). El [Arrows A21](https://www.f1technical.net/development/20652/long-time-no-see-the-pull-rod-suspension) y los [Minardi PS01](https://www.autosport.com/f1/news/the-pros-and-cons-of-ferraris-pull-rod-design-5098328/5098328/) usan tirantes de tracción delante. Cuando un equipo modificó la arquitectura durante la temporada, el juego representa una configuración concreta.

El detalle visible se estima a partir de las fotos alineadas al eje de las ruedas. La posición interna de las rótulas y los ángulos ocultos son aproximaciones para la escena. La física del Manager y el giro de las ruedas utilizan sus propios parámetros.

## Suspensión trasera

Las referencias laterales y las secciones de las 53 carrocerías de comparación permiten situar los brazos respecto a la rueda. La cara interior de la mangueta y los anclajes ocultos se reconstruyen por familias de suspensión. [El Red Bull RB5](https://www.f1technical.net/f1db/cars/952/red-bull-rb5) usa tracción detrás. El [Toyota TF109](https://toyotagazooracing.com/archive/ms/en/F1archive/team/tf109/index.html) conserva el empujador. Los coches con [escape bajo](../rear98/README.md) necesitan dejar paso al tubo por delante del palier.

En [transaxle98.py](../../transaxle98.py) el origen longitudinal es el eje trasero. El cárter cierra sobre la campana de la caja. Cada rótula interior se asienta sobre la sección del cárter de su propio plano. El tirante de convergencia llega a la palanca corta situada detrás del eje. Las dos ramas del triángulo inferior flanquean el borde del difusor y la anterior se eleva en función de la altura del canal. El conjunto ocupa el mismo nodo de suspensión en el juego.

`probe.py` mide las doce uniones de cada eje, por coche y resolución. Para el asiento de los brazos emplea la superficie portante, excluyendo los resaltes de los tornillos y las nervaduras. Comprueba también cruces entre los brazos traseros, los dos palieres, los escapes bajos y la malla de fondo. Son ensayos geométricos en la posición de reposo.

## Retrovisores

Cada entrada de `mirrors.json` define una pareja. Los valores lineales están en mm. Las carcasas con texto aprovechan una zona libre del atlas de pintura.

| Campo | Significado |
| --- | --- |
| `glass` | Ancho y alto útiles en el plano del espejo y radio de esquina |
| `casing` | Fondo, desplazamiento lateral y elevación de la carcasa |
| `move` | Corrección longitudinal y vertical respecto al montaje del coche |
| `stay` | Tipo de brazo, posición del pie, caída desde el borde del habitáculo, distancia al centro del espejo, cuerda y acabado |
| `color`, `print` | Pintura de la carcasa y marca. El TF104 admite dos acabados distintos |
| `aim` | Desplazamiento lateral y altura de la referencia visual a nueve metros detrás de la cabeza. Por defecto son 2550 y 790 mm |

La orientación biseca la dirección hacia la visera y la dirección hacia ese punto de referencia. Se muestrean nueve puntos en el cristal. Para cada uno se comprueban tanto el trayecto desde la visera como los nueve metros siguientes al rebote. Se incluyen hombros del habitáculo, alerones, ruedas y conductos. La prueba exige ver el centro y un mínimo de cinco puntos por retrovisor. La reflexión en el juego procede del material del espejo. Estos cálculos de Blender permiten ajustar su orientación sin añadir dos cámaras al juego.

Se aplican los tamaños mínimos de cristal y los límites de proyección correspondientes a [2001](https://www.jomenvisst.de/fia/2001TechnicalRegulations/F1-technique-2001-a.pdf), [2002](https://www.f1grandprix.it/campionato2002/tecnica/F1-Reglements-techniques-2002-a.pdf#page=23), [2003](https://jomenvisst.de/fia/2003TechnicalRegulations/F1-Reglements-techniques-2003-a.pdf) y [2009](https://argent.fia.com/web/fia-public.nsf/E280B4702B22A1E9C125753C0056FF76/%24FILE/Formula%20One%20Technical%20regulations%20Sum.pdf). El área se mide por la unión de las caras proyectadas del conjunto con soporte. Se comprueba también que el brazo alcance su base en la carrocería o en la aleta y que penetre en la carcasa.

## Verificación

Desde `tools/assets/formula` y con el entorno local de Blender preparado, se puede acotar por temporada o chasis.

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python research/links98/check.py -- 1998 1999 2000 2001 2002 2003 2004 2005 2006 2007 2008 2009
```

El informe local `tools/assets/.cache/formula/links98-audit.json` separa los tres niveles de detalle. Las incidencias muestran el lado, los puntos ocultos y las piezas que bloquean los rayos. Los ensayos de anclaje se ejecutan también con `probe.py` antes de instalar los GLB.
