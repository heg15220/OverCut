# Quiz IA de OverCut

**Corte del 1 de enero de 2027.** El modo jugable usa el [banco directo](../../overcut/src/main/resources/quiz-ai/direct.jsonl.gz) y admite selección en vivo con el modelo base en CPU. El ajuste LoRA y la calibración del banco siguen pendientes de completar. Consulta [cómo reanudar](REANUDAR.md). Los pasos de redacción con el adaptador describen la siguiente fase.

Entra en **Quiz → Quiz IA** o abre [la ruta local](http://localhost:3000/#/quiz/ai) con una cuenta de OverCut. Hay cuatro opciones por pregunta. Tras elegir con el ratón, con el dedo o con las teclas A–D, se revelan la respuesta, la explicación y las fuentes. En preguntas de resultados también se explica la opción elegida cuando hay una comparación inequívoca.

La práctica tiene su propia cuenta de aciertos y racha. Puedes jugar durante la espera del Quiz clásico sin consumir sus intentos, otorgar premios ni alterar el ranking. Elige el tema y la década para el siguiente turno. En el modo mixto, uno de cada tres turnos se reserva a la hemeroteca. Se distinguen las crónicas del año del suceso y las retrospectivas. Una noticia sin fecha fiable o un anuncio previo a la temporada siguen disponibles en la hemeroteca general.

## Cómo funciona el proceso completo

[Qwen3.5-4B](https://huggingface.co/Qwen/Qwen3.5-4B) ganó la comparación de cinco modelos en las dos lenguas al interpretar hechos y tablas. Se usa la parte de texto con un adaptador LoRA de OverCut. El modelo base está publicado bajo Apache 2.0. Las revisiones y huellas de los pesos están en [models.lock.json](models.lock.json). Los experimentos se describen en [EXPERIMENTO.md](EXPERIMENTO.md).

1. El proceso de edición determina una única solución con evidencia y admite hasta seis alternativas del mismo contexto. Se comparan, por ejemplo, posiciones cercanas en una misma sesión y vueltas de parada en la misma carrera.
2. Qwen puntúa qué alternativas puede confundir con la solución y aprende a interpretar la distancia histórica entre resultados. Se agregan las preferencias en ambos idiomas. En los casos con medidas se conservan al menos dos de los tres vecinos más próximos.
3. Con las cuatro opciones definitivas se mide la respuesta del modelo en varios órdenes, con y sin información de apoyo. Para redactar recibe los hechos y las opciones barajadas. Se valida el enunciado entero, la letra correcta y el final del texto.
4. Spring conserva los [bancos comprimidos](../../overcut/src/main/resources/quiz-ai/) fuera de los recursos públicos. Carga `questions.jsonl.gz` si hay calibración y `direct.jsonl.gz` en la versión inicial. Con el servicio local vuelve a valorar candidatos en cada turno. En GPU, cuando la edición por lotes ha validado una redacción, el modelo puede escribirla otra vez desde la evidencia. Se exige coincidencia literal antes de marcarla como **Redactada en directo**. Si hay discrepancia, se usa la redacción revisada. Los textos alternativos propuestos por la IA nunca cambian la clave.
5. Spring baraja la presentación, reserva la pregunta siguiente mientras el usuario lee y descarta la reserva si cambia de tema, década o idioma. La API devuelve el veredicto al contestar. Un reintento con la misma elección conserva el marcador. Un segundo intento distinto para la misma pregunta se rechaza.

La interfaz distingue una **selección en directo** de una **redacción en directo**. El modo de CPU usa el modelo base para elegir la ficha y, si hay candidatos de reserva, los tres distractores mediante decodificación restringida. Se puede usar mientras la GPU entrena. Los pesos nunca se descargan en el navegador.

## Ejecución

Los comandos de esta carpeta se ejecutan desde la raíz de OverCut. El uso normal del banco ya compilado en Spring no requiere Python, pesos, conexión a Hugging Face ni credenciales de un servicio de IA. Arranca el backend y frontend de desarrollo como de costumbre.

Para la inferencia local, utiliza un entorno independiente del resto del proyecto. La configuración ensayada es Python 3.13, PyTorch 2.8 con CUDA 12.8 y las [dependencias fijadas](requirements.txt). Ejemplo para PowerShell con el entorno ya activado y el adaptador entrenado en `outputs/quiz-ai/production/final`.

```powershell
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
python -m pip install -r tools/quiz-ai/requirements.txt
python tools/quiz-ai/download.py --model Qwen3.5-4B
$base = "outputs/quiz-ai/models/Qwen3.5-4B"
python tools/quiz-ai/serve.py --cpu-base $base --port 8791
```

El descargador usa `curl`, verifica tamaños y comprueba el SHA-256 de los pesos fijados. Admite `--target` para aprovechar una copia existente y `--offline` para limitarse a verificar. El servicio escucha exclusivamente en `127.0.0.1`. En otra terminal de PowerShell, una vez comprobado el estado del servicio, arranca Spring.

```powershell
Invoke-RestMethod http://127.0.0.1:8791/health
$env:OVERCUT_QUIZ_AI_PORT = "8791"
mvn -f overcut/pom.xml spring-boot:run
```

- `OVERCUT_QUIZ_AI_PORT` vale `0` por defecto. Un puerto distinto activa la inferencia local.
- `OVERCUT_QUIZ_AI_CANDIDATES` permite de 2 a 4 candidatos por turno. El valor inicial es 2.
- `OVERCUT_QUIZ_AI_TIMEOUT` admite de 100 a 10000 ms. El valor inicial es 6000.
- `--selection-only` omite la redacción de la pregunta en GPU y mantiene la selección en vivo.
- Al terminar la evaluación e instalar el banco calibrado, se puede servir el adaptador en GPU con `python tools/quiz-ai/serve.py --base $base --adapter outputs/quiz-ai/production/final --port 8791`.

Si el modelo está ocupado, el servicio de juego usa las puntuaciones ya calculadas. Una caída de la conexión o una versión incompatible del banco da lugar a 30 segundos de espera antes de volver a intentar la conexión. La ruta `/health` permite verificar la revisión del banco, la huella del adaptador, las consultas completadas y las redacciones aceptadas. Las consultas incluyen las reservas anticipadas.

## Datos y fuentes

El banco contiene **33.621 preguntas en dos idiomas**, contadas una vez por hecho. Cubre las 77 temporadas entre 1950 y 2026.

- Las **30.234 preguntas de resultados y fichas** adaptan [F1DB v2026.23.0 de Marcel Overdijk y colaboradores](https://github.com/f1db/f1db/releases/tag/v2026.23.0), bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OverCut realizó cruces, selección, revisión, redacción y traducción. Consulta [las correcciones aplicadas](history/QUALITY.md).
- Las **3.387 fichas editoriales** se distribuyen en [curated](curated). Las preguntas y explicaciones se redactaron para el juego. Cada ficha incluye la fuente del hecho y 1.501 incluyen una segunda referencia. Se conservan las URL y los controles en [audits](audits). Los índices de enlaces del explorador no se cuentan como artículos analizados.
- Hay 2.829 documentos primarios distintos y 4.002 referencias distintas al agregar corroboraciones. Incluyen 510 de [Motorsport.com](https://www.motorsport.com/f1/news/nobodys-perfect-but-leclerc-came-close-with-final-monza-stint-/10650866/), 346 de [The Race](https://www.the-race.com/formula-1/aston-martin-2026-engineering-reshuffle-revealed/), 949 de [Motor Sport](https://www.motorsportmagazine.com/archive/article/june-1968/13/spanish-grand-prix-6/) y 125 de [El País](https://elpais.com/diario/1981/06/23/deportes/362095204_850215.html). Cada enlace ilustra el tipo de fuente. Las cifras proceden de la [auditoría del corpus](reports/review.json).
- La hemeroteca es una selección. Se conservaron los meses de las revistas que solo indican edición. Los cambios de reglamento se refieren a la temporada del hecho. Las respuestas se basan en la versión citada, que puede quedar desactualizada si aparece una corrección posterior.

## Integración y pruebas

El navegador usa `POST /overcut/api/quiz/ai/question` y `POST /overcut/api/quiz/ai/answer` con la autenticación habitual. El servidor del modelo solo acepta identificadores de fichas de su propia revisión y el idioma. No recibe el usuario, el token, mensajes libres ni las respuestas del jugador.

La práctica almacena la sesión en memoria de Spring, hasta 8.192 jugadores, con caducidad tras 30 minutos de inactividad. Recargar conserva la pregunta pendiente en esa instancia. Reiniciar Spring reinicia el marcador. Para desplegar varias instancias se necesita afinidad de sesión o un almacén compartido. El servicio de inferencia procesa una petición a la vez.

```powershell
python -m unittest discover -s tools/quiz-ai/history -p "test_*.py" -v
python -m unittest discover -s tools/quiz-ai -p "test_*.py" -v
mvn -f overcut/pom.xml "-Dtest=QuizAi*Test" test
npm --prefix overcut/frontend test -- --watchAll=false --runInBand --testPathPattern=modules/quiz/
```

Las pruebas de integración que cruzan el banco con la base original requieren haber generado `outputs/quiz-ai/f1db.db` y `outputs/quiz-ai/all.jsonl`. Las pruebas del recurso distribuido en Java se ejecutan directamente con Maven.

Para comprobar la interfaz con Chrome y Playwright, arranca la aplicación local en el puerto 3000 con su proxy a Spring. Configura `QUIZ_TEST_USER` y `QUIZ_TEST_PASSWORD` en la terminal para una cuenta local de pruebas. Ejecuta `node tools/quiz-ai/smoke.cjs` con las dependencias de `tools/assets` instaladas. Añade `--live` para exigir una selección en directo en cada turno. El recorrido utiliza los dos idiomas, comprueba los filtros y guarda capturas en `outputs/quiz-ai/screens`.
