# Reanudar Quiz IA de OverCut · 1 de enero de 2027

## Objetivo y estado

El objetivo es una sección de Quiz con el estilo del juego clásico, preguntas rigurosas de historia de F1 y cuatro respuestas plausibles, exactamente una correcta. La [versión jugable](http://localhost:3000/#/quiz/ai) ya funciona en español e inglés. El código vive en `wp/urban-rebuild`. La [entrega privada](https://github.com/heg15220/overcut-manager-assets/releases/tag/overcut-quiz-ia-20270101) acompaña este corte.

- Se compararon cinco modelos sobre 2.104 fichas. Se eligió Qwen3.5-4B, revisión `851bf6e806efd8d0a36b00ddf55e13ccb7b8cd0a`.
- El banco directo contiene 33.621 fichas en ambos idiomas, de 1950 a 2026. Hay 30.234 de resultados y fichas históricas y 3.387 de hemeroteca. El servidor guarda la solución y solo revela el contexto y las fuentes tras responder.
- El servicio en CPU usa el modelo base para seleccionar la ficha y los distractores. Spring puede servir el banco verificado si la inferencia está desactivada. La redacción en vivo y la calibración del modelo ajustado siguen pendientes.
- El ajuste LoRA usa 26.365 hechos de entrenamiento, 226.532 ejercicios y 25.128.611 tokens. El primer punto de recuperación publicado es el paso 240 de 3.918, con 14.006 ejercicios procesados. La GPU siguió trabajando durante la entrega. Comprobar si existe un punto posterior antes de reanudar.
- Verificadas ocho rondas Playwright con selección del modelo en las ocho, español de escritorio e inglés táctil. Pasaron 17 pruebas Java, 8 React y 44 Python. Dos pruebas de Python esperan al banco calibrado.

## Retomar sin perder pasos

Comprobar primero el proceso actual y el último registro en `outputs/quiz-ai/production.log`. Si sigue progresando, dejarlo trabajar. Se escriben puntos de recuperación alternos cada 240 pasos. La referencia es la última entrada de `production/progress.json` que tenga un adaptador y un `optimizer.pt` completos. Si ya hay `production/final`, continuar directamente con la evaluación.

En la máquina de trabajo se utilizó el entorno `E:/OverCut-ai/venv` y el modelo en `E:/OverCut-ai/hf/Qwen3.5-4B`. En una instalación nueva, seguir [las dependencias](README.md) y recuperar la base con `download.py --model Qwen3.5-4B` o las seis partes de la release. Se puede abrir `Qwen3.5-4B.zip.001` con 7-Zip, con todas las partes en la misma carpeta. El ZIP contiene la carpeta `Qwen3.5-4B` con sus pesos y licencia. Para reconstruir el resto en un espacio de trabajo limpio, extraer `overcut-quiz-corpus.zip` y el ZIP del paso más reciente en `outputs/quiz-ai`. Conservar cualquier progreso local posterior.

Solo si se ha interrumpido la ejecución y se dispone de un punto completo, desde la raíz y con el entorno de aprendizaje activado, usar PowerShell.

```powershell
$dir = "outputs/quiz-ai"
$base = "E:/OverCut-ai/hf/Qwen3.5-4B"
$progress = Get-Content "$dir/production/progress.json" -Raw | ConvertFrom-Json
$step = $progress.history[-1].step
$checkpoint = "$dir/production/checkpoint-$([int]($step / 240) % 2)"
if ($step -le 0 -or $step -ge $progress.planned_steps -or $step % 240 -ne 0) { throw "Revisar el estado de entrenamiento" }
foreach ($file in "optimizer.pt","adapter_model.safetensors","adapter_config.json") {
    if (!(Test-Path "$checkpoint/$file")) { throw "Falta $file" }
}
python -u tools/quiz-ai/train.py --base $base --input "$dir/supervised.jsonl" --out "$dir/production" --batch 48 --width 2176 --save-every 240 --editorial-weight 8 --dev 96 --resume $checkpoint
```

El SHA-256 de `supervised.jsonl` es `1d1bf3f5fa53da39ea3220f58bc625858d0126934b41413398f9c98fcf5e3d70`. Conservar `train.py` y `quiz_data.py` con finales LF. La reanudación comprueba las huellas. Los datos de acceso y los registros de desarrollo se quedan fuera de la entrega.

## Usar el modelo durante el ajuste

Arrancar `python tools/quiz-ai/serve.py --cpu-base $base --port 8792` y verificar `http://127.0.0.1:8792/health`. En otra terminal, establecer `$env:OVERCUT_QUIZ_AI_PORT = "8792"` antes de arrancar Spring en el puerto 8080. React usa el puerto 3000. El banco integrado en `overcut/src/main/resources/quiz-ai/direct.jsonl.gz` tiene la revisión descomprimida `5ab6f614f6a356186e51d596f9fae30a590f9e6e4c620a32590549a9f5e37a52`. La configuración sin servicio usa el puerto 0.

## Siguiente trabajo

1. Terminar los 3.918 pasos y comparar el modelo base y el adaptador sobre las 192 reformulaciones de desarrollo. Ver [el protocolo y los comandos](EXPERIMENTO.md).
2. Con los pesos elegidos, ejecutar las evaluaciones emparejadas de las 3.400 fichas de temporadas reservadas y las 160 reformulaciones finales. Ya existen `test-base` y `recall-base` con sus trazas. Registrar también los resultados desfavorables.
3. Ejecutar `generate.py`, `bank.py` y `quality_report.py`. Comprobar el origen, el orden, la clave y la dificultad en ambos idiomas. Spring prefiere `questions.jsonl.gz` en cuanto se instala el banco calibrado.
4. Repetir las pruebas de Java, Python y React y el recorrido `node tools/quiz-ai/smoke.cjs --live`. Probar la redacción en GPU con el adaptador final. Publicar los nuevos pesos, banco e informes tras validar la calidad.
