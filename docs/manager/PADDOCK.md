# Paddock, mercado y formación

El acceso está en **Despacho → Paddock**, en **Más → Paddock** en móvil y desde **Mercado → Ojeo y academia**. La partida guarda los datos con la versión 7. El usuario puede introducir una semilla al elegir el tipo de carrera. La partida personalizada mantiene su calendario único y omite las ofertas para un año posterior en el paddock.

## Decisiones de temporada

RF-CAR-03/05, RF-SIM-15 y RNF-05/06. La IA de utilidad se ejecuta en el navegador. Cada constructor tiene una especialidad, una preferencia por el potencial de los jóvenes y una propensión a arriesgar recursos. Se derivan de la semilla, el año y el identificador de equipo. Cada proceso usa su propio flujo de números pseudoaleatorios. Consultar una pantalla no avanza esos flujos.

En cada GP el modelo de desarrollo puntúa las áreas según el déficit respecto al mejor coche, las averías, la especialidad del equipo, el rendimiento de inversiones anteriores y la incertidumbre de las opciones menos exploradas. Actualiza la estimación del área elegida mediante una media móvil exponencial de la ganancia entregada, con penalización por ensayos bloqueados o fallidos. Las estimaciones acompañan al constructor al siguiente año. El sistema es local y no necesita una API, un modelo de lenguaje ni entrenamiento externo.

RF-DEV-01 a 06 y RF-HQ-01/02. Los equipos rivales redistribuyen parte de su progreso entre áreas. El proveedor conserva el control del motor de los clientes. En Histórico antes del reparto aerodinámico se mantiene la curva de progreso original. Con reparto activo se aplica una intervención menor que en Libre. El modo espectador de validación conserva el motor de referencia.

El informe de ingeniería usa la configuración montada de cada coche. El equipo del jugador recibe una sugerencia de pieza según ganancia esperada, riesgo, coste y bloqueos. La autorización se procesa mediante el diseño ordinario. La fabricación y el montaje siguen en **Coche e I+D**. El CPD se representa por la capacidad de cálculo CFD de la sede, disponible desde 1997 según los datos de instalaciones. El túnel y el CFD del jugador se consultan y amplían desde Ingeniería. El cupo aplica las reglas de la temporada. Para los rivales el consumo detallado contabiliza los paquetes aerodinámicos adicionales, mientras el desarrollo ordinario conserva el modelo agregado.

## Conversaciones y mercado

RF-STF-04. Cada equipo evalúa candidatos por nivel, potencial, resultados frente al compañero, atractivo de la oferta y continuidad de contactos. Los rumores pueden desaparecer. Contrastar uno activa el seguimiento de cambios. Las consultas de ingeniería son libres. Hay dos contactos privados por GP. Presentarse a un agente antes de negociar mejora la disposición si acepta conversar. Se puede explorar otro rol sin gastar una ronda de negociación. La propuesta se traslada a la ventana de oferta y el jugador decide si presentarla.

En el cierre de fin de semana del Manager, `closeWeekend(career, context)` resuelve el mercado al llegar al porcentaje de calendario fijado por `market.openShare`. El contexto permite consultar la siguiente temporada. La operación es idempotente. El modo Histórico sigue las plantillas del pack y en Libre las conversaciones y la formación influyen en las elecciones de las escuderías. Solo una firma o un precontrato generan un anuncio confirmado. Las respuestas son diálogos guiados en español e inglés. El historial conserva hasta 48 intervenciones como hechos fechados.

### Mercado y negociaciones desde la ficha

En **Equipo → Mercado → Radar del paddock** se pueden contrastar los rumores que genera `engine/paddock.js`. Cada constructor valora la disponibilidad, el coste deportivo de atraer al piloto, el interés de otros equipos y sus propias preferencias. Un rumor sin confirmar no encarece las demandas del agente ni reduce la probabilidad de renovación. La competencia empieza a pesar tras un contacto. Al firmar el jugador, las candidaturas rivales abiertas para ese piloto se retiran.

El botón **Negociar** abre la conversación con el representante. Sus respuestas proceden del mismo historial y selector de diálogo que Paddock. **Consultar al agente** consume un contacto. **Explorar otro rol** permite presupuestar una alternativa sin gastar paciencia. Cada oferta guarda los términos propuestos junto a la respuesta. El representante evalúa continuidad, estatus y competitividad según las prioridades del piloto, además del salario, duración, prima, asiento y competencia. Los coeficientes de negociación son reglas de simulación ajustables en `data/balance/market.json`.

El preacuerdo conserva el asiento, la fecha de inicio, el rol, el sueldo, la duración y la prima. Queda pendiente hasta firmar. Caduca al cerrar el segundo GP posterior a la oferta o al cambiar de temporada. Los rivales pueden anticiparse. Tras una ruptura se puede volver a intentar pasados tres GP, si sigue disponible. El pago inmediato suma la prima de firma, la cláusula y la indemnización que procedan. La prima se registra una sola vez en salarios fuera del techo de gasto. El motor comprueba disponibilidad, plazas y fondos antes del primer cargo.

### Estimación de continuidad

Para reproducir el entrenamiento, ejecutar `node tools/train_market.cjs` en la raíz. Usa los packs locales derivados de [f1db](https://github.com/f1db/f1db) bajo CC BY 4.0. El resultado se guarda en `data/market-continuity.model.json`. El modelo de regresión logística regularizada estima la probabilidad de repetir constructor principal entre quienes participan al año siguiente. Los cambios de identidad de constructor se cuentan como cambios de equipo. Se excluyen quienes no vuelven y las participaciones de menos de tres rondas con el equipo principal.

El entrenamiento usa 766 observaciones piloto-temporada de 1976 a 2016. La validación temporal usa 138 de 2017 a 2024 y observa el resultado hasta 2025. El error de Brier es 0,18217 frente a 0,20395 usando la media de entrenamiento constante. Un valor menor representa menos error. Esta evaluación se refiere a temporadas terminadas. No mide la exactitud de los rumores, la naturalidad del diálogo ni la probabilidad de aceptar una oferta privada.

En partida se usan edad, época, posición relativa del constructor, participación y puntos frente al compañero. Al inicio se aproxima la clasificación con el ritmo del coche y se toma una comparación neutral entre compañeros. Cada GP aporta datos simulados. La continuidad orienta a los rivales y modifica la disposición a cambiar o renovar. Para pilotos libres y promesas sin asiento no se calcula. El modo histórico mantiene las reglas de las plantillas del año siguiente.

## Formación y ascenso

RF-STF-02/06/08 y RF-FIN-01. Dos ojeadores pueden trabajar simultáneamente. Cada informe cuesta dinero y tarda tres GP. La calidad del ojeador influye en la incertidumbre inicial. Cada visita reduce o conserva el intervalo anterior hasta revelar el potencial. Los informes concluidos también se reflejan en Mercado.

La academia del jugador admite hasta tres pilotos libres de 25 años o menos con informe completo. Se paga una matrícula por incorporación. La especialidad puede cambiar entre GP. Se entrenan atributos de ritmo, precisión, lluvia o adelantamiento dentro del potencial del piloto. Las escuderías rivales también observan y forman a sus candidatos. Cada piloto recibe como máximo una sesión por GP. Sus progresos, informes y afiliación se conservan al continuar con la misma escudería si siguen disponibles.

La formación no garantiza un contrato. Para ascender hay que negociar y firmar un asiento disponible. Si se ficha al piloto como reserva, se le puede dar un asiento desde **Pilotos**. En Histórico se respeta el año de debut conocido y un equipo histórico puede llevarse a un júnior que todavía no haya firmado. La edad mínima del mercado se aplica al año de incorporación.

## Conversaciones y memoria

En **Fichajes**, selecciona un titular del equipo. Después de un GP se puede comentar el resultado con él. Un segundo piloto puede plantear el tema de su estatus desde pretemporada. El botón de promesa registra el compromiso una sola vez. **Dar igualdad ahora** cambia el rol mediante la operación de Mercado. Al cerrar el año se comprueba que el piloto siga en el equipo con igualdad o como número uno. Si se ha incumplido la promesa pierde moral y confianza. Una promesa vigente también influye en el rol solicitado al abrir una negociación.

La prioridad del piloto (competitividad, continuidad o estatus) se deriva de la semilla y su identificador. La confianza cambia con firmas, renovaciones, rupturas y compromisos. Interviene en el interés al abrir una negociación. El historial conserva 48 entradas con los hechos y la variante lingüística elegida en aquel momento. La memoria por piloto conserva por separado la última firma y el último compromiso. Continúa al renovar con la misma escudería y se reinicia al cambiar de equipo. Una partida v7 anterior puede carecer de este campo.

Los avisos de mercado distinguen una lista de candidatos sin confirmar, el contacto que confirma un representante, conversaciones todavía abiertas y una firma en el mercado. Son niveles de evidencia del juego. No expresan probabilidades de fichaje. En ingeniería, aprobar el diseño todavía requiere fabricar y montar la pieza.

## Ajuste local y generación del texto

El archivo `tools/radio/paddock.txt` contiene 30 situaciones y cuatro respuestas originales por idioma y situación. El entrenamiento local de `tools/radio/paddock_train.py` reutiliza el entorno CUDA y el modelo base Qwen3 de 1.700 millones de parámetros de la radio. Usa un adaptador LoRA de 917.504 parámetros independiente. La primera ejecución midió una pérdida logarítmica media por token de 6,29794 antes del ajuste y 2,91302 después sobre 60 respuestas reservadas. Los 720 pares de entrenamiento se obtienen variando contexto y valores en tres de las cuatro formulaciones de cada situación. La cuarta queda fuera del ajuste y entra después en el repertorio del juego.

El script escribe el adaptador en la caché local de radio y exporta `data/paddock-dialogue.model.json` con las variantes, los pesos y las huellas SHA-256. En el navegador el motor determina el tipo de respuesta admisible por el estado de la partida. El selector usa las puntuaciones de Qwen según prioridad, confianza, competencia, momento del año y conversaciones anteriores. Excluye las dos variantes recientes de esa situación mientras figuren en el historial. La interfaz añade nombres, cifras y circunstancias concretas en el idioma seleccionado. Este proceso funciona sin descargar el modelo base en el navegador. El usuario elige preguntas y acciones del menú.

## Verificación

Ejecutar desde la raíz con las dependencias de `overcut/frontend` instaladas.

```sh
node tools/radio/validate_paddock.cjs es final-v1
node tools/radio/validate_paddock.cjs en final-v1
```

La tanda `final-v1` usa 612 partidas de 55 escuderías. Por año y modo se crean tres semillas con Ferrari y otras tres con equipos de distintos niveles de prestigio. Se ejercitan las 51 temporadas entre 1976 y 2026 en Histórico y Libre. El último argumento permite variar las semillas.

| Medida por idioma | Resultado |
| --- | ---: |
| Mensajes que cumplieron las comprobaciones | 11.564 de 11.564 |
| Tipos de respuesta observados | 30 de 30 |
| Variantes base observadas | 118 de 120 |
| Respuestas idénticas al repetir la consulta de desarrollo | 0 de 1.224 |

Cada caso exige una respuesta visible con autor y sin marcadores sin resolver. Se contrastan hechos según el tema, por ejemplo el destinatario, la duración de un contrato firmado, las cifras de una contraoferta, el potencial al emitir el informe, el área prioritaria, la diferencia de rendimiento o el saldo de ensayos. La prueba falla si alguna categoría no supera el 95 %, falta algún tipo de respuesta o se repite el mensaje en las consultas de desarrollo consecutivas.

La tanda combina carreras inicializadas con datos del juego y estados controlados de resultados, rumores, condiciones previas de agentes y validación de diseños. Se evalúan los mismos escenarios en ambos idiomas. Las comprobaciones de texto son parciales, con búsquedas de términos y valores. No se simulan 612 temporadas completas ni se mide la naturalidad mediante evaluación humana. La pérdida del modelo, la cobertura de variantes y la concordancia de los hechos son métricas independientes.

RNF-07/08 y SRS §7.2. Los parámetros están en `data/balance/paddock.json` y su esquema en `engine/packs/schema/paddock.schema.json`. Las pruebas de `engine/paddock.test.js` y `components/Paddock.test.js` cubren semillas, migración, mercado automático, conversaciones, cobros, ojeo, cantera rival, ascenso a carrera y recursos aerodinámicos. Las pruebas de mercado contrastan la rotación con los agregados históricos de `market.json`. Las preferencias, incertidumbre, cuotas de contactos y aprendizaje son parámetros de juego.
