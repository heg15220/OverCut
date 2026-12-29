# OverCut Manager · cierre del 29 de diciembre de 2026

## Monoplazas de 1976 a 2026

La [memoria de libreas y próximos ajustes](MONOPLAZAS-REANUDAR.md) recoge el estado del catálogo, el destino privado de los modelos y las incidencias visuales que quedan para la siguiente sesión. Consultar la [guía de instalación y restauración](../../tools/assets/identity/README.md) antes de cambiar una edición. El respaldo independiente de los modelos anteriores está en `outputs/OverCut-Libreas-20261229/backup/`.

## Entrega del 19 de diciembre de 2026

## Reglajes de libres y preparación en el garaje

La [entrega privada de reglajes y garaje](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261219-setup-garage) continúa la de bandeja y mercado en `wp/overtake-ai`. Incluye los datos de equilibrio, el esquema, los modelos de ejecución y capturas de escritorio y móvil. Los 7.110 recursos web conservan los hashes de la entrega anterior.

- Al crear una partida normal o personalizada se elige Open o Fixed. Las partidas anteriores se cargan en Open. Fixed aplica el mismo reglaje a toda la parrilla y anula las bonificaciones de puesta a punto.
- En Open cada piloto prueba cinco ajustes. El objetivo combina el perfil del GP, la geometría del circuito y las preferencias del piloto. Las tandas cronometradas estrechan la zona estimada. El resultado se aplica al ritmo en libres, clasificación y carrera. Los valores de equilibrio son aproximaciones de simulación. Las pruebas comparan Monza y Mónaco en seco con las mismas condiciones.
- Al pedir otra salida, la tarjeta muestra el trabajo pendiente y el tiempo hasta la salida del garaje. El reloj cuenta desde el regreso al box. La barra reparte el presupuesto de tiempo de `sessions.json` entre las tareas y separa el recorrido posterior por el pit lane. Se puede cancelar la salida mientras el coche sigue en el garaje.

Referencias del SRS para retomar la validación por temporada y dispositivo — RF-CAR-01/02/06, RF-WKD-02/03/04/07, RNF-05/07/09 y §7.2.

## Bandeja, mercado y paddock

La [entrega privada de bandeja y mercado](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261219-inbox-market) complementa la de publicidad y móvil. Contiene la actualización de código, los seis modelos JSON, las capturas, los resultados de validación del diálogo y el inventario de recursos web. Los GLB mantienen las versiones de las entregas anteriores.

- La bandeja separa los informes vivos de equipo, operaciones y pilotos del archivo histórico. Los informes de GP nacen al cerrar la prueba. El año en curso aprovecha la clasificación guardada y al cambiar de temporada se archivan las cifras del equipo. Las partidas anteriores no reconstruyen liquidaciones de GP pasados.
- Mercado comparte rumores, contactos y conversaciones con Paddock. Los preacuerdos quedan pendientes de firma. La [documentación de negociación](PADDOCK.md) explica el modelo de continuidad entrenado con datos de f1db, las reglas de oferta y los límites de la validación.
- En Renault 2018 se probó en navegador la separación entre historia y resultado simulado. Para 2019 se negoció con Alonso, se reabrió el preacuerdo y se firmó el segundo asiento. Las pruebas finales de integración pasaron en 11 suites con 137 pruebas. La validación de diálogos abarcó 11.564 comprobaciones por idioma en español e inglés.

## Entrega anterior de publicidad y móvil

Rama [wp/overtake-ai](https://github.com/heg15220/OverCut/tree/wp/overtake-ai). La [entrega privada de publicidad y móvil](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261219-mobile-ads) parte de `b51aeb35e` y complementa la [entrega de TIA y HUD](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261218-tia-hud).

## Objetivo

Mantener una dirección de carrera coherente con las pruebas físicas y el reglamento de cada temporada, sin perder fluidez ni acceso a las órdenes en teléfonos y tabletas. Poder mostrar dos campañas durante el GP sin interrumpir la simulación.

## Hasta dónde llegamos

- Los [paneles compartidos](../PUBLICIDAD.md) eligen formato por dispositivo. `AD_VIGNETTES_ENABLED=false` quita toda la publicidad. Con el interruptor general activo y AdSense desactivado se mantienen las campañas propias si hay consentimiento. En carrera, Google solo tiene espacio durante pausas manuales en las dos ventanas previstas. La vista previa desde la salida requiere `REACT_APP_PREVIEW_RACE_BREAKS=true` en desarrollo.
- «Al final» se mantiene visible en la esquina superior derecha del HUD compacto al desplazar la barra. Se probó con Playwright en cinco tamaños, con salto a meta en mapa y TV. La última tanda de publicidad y HUD pasó 140 pruebas en 10 suites y ESLint. Requisitos RF-WKD-02, RF-CMD-04, RF-3D-04 y RNF-09. El motor y los datos del apartado 7.2 del SRS se mantienen.

- [TIA v2](TIA.md) integra expedientes, avisos por radio, resoluciones, historial y resultados. El modelo del navegador está en `data/tia.model.json` dentro del módulo. Entrenamiento y validación en `tools/tia/`. El entrenamiento usa escenarios sintéticos y una referencia histórica para calibrar sanciones.
- El drive-through y el stop & go se cumplen por defecto en la primera oportunidad permitida. Aplazar y Cumplir permiten intervenir. Al tercer cruce válido sin entrar se aplica bandera negra automática. Los puntos del sprint previo se conservan. Los 5 o 10 segundos pendientes se cumplen antes del servicio o se suman al final.
- [Publicidad y HUD](PUBLICIDAD-CARRERA.md) incorpora dos ventanas, activadas con consentimiento y bandera verde. Las promociones de OverCut están en `AdVignetteConfig.js`. Hay un panel por vez en la interfaz táctil y un límite de resolución para el lienzo 3D en calidad baja. Girar conserva la sesión.
- Se ejecutaron 427 pruebas de integración de sanciones y 330 de HUD y gráficos en dos tandas con cobertura compartida. En Playwright se probaron Baréin 2024, mapa y TV, cierres de publicidad, cambios de orientación y paneles táctiles. La emulación no acredita los FPS en un dispositivo físico.

## Siguiente sesión

1. Comprobar si siguen activos los puertos 8080 y 3000 y entrar en [el mánager local](http://localhost:3000/#/careerMode/manager). Probar Android e iOS reales en ambas orientaciones con 22 coches, lluvia y cámara TV. Medir los FPS y los tiempos de fotograma. Objetivo RNF-02 de 30 fps en móvil con calidad baja.
2. Revisar la simulación rápida de 22 coches y 70 vueltas. RNF-01 sigue por encima de 2 s tanto en la referencia como en la integración. Las cifras están en TIA.md.
3. Revisar la altura de la cabecera en horizontal y las superposiciones entre los paneles y el aviso de repetición. Antes de activar AdSense, configurar los identificadores reales y la plataforma de consentimiento certificada. La prueba de Google se hizo con respuestas simuladas.

## Recuperación de modelos

El inventario [Manager-Web-SHA256.txt de la entrega anterior](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261218-10a4e7f3c) coincide con los 7.110 recursos instalados, incluidos 5.394 GLB. No hubo cambios de geometría en esta entrega. Conservar [Studio 6](MONOPLAZAS-REANUDAR.md) y [Atlas](ATLAS-REANUDAR.md), los paquetes de recursos y las fuentes de Blender en el repositorio privado. Los archivos de caché, los registros de desarrollo y los árboles auxiliares locales quedan fuera de Git.
