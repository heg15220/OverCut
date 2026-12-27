# Banco del modelo de diálogo

Comprueba el modelo opcional de GESTION-VIVA §8.8 en Chrome real, con el código del juego. Todo lo pesado (pesos, perfiles, compilaciones y datos) vive en `E:/OverCut-ai`. Los datos de aquí son de evaluación: **nunca se entrena con ellos**.

## Uso

```bash
B=tools/manager-llm/bench; D=E:/OverCut-ai/data/bench; PY=E:/OverCut-ai/venv/Scripts/python.exe

node $B/build_app.mjs                          # compila el juego con CRA 5 en E:/OverCut-ai/build, no en la carpeta servida
node $B/server.mjs --port 5191                 # sirve esa compilación y /manager-llm/ (déjalo abierto)

node $B/prompts.mjs count > $D/all.jsonl       # 10 tipos x 51 años x ES/EN, con el prompt.js del juego
$PY $B/count_tokens.py $D/all.jsonl            # falla si alguna petición pasa de 1.024 tokens con su respuesta

python $B/bank.py teach                        # Gemma 4 12B redacta 300 situaciones ya etiquetadas
python $B/bank.py run && python $B/bank.py score

node $B/prompts.mjs latency < $D/bank-messages.jsonl > $D/long.jsonl
$PY $B/count_tokens.py $D/long.jsonl --pad 805 850 --write $D/prompts.jsonl
python $B/app_check.py                         # aceptación completa dentro de la aplicación
```

`python` necesita Playwright y Google Chrome. `hash_files.py` calcula los valores que van en `dialogue-model.json`.

Para probar el modelo en el servidor de desarrollo, en la consola del navegador (solo funciona en `localhost`):

```js
localStorage.setItem("overcut.llm.dev", JSON.stringify({ base: "http://127.0.0.1:5191/manager-llm/" }));
```

El adaptador de desarrollo es un marcador: demuestra que la pieza funciona, no que escriba bien.

## Decisión del modelo base: Qwen3.5-2B

27/12/2026. Tres modelos **sin entrenar**, `Q4_0`, 300 situaciones (30 por tipo, mitad en español), mismas peticiones y misma gramática. RTX 5070 Ti, Chrome. Intervalos del 95 %.

| Medida | Qwen3.5-2B | LFM3-1.7B | EuroLLM-1.7B-Instruct-2512 |
| --- | ---: | ---: | ---: |
| F1 de los actos | **0,38** (0,31–0,42) | 0,32 (0,27–0,36) | 0,09 (0,07–0,11) |
| F1 en español / inglés | 0,39 / 0,36 | 0,33 / 0,38 | 0,08 / 0,13 |
| Copia literal del mensaje | **38 %** (33–44) | 12 % (9–16) | 9 % (6–12) |
| Los mismos actos | 21 % (17–26) | 27 % (22–32) | 12 % (9–16) |
| Atribuye un compromiso que no hubo | 3 % (2–6) | 5 % (3–8) | 1 % (1–3) |
| Cifras y plazos bien extraídos | 0 % (0–3) | 0 % (0–3) | 0 % (0–3) |
| Respuesta terminada | 100 % | 100 % | 54 % |
| Marcas obligatorias puestas | 10 % (7–14) | 14 % (11–19) | 31 % (26–36) |
| Dice algo falso (patrón de texto) | 11 % (8–15) | 9 % (6–13) | 1 % (0–3) |
| Idioma correcto | 100 % | 99 % | 50 % |
| Entender, mediana / p95 | 1,04 / 1,66 s | 0,91 / 1,41 s | 1,14 / 1,57 s |
| Hablar, mediana / p95 | 1,12 / 1,68 s | 1,42 / 2,13 s | 2,20 / 2,64 s |
| Licencia | Apache 2.0 | LFM Open 1.0 | Apache 2.0 |

**Se elige Qwen3.5-2B** por tres motivos:

1. Copia del mensaje el triple que los otros, y es la única diferencia clara con LFM3. El juego descarta todo acto cuya cita no esté en el mensaje.
2. Apache 2.0. La licencia de LFM3 retira el uso comercial a entidades con 10 M USD de ingresos o más.
3. Su ruta entera está probada en este PC: adaptador, conversión, cuantización y carga en el juego.

**EuroLLM queda descartado:** deja a medias casi la mitad de las respuestas y falla el idioma en la otra mitad.

**LFM3 no pierde por calidad general.** Los intervalos del F1 se solapan y acierta algo más el conjunto exacto de actos. Es la alternativa si el entrenamiento de Qwen no converge.

### Lo que el banco no demuestra

- **Ninguno sirve sin entrenar.** Ninguno escribió ni una vez los campos de cifras (0 de 111). La gramática no lo impide: los seis ejemplos correctos que se pidió repetir a Qwen salieron idénticos.
- No mide cuánto mejora cada uno al entrenarlo. Solo se compara el punto de partida.
- Los mensajes son de un modelo maestro, no de personas, y algunos omiten un matiz de su etiqueta. El error es el mismo para los tres. No sustituye a los 300 mensajes humanos.
- «Dice algo falso» busca frases concretas, así que no caza todas las mentiras. El 1 % de EuroLLM se debe en parte a sus respuestas rotas.

### Para el entrenamiento

- El tiempo depende sobre todo de lo que se escribe, a unos 45 tokens por segundo con el adaptador. Qwen sin entrenar escribe 45 tokens de mediana al entender; una respuesta correcta ronda los 29.
- Un adaptador solo en las capas de atención escribió más rápido en una prueba corta (54 frente a 45 t/s). Conviene comparar su calidad.
- El maestro debe saber qué es cada cifra. Sin eso convirtió preavisos en fechas de firma y «sexto» en «el sexto coche».
