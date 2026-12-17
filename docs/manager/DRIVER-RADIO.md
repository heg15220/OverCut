# Radio dinámica del piloto

RF-CMD-03, RF-SIM-09 a RF-SIM-13, RF-SIM-15, RNF-01/02/05/07/08/09 y SRS §7.2.

## Uso

Durante la carrera, abre **Radio** o pulsa el aviso para leer la conversación. El casco de perfil se renderiza una vez desde el GLB del piloto. Si falta el recurso o WebGL se usa el perfil ilustrado. El ingeniero tiene una silueta con auriculares. El historial distingue radio de equipo y sucesos de pista. Para oír al piloto activa el sonido, abre **Sonido** y marca **Voz del piloto**. Hace falta una voz local del navegador en el idioma de la interfaz (es o en). La casilla aparece desactivada si falta. Se utiliza síntesis de voz del dispositivo. No se descargan ni se imitan voces de pilotos.

La lectura usa los niveles general y de interfaz. Se interrumpe al silenciar, pausar, abrir una repetición o superar ×2. Los textos siguen disponibles a alta velocidad. La activación es opcional por carrera. Los sonidos de radio del mezclador siguen su recorrido habitual. Para carreras hasta 1983 se rotula la intervención como «A bordo», una licencia narrativa basada en la perspectiva del piloto. El corte es una decisión de diseño, sin asumir la misma fecha de adopción de la radio por todos los equipos.

## Datos y referencias

- [MikCil, F1 Team Radio](https://huggingface.co/datasets/MikCil/f1-team-radio), revisión `a0b99e1a325d92d63b574541a24902a660a352ea`. 14.681 transcripciones de 149 GP de 2018–2021 y 2023–2025. Incluye pilotos, ingenieros y voces sin identificar. Hay errores de transcripción.
- [rogerdemello, PIT WALL](https://huggingface.co/datasets/rogerdemello/pitwall-f1-radio-analysis), revisión `dc89d01423ba28a702a6f8840865468aa2cea587`. 2.042 anotaciones sobre 12 de esos GP. Se da prioridad a esa versión al eliminar duplicados. De los 599 mensajes atribuidos a pilotos, 447 cumplen los filtros. Los indicadores vocales son estimaciones, sin valor clínico.
- Ambos conjuntos declaran [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptaciones de OverCut para entrenamiento local mediante normalización, deduplicación, etiquetado débil, ponderación del hablante y cálculo de distribuciones agregadas. El cliente recibe pesos, vectores y frases originales. Los datos descargados y las transcripciones quedan en caché local.
- [BGE Base de BAAI](https://huggingface.co/BAAI/bge-base-en-v1.5) y [ONNX de Xenova](https://huggingface.co/Xenova/bge-base-en-v1.5), MIT. [MiniLM de Sentence Transformers](https://huggingface.co/sentence-transformers/paraphrase-MiniLM-L3-v2), Apache 2.0, utilizado para comparar. Las revisiones están fijadas en `prepare.py` y los SHA-256 en `train.py`.

### Criterios de redacción

La cobertura histórica es parcial. Las fuentes siguientes guían el tono y la separación de situaciones. El aprendizaje estadístico usa las transcripciones anteriores. Las respuestas del juego son recreaciones, sin citas atribuidas a pilotos.

| Referencia | Aplicación |
| --- | --- |
| [Autosport, diálogo entre Senna y el muro de Lotus](https://www.autosport.com/f1/news/ask-nigel-june-21-5028870/5028870/) y [F1Technical sobre el trabajo del equipo de radio](https://www.f1technical.net/features/3759) | Distinguir las sensaciones del piloto de la información del muro. Evitar referencias a dispositivos concretos en frases reutilizadas entre épocas. |
| [F1, selección histórica de mensajes](https://www.formula1.com/en/latest/article/sweary-outbursts-emotional-celebrations-and-cheeky-jokes-12-of-the-most.1dNv0yv1Dx6C1jX3gYPjCS) | Variar entre euforia, cansancio, reconocimiento al equipo, frustración y necesidad de silencio. Incluye Brasil 1991, órdenes de equipo, victoria y reacciones a errores. |
| [F1, accidente y suspensión en Baréin 2020](https://www.formula1.com/en/latest/article/what-the-teams-said-race-day-in-bahrain-2020.7f6MDP11wyFT0KMkNpDVEH) | Separar impacto, daños confirmados, abandono y neutralización. Evitar atribuir culpabilidad o afirmar el estado médico. |
| [F1, lluvia y decisiones de parada en Rusia 2021](https://www.formula1.com/en/latest/article/hamilton-vs-norris-onboard-with-team-radio-for-the-dramatic-final-laps-that.EWMIkv4GY0bHEQeJrJF99) | Diferenciar el aviso, una consulta sobre neumáticos, una orden confirmada y su cancelación. |
| [F1, radios de meta de Abu Dabi 2021](https://www.formula1.com/en/video/2021-abu-dhabi-grand-prix-every-drivers-over-the-line-team-radio.1718973501967124818) | Reservar la celebración para la clasificación final y distinguir podio y resultado inesperado. |
| [F1, resoluciones de los comisarios en Catar 2024](https://www.formula1.com/en/latest/article/fia-explain-key-decisions-during-qatar-grand-prix-including-safety-car.3yHdxqVUyINnY41tkiIt3y) | Separar amarilla, coche de seguridad, investigación y sanción efectiva. |

## Modelo de diálogo y contexto

Se ajustó [Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B) con la revisión `70d244cc86ccca08cf5af4e1e306ecf908b1ad5e` y licencia Apache 2.0. El modelo base permanece congelado en BF16. Se entrenan 917.504 parámetros LoRA de rango 16 en las proyecciones Q y V de los últimos ocho bloques. La pérdida causal solo cuenta la respuesta y el token de fin.

Se cruzaron las transcripciones por fecha de carrera, dorsal y hora UTC con vueltas, posiciones, relevos de neumáticos y mensajes recientes de dirección de carrera de [OpenF1](https://openf1.org/docs/). Hay 67 carreras comunes de 2023 a 2025. El último tiempo de vuelta es de una vuelta ya completada. Cuando se dispone de una transmisión previa del mismo coche en los 180 segundos anteriores, se añade un fragmento al contexto. Los mensajes de radio publicados son extractos y pueden faltar intervenciones intermedias.

Tras eliminar repeticiones y filtrar longitud y ruido quedan 12.477 turnos de entrenamiento y 610 reservados de 2025. De todos ellos, 4.016 tienen vuelta y posición, 3.955 tienen datos de neumático y 2.453 tienen una intervención previa. En entrenamiento hay 3.497 con cronometraje y 2.373 con un mensaje anterior. Las etiquetas de hablante solo se añaden cuando están en los metadatos. El español se ha redactado en paralelo al inglés.

| Etapa | Pérdida media por token en 2025 | Contexto correcto entre dos momentos del GP |
| --- | ---: | ---: |
| Qwen original | 6,16038 | 266 / 519 |
| Una época con las 12.477 transmisiones | 3,41960 | Sin medir |
| Segunda pasada con 3.497 transmisiones con cronometraje | 3,39096 | 276 / 519 |
| Ajuste adicional con 3.497 pares de contexto | 3,38875 | 282 / 519 |

La pérdida se mide sobre 15.959 tokens. Para la prueba de contexto se compara el mismo mensaje con su contexto y con otro del mismo GP desplazado media lista. El resultado final del 54,3 % está cerca del azar. No se puede asumir que el texto identifica una maniobra ni que se haya demostrado naturalidad. La referencia de 2025 se consultó durante el desarrollo. Conviene repetir la evaluación en carreras nuevas y con revisión humana antes de extrapolar los resultados.

## Modelo auxiliar de intención y voz

El codificador BGE de 109.482.240 parámetros de coma flotante se utiliza congelado en ONNX cuantizado de 110.083.337 bytes. Se entrenan los 149.771 parámetros de una red de dos capas (768 → 192 con tanh → 11 intenciones) con Adam durante 15 épocas. Se duplicó el peso de los ejemplos identificados como piloto. Cada mensaje recibe la primera categoría reconocida por las expresiones de `LABELS`. Se descartan los mensajes de menos de dos palabras, sin etiqueta o repetidos tras normalizar. Las categorías abarcan alarma, frustración, precaución, visibilidad, agarre, plan, lucha, alegría, gratitud, ritmo y confirmación.

Se entrenó con 9.853 mensajes de 102 GP y se reservaron 2.350 mensajes de 47 GP de 2024 y 2025 para comparar los codificadores. Resultados de la cabeza con matrices cuantizadas a 8 bits.

| Codificador | Acierto | F1 macro |
| --- | ---: | ---: |
| MiniLM L3 | 71,62 % | 0,704 |
| BGE Base | 72,43 % | 0,711 |

Estas cifras miden coincidencia con etiquetas automáticas de intención en texto en inglés. No miden naturalidad de la locución, exactitud emocional ni calidad de la traducción. La etiqueta de identidad del hablante y las cuatro categorías vocales tienen incertidumbre. No hay un archivo íntegro de todas las décadas ni datos de entrenamiento de 2022 o 2026.

## Ejecución

1. El reloj de la vista filtra el historial, los duelos y las llamadas. Los eventos de previsualización y los incidentes ajenos se descartan. Las banderas y el clima los comunica un piloto activo. La defensa se atribuye al defensor, el contacto a un piloto implicado. Solo el usuario confirma la entrada a boxes. Las sanciones se anuncian al imponerse.
2. El canal conserva memoria por piloto de contactos, sanciones, posiciones perdidas y defensas recientes. Se distinguen pista mojada, desgaste, cambios de ritmo, planes, última parte de carrera, daños y recuperación de posición. Las prioridades, caducidad y tiempos entre mensajes evitan repetir una maniobra cada fotograma. Cuando varias intervenciones coinciden se privilegia una en directo. En meta se guardan las de ambos pilotos y se muestra la del mejor clasificado.
3. Qwen calcula fuera de carrera 3.146 puntuaciones de verosimilitud para 242 intervenciones originales de 41 tipos. Para cada intervención se compara la probabilidad por token con y sin evento, y se mide el cambio al añadir cada indicio. En carrera solo entran en la selección turnos compatibles con el evento y los datos disponibles. La vista suma los pesos de los indicios activos, prioriza detalles concretos e introduce variación determinista con memoria de las últimas elecciones. Los campos se rellenan con datos del simulador. Si la intervención pide datos al muro, se vuelven a consultar la clasificación y los intervalos cuando responde el ingeniero. Un abandono o una nueva conversación pueden cancelar esa respuesta. BGE mantiene el tono de voz y el vocabulario de reserva. Las distribuciones de estado vocal por intención proceden de los 447 mensajes anotados de piloto.
4. Se espera al resultado final tras sanciones. La expectativa es la posición relativa según `car.pace.dry`, que incorpora coche y piloto. Se marca la sorpresa al mejorar al menos cuatro puestos. Para la victoria y el podio hay variantes de sorpresa propias. La presentación nunca cambia el estado ni el azar de la simulación.
5. El cliente carga `data/driver-dialogue.model.json` (57.567 bytes, incluye SHA-256 del adaptador) y `data/driver-radio.model.json` para el modelo auxiliar. No hay generación de texto libre ni llamadas a servicios de IA durante la carrera. Los umbrales se ajustan en `data/balance/driver-radio.json` y se validan con `engine/packs/schema/driver-radio.schema.json`.

## Regeneración

Desde la raíz, con Python 3.13, curl y un entorno virtual. Solo el primer paso de datos necesita acceso a Hugging Face. Se descargan rangos de las columnas de texto y metadatos de Parquet. El entrenamiento comprueba las huellas SHA-256 de las entradas.

```powershell
python -m pip install -r tools/radio/requirements.txt
python tools/radio/prepare.py
python tools/radio/train.py
python tools/radio/export.py
```

Para el modelo de diálogo, ejecutar primero `prepare.py` para crear `sequence.jsonl`. Descargar los datos de OpenF1 y los pesos de Hugging Face. Usar otro entorno virtual para PyTorch con GPU CUDA compatible con BF16. Entrenamiento local comprobado en una RTX 5070 Ti.

```powershell
python tools/radio/timing.py
python tools/radio/qwen_fetch.py
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
python -m pip install -r tools/radio/requirements-qwen.txt
python tools/radio/qwen_train.py
python tools/radio/qwen_train.py --context
python tools/radio/qwen_rank.py
python tools/radio/qwen_eval.py --ranked
python tools/radio/qwen_export.py
```

Los pesos, datos y matrices temporales quedan en `tools/assets/.cache/radio-ai`. Para editar el diálogo se modifica `tools/radio/dialogue.txt` y se repite `qwen_export.py` con `radio-ranked.safetensors`. Las pruebas del canal se ejecutan desde `overcut/frontend` con `node node_modules/react-scripts/scripts/test.js --watchAll=false --runInBand --testPathPattern="overcutManager/components/(driverRadio|radioChat|radioContext).test.js"`.
