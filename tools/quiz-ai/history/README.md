# Archivo histórico del quiz de OverCut

Para entrenamiento y publicación, consulta la [revisión editorial del archivo original](QUALITY.md). Ese paso aplica correcciones históricas y deja 30.234 preguntas, con un registro reproducible de cambios, fuentes y métricas de los distractores.

El generador produce una línea JSON por pregunta y las dos versiones lingüísticas en la misma línea. La ejecución con semilla 42 da **30.418 preguntas distintas**, 69 familias, 77 temporadas y 1.172 pruebas puntuables desde 1950 hasta 2026. Las categorías de este lote cubren carreras, clasificaciones, pilotos, constructores, marcas, circuitos, ingeniería, campeonatos y anécdotas estadísticas. Los textos periodísticos y los cambios de reglamento pertenecen al archivo editorial independiente de `../curated`.

## Procedencia y atribución

Se emplea [F1DB de Marcel Overdijk y sus colaboradores, edición v2026.23.0](https://github.com/f1db/f1db/releases/tag/v2026.23.0), distribuida con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OverCut seleccionó, cruzó, calculó y tradujo datos para redactar preguntas, explicaciones y alternativas originales en español e inglés. Deben conservarse el crédito, el enlace a la licencia y la indicación de esas adaptaciones al redistribuir el conjunto. Cada `source` apunta al YAML de la edición utilizada. Las preguntas sobre hitos y comparaciones históricas requieren además revisar las temporadas anteriores de esa misma edición.

El archivo no contiene predicciones. Se fija una versión estable publicada al cierre de temporada y se verifica el SHA-256 tanto del ZIP como de la base. Si cambia la versión se debe revisar el esquema, verificar las sumas del archivo publicado, contrastar las excepciones históricas, repetir las pruebas y fijar una nueva huella de referencia. Los resultados son tan fiables como las fuentes y sus posibles correcciones posteriores no se aplican automáticamente.

## Reproducción

Hace falta Python 3.10 o posterior. Solo se usa la biblioteca estándar. Desde la raíz del proyecto se puede ejecutar

```sh
python tools/quiz-ai/history/build.py --output outputs/quiz-ai/history-final.jsonl --seed 42
python tools/quiz-ai/history/audit.py outputs/quiz-ai/history-final.jsonl
python tools/quiz-ai/history/test_history.py -v
```

La primera ejecución descarga el SQLite oficial en `outputs/quiz-ai/f1db.db`. Para ejecutar sin red se puede extraer `f1db.db` desde el [ZIP de la edición](https://github.com/f1db/f1db/releases/download/v2026.23.0/f1db-sqlite.zip) y usar `--database RUTA` en los dos primeros comandos. Las pruebas completas utilizan la ruta predeterminada. Se omiten si aún no existe el SQLite local. Los archivos grandes quedan fuera de las fuentes.

Para verificar también la existencia de todas las rutas citadas, se puede guardar el [índice recursivo de GitHub](https://api.github.com/repos/f1db/f1db/git/trees/v2026.23.0?recursive=1) y ejecutar

```sh
python tools/quiz-ai/history/audit.py outputs/quiz-ai/history-final.jsonl --tree outputs/quiz-ai/f1db-files.json
```

Con la semilla 42, la huella SHA-256 del JSONL en UTF-8 con saltos LF es `52aa5f8768f75a2ede37fdd45b67073bb339bd7ef9f93345d383c76d494dcad4`. En el índice completo coinciden 10.514 rutas distintas. La comprobación de rutas no implica que un revisor haya leído manualmente cada página.

## Uso en el juego y entrenamiento

- `id` identifica una pregunta. `year` y `event` permiten agrupar en el mismo reparto todas las fichas de un GP. Para controlar mejor la transferencia entre hitos y tablas de una misma campaña, conviene separar temporadas completas al evaluar conocimientos.
- `family` identifica la operación, por ejemplo `q2-boundary` o `maiden-podium`. `facts` contiene la evidencia estructurada y los nombres localizados cuando corresponde. Está pensado para redactar sin mostrar el enunciado objetivo.
- En `es` y `en`, `options[0]` es siempre la respuesta correcta de entrenamiento. Las tres restantes son incorrectas. `extras` contiene hasta tres negativas más que superaron los mismos filtros. En 27.323 preguntas hay seis alternativas incorrectas disponibles.
- Hay que seleccionar tres negativas, **barajar las cuatro opciones para el jugador** y mantener oculta la solución, la explicación, los hechos y la referencia hasta la corrección. Los índices coinciden entre ambos idiomas. El texto generado debe seguir correspondiendo a la pregunta y a los hechos archivados.

## Controles históricos

El verificador reconstruye la respuesta contra las tablas publicadas sin recurrir a la semilla, a la ordenación de candidatos ni a las plantillas del generador. Rechaza respuestas incorrectas, opciones duplicadas incluso tras normalizar acentos, opciones que aparecen literalmente en la pista, enunciados idénticos y familias desconocidas. El banco de pruebas incluye una permutación deliberadamente errónea de la solución.

- Las diferencias de campeonato usan puntos computables publicados y resta decimal. Se conservan descartes y fracciones como el medio punto entre Lauda y Prost en 1984. Los constructores que aparecen varias veces bajo un mismo nombre quedan excluidos de esas preguntas.
- Se distinguen clasificación, parrilla de salida, sprint, carrera y crédito de pole. El corte en P11 requiere registros de Q3 para exactamente P1 a P10 y un tiempo de Q2 para P11. Esto excluye el [formato especial de Australia y Baréin de 2016](https://www.formula1.com/en/latest/article/qualifying-officially-reverts-to-previous-format-for-china.21asqvgjEvAjMKGglpAjKq). En 2026 [se eliminan seis en Q1 y seis en Q2](https://www.formula1.com/en/latest/article/from-smaller-cars-to-a-bigger-budget-cap-12-rule-changes-you-need-to-know-in.56uUTFhB0z5j3iZfhC0rGP).
- Las preguntas de clasificación final de una carrera se excluyen si se compartió un coche. Los hitos de cada piloto se calculan sobre salidas distintas y se cruzan con sus totales oficiales. El ganador, los podios, las posiciones y los puntos se extraen del resultado archivado, sin deducirlos de la vuelta rápida o de una escala moderna de puntos.
- Las 500 Millas de Indianápolis se describen como pruebas del Mundial en los años correspondientes. Los nombres geográficos evitan anacronismos de patrocinio. El [GP de Baréin de 2026 disputado en Malasia](https://www.formula1.com/en/results/2026/races/1308/bahrain/race-result) se identifica con Sepang.
- Los registros de inscripción acreditan chasis, motor y neumáticos registrados, sin presuponer que se usaron en una carrera concreta. Las alternativas proceden de otras inscripciones comparables o de códigos cercanos de la misma marca. Los rivales de carrera, vueltas, paradas y sesiones se buscan en la propia prueba.
