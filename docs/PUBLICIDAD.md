# Paneles publicitarios de OverCut

El [selector común](../overcut/frontend/src/modules/common/components/AdVignetteConfig.js) controla los paneles del ranking, los cuestionarios, los minijuegos, el modo carrera y el mánager. El [Gran Premio en directo](manager/PUBLICIDAD-CARRERA.md) tiene dos ventanas propias y oculta el panel externo.

## Configuración del frontend

`AD_VIGNETTES_ENABLED` es el interruptor general. En `false` se retiran todos los paneles. Con el valor predeterminado `true`, OverCut muestra promociones internas a los usuarios que han permitido publicidad. La constante `ADSENSE_ENABLED` se obtiene de las variables de compilación. Crear los bloques de display adaptables en la cuenta de AdSense del sitio aprobado y configurar en el entorno de compilación de `overcut/frontend` o en su `.env.local` lo siguiente.

```dotenv
REACT_APP_ADSENSE_ENABLED=false
REACT_APP_ADSENSE_CLIENT=
REACT_APP_ADSENSE_SLOT_DESKTOP=
REACT_APP_ADSENSE_SLOT_TABLET=
REACT_APP_ADSENSE_SLOT_MOBILE=
```

Usar el valor público de `data-ad-client` (ca-pub- seguido de 16 cifras) y los tres valores de `data-ad-slot` (10 cifras cada uno). Se puede asignar un bloque específico a una ubicación con `units.mobile`, `units.tablet`, `units.desktop` o un `adUnitId` común en su definición. No introducir contraseñas ni claves privadas en el frontend.

Tras configurar los identificadores, cambiar `REACT_APP_ADSENSE_ENABLED` a `true` y reiniciar el servidor de desarrollo o recompilar y desplegar el frontend. Para probar Google en carrera en desarrollo, desactivar también `REACT_APP_PREVIEW_RACE_BREAKS`. Mantener desactivados los anuncios automáticos de la cuenta si se pretende limitar las inserciones a los paneles del juego.

## Distribución

| Perfil de pantalla | Laterales cuando caben | Franja inferior |
| --- | --- | --- |
| Móvil | Se usa la franja | Hasta 320 × 50 |
| Tablet | 120 × 240 | Hasta 468 × 60 |
| Ordenador | 160 × 300 | Hasta 728 × 90 |

La selección usa el tamaño de la ventana y el tipo de puntero. Los laterales requieren orientación horizontal y al menos 1000 píxeles de ancho. Las rutas que solicitan la posición inferior conservan esa posición en los tres perfiles. Girar el dispositivo conserva la partida. Los espacios reservados separan los anuncios de los controles. Revisar la [distancia recomendada para juegos](https://support.google.com/adsense/answer/2768340?hl=es) en las pantallas definitivas y las [políticas de emplazamiento](https://support.google.com/adsense/answer/1346295?hl=es) antes del despliegue.

## Consentimiento y comprobación

Mientras se obtiene el consentimiento, si se rechaza o se abre la configuración de cookies, se retiran los paneles. Al revocarlo se retiran también la etiqueta del script y los bloques. Retirar una etiqueta no deshace solicitudes ya realizadas. Para anuncios personalizados en el EEE, Reino Unido y Suiza se debe configurar una [CMP certificada por Google con TCF](https://support.google.com/adsense/answer/13554020?hl=es). El selector de cookies local por sí solo no acredita ese requisito.

Sin identificadores válidos, si se bloquea el script o cuando Google indica `unfilled`, se muestra una promoción propia. Para comprobar la integración sin generar tráfico publicitario, ejecutar las pruebas de `AdVignetteConfig`, `AdVignetteLayout` y `RaceBreak` con Jest. Usan identificadores ficticios y simulan la respuesta de Google.
