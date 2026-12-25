# TIA · Dirección de carrera

RF-SIM-09, RF-SIM-10, RF-SIM-14, RF-SIM-15, RNF-05/06/07/08/09 y SRS 7.2. Versión 2 del modelo, 18 de diciembre de 2026.

## Qué decide el juego

En la simulación por pasos, la TIA abre un expediente por cada pareja con contacto físico confirmado. Guarda las posiciones y velocidades anteriores a la corrección del tráfico, el solapamiento observado al entrar y al tocarse, la trazada, la frenada, la presencia de otros coches, la salida y el estado de la pista. Los daños, la identidad, el equipo, el puesto y el control por parte del jugador no deciden la culpa. Un roce con pérdida mínima de tiempo se puede archivar directamente.

La red estima tres alternativas. Puede faltar una responsabilidad predominante, ser responsable el primer coche o serlo el segundo. La hipótesis de sanción necesita una puntuación mínima de 0,89 y una ventaja de 0,72 sobre la siguiente. Son umbrales de juego, sin interpretación de probabilidad judicial. Además, el motor exige pruebas físicas coherentes de alcance, frenada tardía, cambio en frenada o cierre de espacio. En una maniobra dudosa puede abstenerse aunque la red sugiera una sanción. La lluvia, la primera curva y un grupo de tres o más coches pueden atenuar la decisión.

Antes de consultar la red se aplica una regla directa sobre la aproximación (25 de diciembre de 2026). El motor conserva 2,5 s de posición, velocidad y lateral de cada coche, porque en el instante del toque quien se lanza ya ha frenado y suele ir más lento que el de delante. El coche que venía al menos una longitud por detrás, se acercó a más de 2,4 m/s y golpea sin el solapamiento que da derecho a espacio es responsable («lunge», o «rear» si llegó a emparejarse y volvió a quedar detrás). No se aplica si el de delante se movió en la frenada, ni si iban emparejados y cruzó más de 0,6 m hacia el atacante. Esos casos pasan a la red. Los umbrales están en `data/balance/tia.json approach`. No cambian las etiquetas de entrenamiento, por lo que la huella del modelo los excluye.

La simulación rápida por vueltas conserva la detección sembrada de infracciones técnicas. Si un contacto carece de cinemática, se investiga y se archiva por falta de pruebas. Los incidentes y los errores humanos pueden variar con la semilla. Resolver el mismo expediente con el mismo reglamento es determinista.

| Acción | Evidencia y decisión |
| --- | --- |
| Exceso en boxes | Velocidad medida frente al límite del circuito. Desde 2026, menos de 6 km/h de exceso supone 5 s, de 6 a 15 implica paso por boxes y más de 15 supone parada de 10 s. |
| Salida insegura | El motor observa el tráfico que pasa por el box y registra la distancia al coche que tiene prioridad. Una espera o un carril libre no bastan. |
| Adelantamiento bajo amarilla | En 2026 ambos coches deben cruzarse dentro de la misma zona activa. La prueba se conserva hasta que el motor confirma el adelantamiento. Se excluyen vehículos averiados, en boxes o fuera de control. La amarilla simple conlleva 10 s y la doble una parada de 10 s. |
| Límites de pista | Se mantiene la escala de avisos y sanciones de la temporada. La bandera blanca y negra identifica el último aviso. |
| Salida en falso | Usa la detección de la simulación y el catálogo de sanciones del año. |

La investigación tarda entre una y tres vueltas según su complejidad. Al terminar la prueba se cierran los expedientes pendientes antes de clasificar. Las sanciones se cumplen en pista, se convierten en tiempo o pasan a parrilla según la temporada. La carrera consume una penalización de parrilla cuando se aplica al piloto. Si este no participa, permanece pendiente. El acta de resultados conserva la resolución y las medidas útiles. El HUD y las repeticiones usan el identificador de expediente aunque la responsabilidad cambie de piloto.

## Plazo para cumplir un drive-through o un stop & go

RF-SIM-10/15, RF-CMD-02/03/04, RF-CAR-02, RNF-05/07/08/09 y SRS 7.2. El motor cuenta los cruces de la línea de control del propio piloto después de la notificación. La vuelta del líder sirve para fechar la sanción. Un piloto que aún no ha pasado por meta puede consumir su primer cruce en esa misma vuelta. No se descuentan pasos por la calle de boxes ni cruces neutralizados por SC, VSC o bandera roja. El modo rápido trabaja por vueltas completas.

El equipo ordena cumplir en la primera oportunidad permitida. **Aplazar** mantiene el coche en pista para esa sanción hasta pulsar **Cumplir**. La orden identifica el expediente para que una acción tardía no modifique otra sanción. Al primer cruce válido quedan dos oportunidades. Al segundo, el HUD y el ingeniero advierten que hay que entrar antes de volver a cruzar meta. Al tercero, la TIA muestra **bandera negra** y excluye al piloto de la sesión. En OverCut, la descalificación por agotar el plazo es automática. El [reglamento de 2026, B1.9.6 c y f](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_09_-_2026-10-01.pdf#page=16) permite a los comisarios sustituir la sanción incumplida por otra.

Un drive-through exige recorrer el carril sin detenerse en el box. En un stop & go el coche debe permanecer diez segundos parado sin intervención del equipo. Las paradas estratégicas se gestionan por separado. Una neutralización declarada antes de la entrada impide iniciar el cumplimiento. Si el coche ya estaba dentro, puede terminar el tránsito.

Desde 2014, las sanciones impuestas en las tres últimas vueltas o tras la bandera a cuadros se convierten en 20 segundos por drive-through y 30 por stop & go. El juego usa una ventana de cinco vueltas para los años anteriores con sanciones de paso por boxes, una aproximación histórica basada en los reglamentos de [2012](https://argent.fia.com/web/fia-public.nsf/E7E4668697DBDC9DC12579BC0051A4F0/%24FILE/1-2012%20SPORTING%20REGULATIONS%2009-03-2012.pdf#page=7) y [2014](https://www.fia.com/sites/default/files/regulation/file/1-2014%20SPORTING%20REGULATIONS%202014-02-28.pdf#page=7). El catálogo del año determina si la sanción existe.

La exclusión coloca al piloto al final, elimina sus puntos de esa sesión y recalcula la vuelta rápida. Se conservan los puntos válidos de otras sesiones y los del compañero. El incumplimiento no genera una avería, un accidente ni una sanción adicional de parrilla. Se comprueba en `engine/pitSanctions.test.js` y `components/tia.test.js`. La referencia de 48 carreras rápidas se actualizó por los tránsitos sin servicio, las conversiones de final de carrera y los mensajes nuevos.

## Alcance reglamentario

Se aplica el principio de responsabilidad predominante del [Reglamento deportivo de 2025, artículo 54.2](https://api.fia.com/system/files/documents/fia_2025_formula_1_sporting_regulations_-_issue_4_-_2025-02-26.pdf#page=64). Los criterios de espacio se inspiran en las [directrices de conducción de 2026](https://api.fia.com/sites/default/files/2026_f1_driving_standards_guidelines.pdf) y las sanciones técnicas en las [directrices de penalizaciones de 2026](https://www.fia.com/sites/default/files/2026_f1_penalty_guidelines.pdf).

La referencia al eje y al retrovisor se aproxima con fracciones de longitud del coche y dos muestras de posición. El motor no reconstruye vídeo ni mide esos componentes para cada chasis. Las sanciones se restringen a las disponibles en el paquete del año. Las fechas históricas sin verificar, como la línea de salida de boxes, quedan desactivadas. El catálogo no cubre toda la jurisprudencia de 1976 a 2026.

## Entrenamiento y evaluación

`tools/tia/train.py` genera 3.200.000 situaciones sintéticas con la semilla 18062026. De ellas, 800.000 relacionan distancia longitudinal, solapamiento y velocidad de aproximación. Un conjunto explícito de reglas etiqueta los ejemplos. La red de 19 entradas, capas de 64 y 32 unidades y tres salidas se entrena durante 20 épocas con Adam. Los pesos y los metadatos viajan en `data/tia.model.json`. La inferencia funciona localmente sin peticiones externas.

De 6.111 comunicaciones de dirección de carrera en 67 sesiones de [OpenF1](https://openf1.org/docs/#race-control) de 2023 a 2025 se extrajeron 70 resoluciones comparables de 5 o 10 segundos. Sirven para escoger la duración más habitual por año y tipo de infracción. No contienen las posiciones necesarias para entrenar o validar la atribución de culpa.

Tras la validación interna, `tools/tia/validate.py` ejecuta el JavaScript publicado con otras 360.000 situaciones, divididas en tres grupos de 120.000. La precisión mide qué proporción de las sanciones identifica al coche etiquetado. La cobertura mide qué proporción de los casos etiquetados como sancionables se resuelve contra el coche correcto.

| Muestra sintética | Precisión | Cobertura |
| --- | ---: | ---: |
| General | 99,92 % | 95,24 % |
| Casos límite | 99,67 % | 91,51 % |
| Aproximación con geometría correlacionada | 99,87 % | 95,69 % |

Estas cifras miden concordancia con las reglas de etiquetado. La validación reproduce la decisión de contacto a partir de las variables de entrada. La detección física, la consecuencia del choque y la gestión de la carrera se prueban aparte. Para estimar el acierto frente a comisarios reales harían falta incidentes y absoluciones independientes con telemetría sincronizada.

## Comprobación en el motor

Con las semillas `tia-audit-0` a `tia-audit-47` y las temporadas 1993, 2005, 2014, 2024, 2025 y 2026 se cerraron 96 expedientes. De ellos, 62 fueron contactos, 19 salidas inseguras de boxes, 11 excesos de velocidad y 4 salidas en falso. Los contactos dieron lugar a 55 resoluciones sin responsabilidad predominante, dos alcances, cuatro cierres de espacio y un archivo por retirada. Dos sanciones pasaron a la siguiente parrilla. En esta muestra no hubo adelantamientos sancionables bajo amarilla. Las pruebas específicas reproducen ese supuesto con ambas banderas y con confirmación diferida.

La prueba RNF-01 de 22 coches y 70 vueltas superó el límite de 4 s en Jest tanto en el código original como en la integración. Fuera de Jest, tres ejecuciones consecutivas dieron una mediana de 2,397 s en el original y de 2,401 s con TIA en el mismo equipo. El objetivo de 2 s sigue pendiente.

Con la regla de aproximación, las mismas 48 semillas cierran 74 expedientes, 43 de ellos por contacto. Son 18 sanciones (9 lanzadas, 6 alcances y 3 cierres de espacio), 24 resoluciones sin responsabilidad predominante y un archivo por retirada. En la auditoría del 18 de diciembre fueron 6 sanciones de 62 contactos, con una versión anterior del motor de colisiones.

## Reproducción

Desde la raíz, con las dependencias del frontend instaladas, Python 3.11 o posterior y NumPy 2.3.4. El reentrenamiento requiere el archivo local de comunicaciones `tools/assets/.cache/radio-ai/timing/race_control-*.json` que genera `tools/radio/timing.py` a partir de las fechas del corpus de radio. La validación y la auditoría funcionan sin esa caché.

```sh
python tools/tia/train.py
python -B tools/tia/validate.py
node tools/tia/audit.cjs 48
```

El validador comprueba la huella de `data/balance/tia.json` y el orden de las entradas. La auditoría ejecuta carreras completas con seis temporadas, comprueba los participantes, la evidencia y las sanciones y exige que cada expediente se cierre una sola vez. Las pruebas de Jest cubren además las 51 temporadas, la parrilla, la torre, las repeticiones y los resultados. Se renovó la referencia determinista de carrera rápida porque cambian los eventos, las sanciones y el consumo de números aleatorios al eliminar el sorteo de culpabilidad.
