# Autódromo Hermanos Rodríguez, sede 9

La reconstrucción usa la disposición posterior a la renovación de 2015. El
[organizador](https://www.mexicogp.mx/mediacenter/charlie-whiting-y-jean-todt-avalan-avances-ahr/)
documenta 33 garajes y las salas de cronometraje y dirección. El
[estudio de COMECSO](https://www.comecso.com/ciencias-sociales-agenda-nacional/cs/article/download/1924/688?inline=1)
recoge 300 m de longitud total.
[El Informador](https://www.informador.mx/Deportes/Reconstruccion-del-Hermanos-Rodriguez-a-toda-velocidad-20150717-0122.html)
sitúa la torre y el podio en poniente, y describe seis módulos del Paddock
Club con dos plantas. Su cifra de 30 espacios se refiere a los de equipos
durante la obra. El modelo representa las 33 aperturas totales.

## Registro y procedencia

Las esquinas de la fachada de Overture, en metros este y sur con origen
en 19,40611° N, 99,09250° O, son (−264,21, 5,84) y (36,16, 49,14). La
envolvente de 303,47 m incluye remates. Se ajustan los 300 m de fachada
dentro de ese borde, con siete salientes hacia el paddock y el volumen
acristalado de control integrado en el extremo occidental. La superficie
aerofotogramétrica respalda este último dentro de la envolvente.
No hay evidencia de un espigón elevado independiente.

Fuente INEGI, [modelos digitales de elevación E14A39C3](https://www.inegi.org.mx/app/geo2/elevacionesmex/),
2020, terreno y superficie de 1,5 m, datos procesados según los
[Términos de Libre Uso de la Información del INEGI](https://www.inegi.org.mx/inegi/terminos.html).
La diferencia de ambos modelos aporta la altura sobre el suelo. El
muestreo de Atlas en su malla común conserva la resolución de origen.
Las huellas provienen de Overture Maps Foundation y colaboradores. El
[eje de la calle de boxes](https://www.openstreetmap.org/way/638504647)
procede de © OpenStreetMap contributors. Ambos se acreditan con ODbL 1.0.

El edificio principal reemplaza exactamente una huella preexistente de
8.454,30 m². La cubierta se ajusta al percentil 65 de sus muestras
elevadas, 14,84 m. Siete franjas en cubierta tienen medianas de entre
17,12 y 17,51 m. Las cuatro huellas inferiores se descartan solo en
memoria. El filtro exige coincidencia de área, centroide y procedencia,
al menos 14 muestras, mediana inferior a 1,1 m y una fracción inferior al
5,5 % por encima de 2,5 m. Además debe confirmarse la intersección del
primer polígono con el eje de boxes.

| Ubicación | Área m² | Muestras | Mediana m | P90 m |
| --- | ---: | ---: | ---: | ---: |
| Calle de boxes | 237,06 | 188 | 0,00 | 0,68 |
| Explanada | 174,42 | 138 | 0,00 | 0,00 |
| Explanada oeste | 30,12 | 40 | 0,00 | 0,00 |
| Frente de grada | 47,07 | 23 | 0,64 | 0,76 |

## Cubiertas y límites

Dos componentes del modelo de superficie sobre las gradas corresponden
a sendas cubiertas. La comprobación de cada sector usa sus extremos y su
frente de gradas. El generador conserva las filas y los asientos, omite
el elemento si ya existe cubierta y verifica que los postes queden
detrás del público. Diez secciones transversales por cubierta recogen sus
perfiles, con máximos de 22,67 y 23,06 m sobre el terreno. Se mantiene la
separación longitudinal de 7 m. El filtro de vegetación elimina solo
copas inferidas en los dos recintos y el frente de garajes. Conserva los
árboles cartografiados y el intervalo entre gradas.

Los [proyectos de TAAU](https://taau.com.mx/noticias.php) y las
[fotografías de pista](https://lat.motorsport.com/f1/news/preparativos-gp-mexico-hospital-covid-formula1-2021/6726677/)
y [boxes](https://lat.motorsport.com/f1/news/hospital-autodromo-hermanos-rodriguez-agosto-abierto/6626838/)
se consultaron como referencias visuales. Los anchos de los vanos, la
numeración de puertas, el podio, la posición de las ventanas y los
detalles de la estructura tensada son estimaciones. El modelo usa mallas
propias y la textura de persiana generada por Atlas. Ninguna fotografía
externa se incluye en el resultado.

## Verificación

Con la sede 9 preparada, ejecutar desde la raíz del proyecto
`blender -b --factory-startup --threads 3 --python-exit-code 1 --python tools/assets/atlas/venues/test_mexico.py`.
El test desvía los nuevos atributos a una carpeta de prueba independiente.
Comprueba el descarte de huellas, la conservación de asientos, la distancia
mínima de la envolvente a los ejes, las 33 aperturas delanteras y las áreas
de triángulos. La primera verificación obtuvo 16.294 triángulos en seis
mallas, 8,957 m respecto al eje de boxes y 23,42 m al de la pista. Los
resultados de la compilación quedan en `stats.mexico`.
