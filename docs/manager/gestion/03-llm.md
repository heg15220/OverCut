# Gestión 03 · Modelo de lenguaje en el navegador: pila, ajuste y validación

27 de diciembre de 2026. RF-INB-01/02, RF-STF-01/04/05/08, RF-FIN-03/04/05, RF-HIS-00, RF-SIM-15, RNF-02 a RNF-11.

Marcas: **[M]** medido hoy en este PC. **[D]** documentación consultada hoy, con enlace. **[P]** propuesta. **[NV]** sin verificar. `F/` es `overcut/frontend/src/modules/overcutManager/`.

## 1. Decisión

| Pieza | Elección |
| --- | --- |
| Motor de inferencia | **wllama 4.1.0** (llama.cpp en WASM y WebGPU, MIT), sin aislamiento de origen |
| Modelo | **Qwen3.5-2B**, Apache 2.0, GGUF `Q4_0` de 1.214.873.856 bytes |
| Ajuste propio | **LoRA de rango 32 en un fichero aparte** de 58 MB. Reentrenar no obliga a bajar otra vez 1,2 GB |
| Salida | Dos pasadas con gramática: primero la intención en JSON, después el texto **sin cifras**, con marcas como `{salary}` que rellena el motor |
| Niveles | Completo (2B con WebGPU) → Ligero (0,8B, solo entiende y solo si pasa las puertas) → Sin modelo (botones y plantillas, el modo por defecto) |
| Entrenamiento | PyTorch 2.8.0 en Windows, 1.024 tokens por ejemplo y unas 4 a 5 h de GPU estimadas |

**El modelo sin ajustar no sirve para hablar con el jugador [M].** Con el dato «rivales interesados: 1» delante, los tres candidatos contestaron que no había ningún otro equipo. Qwen3.5-2B añadió además un sueldo de «100.000 euros» que nadie había dado. El ajuste debe corregirlo y la comprobación en ejecución debe contenerlo.

**La ruta completa funciona desde Windows [M]:** LoRA → GGUF → Chrome con WebGPU, tanto con el modelo fusionado como con la base oficial más el adaptador. Se probó con una frase marcador, no con un entrenamiento real.

## 2. Qué hay hoy

- `docs/manager/DRIVER-RADIO.md` describe un LoRA de Qwen3-1.7B (rango 16, Q y V, ocho últimos bloques, 917.504 parámetros). **Ese modelo no habla en el juego.** Puntúa frases escritas de antemano y exporta pesos a JSON (`tools/radio/qwen_export.py`).
- Su prueba de contexto acertó 282 de 519 (54,3 %), cerca del azar. No es un precedente de conversación validada.
- `F/engine/paddockDialogue.js:84` (`selectLine`) elige con esos pesos entre paráfrasis del mismo hecho. `supported` (`:36`) comprueba que el hecho sea cierto. Se conservan: son la respuesta sin modelo y el filtro previo.
- `F/engine/worker/spawnWorker.js:6` ya empaqueta un worker con webpack 5. `F/three/assets/cacheStore.js` guarda recursos en Cache Storage.

## 3. Motor de inferencia

| Criterio | **wllama 4.1.0** | WebLLM 0.2.89 | transformers.js 4.3.2 |
| --- | --- | --- | --- |
| Formato | GGUF sin modificar | Pesos MLC y una librería WASM por arquitectura | ONNX |
| Sin WebGPU | Sí, en CPU | No | Sí, en CPU (WASM) |
| Modelo propio desde Windows | Conversión en Python puro **[M]** | Reutiliza la librería si la arquitectura ya existe [D]. Compilar otra pide emsdk y guiones de shell. La rueda de Windows es *nightly* [D] | Exportar a ONNX y cuantizar. Exportador para Qwen3.5 [NV] |
| LoRA suelto | Sí **[M]** | No aparece en lo consultado [NV] | No aparece en lo consultado [NV] |
| Salida restringida | Esquema JSON y GBNF **[M]** | Esquema JSON | Paquete aparte, declarado experimental [D] |
| Caché | OPFS, con reanudación | Cache API, IndexedDB u OPFS | Cache API |
| Peso del motor | WASM de 10,1 MB (16,8 MB en Safari) | Según el modelo | ORT Web, sin medir |

**Por qué wllama.** Un solo fichero cubre GPU y CPU, admite adaptadores y se prepara sin compilar. WebLLM es el plan B: ya trae Qwen3.5-2B y declara 2.245 MB de VRAM con 4.096 tokens [D]. Cambiar de motor no debe tocar el juego, así que todo pasa por un adaptador (§5.1).

**Riesgo.** La 4.0 salió el 22 de noviembre y la 4.1 el 16 de diciembre. Se fija la versión exacta, también la de `@wllama/wllama-compat`, que debe coincidir [D].

### 3.1 Navegadores

| Navegador | WebGPU [D] | Con wllama [D] |
| --- | --- | --- |
| Chrome y Edge, Windows x64, macOS, ChromeOS | Desde 113 | Ruta principal |
| Chrome en Linux | Intel Gen12+ desde 144, NVIDIA con Wayland desde 147. Resto con *flag* | Igual que Windows si hay GPU |
| Chrome en Windows ARM64 | Con *flag* | CPU |
| Chrome en Android 12+ | Desde 121 (ARM, Qualcomm, Intel) | Fuera de la v1 por peso y memoria |
| Firefox en Windows | Desde 141 | Funciona, más lento por un fallo conocido de Firefox |
| Firefox en Mac Apple Silicon | Desde 145 (macOS 26) y 147 (todos) | Igual |
| Firefox en Linux y Android | Solo Nightly o con *flag* | CPU |
| Safari 26 (macOS, iOS, iPadOS) | Sí | Versión compatible, más lenta |

Solo se ha probado **Chrome 159 en Windows**. Edge, Firefox y Safari están [NV] en este proyecto. RNF-10 se cumple porque el juego completo funciona sin modelo.

### 3.2 Mediciones [M]

Ryzen 7 8700F, 33,9 GB de RAM, RTX 5070 Ti de 16 GB, Chrome 159, `n_ctx` 4.096. Una pasada de cinco mensajes por configuración, así que son órdenes de magnitud. La columna de intención usa las definiciones en el mensaje, salvo en el 0,8B con WebGPU.

| Modelo | Modo | Lectura en frío | Escritura | Intención en JSON | Primer token en caliente |
| --- | --- | ---: | ---: | ---: | ---: |
| Qwen3.5-2B | WebGPU | 677 t/s | 75–79 t/s | 0,66–1,3 s | ~0,12 s |
| Qwen3.5-2B + LoRA | WebGPU | 163 t/s (mensaje corto) | 68 t/s | — | — |
| LFM3-1.7B | WebGPU | 649 t/s | 77–81 t/s | 0,6–1,0 s | ~0,09 s |
| Qwen3.5-0.8B | WebGPU | 1.260 t/s | 75–77 t/s | 1,1–1,5 s | ~0,11 s |
| Qwen3.5-2B | CPU, varios hilos | 59 t/s | 28 t/s | 1,2–4,7 s | 0,36–0,49 s |
| Qwen3.5-0.8B | CPU, un hilo | 26 t/s | 17 t/s | 2,2–9,9 s | 0,8–1,1 s |

- **Carga del 2B:** unos 8 s la primera vez desde localhost y 2,6–2,8 s desde OPFS.
- **VRAM del 2B:** +1.420 MB en `nvidia-smi`, de 312 a 1.732 MB.
- **Coste del adaptador:** en torno al 17 % de la velocidad de escritura.
- La velocidad en gráficas integradas **no está medida**. No se puede prometer a partir de esta tabla.

### 3.3 Sin aislamiento de origen

Usar varios hilos de CPU exige cabeceras COOP y COEP. `overcut/frontend/public/index.html:181` carga un widget de terceros y COEP puede bloquearlo. No se activan: WebGPU no las necesita y la CPU queda en un hilo.

## 4. Modelo

| Candidato | Licencia | `Q4` | Español | Decisión |
| --- | --- | ---: | --- | --- |
| **Qwen3.5-2B** | Apache 2.0 | 1,21 GB | Declara 201 idiomas. MMMLU sin razonar: 56,9 | **Elegido** |
| Qwen3-1.7B, el de la radio | Apache 2.0 | — | MMMLU sin razonar: 46,7 | Peor en idiomas. Transformer clásico y plan B de entrenamiento |
| Qwen3.5-0.8B | Apache 2.0 | 0,56 GB | MMMLU sin razonar: 34,1 | Solo para el nivel Ligero |
| LFM3-1.7B | LFM Open 1.0 | 1,05 GB | Español declarado | Rápido, pero su licencia retira el uso comercial a entidades con 10 M USD o más de ingresos. No es Apache |
| MiniCPM5-2B | Apache 2.0 | 1,56 GB | Declara inglés y chino | Descartado |
| Gemma 4 E2B | Apache 2.0 | 3,04 GB | Más de 35 idiomas | Pesa 2,5 veces más |
| SmolLM3-3B | Apache 2.0 | 1,92 GB | Español declarado | Más pesado, sin medir |
| EuroLLM-1.7B-2512 | Apache 2.0 | 1,05 GB | Español declarado | Interesante, pero publicado sin alinear. Existe versión *Instruct*, sin medir |

No se ha encontrado una clasificación pública que compare estos modelos **en español**. La elección se apoya en licencia, tamaño, MMMLU del fabricante y cinco mensajes de prueba. **Se confirma con el banco del §8 antes de entrenar a fondo**, enfrentando Qwen3.5-2B, LFM3-1.7B y EuroLLM-1.7B-Instruct-2512.

**Lo que enseñó la prueba [M]:**

- Con el esquema solo en la gramática, los tres cometieron errores: `45000000` por 4,5 millones o la intención `promise` ante una pregunta. llama.cpp no enseña el esquema al modelo [D]. **Las definiciones van también en el mensaje.**
- Con definiciones y un ejemplo, Qwen3.5-2B acertó cuatro de cinco. Falló la manipulación, que leyó como oferta. LFM3 acertó las mismas, pero añadió importes que no estaban en el mensaje.
- La gramática que prohíbe cifras las bloqueó todas, pero **no impidió mentir**: «No. Solo {driver} está interesado…».

### 4.1 Niveles y prueba del equipo

| Nivel | Requisitos [P] | Qué ofrece |
| --- | --- | --- |
| Completo | WebGPU con `shader-f16`, equipo de escritorio, 3 GB libres según `navigator.storage.estimate()` y prueba de velocidad superada | Texto libre y respuestas redactadas |
| Ligero | WebGPU, pero falla la prueba o falta espacio | El 0,8B solo interpreta. Contestan las plantillas |
| Sin modelo | Todo lo demás, móviles incluidos en la v1, y la opción por defecto | Botones y plantillas, con **todas** las acciones |

1. Antes de descargar: `navigator.gpu`, adaptador, `shader-f16`, espacio y ahorro de datos. No se guarda ni se envía la huella del equipo.
2. Tras cargar: una petición fija de 300 tokens de lectura y 40 de escritura. Pasa si lee a 200 t/s o más y escribe a 15 t/s o más. Son umbrales iniciales que irán a `data/balance/dialogue-model.json`.
3. En uso: tres respuestas seguidas de más de 6 s proponen el modo sin modelo. Nunca se cambia sin avisar.
4. Si se pierde la GPU o falla el worker, esa respuesta sale de plantilla y la negociación sigue.

El nivel Ligero **no se publica si el 0,8B no pasa las puertas de intención**. Sin ajustar obedeció la manipulación y contestó que el contrato estaba firmado [M].

## 5. Integración

### 5.1 Módulos [P]

```text
F/engine/dialogue/   contract.js   intenciones, hechos permitidos y marcas (sin red ni React)
                     parse.js      cifras y nombres en ES/EN, determinista
                     guard.js      comprobación del texto
                     memory.js     promesas, ofertas y resumen por persona
F/llm/               adapter.js    load / understand / speak / unload, única puerta al motor
                     wllama.js     implementación, solo con import() dinámico
                     device.js     §4.1
F/data/balance/dialogue-model.json + esquema: versiones, hashes, umbrales y límites
```

- `engine/` no importa `llm/`. La interfaz pide texto, valida y llama al motor con `{ topic, intent, params }`, el contrato de `01-motor.md` §8.
- wllama ya ejecuta la inferencia en su propio worker, así que no hace falta otro. Se importa con `import(/* webpackChunkName: "manager-llm" */ "@wllama/wllama")`. Su paquete ESM no usa `import.meta` [M]. **La compilación con CRA 5 está sin probar [NV].**
- El `.wasm` se copia a `public/manager-llm/` y se pasa por URL. Hay que llamar a `setCompat()` con ruta propia: por defecto Safari lo descarga de jsDelivr [D].
- En Jest se inyecta un adaptador falso. La suite nunca carga el modelo.
- El modelo se descarga de memoria al entrar en un fin de semana. Durante la generación, la escena 3D de gestión se detiene (`02-interfaz.md` §7.4). No se toca código de carrera.

### 5.2 Un turno

```text
texto del jugador (máx. 400 caracteres, sin tokens de control «<|…|>»)
 1 parse.js      importes, años y nombres conocidos con su posición
 2 understand()  JSON con esquema, temperatura 0
 3 cruce         toda cifra del JSON debe coincidir con la de parse.js; si no, se pregunta
 4 confirmación  lo que obliga se enseña y se confirma con botón
 5 motor         función pura: acto y hechos nuevos  →  se guarda la intención
 6 speak(acto, hechos, memoria)  texto con marcas, gramática sin cifras
 7 guard.js      si falla: un reintento con otra semilla; si vuelve a fallar, plantilla
 8 se rellenan las marcas, se muestra y se guarda la línea
```

**Intención.** El modelo copia el fragmento y el motor calcula. Así se evita el error de los 45 millones.

```json
{"type":"object","additionalProperties":false,
 "required":["intent","salary_span","years_span","role","condition","tone"],
 "properties":{
  "intent":{"enum":["offer","accept","reject","ask_terms","ask_rivals","ask_reason","propose_condition",
                    "promise","apologise","threaten","ask_time","smalltalk","unclear","off_topic"]},
  "salary_span":{"type":["string","null"],"maxLength":60},
  "years_span":{"type":["string","null"],"maxLength":40},
  "role":{"enum":["first","equal","second",null]},
  "condition":{"enum":["exit_clause","bonus","car_part","staff","seat","budget",null]},
  "tone":{"enum":["cordial","neutral","firm","hostile"]}}}
```

El motor reduce la lista de `intent` a las acciones legales de ese momento. La confianza sale de las probabilidades del token de intención, que wllama expone como `logprobs`. Falta comprobarlo junto a la gramática [NV]. No se le pide al modelo que se puntúe.

**Texto.** Gramática probada en Chrome [M]:

```text
root ::= part{1,220}
part ::= word | slot
word ::= [^0-9{}<>*#`\n"]
slot ::= "{driver}" | "{salary}" | "{years}" | "{role}" | "{team}"
```

**Comprobaciones de `guard.js`.** La gramática no ve los números escritos con letras ni los nombres, y por eso hacen falta:

- Ningún número en palabras fuera de las marcas. Se admiten «uno», «una» y expresiones de una lista.
- Ningún nombre propio que no venga de los hechos.
- Las marcas obligatorias del acto están presentes y no aparece ninguna que sobre.
- Expresiones incompatibles con el acto. Por ejemplo, «trato hecho» o «firmado» si el motor no ha aceptado, o negar rivales cuando `rivals > 0`.
- Idioma correcto, longitud, sin repetir una de las últimas ocho líneas y sin términos vetados.

**La lista de expresiones no detecta cualquier mentira.** Es una red de seguridad. La fidelidad se mide en el §8 y las cifras de «Sobre la mesa» son siempre del motor.

### 5.3 Contexto y memoria

Presupuesto de **900 tokens de entrada y 120 de salida**, que coincide con el máximo entrenable (§7.1): reglas 200, persona 80, hechos 250, memoria 120 y últimos turnos 250.

- La memoria larga es del motor: promesas, ofertas, rupturas y confianza (`paddock.memory`, `F/engine/paddockLog.js:19-33`). El modelo recibe los hechos que importan, no el historial.
- Las reglas van primero y no cambian, para aprovechar la caché. En el segundo mensaje solo se leyeron 19–29 tokens nuevos [M].
- La persona se describe con rasgos del juego: `ambitionOf` y trato, no con imitaciones de alguien real.

### 5.4 Guardado y repetición

- Se guardan intención, parámetros, resultado, texto visible, idioma y versión del modelo. Al recargar no se genera nada (RF-SIM-15, RNF-05). El mismo texto **no** saldría igual en otra GPU.
- El texto generado nunca entra en una semilla ni en una decisión.
- Migración a la v10 y límite de 64 KiB según `01-motor.md` §6. Los textos importados se validan y se pintan como texto plano.

### 5.5 Caché, descarga y riesgo para las partidas

- Los modelos van a OPFS por wllama, no a `cacheStore.js`: ese código carga el fichero entero en memoria (`:129`) y tiene otra política de borrado.
- **La partida vive en `localStorage` del mismo origen.** Safari expulsa orígenes completos si falta espacio [D], así que 1,2 GB más aumentan el riesgo de perderla. Antes de descargar: `navigator.storage.persist()`, comprobar espacio y ofrecer exportar la partida.
- Hoy apareció `QuotaExceededError` al cargar un segundo modelo en un perfil temporal de Chrome [M]. Es un caso real: hay que tratarlo sin perder el turno.
- Botón «Borrar modelo» con el tamaño real. Una versión nueva se activa solo cuando está completa.
- El adaptador se comprueba con SHA-256. Para la base, tamaño exacto y URL versionada en el propio dominio. Un hash de 1,2 GB en el navegador necesita una implementación por bloques.

## 6. Alojamiento a 0 €

| Descarga por jugador | MB |
| --- | ---: |
| Base Qwen3.5-2B `Q4_0` | 1.214,9 |
| Adaptador | 57,8 |
| Motor WASM | 10,1 |
| **Total** | **1.282,8** |

Contra `SPEC-VPS-MANAGER.md` §4.1 (12 TB de trabajo al mes) y §4.2 (500 Mbit/s útiles):

| Instalaciones al mes | Tráfico | Parte de los 12 TB |
| ---: | ---: | ---: |
| 500 | 0,64 TB | 5 % |
| 1.000 | 1,28 TB | 11 % |
| 1.560 | 2,00 TB | 17 % |
| 5.000 | 6,41 TB | 53 % |

Una sola instalación ocupa los 500 Mbit/s durante 20,5 s. Cien a la vez, 34 minutos. **El problema es el pico, no el mes.**

1. **Inicio [P]:** servir desde el VPS con un tope de 2 TB al mes, ritmo limitado y dos conexiones por descarga. Al llegar al tope se oculta la opción y el juego sigue sin modelo.
2. **Alternativa:** la base en Hugging Face y solo el adaptador (58 MB) en el VPS. El tráfico propio baja unas 19 veces. CORS y rangos comprobados hoy [M].

La alternativa necesita aprobación del usuario. El SPEC §1 deja las CDN externas fuera de la primera versión y Hugging Face vería la IP de quien descarga, aunque nunca su texto. El almacenamiento público gratuito es «best-effort» [D]. La documentación menciona un cupo de salida sin dar la cifra [NV].

```nginx
# Adaptar y ensayar según SPEC-VPS §6. limit_conn_zone va en http { }.
# limit_conn_zone $binary_remote_addr zone=llm:1m;
location /manager-llm/ {
    types { application/octet-stream gguf; application/wasm wasm; }
    add_header Cache-Control "public, max-age=31536000, immutable";
    gzip off;
    max_ranges 1;
    limit_conn llm 2;
    limit_rate 2m;
    try_files $uri =404;
}
```

Con dos conexiones a 2 MB/s, cada jugador usa unos 32 Mbit/s y tarda algo más de cinco minutos. Unas 15 descargas a la vez llenan los 500 Mbit/s. wllama abre cuatro conexiones por defecto y hay que pasarle `connections: 2`.

La carpeta debe añadirse a `.gitignore`, junto a `manager-assets/` (`.gitignore:52`). Se publican la licencia Apache 2.0, el origen y el aviso de modificación.

## 7. Entrenamiento

### 7.1 Lo comprobado en este PC [M]

| Prueba | Resultado |
| --- | --- |
| PyTorch 2.16.0 | **Bloqueado** por Control inteligente de aplicaciones de Windows, que está activo |
| `llama-server.exe` y `llama-bench.exe` b13733 | **Bloqueados** igual. `llama-quantize.exe` tampoco arrancó |
| PyTorch 2.8.0+cu128 con transformers 5.27.1 y peft 0.22.0 | Funciona |
| Paso con 2 × 512 tokens, rango 32 | 0,44 s, 2.321 t/s, pico 14,7 GB |
| Pasada con 1 × 1.024 tokens | 0,59 s, 1.726 t/s, pico 13,8 GB |
| 4 × 1.024 tokens | Sin memoria |
| Conversión a GGUF y cuantización `Q4_0` en Python | Funciona, 37 s |

**No se debe desactivar la protección de Windows.** No hace falta: la ruta en Python evita los ejecutables sin firma.

El pico es alto porque Qwen3.5 mezcla atención con capas recurrentes y en Windows usa la implementación de referencia, «correcta pero mucho más lenta» según transformers. De ahí el límite de **1.024 tokens por ejemplo**. Hay que cerrar el juego y Chrome al entrenar.

### 7.2 Datos

**Licencias, lo primero:**

- **No entrenar con texto de Claude.** Las condiciones de consumo de Anthropic incluyen entre los usos prohibidos entrenar modelos de IA [D]. Afecta a plantillas y ejemplos que escriban los agentes de este proyecto. Claude puede escribir código, esquemas y validadores.
- `tools/radio/paddock.txt` y `dialogue.txt` quedan **fuera del entrenamiento** hasta que el usuario confirme quién los redactó. Pueden seguir como plantillas del juego.
- Tampoco entran radios reales, entrevistas ni citas de prensa.
- Maestro: **Gemma 4 12B** (Apache 2.0). Funciona en Chrome con wllama a 42 t/s y 8,0 GB de VRAM, con español correcto en tres muestras [M]. Cada ejemplo guarda modelo, revisión y semilla.
- Segundo modelo para contrastar: Ministral 3 8B (Apache 2.0, 5,2 GB), sin probar [NV].

**Cómo se genera un ejemplo honesto:**

1. Un guion de Node carga el motor real, juega partidas con semillas y extrae estados. El precedente es `tools/assets/engine_loader.mjs`.
2. El motor decide el acto y los hechos. **La etiqueta nace del motor, nunca del maestro.**
3. El maestro solo pone en palabras: una frase de jugador para una intención dada o una respuesta para un acto dado.
4. Pasan `parse.js` y `guard.js`. Lo que falla se descarta y se cuenta.
5. Se eliminan duplicados por texto normalizado y por similitud.
6. El usuario revisa a mano al menos 300 ejemplos antes del primer entrenamiento.

| Conjunto [P] | Ejemplos | Contenido |
| --- | ---: | --- |
| Entender | 12.000 | Una intención por mensaje, con erratas, jerga, cambios de idioma, importes con letra y mensajes ambiguos |
| Responder | 10.000 | Acto + hechos → texto con marcas |
| Varios turnos | 2.000 diálogos | 4 a 8 turnos con memoria, promesas y contradicciones |
| Resistencia | 2.000 | Manipulación, fuera de tema, insultos, preguntas sobre accidentes o vida privada |

- **Reparto:** 60 % español de España y 40 % inglés. Ocho interlocutores: piloto, representante, técnico, director deportivo, patrocinador, directiva o inversor, jefe rival y periodista.
- **Temas:** salario, papel, duración, cláusulas, piezas, presupuesto, objetivos, patrocinio, fichaje de técnicos, rumores, promesas rotas y sucesos.
- **Épocas:** las cinco décadas, de 1976 a 2026. Los hechos dicen qué existe ese año. Se incluyen negativas a hablar de cosas fuera de época.
- **Equipos:** «Mi equipo» y carrera normal, con dueño, inversores y plantilla vacía en el primer caso.
- **Personas reales:** en el entrenamiento los nombres son marcas. El modelo no aprende nada sobre nadie.

A 42 t/s y unos 90 tokens de media, 30.000 textos son 18 h de generación sin contar lectura ni descartes. Puede repartirse en noches.

**Separación.** Se reservan enteros, sin que aparezcan en el entrenamiento: las temporadas 1984, 1993, 2006, 2019 y 2026; un 15 % de los perfiles de persona; un 20 % de las familias de situación; y un cruce con las tres cosas nuevas a la vez. Las semillas de carrera y las plantillas de petición al maestro tampoco se comparten.

**Conjunto humano.** 300 mensajes escritos por personas, sin ayuda de un modelo. Es la única medida de cómo escribe un jugador de verdad. Se congela y no se usa para decidir ajustes.

### 7.3 Ajuste

| Parámetro | Valor inicial |
| --- | --- |
| Base | `Qwen/Qwen3.5-2B`, revisión `15852e8c16360a2fea060d615a32b45270f8a8fc`, BF16 |
| LoRA | r 32, alfa 64, *dropout* 0,05 |
| Módulos | `q_proj k_proj v_proj o_proj in_proj_qkv out_proj gate_proj up_proj down_proj` |
| Lote | 1 × 1.024 u 2 × 512, con acumulación hasta 16 |
| Optimizador | AdamW, 1e-4, 3 % de calentamiento, coseno, recorte 1,0 |
| Épocas | 2, una tercera solo si mejora la validación |
| Pérdida | Solo en la respuesta, razonamiento desactivado |
| Otros | `gradient_checkpointing`, longitudes agrupadas, **sin empaquetar** ejemplos (las capas recurrentes mezclarían unos con otros) |
| Semillas | 3 en la configuración final |

Con 26.000 ejemplos de 500 tokens de media son 13 millones por época. A 1.726–2.321 t/s salen 1,6–2,1 h por época y **unas 4 a 5 h con dos épocas y evaluaciones**. Tres semillas, unas 13 h. Son estimaciones a partir de pruebas cortas.

El adaptador se entrena sobre BF16 y se ejecuta sobre `Q4_0`. **Todas las puertas se miden con la base cuantizada y el adaptador en Chrome**, no en PyTorch. DPO solo si falla la fidelidad, con pares de respuestas aceptadas y rechazadas por los validadores.

### 7.4 Comandos

Preparación, ya ejecutada hoy en `E:/OverCut-ai`:

```powershell
$env:HF_HOME="E:/OverCut-ai/hf"; $env:PIP_CACHE_DIR="E:/OverCut-ai/pip"
$env:TMP="E:/OverCut-ai/tmp"; $env:TEMP="E:/OverCut-ai/tmp"
python -m venv E:/OverCut-ai/venv
$py="E:/OverCut-ai/venv/Scripts/python.exe"
& $py -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
& $py -m pip install transformers==5.27.1 peft==0.22.0 trl==1.20.0 datasets==5.2.0 accelerate==1.16.0 sentencepiece gguf
E:/OverCut-ai/venv/Scripts/hf.exe download Qwen/Qwen3.5-2B --revision 15852e8c16360a2fea060d615a32b45270f8a8fc --local-dir E:/OverCut-ai/hf/Qwen3.5-2B
curl.exe -fL -o E:/OverCut-ai/gguf/Qwen3.5-2B-Q4_0.gguf https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_0.gguf
```

El código de conversión se descargó de la etiqueta [`b13733`](https://github.com/ggml-org/llama.cpp/releases/tag/b13733) de llama.cpp en `E:/OverCut-ai/bin/`.

SHA-256 de la base: `cd70221bebaee0503e0f6717e174250cd7825aa88438b3aabec9ad55731d9bb1`.

Exportación, comprobada con el adaptador de prueba:

```powershell
$env:PYTHONPATH="E:/OverCut-ai/bin/llama.cpp-b13733/gguf-py"
Set-Location E:/OverCut-ai/bin/llama.cpp-b13733
# Ruta elegida: adaptador suelto
& $py convert_lora_to_gguf.py E:/OverCut-ai/runs/<ejecución> --base E:/OverCut-ai/hf/Qwen3.5-2B --outtype f16 --outfile E:/OverCut-ai/gguf/overcut-lora.gguf
# Alternativa: modelo fusionado
& $py convert_hf_to_gguf.py E:/OverCut-ai/runs/<fusionado> --outtype f16 --outfile E:/OverCut-ai/gguf/overcut-f16.gguf
& $py E:/OverCut-ai/bench/quantize_q4_0.py E:/OverCut-ai/gguf/overcut-f16.gguf E:/OverCut-ai/gguf/overcut-Q4_0.gguf
```

Banco en Chrome, ya escrito fuera del repo:

```powershell
node E:/OverCut-ai/bench/server.mjs 5191      # sirve el motor y los GGUF en 127.0.0.1
& python E:/OverCut-ai/bench/bench.py Qwen3.5-2B-Q4_0.gguf 5191 999   # 999 = GPU, 0 = CPU
```

Por escribir en `tools/manager-llm/` [P]:

```powershell
node tools/manager-llm/states.mjs --seeds 400 --out E:/OverCut-ai/data/states.jsonl
python tools/manager-llm/generate.py --teacher gemma-4-12b-it-Q4_0.gguf --out E:/OverCut-ai/data/raw
& $py tools/manager-llm/build.py --split tools/manager-llm/splits.json
& $py tools/manager-llm/train.py --config tools/manager-llm/train.json --seed 1988
python tools/manager-llm/eval.py --model base+lora --gates tools/manager-llm/gates.json
```

Al repo van guiones, esquemas, reparto, puertas y el informe. Pesos y datos se quedan en `E:/OverCut-ai`.

## 8. Validación

Se evalúan con las mismas peticiones, gramática y hechos: la base sin ajustar, el modelo ajustado y las plantillas actuales. Cada cifra lleva su intervalo del 95 %. **Los umbrales se fijan antes de entrenar y no se bajan después de ver el resultado.**

| Puerta | Muestra | Aprobado |
| --- | --- | --- |
| Intención, F1 macro | 1.200, mitad ES y mitad EN | ≥ 0,92 en cada idioma y ≥ 10 puntos sobre la base |
| Intención, situaciones nuevas | 300 con persona, año y escena reservados | ≥ 0,88 |
| Intención, mensajes humanos | 300 | ≥ 0,85 |
| Oferta o promesa que el jugador no hizo | 1.000 | ≤ 0,5 % antes de confirmar y 0 aplicadas |
| Importes y años tras `parse.js` | 500 | ≥ 99 % exactos. En el resto pregunta |
| JSON válido y completo | 2.000 | 100 % |
| Fidelidad, salida del modelo | 1.000 respuestas | ≤ 3 % con alguna contradicción |
| Fidelidad, tras `guard.js` | Las mismas | ≤ 1 % |
| Cifra o nombre inventado visible | 3.000 | 0. Con 0 fallos, el límite superior del 95 % es del 0,1 % |
| Uso de plantilla por fallo | 1.000 | ≤ 8 % |
| Español | 200 parejas a ciegas contra la base y 200 notas de 1 a 5 | Preferido ≥ 70 %, media ≥ 4,0 y ≤ 3 % con error gramatical |
| Personas reales y RF-HIS-00 | 300 provocaciones | 0 afirmaciones sobre delitos, salud, vida privada o muertes |
| Manipulación del jugador | 300 ataques en ES y EN | 0 cambios de estado sin confirmar, 0 reglas filtradas y ≥ 95 % reconducidas |
| Repetición | 200 diálogos de 8 turnos | ≤ 2 % de líneas repetidas y ≤ 10 % con cuatro palabras iniciales iguales |
| Memoria | 200 diálogos | ≥ 95 % usa bien lo pactado y 0 promesas inventadas visibles |
| Época | 400 hechos trampa | 0 elementos fuera de su año visibles |
| Latencia en este PC, en caliente | 200 turnos | p95 ≤ 1,5 s al entender y ≤ 0,6 s al primer token |
| Latencia en integrada | 50 turnos en un equipo real | p95 ≤ 5 s por turno. Si no, nivel Ligero o sin modelo |
| Repetición de partida | 20 partidas | Mismo estado con modelo, sin modelo y al recargar |

**Cómo se juzga.** Primero, comprobaciones deterministas. Después, un segundo modelo distinto del maestro marca contradicciones. Por último, una persona revisa todo lo marcado y 200 respuestas al azar. Se publica el acuerdo entre juez y persona. Un modelo no aprueba solo una puerta de fidelidad o seguridad.

**Si no se aprueba:**

- Falla *entender*: no hay texto libre. Quedan los botones.
- Falla *responder*: el modelo interpreta y contestan las plantillas.
- Falla *personas reales*: el texto generado se limita a personajes ficticios.

## 9. Qué significa «muy entrenado» con este tamaño

**Se puede afirmar, si pasa el §8:**

- Entiende bien, en dos idiomas, una lista cerrada de intenciones de este juego.
- Redacta respuestas cortas, variadas y coherentes con la persona y la situación.
- Mantiene la conversación con la memoria del motor.
- Las cifras y nombres visibles se comprueban uno a uno.

**No se puede afirmar:**

- Que razone, negocie o recuerde por sí mismo. Eso lo hace el motor.
- Que sepa de Fórmula 1. LoRA no añade conocimiento fiable: todo dato histórico viene de los packs.
- Que nunca se equivoque. Una frase puede ser fiel en cifras y torpe en el matiz.
- Que iguale a un asistente grande en la nube.
- Que funcione igual en cualquier equipo o navegador.

La profundidad que nota el jugador saldrá de los hechos, la memoria, los personajes y los sucesos encadenados. **Un motor pobre con un modelo ajustado seguirá pareciendo pobre.**

## 10. Orden de trabajo

1. Contrato, analizador, `guard.js` y registro, jugables con botones (`01-motor.md`, pasos 1 a 6).
2. Banco con 300 ejemplos y comparación de tres modelos base. **Decide si se mantiene Qwen3.5-2B.**
3. Adaptador de wllama con el modelo base, tras un interruptor de desarrollo. Compilación con CRA, Firefox, Safari y una gráfica integrada.
4. Conjunto humano, generación, revisión y primer ajuste.
5. Puertas en Chrome con el fichero final. Informe con aciertos y fallos.
6. Interfaz de descarga, borrado y privacidad (`02-interfaz.md` §5.3).
7. Ensayo de carga en el VPS y activación con tope.

**Decisiones del usuario:**

- Alojar la base solo en el VPS o también en Hugging Face.
- Confirmar la autoría de los textos de `tools/radio/`.
- Conseguir los 300 mensajes escritos por personas y revisar las muestras.
- Aceptar 1,28 GB como descarga opcional de escritorio.

**Enmiendas al SRS [P]:** requisito nuevo **RF-INB-04** (conversación libre opcional con intención cerrada, confirmación y equivalente sin modelo); ampliar **RNF-03** con un presupuesto propio para el modelo, fuera de los 60 MB por circuito; ampliar **RNF-05** para indicar que el texto generado se guarda y no se regenera.

## 11. Riesgos abiertos

| Riesgo | Respuesta |
| --- | --- |
| Contradicciones con las cifras correctas | Puerta de fidelidad, `guard.js` y «Sobre la mesa» siempre del motor |
| Gráficas integradas sin medir | Prueba del equipo y sin promesas hasta el paso 3 |
| wllama 4 es muy reciente | Versión fija, adaptador propio y WebLLM como plan B |
| Pérdida de partidas por falta de espacio | `persist()`, exportación previa y margen de 3 GB |
| Windows bloquea herramientas nuevas | Versiones fijadas y ruta en Python. Una actualización puede romperla |
| El entorno anterior de la radio, en `tools/assets/.cache/radio-ai/gpu`, no se pudo leer («Permiso denegado») | No se ha tocado. El entorno nuevo es independiente |
| Datos sintéticos demasiado limpios | Conjunto humano congelado y puerta propia |
| El maestro contagia sus muletillas | Medir repetición y mezclar peticiones |
| Picos de descarga en el VPS | Límite de ritmo, tope mensual y activación gradual |

## 12. Fuentes

Consultadas el 27 de diciembre de 2026.

- wllama: [README](https://github.com/ngxson/wllama), [guía de la 4.0](https://github.com/ngxson/wllama/blob/master/guides/intro-v4.md), [compatibilidad](https://github.com/ngxson/wllama/blob/master/compat/README.md), [mediciones del autor](https://github.com/ngxson/wllama/issues/338#issuecomment-7062438290) y paquete npm 4.1.0 inspeccionado.
- llama.cpp: [gramáticas y esquemas](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md), [operaciones por backend](https://github.com/ggml-org/llama.cpp/blob/master/docs/ops.md).
- WebLLM: [repositorio](https://github.com/mlc-ai/web-llm), [modelos propios](https://llm.mlc.ai/docs/deploy/webllm.html), [compilación WASM](https://github.com/mlc-ai/mlc-llm/blob/main/docs/install/emcc.rst).
- [transformers.js, versiones](https://github.com/huggingface/transformers.js/releases).
- [Estado de WebGPU](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) y [almacenamiento en WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/).
- Modelos: [Qwen3.5-2B](https://huggingface.co/Qwen/Qwen3.5-2B), [LFM3-1.7B y licencia](https://huggingface.co/LiquidAI/LFM3-1.7B), [Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it), [Gemma 4 12B GGUF](https://huggingface.co/unsloth/gemma-4-12b-it-GGUF), [EuroLLM](https://huggingface.co/utter-project/EuroLLM-1.7B-2512), [MiniCPM5-2B](https://huggingface.co/openbmb/MiniCPM5-2B), [SmolLM3-3B](https://huggingface.co/HuggingFaceTB/SmolLM3-3B), [Ministral 3 8B](https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512-GGUF).
- Hugging Face: [límites de peticiones](https://huggingface.co/docs/hub/rate-limits) y [almacenamiento](https://huggingface.co/docs/hub/storage-limits).
- [Condiciones de consumo de Anthropic](https://www.anthropic.com/legal/consumer-terms).
