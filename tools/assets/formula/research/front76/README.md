# Morros y alerones de 1988 a 1996

Este grupo de [classic_front.py](../../classic_front.py) corresponde a RF-3D-01, RF-3D-02, RF-3D-04 a RF-3D-06, RNF-02 a RNF-04, SRS §7.2 y ADR-001. Abarca 184 entradas de competición, el prototipo FIRST F189 y dos estudios fuera de parrilla. Se mantienen los coches originales y sus materiales. El nombre del directorio de trabajo no indica cobertura de los monoplazas de 1976.

## Fuentes y alcance

En los nueve ficheros anuales, `source` identifica una vista consultada. Los índices empiezan en cero. En [1988–1995](../classic/) la pareja [i, j] apunta a `sources[i].samples[j]` de la ficha del coche. En [1996](../v10/1996.json) el único índice identifica `sources[i]`. Las vistas de tres cuartos orientan sobre la distribución de los perfiles, las de planta sobre el estrechamiento de la punta y las laterales sobre la altura de la placa de extremo. Hay fotos de boxes, ejemplares de museo y vistas parciales donde se aprecia mejor el entorno del habitáculo que la punta. El alcance de cada variante se describe en la ficha de temporada. Las imágenes quedan en la fototeca de trabajo.

Hay 184 entradas con índice y tres con `analog`. El MP4/11B de 1996 se aproxima con el MP4/11 para la sección delantera. El March CG911C y el Larrousse LH95 usan proporciones de variantes anteriores para una hipótesis visual. No se ha documentado un ejemplar completo de esos dos estudios.

Para las tomas ocultas por mecánicos, otros pilotos o un encuadre parcial, estas vistas adicionales de las fichas [classic](../classic/) permiten distinguir el morro y la unión al ala.

| Variante | Pares de índices útiles | Rasgo |
| --- | --- | --- |
| EuroBrun ER188 de 1988 | [0,5], [6,0], [9,0] | Cuña en planta y arranque de los dos planos |
| Ligier JS31 de 1988 | [3,0], [3,3] | Caras planas y borde recto |
| Onyx ORE-1 de 1989 | [4,0], [5,0] | Punta estrecha y borde de fuga |
| Leyton House CG901 de 1990 | [1,0], [4,0] | Estrechamiento y posición de la punta respecto al ala |
| Tyrrell 019 de 1990 | [1,0], [1,1], [4,0] | Quiebro oblicuo en los hombros |
| Benetton B191 de 1991 | [1,3], [2,0] | Dos uniones bajo la nariz |
| Tyrrell 020 de 1991 | [1,0], [1,1], [3,1] | Dos paños oblicuos y retorno plano |
| Fondmetal GR02 de 1992 | [0,2], [3,0] | Subida central curvada |
| Minardi M194 de 1994 | [2,0], [17,0] | Plano negro y sección de punta |

La [historia del Tyrrell 019 en Autosport](https://www.autosport.com/f1/news/the-completely-mad-nose-job-that-transformed-f1-design-5113514/5113514/) y el [análisis de las soluciones aerodinámicas de 1990 en Formula 1](https://www.formula1.com/it-IT/latest/article/tech-tuesday-france-flashback-how-f1-looked-in-1990.1ysdfhQzeImE2IeqokCeQG) ayudan a distinguir una punta elevada con secciones inclinadas del ala y la elevación del monocasco que deja una nariz larga sobre el centro de un ala baja.

## Geometría

Las cotas longitudinales, los anchos y las alturas se conservan en las [fichas de forma](../../forms/). En `nose` se clasifica la curvatura transversal para interpolar desde la sección delantera del monocasco hacia el extremo. El modelo conserva las anchuras y alturas de los cortes de 150 y 50 mm desde el extremo. Las correcciones de coronación y radios intermedios son estimaciones visuales.

| Familia de ala | Cantidad | Solución |
| --- | ---: | --- |
| `parallel` | 31 | Cuerda aproximadamente constante y extremo sin recorte |
| `clipped` | 67 | Descarga en el nacimiento del flap y alivio en el extremo |
| `bow` | 15 | Variación de la cuerda en el centro del semiplano |
| `gull` | 5 | Unión alzada, caída marcada y transición a plano bajo |
| `arch` | 23 | Arco continuo, con alivio del flap en la raíz |
| `keel` | 5 | Pilar central |
| `twin` | 39 | Dos pilares con base en el extradós y cabeza asentada en el morro |
| `fan` | 2 | Pilares abiertos del Minardi M195 y M195B |

La tabla selecciona la ley de variación de cuerda e incidencia. El contorno de cada placa, la línea de ataque, la longitud real de las cuerdas y la altura del flap se obtienen de cada chasis. El perfil de la ranura se ajusta sobre las dos superficies. Los soportes siguen la curvatura del ala y la sección inferior del morro. Las posiciones ocultas de las uniones, la tornillería, los radios y la configuración de carga son reconstrucciones. No se modelan las distintas puestas a punto de cada circuito.

## Ensayo aislado

Desde `tools/assets/formula` y con el entorno de Blender del proyecto se pueden seleccionar uno o varios años o identificadores de chasis.

```powershell
& $env:BLENDER --background --factory-startup --disable-autoexec --python-exit-code 2 --python research/front76/front_probe.py -- 1988 1989 1990 1991 1992 1993 1994 1995 1996
```

[El ensayo](front_probe.py) construye solo el morro y el ala en tres resoluciones. Comprueba intersección de las mallas con ambos paneles laterales y el morro, límites de altura, distancia radial a la rueda delantera en reposo y apertura de la ranura. La ejecución sobre 561 conjuntos encontró contacto en todos ellos y un mínimo de 31,756 mm al cilindro del neumático. El intervalo de ranuras fue de 8,49 a 12,00 mm. Se trata de resultados geométricos previos al ajuste del coche completo y al empaquetado web.
