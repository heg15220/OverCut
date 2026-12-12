# Iluminación de carrera

Plan y verificación de RF-3D-02/03/04, RF-WKD-01, RF-SIM-11 y RNF-02/05/07 según SRS §6 y §7.2 y ADR-001. La vista usa el reloj y el agua del simulador. Los packs y los GLB permanecen intactos.

El motor y la vista comparten el horario local y la corrección del día civil de Las Vegas. En un GP con clima en vivo que empiece o termine tras el ocaso previsto, el asfalto sigue la serie térmica del motor, incluida la inercia durante las horas previas. Esto puede cambiar el secado y el desgaste. La serie se estima por vuelta a partir del ritmo previsto. La hora visual avanza con el reloj de carrera. Una prueba neutralizada durante mucho tiempo puede separar ambas estimaciones. Los sprints y las partidas guardadas sin `solarTrack` mantienen la curva anterior.

## Cobertura del calendario

| Sede | Desde | GP en sites.json | Particularidades |
|---|---:|---:|---|
| Marina Bay | 2008 | 17 | Malla histórica con ventanas y variante generada con edificios iluminados |
| Yas Marina | 2009 | 18 | Dos mallas con proyectores originales. Cubierta animada del hotel en la moderna |
| Sakhir | 2014 | 13 | Incluye los dos horarios distintos de 2020 |
| Lusail | 2021 | 5 | Salida a las 17 h en 2021 y a las 20 h en 2023 |
| Yeda | 2021 | 5 | La malla de paleta única conserva la ciudad generada. El pretil luminoso deja libres los accesos a boxes |
| Las Vegas Strip | 2023 | 4 | El sol usa la fecha local del sábado. El pack conserva su clave de domingo UTC |

El horario explícito de la sesión tiene prioridad. Las excepciones de `data/circuits/eveningStarts.json` usan el día del pack, la hora local y el identificador de la página de F1 de cada GP, por ejemplo [Baréin 2020](https://www.formula1.com/en/racing/2020/bahrain), [Sakhir 2020](https://www.formula1.com/en/racing/2020/sakhir) y [Catar 2021](https://www.formula1.com/en/racing/2021/qatar). Las fuentes de los años de implantación acompañan a cada entrada de `lighting.floodlit` en `data/balance/view-look.json`.

## Atmósfera por sede

La calibración de `lighting.nightSky.byCircuit` en `view-look.json` es artística. Se aplica a las mallas GLB y a los trazados generados. El color del horizonte y el brillo que dispersa la bruma se controlan por separado de la potencia de los proyectores. Los ángulos de fin del color cálido solo afectan a la imagen. Se mantienen los horarios, la altura solar y la simulación meteorológica.

| Sede | Referencia visual para las pruebas |
|---|---|
| Sakhir | Conservar el ajuste previo de cielo despejado y la bruma de lluvia base |
| Lusail | Horizonte oscuro y estrecho, estrellas visibles en seco y menor dispersión en el desierto |
| Yeda | Bruma costera azul verdosa, más visible con lluvia |
| Yas Marina | Conservar la franja cálida del ocaso y su paso al azul oscuro en ambas variantes |
| Marina Bay | Luz urbana fría bajo las nubes bajas, con muy pocas estrellas visibles |
| Las Vegas | Tono rosado cerca de los edificios, cielo superior oscuro y menos estrellas que en Lusail |

Para repetir la comparación, usar el mismo encuadre y tiempo de carrera en seco y a 7 mm/h. En Yas Marina 2024 revisar las 17:30, 17:53 y 18:26 locales y volver al primer instante en la repetición. Verificar que la lluvia oculte las estrellas y mantenga el contraste de la pista. En Singapur y Las Vegas, la luz que reciben las nubes urbanas se regula con `cloudGain` y la del horizonte con `spillGain`.

## Presupuesto gráfico

La posición, color y distribución de las luminarias son aproximaciones artísticas de `data/balance/floodlights.json`. El mapa RGBA combina intensidad, posición del emisor para reflejos, aportación de boxes y altura. Se calcula al colocar las torres y al recibir la altura y los obstáculos de la malla. Los cortes de TV conservan el mapa. Las luces puntuales se reasignan al coche en pantalla sin recompilar el material.

| Calidad | Lado del mapa en píxeles | Luces puntuales sin sombras | Lotes de proyectores |
|---|---:|---:|---:|
| Baja | 512 | 0 | 4 |
| Media | 1024 | 4 | 6 |
| Alta | 1536 | 8 | 6 |

El sexto lote representa la dispersión de los proyectores en aire húmedo. Las sombras de contacto y el reflejo de la señal trasera usan las posiciones de los cuatro u ocho coches más próximos al foco de la retransmisión, respectivamente. El reflejo responde a la película de agua y a la señal de cada coche. La luz reflejada en las nubes disminuye con la distancia al circuito.

## Plan de regresión

Desde `overcut/frontend` ejecutar `node node_modules/react-scripts/scripts/test.js --watchAll=false --testPathPattern "overcutManager/(three/(lighting/|sky|circuitDetail|rain/)|components/hud4)"`.

1. Comprobar la coincidencia del HUD con la hora solar de las 62 carreras y la ausencia de proyectores en Baréin 2013, Caesars Palace 1982 y Sepang 2009.
2. Recorrer la línea central de las seis sedes buscando zonas sin cobertura. Verificar los soportes de parrilla, las filas de boxes y el descarte de emplazamientos obstruidos.
3. En Yas Marina 2024 comparar la misma cámara al salir, a los 39 minutos y a los 103. Retroceder en la repetición y comprobar el cielo, los focos nativos y el color del hotel.
4. Cambiar entre Lusail y Las Vegas y pasar de seco a mojado. Comprobar que solo hay un mapa de iluminación por material y que el brillo sigue la película de agua.
5. En Yeda comprobar la sustitución del trazado provisional por el GLB y la liberación de la ciudad al abandonar la escena.
6. Contrastar la elevación solar del motor y del cielo para cada edición. Verificar el enfriamiento en Yas Marina, la salida de día en Baréin 2013 y la conservación de la curva anterior en las partidas sin el nuevo indicador.
7. En una cámara de TV trasera comparar rodaje en seco, lluvia y pista húmeda sin precipitación. Comprobar la extinción de los haces con la distancia, el contacto de los neumáticos y la desaparición del reflejo rojo al apagarse la luz trasera.

Las capturas aisladas de WebGL permiten revisar los materiales y la posición de las luces. El rendimiento de una parrilla completa con posprocesado requiere medición durante una carrera.
