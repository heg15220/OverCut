# OverCut Manager · cierre del 18 de diciembre de 2026

Rama [wp/overtake-ai](https://github.com/heg15220/OverCut/tree/wp/overtake-ai). El punto de partida fue `10a4e7f3c`. La [entrega privada TIA y HUD](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261218-tia-hud) identifica el commit de este cierre y contiene el modelo, herramientas y capturas.

## Objetivo

Mantener una dirección de carrera coherente con las pruebas físicas y el reglamento de cada temporada, sin perder fluidez ni acceso a las órdenes en teléfonos y tabletas. Poder mostrar dos campañas durante el GP sin interrumpir la simulación.

## Hasta dónde llegamos

- [TIA v2](TIA.md) integra expedientes, avisos por radio, resoluciones, historial y resultados. El modelo del navegador está en `data/tia.model.json` dentro del módulo. Entrenamiento y validación en `tools/tia/`. El entrenamiento usa escenarios sintéticos y una referencia histórica para calibrar sanciones.
- El drive-through y el stop & go se cumplen por defecto en la primera oportunidad permitida. Aplazar y Cumplir permiten intervenir. Al tercer cruce válido sin entrar se aplica bandera negra automática. Los puntos del sprint previo se conservan. Los 5 o 10 segundos pendientes se cumplen antes del servicio o se suman al final.
- [Publicidad y HUD](PUBLICIDAD-CARRERA.md) incorpora dos ventanas, activadas con consentimiento y bandera verde. Las promociones de OverCut están en `AdVignetteConfig.js`. Hay un panel por vez en la interfaz táctil y un límite de resolución para el lienzo 3D en calidad baja. Girar conserva la sesión.
- Se ejecutaron 427 pruebas de integración de sanciones y 330 de HUD y gráficos en dos tandas con cobertura compartida. En Playwright se probaron Baréin 2024, mapa y TV, cierres de publicidad, cambios de orientación y paneles táctiles. La emulación no acredita los FPS en un dispositivo físico.

## Siguiente sesión

1. Comprobar si siguen activos los puertos 8080 y 3000 y entrar en [el mánager local](http://localhost:3000/#/careerMode/manager). Probar Android e iOS reales en ambas orientaciones con 22 coches, lluvia y cámara TV. Medir los FPS y los tiempos de fotograma. Objetivo RNF-02 de 30 fps en móvil con calidad baja.
2. Revisar la simulación rápida de 22 coches y 70 vueltas. RNF-01 sigue por encima de 2 s tanto en la referencia como en la integración. Las cifras están en TIA.md.
3. Mantener las promociones internas mientras no se asignen creatividades externas. Repetir las comprobaciones del consentimiento y de las ventanas al cambiarlas.

## Recuperación de modelos

El inventario [Manager-Web-SHA256.txt de la entrega anterior](https://github.com/heg15220/overcut-manager-assets/releases/tag/manager-20261218-10a4e7f3c) coincide con los 7.110 recursos instalados, incluidos 5.394 GLB. No hubo cambios de geometría en esta entrega. Conservar [Studio 6](MONOPLAZAS-REANUDAR.md) y [Atlas](ATLAS-REANUDAR.md), los paquetes de recursos y las fuentes de Blender en el repositorio privado. Los archivos de caché, los registros de desarrollo y los árboles auxiliares locales quedan fuera de Git.
