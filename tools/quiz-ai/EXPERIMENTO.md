# Selección y entrenamiento de Quiz IA

Este experimento separa tres tareas. La primera consiste en recuperar un hecho de memoria. La segunda mide si el modelo sabe leer una fuente y distinguir cuatro opciones. La tercera consiste en formular una pregunta y preparar distractores para el jugador. Acertar con una fuente que contiene la solución da información sobre comprensión de lectura. Para conocer la fidelidad de una respuesta también hay que revisar las fuentes y las reglas de construcción del banco.

## Comparación de cinco modelos

Se evaluaron 2.104 hechos en español e inglés con cuatro rotaciones de las opciones, de modo que cada alternativa ocupó cada posición. El ejercicio de tabla se aplicó a las 987 preguntas con observaciones comparables de cuatro participantes. La tabla de apoyo reordena sus filas independientemente del orden de las respuestas. Se restringió la puntuación a los cuatro tokens válidos. Cada cifra es el porcentaje de acierto sobre las presentaciones de esa prueba. [Resultados completos](reports/selection.json).

| Modelo | Sin pista ES | Sin pista EN | Con texto ES | Con texto EN | Con tabla ES | Con tabla EN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Qwen3.5-4B](https://huggingface.co/Qwen/Qwen3.5-4B) | 29,38 | 28,17 | 81,86 | 84,64 | 74,39 | 68,90 |
| [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) | 26,30 | 27,46 | 59,46 | 78,78 | 32,57 | 59,88 |
| [Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B) | 25,46 | 25,89 | 40,05 | 66,58 | 29,69 | 37,11 |
| [Qwen3.5-2B](https://huggingface.co/Qwen/Qwen3.5-2B) | 25,04 | 25,05 | 62,12 | 58,40 | 44,30 | 50,46 |
| [EuroLLM-1.7B-Instruct-2512](https://huggingface.co/utter-project/EuroLLM-1.7B-Instruct-2512) | 25,49 | 25,42 | 50,88 | 48,86 | 25,99 | 25,08 |

Se eligió Qwen3.5-4B por su ventaja en las dos lenguas y especialmente en la lectura de tablas. En una RTX 5070 Ti alcanzó 50,9 consultas por segundo en lote frente a 82,1 de Qwen3-4B-Instruct-2507. Estas cifras miden clasificación de respuestas en GPU. La latencia de redactar y servir una pregunta depende también del tamaño de los textos y de si el siguiente turno ya estaba preparado. La memoria del modelo base sobre esta selección difícil quedó cerca de lo que daría elegir al azar. Eso motivó entrenar tareas de recuperación y mantener la evidencia en el juego.

## Separación de temporadas

Las preguntas en ambos idiomas, sus alternativas y los datos de un GP se mantienen juntos. `prepare.eligible` ordena la prioridad de las particiones y aparta las fichas que reutilizan un documento de mayor prioridad, tanto fuente primaria como corroboración. Conserva toda la cobertura de la prueba final. El resultado previo al ajuste se encuentra en [corpus.json](reports/corpus.json). Las reservas se refieren al ajuste de OverCut. Desconocemos qué datos pudo ver el modelo en su preentrenamiento original.

| Finalidad | Temporadas | Hechos aislados |
| --- | --- | ---: |
| Prueba final | 1958, 1969, 1985, 1997, 2006, 2018, 2024 | 3.400 |
| Elección del modelo | 1961, 1976, 1998, 2009, 2020 | 2.104 |
| Validación durante el ajuste | 1973, 1993, 2014 | 1.394 |
| Aprendizaje | Las otras 62 | 26.365 |

En cada control de entrenamiento se validan 96 fichas estructuradas elegidas con semilla fija y las 109 editoriales de las temporadas de validación. Hay otras dos pruebas de recuperación de **hechos conocidos con redacción nueva**. Para el desarrollo se escribieron 192 reformulaciones, 24 por década. En cada década, doce hechos tuvieron dos formulaciones de entrenamiento y otros doce tuvieron una. La muestra final de 160 tiene veinte por década y fuentes independientes de las 192. En la prueba sin opciones se normalizan mayúsculas, tildes, espacios, comillas exteriores y un punto final. Una unidad o cifra errónea cuenta como fallo. Un sinónimo correcto puede contar como error por este criterio estricto.

## Preparar el histórico y revisar la hemeroteca

Desde la raíz del repositorio, con la [instalación de Python](README.md) preparada, los comandos son los siguientes.

```powershell
$dir = "outputs/quiz-ai"
$base = "$dir/models/Qwen3.5-4B"
python tools/quiz-ai/history/build.py --seed 42 --output "$dir/history-final.jsonl"
python tools/quiz-ai/history/audit.py "$dir/history-final.jsonl"
python tools/quiz-ai/history/quality_audit.py --input "$dir/history-final.jsonl"
python tools/quiz-ai/review.py
python tools/quiz-ai/prepare.py
python tools/quiz-ai/quality_report.py --input-only
python tools/quiz-ai/evaluation.py practice-probe
python tools/quiz-ai/evaluation.py probe
```

El generador comprueba el SHA-256 del archivo SQLite de [F1DB](history/README.md). Debe pasarse a `prepare.py` el archivo original de 30.418 filas. El revisor aplica una sola vez las correcciones y exclusiones documentadas en [QUALITY.md](history/QUALITY.md). Las preguntas de hemeroteca usan hechos contrastados y textos propios. La [revisión](reports/review.json) registra 54 controversias en las 2.319 fichas iniciales. Se modificaron 164 fichas, incluidas ocho claves de respuesta y 91 fechas de publicación. Para completar la cobertura se incorporaron 324 crónicas y 744 fichas adicionales de los años destinados al aprendizaje.

`archive_index.py` lee índices locales y, con `--online`, consulta mapas públicos de enlaces. Se detiene ante un bloqueo. El archivo editorial se construyó a partir de artículos seleccionados, documentos técnicos, resultados y decisiones oficiales. Los índices, las palabras de una URL y las fechas de modificación del sitio sirven para localizar material. Ninguna etiqueta inferida de un enlace se usa como prueba de un resultado. La recopilación automatizada del índice de Motorsport.com fue parcial. Los registros de prensa incluyen las páginas individuales verificadas.

Para la comparación se usó `benchmark.py --models` con las cinco carpetas correspondientes a [models.lock.json](models.lock.json), `--tables --n 9999 --batch 32 --split selection` y `--input outputs/quiz-ai/holdout.jsonl`. La carpeta local `qwen` del informe identifica Qwen3-1.7B. La huella `sample_sha256` identifica exactamente las 2.104 filas de la comparación, incluidas las opciones. El lote completo `holdout.jsonl` admite revisiones en otras particiones. La huella del subconjunto de selección se volvió a comprobar después de la edición.

## Ajuste supervisado

Se congelan los pesos base en BF16 y se entrenan 30.474.240 parámetros con LoRA de rango 16 y escala alfa 32. Se aplica a las proyecciones de atención, las proyecciones de las capas lineales de Qwen3.5 y el MLP. Se usa AdamW, tasa máxima 0,0001, recorte de gradiente a 1 y programación cosenoidal. La pérdida se aplica a la respuesta y al final del turno. Las preguntas con respuestas breves reciben peso adicional.

| Tarea inicial | Ejercicios |
| --- | ---: |
| Escribir la pregunta y su clave con evidencia | 68.684 |
| Elegir con explicación | 46.418 |
| Elegir sin explicación | 39.011 |
| Recuperar un hecho en respuesta corta | 27.032 |
| Responder y explicarlo | 17.045 |
| Distinguir distractores cercanos por los datos | 16.480 |
| Leer una tabla desordenada de resultados reales | 11.862 |

Son 226.532 ejercicios y 25.128.611 tokens de entrada y continuación, de los que 3.005.617 son objetivos supervisados incluidos los finales de turno. Hay 23.706 hechos históricos y 2.659 editoriales distintos en entrenamiento. Las ocho pasadas del material editorial cambian la tarea y la posición correcta. Los tres lotes de [variantes](variants) suman 720 redacciones nuevas y 1.139 alternativas incorrectas adicionales. Los registros de evaluación independientes se mantienen fuera del generador de tareas.

```powershell
python tools/quiz-ai/train.py --base $base --input "$dir/supervised.jsonl" --out "$dir/production" --batch 48 --width 2176 --save-every 240 --editorial-weight 8 --dev 96
```

Se alternan dos copias de recuperación. Si se interrumpe, consulta `production/progress.json` y añade `--resume` seguido de la carpeta completa con el paso más reciente que incluya `optimizer.pt`. Se verifican el modelo base, la revisión, el conjunto, el código, la semilla y el plan de aprendizaje antes de continuar. El adaptador final se escribe en `production/final`. Los modelos y archivos de trabajo se conservan fuera del árbol versionado.

### Probar el modelo base mientras se entrena

En otro proceso se puede usar el modelo en CPU con una versión intermedia de las opciones. En PowerShell ejecuta los comandos siguientes con los mismos valores de `$dir` y `$base`.

```powershell
$live = "$dir/live/quiz-ai/questions.jsonl.gz"
python tools/quiz-ai/direct.py --bank $live
python tools/quiz-ai/serve.py --cpu-base $base --bank $live --port 8791
```

En la terminal de Spring indica el directorio adicional al arrancar. La revisión de los datos que ve Spring debe coincidir con la de la inferencia.

```powershell
$env:OVERCUT_QUIZ_AI_PORT = "8791"
$liveRoot = (Resolve-Path outputs/quiz-ai/live).Path
mvn -f overcut/pom.xml "-Dspring-boot.run.directories=$liveRoot" spring-boot:run
```

### Evaluación pareada

El siguiente ejemplo evalúa el conjunto de desarrollo de 192 reformulaciones en los dos idiomas. La recuperación libre se mide en una ejecución aparte de los ejercicios de selección. Para comparar la misma muestra con el modelo base se omite `--adapter`.

```powershell
$adapter = "$dir/production/final"
python tools/quiz-ai/benchmark.py --models $base --input "$dir/practice.jsonl" --split train --tables --batch 32 --n 9999 --out "$dir/practice-base.json" --free "$dir/practice-base-free.json" --trace "$dir/practice-base-trace.json"
python tools/quiz-ai/benchmark.py --models $base --input "$dir/practice.jsonl" --split train --tables --batch 32 --n 9999 --adapter $adapter --out "$dir/practice-adapter.json" --free "$dir/practice-adapter-free.json" --trace "$dir/practice-adapter-trace.json"
python tools/quiz-ai/evaluation.py practice
```

Tras fijar los pesos se repite el procedimiento con `recall` en lugar de `practice` para las 160 reformulaciones finales. Para las temporadas reservadas se usa `--input outputs/quiz-ai/holdout.jsonl --split test`, se generan los informes `test-base` y `test-adapter` y sus trazas sin `--free`. Se comparan con `python tools/quiz-ai/evaluation.py test`. La evaluación empareja los mismos identificadores, huellas, posiciones y preguntas y comprueba que las puntuaciones reproducen los agregados.

### Compilar y comprobar el banco

```powershell
python tools/quiz-ai/generate.py --base $base --adapter $adapter --batch 32 --check 128
python tools/quiz-ai/bank.py
python tools/quiz-ai/quality_report.py
```

`generate.py` conserva los lotes completos para reanudar una ejecución interrumpida con la misma configuración. Para un modelo o corpus distinto usa una nueva carpeta mediante `--decisions` tanto en `generate.py` como en `bank.py`. La comprobación de redacción por lotes utiliza la máscara causal. En cada posición, el modelo solo ve la entrada y el prefijo anterior. Se acepta una propuesta si cada token, incluida la letra correcta y el final, es la predicción más probable. Un cambio en cualquier posición descarta la redacción del modelo y conserva la revisada. Un control independiente genera secuencialmente 128 respuestas repartidas entre fuentes, idiomas y particiones para detectar diferencias de precisión numérica.

`bank.py` exige cobertura completa, comprueba los identificadores y publica el recurso mediante sustitución atómica. `quality_report.py` busca pistas literales, mide los sesgos por longitud y verifica que cambiar el idioma mantenga los mismos candidatos. La cercanía en una clasificación y la confusión estimada por Qwen son indicadores de plausibilidad. La dificultad para jugadores requiere observar partidas reales.
