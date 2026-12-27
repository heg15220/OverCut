# OverCut Manager · Especificación de despliegue y capacidad del VPS

**Decisión propuesta para la integración en `BackUp-OverCutServer` · 13 de diciembre de 2026**

| Control | Valor |
| --- | --- |
| Estado | Pendiente de integración, medición y aprobación del lanzamiento. Sin cambios en el VPS ni en el backup. |
| Condición económica | **0 € adicionales** sobre el VPS ya contratado. Sin altas de pago, pruebas temporales, ampliaciones automáticas ni excesos facturables. |
| Referencia de código | [OverCut · `be110e18f`](https://github.com/heg15220/OverCut/tree/be110e18faa74f0a7e972202d6e487ea5164d834) · rama `wp/overtake-ai` |
| Versión de modelos | [`atlas-20261213-grand-prix`](https://github.com/heg15220/overcut-manager-assets/releases/tag/atlas-20261213-grand-prix) · preliminar privada |
| Destino futuro | Una copia de trabajo aislada de `BackUp-OverCutServer`, contrastada con la configuración en producción. Conservar íntegro el respaldo de origen. |
| Pregunta que debe resolver la prueba | ¿Cuántas primeras cargas por minuto y cuántos jugadores activos puede atender el VPS junto al resto de OverCut, con qué tiempos y cuánto tráfico mensual? |

## 1. Decisión y orden de trabajo

**Comenzar con el VPS actual, Nginx y almacenamiento en el navegador.** Ejecutar la simulación en el equipo del jugador, servir recursos estáticos por HTTPS y reservar Spring Boot y MySQL para datos y guardados. Medir antes de aumentar la concurrencia. Una CDN externa queda fuera de esta primera versión.

Miles de jugadores **al mes** son compatibles con varios escenarios de transferencia del plan. Miles de jugadores **dentro de carreras ya cargadas** consumen principalmente recursos de sus equipos. Miles de **primeras descargas a la vez** pueden saturar la salida del VPS. No se asignará una cifra de aforo hasta medir las tres situaciones por separado. El alcance es el Manager individual actual. Una competición multijugador sincronizada necesitaría otra evaluación.

### Lectura rápida al retomar

1. Confirmar la [condición de coste](#2-condición-de-coste) con el contrato vigente. Si una opción puede facturar, dejarla desactivada.
2. Actualizar [inventario y presupuesto](#3-inventario-de-partida) con el backup, el panel y la compilación autorizada para publicación.
3. Aplicar en una copia de pruebas el [contrato de entrega](#6-contrato-de-entrega-http) y las [salvaguardas de las partidas](#7-datos-y-partidas).
4. Medir con el [plan de pruebas](#9-plan-de-pruebas) y rellenar el [acta de decisión](#12-acta-de-decisión). Si no hay margen, reducir la precarga o escalonar el lanzamiento.
5. Conservar versión y evidencias para poder [volver atrás](#10-integración-y-vuelta-atrás).

El documento desarrolla el [SRS](SRS.md) §§3.3, 4.3, 7.1–7.3 y la [ADR-001](ADR-001-pila-3d.md). Afecta a RF-CAR-02/03, RF-SIM-01/15, RF-3D-01 a 06 y RNF-01 a 11. Las cifras de operación propuestas aquí son hipótesis para validar. Se conservan los criterios de aceptación y los valores de balance del juego.

## 2. Condición de coste

«Gratuito» significa **sin gasto incremental**. El contrato de alojamiento y su renovación actual siguen teniendo coste. La solución debe funcionar sin incorporar una nueva cuenta de facturación. Revisar cualquier servicio que ya se use, incluidos copias, certificados, DNS, almacenamiento y monitorización. Registrar quién asume la cuota, cómo se controla y qué ocurre al agotarla.

| Alternativa | Decisión para esta integración | Motivo y condición |
| --- | --- | --- |
| Nginx, disco del VPS y caché del navegador | Elegida para ensayar | Usar la capacidad incluida y respetar los límites del alojamiento. Verificar tráfico compartido y política de excesos. |
| Compresión gzip y archivos precomprimidos | Usar si están disponibles | Generar fuera del VPS cuando ahorre CPU. Brotli es opcional, solo si el entorno ya lo soporta sin pagos. |
| Métricas locales y pruebas desde un equipo propio | Elegida | Registros agregados y rotados, herramientas del sistema y [k6 local](https://grafana.com/docs/k6/latest/get-started/running-k6/). Evitar servicios de pruebas alojados. |
| GitHub Releases privado | Origen de la preparación | Conservar el circuito de publicación existente. Descargar en preparación y comprobar sumas. Los clientes no reciben credenciales ni enlaces privados. |
| Cloudflare CDN gratuita para GLB | Descartada como base | Las [condiciones de la CDN](https://www.cloudflare.com/service-specific-terms-application-services/) limitan la distribución de grandes archivos y el uso desproporcionado para ciertos contenidos. No asumir que cachear GLB masivamente está incluido. |
| Cloudflare R2 Standard | Desactivado | Requiere [suscripción](https://developers.cloudflare.com/r2/get-started/) y tiene [cuota gratuita y cobro por uso adicional](https://developers.cloudflare.com/r2/pricing/). La salida a Internet gratuita por sí sola no garantiza coste cero. |
| VPS mayor, almacenamiento de pago, balanceador o CDN de pago | Fuera de alcance | Si faltan recursos, mantener acceso limitado o modo ligero hasta disponer de una alternativa sin coste. |

En la consulta de referencia, R2 Standard incluye al mes 10 GB-mes, un millón de operaciones de clase A y diez millones de clase B. Una copia de 6,60 GB cabría por volumen. Dos versiones completas mantenidas todo el mes sumarían unos 13,21 GB-mes, incluso antes de otras aplicaciones. También cuentan las operaciones. **Una alerta de facturación no impide un cargo.**

Solo reconsiderar un proveedor externo si sus condiciones admiten el tipo de archivo y el volumen, no hay coste fijo ni cobro por exceso, y existe un corte efectivo sin cargo antes de salir del nivel gratuito. Comprobar qué sucede al agotarlo, probar el retorno al origen dentro de su capacidad y fechar la evidencia. Si no puede demostrarse, mantenerlo apagado. Si el dominio ya usa un proxy externo, comprobar también si las rutas de modelos lo atraviesan y si las condiciones lo permiten. Desactivar su caché no equivale por sí solo a excluir el tráfico del proxy.

## 3. Inventario de partida

### 3.1 Datos comunicados por el propietario

| Recurso | Referencia | Qué falta comprobar |
| --- | --- | --- |
| Plan KVM 4 | 4 vCPU, 16 GB de RAM | Procesos concurrentes, límites del proveedor, CPU disponible sostenida, tiempo de espera del hipervisor y picos |
| CPU | 3 % en las últimas 24 h | Percentiles a hora punta y tiempo de CPU de Java, MySQL y Nginx |
| Memoria | 37 % en las últimas 24 h | El 63 % restante equivale aritméticamente a 10,08 GB. Consultar memoria disponible real, caché del sistema, límites de contenedores, intercambio y pausas de Java. |
| Disco | 13 de 200 GB ocupados | Unos 187 GB aritméticos libres. Medir el volumen de destino, inodos, base de datos, registros, copias, versiones y espacio temporal. |
| Transferencia | 1,6 GB de 16 TB en el ciclo comunicado | Qué direcciones de tráfico computan, cuándo reinicia y cuánto consume el resto de la web |
| Últimas 24 h | 0,7 MB entrantes y 0,3 MB salientes mostrados | Confirmar en el panel el intervalo y si son totales o muestras. No extrapolar a demanda futura. |
| Vencimiento comunicado | 12 de enero de 2027, renovación automática activa | Reconfirmar plan y vigencia antes de integrar. Esta especificación no modifica la contratación. |

No se ha accedido por SSH ni se ha probado la capacidad real. Si el proveedor es Hostinger, la [tabla de planes](https://www.hostinger.com/es/support/6976044-parametros-y-limites-de-los-planes-de-hosting-en-hostinger/) coincide con estas cifras y la [oferta VPS](https://www.hostinger.com/es/servidor-vps) anuncia 1 Gbit/s de red. Es una referencia comercial. Debe medirse la salida útil disponible para el Manager. La [política de agotamiento de transferencia](https://www.hostinger.com/support/8789965-what-happens-if-your-vps-bandwidth-resource-limits-are-exceeded/) indica una reducción a 10 Mbit/s durante el resto del mes. Confirmar las condiciones aplicables a esta cuenta antes de depender de ellas.

### 3.2 Archivos locales medidos

Unidades decimales en todo el cálculo de tráfico. 1 MB son 1.000.000 bytes, 1 GB son 1.000 MB y 1 TB son 1.000 GB. Las cuotas en KiB de la API se mantienen en unidades binarias.

| Carpeta de `overcut/frontend/public/manager-assets/` | MB en disco |
| --- | ---: |
| `circuits/`, incluido el Atlas | 4.916,87 |
| `cars/`, todos los niveles de detalle | 1.324,07 |
| `helmets/` | 286,85 |
| `thumbs/` | 38,80 |
| `sounds/` | 21,58 |
| `driver/` | 8,17 |
| `safety-car/` | 3,50 |
| `splines/` | 2,54 |
| `basis/` | 0,58 |
| `crew/` | 0,17 |
| **Total exacto de la carpeta** | **6.603.131.846 bytes** |

- Una copia adicional de la carpeta completa llevaría el disco de 13 a unos **19,60 GB ocupados**. Dos copias adicionales para despliegue y reversión lo llevarían a 26,21 GB. Evitar duplicar la misma carpeta entre la compilación y una ruta externa. Faltan en este cálculo la aplicación, la base de datos, los temporales y otros servicios.
- El Atlas ya está incluido en la tabla. Sus 155 GLB web suman 4.211.158.680 bytes. La media es 27,17 MB, la mediana 23,56 MB y el intervalo 14,18–55,84 MB. Hay 154 circuitos cerrados y una subida disponible en el visor.
- **Pianos por época (`atlas-20261226-kerbs`).** Cambian 95 modelos y la carpeta pasa a 9.898.993.356 bytes.
- **Actualización del 26/12/2026 (`atlas-20261226-history`).** El Atlas pasa a 278 GLB web y 9.878.799.176 bytes, entre 14,68 y 59,94 MB, con mediana de 34,36 MB. Hay 277 circuitos cerrados. La carpeta completa crece unos 5,7 GB sobre la tabla. Una sola versión ya no cabe en los 10 GB-mes gratuitos de R2, así que hay que servirla desde el disco del VPS o publicar un subconjunto para mantener el coste en 0 €.
- Los 35 adjuntos de la release privada suman **19.635.259.276 bytes**. Para el Atlas jugable seleccionar los siete ZIP Web y sus atribuciones. Quedan fuera del servidor público Blender, GLB-PNG, Geo, la galería de revisión y las herramientas. Los coches, cascos y circuitos históricos tienen inventarios independientes.
- Ejemplo de laboratorio con recursos locales de 2014 en Baréin. La pista histórica ocupa 17,83 MB. Los once modelos ligeros de constructor suman 3,92 MB. Los tres niveles juntos suman 29,90 MB. Pista y coches representan entre 21,75 y 47,73 MB en esos dos supuestos, antes de JavaScript, cascos, sonido, texturas auxiliares y datos. La selección pública y la cámara cambian las descargas reales.
- Los 6,60 GB describen el inventario de desarrollo. Recalcular el tamaño del conjunto autorizado, de una primera visita y de una carrera ya almacenada por separado. Nunca presupuestar una descarga del catálogo completo por sesión.

### 3.3 Qué se ejecuta en cada lugar

| Componente | Dónde y cuándo trabaja | Consecuencia |
| --- | --- | --- |
| React, gestión, IA, clima, física, clasificación, repeticiones | Navegador. La carrera en vivo usa el [Worker de carrera](../../overcut/frontend/src/modules/overcutManager/engine/worker/spawnWorker.js). | Se consume CPU del jugador. Verificar que la vista en vivo no introduce peticiones al servidor en cada paso. |
| three.js, WebGL, cámaras y sonido | Navegador y GPU del jugador | Un arranque lento puede venir de red, decodificación, compilación de sombreadores o GPU. Medirlos por separado. |
| Autoguardado | Almacenamiento local del navegador en [OvercutManager.js](../../overcut/frontend/src/modules/overcutManager/components/OvercutManager.js) y [save.js](../../overcut/frontend/src/modules/overcutManager/engine/save.js) | Verificar que un fallo de espacio se indica al usuario. Evitar convertir cada cambio en un guardado remoto. |
| Inicio de carrera profesional | [OvercutTrayectoriaController](../../overcut/src/main/java/overcut/rest/controllers/OvercutTrayectoriaController.java) prepara los datos históricos y conserva el objeto en memoria por proceso. | La primera solicitud tras reiniciar puede costar más. Cada respuesta sigue consumiendo serialización y red. |
| Códigos cortos de guardado y recuperación | [CareerModeSaveService](../../overcut/src/main/java/overcut/model/services/CareerModeSaveService.java), Spring Boot y MySQL | Medir lecturas, escrituras, compresión y conexiones. Son operaciones distintas del autoguardado local. |
| Aplicación y binarios | Nginx sirve los archivos seleccionados según la pantalla y el GP. | Los picos coinciden con primeras visitas, cambios de circuito e invalidaciones de caché. |
| Generación de modelos y verificación | Equipo de desarrollo o entorno de preparación existente | Blender y la conversión de texturas quedan fuera del VPS de producción. |

El resto de OverCut comparte máquina y transferencia. Incluir en las pruebas sus rutas de mayor uso, sesiones, anuncios servidos localmente, tareas programadas y copias. Las peticiones que el navegador envía directamente a terceros se miden aparte.

## 4. Presupuesto mensual y picos de descarga

### 4.1 Cuánto margen hay al mes

Definir un usuario activo mensual como una persona que abre el Manager al menos una vez en el ciclo. Para presupuestar, sumar todos los dispositivos, circuitos distintos, repeticiones sin caché, reintentos, precargas descartadas, actualizaciones y respuestas de API de esa persona. Si no existen métricas de personas, trabajar con sesiones y bytes totales, sin crear identificadores de seguimiento.

| Usuarios activos al mes | 250 MB por usuario | 500 MB por usuario | 1 GB por usuario |
| ---: | ---: | ---: | ---: |
| 1.000 | 0,25 TB | 0,50 TB | 1 TB |
| 5.000 | 1,25 TB | 2,50 TB | 5 TB |
| 10.000 | 2,50 TB | 5,00 TB | 10 TB |
| 20.000 | 5,00 TB | 10,00 TB | 20 TB |
| 25.000 | 6,25 TB | 12,50 TB | 25 TB |
| 30.000 | 7,50 TB | 15,00 TB | 30 TB |
| 50.000 | 12,50 TB | 25,00 TB | 50 TB |
| 100.000 | 25,00 TB | 50,00 TB | 100 TB |

Cada celda es un escenario del Manager aislado. Por ejemplo, si 10.000 jugadores cargan 20 circuitos distintos de tamaño medio del Atlas una vez por ciclo, **solo las pistas** consumen unos 5,43 TB. Por tanto, 500 MB por jugador pueden quedarse cortos. La retención de caché, los cambios de dispositivo y la temporada elegida importan más que el número de cuentas registradas.

Para planificar, reservar inicialmente un 25 % de la cuota total frente a picos e incertidumbre. No confundir la reserva con un límite del proveedor. Sustituirla por un margen justificado cuando existan datos.

~~~text
presupuesto total de trabajo = 16 TB × 0,75 = 12 TB
presupuesto Manager = máximo(0, 12 TB − resto de OverCut − pruebas − otras transferencias computables)
tráfico Manager en TB = usuarios activos × MB medios por usuario y ciclo / 1.000.000
techo por transferencia = parte entera(presupuesto Manager en TB × 1.000.000 / MB medios)
~~~

Si la web y los demás usos consumen 2 TB, quedarían 10 TB de trabajo para el Manager. A 500 MB por persona serían 20.000 usuarios mensuales por transferencia. A 1 GB serían 10.000. Ninguna de esas cifras certifica la simultaneidad. Para un mes empezado, descontar también lo ya gastado y estimar únicamente lo que queda del ciclo, sin restar una partida dos veces.

### 4.2 Cuánto tarda una oleada de jugadores

Se usa como ejemplo una descarga fría de **50 MB por jugador**. La tasa efectiva es la capacidad de salida realmente libre tras descontar tráfico ajeno al Manager, límites y sobrecarga. 1 Gbit/s equivale a 125 MB/s teóricos. El segundo escenario reserva solo 500 Mbit/s de capacidad útil para el juego.

~~~text
mínimo de segundos para completar la oleada = jugadores × MB por jugador × 8 / Mbit/s útiles
cargas frías sostenibles por minuto por red = 60 × Mbit/s útiles / (8 × MB por carga)
~~~

| Descargas frías simultáneas | Volumen | A 1.000 Mbit/s | A 500 Mbit/s |
| ---: | ---: | ---: | ---: |
| 10 | 0,5 GB | 4 s | 8 s |
| 50 | 2,5 GB | 20 s | 40 s |
| 100 | 5 GB | 40 s | 1 min 20 s |
| 500 | 25 GB | 3 min 20 s | 6 min 40 s |
| 1.000 | 50 GB | 6 min 40 s | 13 min 20 s |
| 5.000 | 250 GB | 33 min 20 s | 1 h 6 min 40 s |

La tabla calcula el tiempo de vaciar la cola completa con ancho de banda constante. Un cliente puede terminar antes o después del promedio. Sumar latencia, pérdidas, primera respuesta, procesamiento del navegador y velocidad de cada conexión. Una descarga de 50 MB en una línea individual de 10 Mbit/s ya necesita 40 s en condiciones ideales.

Con 500 Mbit/s caben teóricamente 75 cargas frías de 50 MB por minuto. Si se desea entregar esos bytes en 15 s, caben como máximo 18 cargas que empiecen a la vez. A 1 Gbit/s son 37. Una promoción con 1.000 entradas frías en un minuto exigiría unos 6,67 Gbit/s sostenidos. Anunciar ese pico sin verificarlo supondría un riesgo para toda la web.

### 4.3 Cómo convertir el cálculo en un aforo útil

- Registrar por separado usuarios en carrera, entradas por minuto, proporción sin caché, tamaño medio y percentil 95 de bytes, peticiones de API por segundo y guardados por minuto. El percentil 95 es el valor que no supera el 95 % de las observaciones.
- Ejemplo de mezcla con 100 entradas por minuto. Con 20 cargas de 50 MB y 80 de 2 MB se necesitan 154,7 Mbit/s para este tráfico. Si una actualización deja las 100 sin caché, sube a 666,7 Mbit/s. Son supuestos, no mediciones del juego.
- Empezar por medir 1.000, 5.000 y 10.000 usuarios mensuales proyectados. Para 25.000, 50.000 y 100.000 rehacer la tabla con uso observado. Si excede el presupuesto, no abrir esa escala hasta reducir los bytes o la tasa de acceso.
- Para afirmar que caben 1.000 jugadores simultáneos, reproducir durante el ensayo su patrón observado de navegación, entradas frías, cambios de GP y guardados, junto con el tráfico existente. Mil conexiones inactivas o mil peticiones idénticas a una sola URL no representan esa carga.

## 5. Arquitectura de coste adicional cero

~~~text
Equipo de preparación
  ├─ Código, paquetes y manifiestos de una misma revisión
  ├─ Descarga privada, verificación SHA-256 y selección publicable
  └─ Compilación de producción y directorio de distribución revisado
                              ↓ transferencia controlada
VPS contratado
  ├─ Nginx y HTTPS
  │    ├─ HTML, JS, CSS, Worker, WASM y recursos 3D permitidos
  │    └─ Rutas API → Spring Boot → MySQL para guardados
  └─ Métricas locales agregadas y registros con rotación
                              ↕ red
Navegador
  ├─ Caché HTTP y Cache Storage
  ├─ Juego, simulación en Worker y visualización 3D o mapa 2D
  └─ Autoguardado local y guardado remoto solicitado por el jugador
~~~

### 5.1 Preparación de una versión

1. Anotar los identificadores de las revisiones en el backup y en OverCut. Comparar rutas, directorio público, autenticación, proxy, contexto Java, base de datos, migraciones y tareas existentes. Revisar las diferencias antes de incorporar cambios. Evitar sustituir en bloque el backup o sus secretos.
2. Seguir la [guía del Atlas](../../tools/assets/atlas/INSTALL.md) y el [registro de publicación](ATLAS-REANUDAR.md). Recuperar en un directorio de preparación los Web ZIP que correspondan y sus licencias. Para la etiqueta de referencia, el SHA-256 de `SHA256SUMS.txt` es `8422d2c4d517f22e1b8a020b516b6ebb8d9b2d77dfbf58c2506784bcd23bf018`. Obtener una referencia nueva si cambia la versión.
3. Verificar los ZIP contra esa lista y los binarios contra los manifiestos. Registrar ruta, bytes, suma, procedencia, licencia, posibilidad de modificación y decisión de inclusión. No publicar ficheros adicionales encontrados en cachés o carpetas de desarrollo.
4. Generar en un espacio de trabajo limpio una compilación React de producción con `REACT_APP_PUBLIC_BUILD=true`. Usar una selección explícita de archivos autorizados. Auditar el contenido final que realmente podrá servir Nginx. Excluir secretos, credenciales de GitHub, volcados, archivos fuente privados, modelos sin autorización y productos de autoría.
5. Conservar licencias y créditos por sede, comprobar recoloreado permitido y cobertura en el showroom. Si un modelo no se puede distribuir, utilizar el sustituto procedural de su era o el mapa 2D y validar visualmente el resultado. No alterar resultados deportivos por disponibilidad gráfica.
6. Preparar directorios independientes para versión candidata y anterior, con recursos inmutables compartidos solo cuando sean idénticos. Comprobar espacio también durante extracción, prueba y reversión. No instalar Blender ni compilar modelos en el VPS.

**Punto crítico para una versión pública.** En esta revisión, [manifest.js](../../overcut/frontend/src/modules/overcutManager/three/assets/manifest.js) acepta en modo público solo las entradas históricas con `riskRipped === false`. De 157 entradas de coches, 3 tienen ese valor, 127 están marcadas y 27 no están verificadas. De 35 entradas de circuitos históricos, 2 tienen valor falso y 33 están marcadas. Son entradas de manifiesto, no un dictamen de derechos ni un recuento de los 155 modelos del Atlas. Comprobar el inventario de nuevo al integrar.

El [cargador del Atlas](../../overcut/frontend/src/modules/overcutManager/three/atlas/models.js) utiliza otro manifiesto. Revisar aparte Atlas, sonidos, cascos, personal y coche de seguridad. En la instalación examinada, `react-scripts build` copia los archivos de `public/` mediante `copyPublicFolder`. Que el cargador oculte un modelo no evita que el servidor entregue su URL. **Una prueba de publicación debe exigir 404 o 403 al solicitar directamente un recurso excluido**, incluso con parámetros de versión.

### 5.2 Orden y persistencia de las descargas

El código de referencia ya tiene [cola de descargas](../../overcut/frontend/src/modules/overcutManager/three/assets/cacheStore.js), [precarga](../../overcut/frontend/src/modules/overcutManager/three/assets/prefetch.js) y [selección de modelos del Atlas](../../overcut/frontend/src/modules/overcutManager/three/atlas/models.js). Conservarlas al integrar.

- La cola admite cuatro trabajos activos por instancia del cargador y comparte descargas concurrentes de una URL. No es un límite global del VPS. Diez pestañas independientes pueden multiplicar el tráfico.
- Mostrar primero el contenido útil y el coche ligero por constructor. Solicitar el detalle superior al necesitarlo. Dar prioridad al GP activo frente a la anticipación del próximo. Con ahorro de datos, red lenta, modo 2D o presión del servidor, prescindir de la precarga opcional.
- Las URL de manifiesto usan `?v=<hash>` y existen familias distintas de caché. Un cambio del hash de familia puede provocar descargas de archivos que siguen siendo idénticos. Medir una actualización real, además de recargas de la misma versión. Evaluar rutas por huella de archivo si el coste de invalidación resulta alto.
- Verificar tamaño e integridad antes de reutilizar contenido. La ruta que recibe `expectedBytes` comprueba la longitud y tiene un temporizador de **25 s de inactividad**. Esto no es un plazo de carga total ni una comprobación criptográfica. Evitar guardar HTML de error o transferencias incompletas como GLB. Probar también el cargador genérico.
- En almacenamiento bloqueado, lleno o expulsado, conservar el juego utilizable, ofrecer modo 2D y explicar cómo exportar el guardado. No borrar partidas para liberar espacio de modelos. La [API Cache del navegador](https://developer.mozilla.org/en-US/docs/Web/API/Cache) requiere contexto seguro y su mantenimiento depende del código y del navegador.
- Medir por separado la caché HTTP y Cache Storage. Una respuesta 304 evita reenviar el cuerpo, pero sigue llegando al servidor. Un acierto íntegro en el navegador puede evitar la petición.

## 6. Contrato de entrega HTTP

Partir de [nginx-manager-assets.conf](nginx-manager-assets.conf) y compararlo con la configuración efectiva del backup. Es una referencia parcial. Antes de usarla revisar la herencia de tipos MIME y cabeceras, el orden de rutas, el prefijo público y las reglas de la aplicación existente. No reemplazar el servidor virtual completo.

| Ruta o clase | Tratamiento a verificar | Resultado esperado |
| --- | --- | --- |
| HTML principal y rutas del Manager | Revalidación, por ejemplo `Cache-Control: no-cache` | Un navegador antiguo obtiene el índice vigente. El acceso directo a `/careerMode/manager` funciona. |
| JS, CSS y Worker con nombre inmutable bajo `/static/` | `public, max-age=31536000, immutable` solo si cambia la URL al cambiar los bytes | Transferencia larga una vez por versión, incluidos fragmentos cargados de forma diferida |
| GLB, KTX2 y texturas con versión verificable | Misma caché larga si se garantiza la correspondencia exacta URL–contenido. Admitir rangos válidos y 404 para archivos ausentes. | Un archivo ausente jamás recibe `index.html`. Una petición de rango válida responde 206 y anuncia el intervalo. |
| `/manager-assets/basis/` | Comprobar si el nombre lleva huella. Para archivos estables sin huella, revalidación o caché acotada con despliegue coordinado. | El cargador y su decodificador son compatibles. WASM se sirve como `application/wasm`. |
| Otros archivos sin versión | Revalidar o dar caducidad corta según su actualización | No congelar créditos, configuración o catálogos no versionados durante un año. |
| Datos iniciales comunes | Comprimir JSON una sola vez. Valorar ETag o versión estática solo si se verifica que la respuesta es pública e idéntica para todos. | Cambio de datos invalida la copia. Una petición fallida se distingue de una inicialización normal. |
| Guardados y API privada | Excluir de caché compartida y de cualquier caché de aplicación. Usar `Cache-Control: no-store` en respuestas de guardado y recuperación, incluidos errores. | Nunca se entrega una partida a otra solicitud desde caché. Los errores siguen siendo de API. |

**Detalles que pueden invalidar la integración**

- Mantener `mime.types` completo. Un bloque local de `types` con solo tres extensiones puede perder otros tipos heredados. Comprobar JS, CSS, JSON, `model/gltf-binary`, `image/ktx2` y WASM. Revisar la herencia de `add_header` para conservar las cabeceras existentes.
- Usar gzip para texto, JS y JSON, con `Vary: Accept-Encoding`. Medir la ganancia en WASM. Evitar recomprimir GLB, KTX2 y multimedia ya comprimidos. Spring tiene compresión configurada en [application.yml](../../overcut/src/main/resources/application.yml). Verificar qué capa responde en producción.
- Preferir mismo origen HTTPS. Comprobar `PUBLIC_URL`, `baseUrl` y el prefijo real del proxy. Si hay dominios separados, limitar el acceso cruzado a los recursos previstos. No aplicar CORS abierto a las rutas de partida.
- Una clave de caché que contiene `?v=` no basta si el origen sustituye los archivos del mismo nombre. Una pestaña antigua podría pedir bytes nuevos para una URL antigua. Resolver por directorio versionado o por una correspondencia cerrada entre versión y archivos. Probar dos versiones abiertas a la vez. Ante versión desconocida, pedir actualización y mantener el respaldo 2D.
- Reservar la redirección de la aplicación de página única a rutas de navegación. Para estáticos y API conservar sus códigos reales. Probar un 404 seguido de una publicación correcta para detectar caché negativa persistente.
- El ejemplo de Nginx deshabilita el registro de accesos estáticos. Durante el ensayo obtener contadores de bytes y estados por clase de recurso, con agregación y rotación. Si se conserva `access_log off`, documentar cómo se obtienen esos datos por otra vía.

Referencias técnicas para adaptar la versión instalada de Nginx. Consultar [rutas, tipos y rangos](https://nginx.org/en/docs/http/ngx_http_core_module.html), [cabeceras](https://nginx.org/en/docs/http/ngx_http_headers_module.html), [gzip](https://nginx.org/en/docs/http/ngx_http_gzip_module.html) y [política de caché HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control).

## 7. Datos y partidas

En el código actual, [BASE_PATH](../../overcut/frontend/src/config/constants.js) es `/overcut/api`. Los controladores Java declaran `/api/...` y el contexto se configura aparte. Verificar el recorrido completo en el proxy del backup antes de añadir o retirar prefijos.

| Operación | Ruta que espera el navegador en esta revisión | Ensayo mínimo |
| --- | --- | --- |
| Preparar datos históricos | `GET /overcut/api/overcutTrayectoria/bootstrap` | Primera petición tras reinicio, solicitudes concurrentes, respuesta caliente y caída controlada. Detectar si la interfaz entra en su modo de datos reducidos. |
| Crear o actualizar partida | `POST /overcut/api/careerMode/saves` | Crear con datos sintéticos, recuperar, actualizar usando el código asignado y volver a recuperar. |
| Cargar por código | `GET /overcut/api/careerMode/saves/{code}` | Comprobar integridad y persistencia tras reinicio, códigos inexistentes y ausencia de caché compartida. |

### 7.1 Capacidad y protección

- Verificar la [migración de CareerModeSave](../../overcut/src/main/resources/db/migration/V20260615__create_career_mode_save.sql), su índice único y la compatibilidad con partidas previas. Preservar el esquema existente y ensayar la restauración en una base aislada.
- El servicio de referencia acepta como máximo **960 KiB de JSON de estado** y **256 KiB comprimidos con gzip**. Una partida de cinco temporadas llega a 515 KiB y 96 KiB. El límite del cuerpo HTTP debe considerar el envoltorio JSON y el código: con estos valores basta el `client_max_body_size` de 1 MiB que Nginx trae por defecto. Comprobar que se acepta una partida válida próxima al límite y que una excesiva devuelve 413 sin sobrescribir la anterior.
- Con 10.000 partidas al máximo, los cuerpos comprimidos sumarían unos 2,6 GB decimales. Con 100.000, 26 GB. Con los 96 KiB medidos, 1 GB y 10 GB. Añadir índices, almacenamiento transaccional, registros y copias. Medir filas y tamaños, ya que cada usuario puede crear más de un código.
- [SecurityConfig](../../overcut/src/main/java/overcut/rest/common/SecurityConfig.java) permite estas rutas sin sesión. Tratar el código como confidencial. El GET lo lleva en la ruta y el POST puede reutilizarlo para modificar la partida. Omitir ruta completa, cuerpo, código y cabeceras sensibles en Nginx, Java, analítica, trazas de errores y archivos de prueba. Emplear datos sintéticos y HTTPS.
- Controlar por separado inicios, lecturas y escrituras. Empezar con medición y límites en modo observación, contemplar redes compartidas, ajustar según percentiles y comprobar el comportamiento de 429. Impedir reintentos ilimitados. No imponer una tasa global a las descargas que bloquee los guardados.
- El cliente actual puede solicitar un código nuevo después de 400 o 404 al guardar. Probar ese flujo junto con desconexiones, doble pulsación y errores 413/429/5xx. Conservar la partida local y evitar escrituras duplicadas por reintento.
- Vigilar conexiones activas y pendientes de Hikari, tiempos MySQL y memoria del proceso. El valor base de 20 conexiones en el repositorio no determina la concurrencia del VPS. No ampliar el grupo sin comprobar saturación y el presupuesto de conexiones compartido.

Referencias de implementación para la fase futura. Consultar [registros de aplicación de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), [servicios REST de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) y [limitación de solicitudes de Nginx](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html).

## 8. Observabilidad y actuación ante saturación

Recoger una línea base de al menos siete días, incluidas horas punta y actividad de fin de semana si es posible. Guardar métricas agregadas por minuto durante cada ensayo y por hora y día para la previsión de transferencia. No introducir una plataforma de pago.

| Área | Indicadores | Acción inicial |
| --- | --- | --- |
| Host | CPU por proceso, espera de E/S, tiempo sustraído por el hipervisor, memoria disponible, intercambio, espacio e inodos | Contrastar con la línea base. Comprobar tareas solapadas, límites de CPU y crecimiento de archivos. |
| Red | Mbit/s de salida, conexiones activas, bytes por clase, transferencia acumulada y proyectada | Comparar el total con el panel. Incluir pruebas, reintentos, otras aplicaciones y copias que computen. |
| Nginx | Tiempos de respuesta, 200/206/304, 404, 429, 5xx, descargas interrumpidas | Separar error de ruta, saturación y cancelación del navegador. |
| API y base de datos | Tiempo hasta primer byte, p50/p95/p99, reinicios, pausas de Java, conexiones, esperas, filas y tamaño de guardado | Proteger guardados y datos antes de aumentar el número de usuarios admitidos. |
| Navegador | Bytes transferidos y leídos de caché, tiempo hasta menú, mapa interactivo, parrilla visible y primer fotograma estable | Separar red, decodificación, preparación de GPU y simulación. Medir también móvil. |
| Sitio existente | Latencia y errores de rutas ajenas al Manager | Suspender la ampliación si el resto de OverCut empeora por encima del criterio acordado. |

### Respuesta gradual propuesta

Los umbrales siguientes son decisiones de explotación iniciales. Sustituirlos por valores contrastados en el acta. La prioridad es conservar la gestión, los datos, el mapa y las carreras que ya están en curso.

| Señal | Respuesta prevista sin coste adicional |
| --- | --- |
| Proyección del ciclo superior a 12 TB o salida sostenida por encima del 70 % de la capacidad útil durante cinco minutos | Revisar rutas y versiones que concentran el tráfico, detener precarga especulativa y aplazar campañas de entrada. |
| Proyección superior a 14 TB o salida por encima del 85 % durante cinco minutos | Ofrecer inicio en mapa 2D, dejar el 3D bajo demanda, aplazar alta resolución y limitar nuevas cargas pesadas. Mantener acceso a recursos ya almacenados. |
| Consumo acumulado de 15 TB, agotamiento previsto antes del reinicio o degradación de partidas | Detener nuevas transferencias masivas opcionales, mantener guardados y recuperación, informar al usuario y revisar el margen restante. |
| Recuperación | Tras 15 minutos estables por debajo del 60 % de salida y con presupuesto mensual suficiente, restituir las funciones de una en una. Evitar reanudar todas las precargas simultáneamente. |

La estimación diaria debe sumar el consumo real y una previsión para los días restantes que contemple picos y eventos anunciados. No usar una media plana del primer día como única señal. Los interruptores de precarga, detalle y apertura gradual son trabajos futuros que deben probarse antes de depender de ellos.

## 9. Plan de pruebas

**Entorno.** Usar una copia aislada de la integración con usuarios sintéticos y una base desechable. Generar carga desde otra máquina propia. Un ensayo desde el mismo servidor puede ocultar los límites de red y competir por su CPU. Probar primero en local. Para validar el enlace contratado hace falta después una medición controlada desde fuera del VPS, con presupuesto y ventana definidos. No programar carga contra el sitio público por defecto.

### 9.1 Reproducir el inventario

Desde la raíz de la copia de trabajo, con Node, guardar la salida junto con el identificador de versión. Este ejemplo de lectura usa el manifiesto y la carpeta de desarrollo. Repetir el inventario sobre el directorio exacto de publicación y comparar con la lista de distribución aprobada.

~~~js
const fs = require("node:fs");
const path = require("node:path");
const root = "overcut/frontend/public/manager-assets";
const data = "./overcut/frontend/src/modules/overcutManager/data/";
const atlas = require(data + "atlasModels.json");
const history = require(data + "manager-assets.json");
const models = Object.values(atlas.models);
const sizes = models.map(m => m.bytes).sort((a, b) => a - b);
const sum = list => list.reduce((acc, n) => acc + n, 0);
function bytes(dir) {
  return sum(fs.readdirSync(dir, { withFileTypes: true }).map(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return bytes(file);
    if (entry.isFile()) return fs.statSync(file).size;
    throw new Error("Revisar enlace o archivo especial en " + file);
  }));
}
console.log({
  release: atlas.release, totalBytes: bytes(root), atlasBytes: sum(sizes),
  modelos: sizes.length, mediaMB: sum(sizes) / sizes.length / 1e6,
  rangoMB: [sizes[0] / 1e6, sizes.at(-1) / 1e6]
});
for (const kind of ["cars", "circuits"]) {
  const group = history[kind];
  console.log(kind, group.length, group.filter(x => x.riskRipped === false).length);
}
~~~

Este recuento no sustituye la verificación de huellas. Registrar por separado archivos permitidos, archivos omitidos y sustituciones procedurales. Comparar un GLB grande y otro pequeño del sitio de ensayo con sus bytes y sus SHA-256 de origen.

### 9.2 Comprobaciones funcionales antes de cargar

| Caso | Método | Resultado exigido |
| --- | --- | --- |
| A. Acceso directo | Abrir la ruta del Manager, recargar, iniciar temporada histórica y personalizada | React, fragmentos, Worker, API y mapa accesibles sin errores de ruta |
| B. Inventario | Probar un archivo autorizado, otro ausente y otro excluido | MIME y longitud correctos, 404 para ausente y 403/404 para excluido, sin página de la aplicación como cuerpo de error |
| C. Primera visita | Perfil nuevo, caché vacía, elegir un circuito pequeño, uno medio y el mayor autorizado | Anotar bytes por tipo, temporización de la primera pantalla y del 3D, y número de peticiones por archivo |
| D. Visita repetida | Reabrir el mismo GP y versión una vez completadas las escrituras de caché, con caché habilitada | Sin volver a descargar el cuerpo de los GLB almacenados. Compartir una única descarga cuando varias vistas solicitan la misma URL. |
| E. Red degradada | Simular ahorro de datos, desconexión a mitad de GLB, conexión lenta con progreso y almacenamiento denegado | Sin GLB truncado en caché, sin reintentos infinitos. Mapa y datos utilizables cuando ya están disponibles los datos de carrera. |
| F. Cambio de versión | Abrir la anterior en una pestaña, publicar la candidata en el entorno de ensayo y abrir otra pestaña | Sin mezcla de modelos, ejes ni puntos de boxes. Comprobar también la vuelta a la versión anterior. |
| G. Persistencia | Probar partida corta, avanzada e histórica, guardado local, recuperación por código y reinicio del backend | Integridad de datos y compatibilidad. Ningún código en registros ni respuesta privada en caché. |
| H. Calidad deportiva | Repetir con igual semilla y órdenes en 2D y 3D. Validar coches visibles, licencias y calibración por variante. | Mismo resultado deportivo, tolerancias del SRS §7.2 y requisitos de rendimiento medidos en los equipos de referencia |
| I. Convivencia | Navegar en el resto de OverCut antes, durante y después del ensayo | Mantener acceso a las funciones habituales y a las partidas. Comparar latencia y errores con la línea base. |

Ejemplo de comprobación manual en una máquina de ensayo con `curl`. Reemplazar los valores por el origen de pruebas y una ruta **autorizada** de la versión preparada. `example.invalid` es un marcador. Usar `curl.exe` en Windows si la consola resuelve otro comando.

~~~sh
ORIGEN='https://example.invalid'
MODELO='/manager-assets/circuits/atlas/ARCHIVO.glb?v=HASH'
curl -sSI "$ORIGEN/careerMode/manager"
curl -sSI "$ORIGEN$MODELO"
curl -sS -r 0-1023 -D - -o /dev/null "$ORIGEN$MODELO"
curl -sSI "$ORIGEN/manager-assets/inexistente.glb"
curl -sS --compressed -D - -o /dev/null "$ORIGEN/overcut/api/overcutTrayectoria/bootstrap"
~~~

Corroborar el resultado con una descarga GET y las herramientas del navegador. La prueba de rango debe entregar 1.024 bytes y `Content-Range` coherente. `curl` no mide por sí mismo el funcionamiento de Cache Storage, el primer fotograma ni el rendimiento de la GPU.

### 9.3 Ensayo de capacidad por etapas

1. **Línea base.** Medir el sitio sin Manager y con una sesión. Separar el primer inicio de Spring de las peticiones posteriores. Verificar los datos recibidos, porque un respaldo local puede ocultar una respuesta fallida.
2. **Tráfico de API.** Con k6 local o equivalente, reproducir inicios, lecturas y guardados en la base de pruebas, con pausas y proporciones observadas. Incluir escrituras con códigos distintos. Probar 10, 25, 50 y 100 usuarios virtuales. Solo avanzar a 250, 500 y 1.000 si cada etapa cumple los criterios. Un usuario virtual no equivale automáticamente a una persona jugando.
3. **Descargas frías.** Ejecutar oleadas únicas de 1, 5, 10, 20 y 50 cargas representativas. Pasar a 100 si hay margen. Alternar el mismo GP y varios GP. Evitar bucles de descargas sin límite. Con 50 MB por carga, una ejecución completa de esos seis escalones transferiría unos 9,30 GB.
4. **Caché caliente.** Repetir con perfiles reales de navegador, caché habilitada, sin borrar datos al recargar. Separar aciertos de caché, 304, descargas íntegras y reintentos. Un generador HTTP que pide cada GLB en todas las iteraciones falsea este escenario.
5. **Carga mixta.** Combinar el patrón observado de entradas y cambios de GP con la actividad de la web. Medir cinco minutos por escalón, mantener el objetivo 30 minutos y repetir el ensayo tres veces si el presupuesto lo permite. Simular una invalidación de caché al publicar. No multiplicar usuarios virtuales por una descarga completa en cada segundo.
6. **Prueba de cliente.** Medir dispositivo de escritorio y móvil con CPU, GPU, resolución, navegador y conexión anotados. Probar móvil de gama media, modo 2D, detalles bajos y parrilla completa. Separar el tiempo de transferencia del tiempo de decodificación.
7. **Presupuesto y parada.** Calcular los bytes por fase antes de ejecutarla. Como referencia, 30 minutos a 500 Mbit/s sumarían 112,5 GB. Fijar topes de tiempo, iteraciones y bytes. Detener por error de integridad, fallo de guardado, saturación sostenida, falta de memoria o degradación del servicio compartido.

Guardar métricas por grupo de peticiones y por versión. Usar [umbrales locales de k6](https://grafana.com/docs/k6/latest/using-k6/thresholds/) para los criterios HTTP. Las pruebas funcionales ya realizadas sobre la revisión de referencia son antecedentes. No acreditan la capacidad del alojamiento.

### 9.4 Criterios para abrir el acceso

Los valores siguientes se proponen como punto de partida para el ensayo. Exigirlos en las tres repeticiones del nivel que se quiera anunciar. Si no se alcanza una muestra suficiente, indicar «sin validar» y conservar el escalón inferior.

| Medida | Criterio inicial |
| --- | --- |
| Integridad y distribución | 100 % de archivos autorizados verificados, ningún recurso excluido accesible y ninguna partida perdida o cruzada |
| Inicio de API con datos ya preparados | p95 ≤ 500 ms desde el cliente de prueba. Registrar aparte el arranque en frío. |
| Recuperación y guardado | p95 ≤ 750 ms con partidas representativas y cero escrituras válidas perdidas |
| Errores HTTP 5xx | Menos del 0,1 % por ruta. Registrar por separado 4xx previstos, 429 y peticiones interrumpidas. Ningún 429 para un flujo normal al nivel admitido. |
| Convivencia | p95 de las rutas existentes como máximo un 20 % por encima de su línea base comparable y sin degradación funcional |
| Capacidad sostenida | CPU media inferior al 75 % por ventana de cinco minutos, memoria disponible superior al 20 %, sin intercambio sostenido ni esperas persistentes de conexiones |
| Red y cuota | Salida media de cinco minutos inferior al 70 % de la capacidad útil medida y previsión global dentro de los 12 TB de trabajo |
| Primera experiencia | En conexión de referencia de al menos 100 Mbit/s y latencia de ida y vuelta ≤ 50 ms, mapa interactivo p95 ≤ 5 s y parrilla 3D p95 ≤ 20 s para el caso de 50 MB. Medir el móvil y los GP mayores por separado. |
| Reapertura | Cero bytes de cuerpo de los mismos GLB ya almacenados en el perfil de prueba. Medir por separado reinicio del navegador y pérdida de caché. |
| SRS §7.1 | Modo rápido ≤ 2 s para 22 coches y 70 vueltas en el equipo de referencia. Objetivos de 50 fps en 1080p con LOD medio y 30 fps en móvil con LOD bajo. Límites de 60 MB por circuito y 8 MB por coche según RNF-03. |
| Regresión | Repetir las pruebas de Manager, guardado, carga de modelos, físicas y temporadas. Mantener el determinismo, los idiomas, las alternativas accesibles, la cobertura de motor y la compatibilidad exigidos por el SRS. |

Para publicar cifras de capacidad usar el mayor escalón superado de forma repetible, indicar su mezcla de carga y conservar margen. Si solo se dispone de una proyección por bytes, comunicarla como tal.

## 10. Integración y vuelta atrás

### Antes de publicar

- [ ] Registrar versión exacta de destino y origen. Verificar que la copia de trabajo no contiene secretos que puedan acabar en el frontend, el registro de pruebas o Git.
- [ ] Revisar el contrato de coste cero, el presupuesto de pruebas y la capacidad del resto de OverCut.
- [ ] Conservar copia recuperable de la versión actual, configuración y base de datos en medios ya disponibles. Verificar una restauración en aislamiento. Una release del código no contiene las partidas.
- [ ] Confirmar que la migración es compatible con los dos ejecutables. Si la vuelta atrás rompería partidas nuevas, preparar antes una estrategia de compatibilidad y conciliación.
- [ ] Probar la configuración integrada de Nginx en el entorno de prueba, incluidos certificados, redirecciones, rutas API y tipos de contenido. Validar la sintaxis con `nginx -t` sobre la configuración candidata.
- [ ] Verificar el inventario público, las sumas y los casos A–I. Archivar resultados anónimos junto al acta.

### Apertura gradual

1. Subir primero los recursos inmutables de la nueva versión sin retirar los anteriores. Confirmar cabeceras, licencias y una descarga real desde el origen de ensayo.
2. Preparar el backend compatible y probarlo con datos sintéticos. Cambiar al final la referencia del frontend de forma atómica dentro del mecanismo de despliegue existente.
3. Abrir a un grupo reducido. Si existe un mecanismo de activación, progresar por grupos del 5 %, 25 %, 50 % y 100 %. Si no existe, usar invitaciones o ventanas controladas. Dejar transcurrir una ventana de uso representativa entre etapas.
4. En cada etapa probar entrada, carrera, cambio de GP, guardado y lectura, además de rutas ajenas al Manager. Ampliar únicamente si las métricas y el presupuesto lo permiten.

### Si falla

- Si el problema es de red, suspender nuevas precargas y priorizar el mapa. Si hay incompatibilidad, archivos incorrectos, pérdida de partidas o degradación persistente, detener la ampliación y volver a la versión validada.
- Restituir la referencia anterior de HTML, manifiestos y backend compatible mediante el mecanismo ensayado. Mantener los recursos de ambas versiones mientras haya sesiones que puedan pedirlos. Revisar la respuesta al recargar una pestaña antigua.
- Preservar todas las escrituras posteriores al despliegue. Una restauración indiscriminada de la base sobrescribiría progresos. Usar el procedimiento de conciliación probado si la incidencia afecta a datos.
- Validar nuevamente acceso al resto de la web, lectura y guardado de una partida de prueba, GP con caché fría y caliente y ausencia de errores. Registrar motivo, hora, versiones y tiempo de recuperación.

## 11. Orden de implementación recomendado

| Prioridad | Trabajo en la futura integración | Evidencia para cerrarlo |
| --- | --- | --- |
| P0 | Confirmar contrato, acceso por HTTPS, prefijos, copias, inventario público y compatibilidad de datos | Tabla de diferencias del backup, prueba de restauración y listado de archivos autorizados |
| P0 | Servir estáticos desde Nginx y proteger guardados | Resultados HTTP y pruebas de recuperación sin exposición de códigos |
| P0 | Medir tráfico, latencia, caché y rendimiento del navegador | Acta con escenarios fríos, calientes, mixtos y de publicación |
| P1 | Controlar precarga, publicación gradual y modo ligero | Ensayo de saturación, recuperación y reversión |
| P1 | Reducir invalidaciones de archivos sin cambios y transferencias duplicadas | Comparación de bytes por visita antes y después, con dos versiones abiertas |
| P2 | Reevaluar distribución externa solo si hace falta y puede acreditarse coste cero | Condiciones fechadas, límite efectivo de gasto cero, prueba funcional y retorno ensayado |

## 12. Acta de decisión

Copiar esta ficha por cada ensayo en el entorno de integración. Conservarla junto a la revisión probada. Ningún campo sin medir debe sustituirse por una cifra comercial.

| Campo | Resultado |
| --- | --- |
| Fecha, responsable, revisión del backup y versión del juego | Pendiente |
| Proveedor, cuota, reinicio, límites reales y política de excesos | Pendiente |
| Coste incremental garantizado y evidencia de condiciones | Pendiente de confirmar **0 €** |
| Bytes públicos autorizados, archivos excluidos y disco libre durante la reversión | Pendiente |
| Red útil medida, dispositivos, navegadores y ubicación del generador | Pendiente |
| Tráfico del resto de OverCut y margen del ciclo | Pendiente |
| Primera visita, mismo GP, GP nuevo y actualización en MB y segundos p50/p95/p99 | Pendiente |
| Jugadores activos simulados, entradas frías por minuto y porcentaje de aciertos de caché | Pendiente |
| API por ruta, escrituras por minuto, errores y recuperación de partidas | Pendiente |
| CPU, RAM, E/S, base de datos, Mbit/s y tráfico mensual previsto | Pendiente |
| Resultados A–I, pruebas deportivas y evidencia de vuelta atrás | Pendiente |
| Máximo observado, margen elegido y capacidad que se puede comunicar | Sin validar |
| Decisión y siguiente revisión | **Aplazar apertura masiva hasta disponer de mediciones** |

**Punto de reanudación.** El juego y los modelos de referencia están publicados en sus repositorios. El siguiente paso de infraestructura es revisar la copia de integración de `BackUp-OverCutServer`, completar el inventario del apartado 3 y medir la línea base. Este documento no activa servicios, no modifica el VPS y no da por validado ningún aforo.
