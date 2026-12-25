# Publicidad durante el Gran Premio

El panel se integra en la vista en directo del mánager. La carrera sigue avanzando y el jugador conserva los controles. El panel se activa únicamente si el usuario ha permitido la publicidad. Si el consentimiento está pendiente, se revoca o se vuelve a abrir la configuración, el espacio queda libre.

## Programación

| Promoción inicial | Vuelta del líder | Ejemplo a 57 vueltas | Duración máxima |
| --- | --- | --- | --- |
| OverCut Games | Vuelta 2 | 2 | 12 segundos reales |
| OverCut F1Hub | Dos vueltas antes del 25 % de la carrera | 13 | 12 segundos reales |
| OverCut | Dos vueltas antes del 50 % de la carrera | 27 | 12 segundos reales |

El 25 % y el 50 % se alcanzan en la vuelta `ceil(vueltas × parte)`, y el espacio se programa dos antes. Si en esa vuelta hay bandera, repetición o boxes del jugador, espera como mucho una vuelta más. En carreras muy cortas se omite el que caería en la vuelta 2 o antes. Una vez en pantalla cumple sus 12 segundos aunque a ×16 pasen varias vueltas.

Cada espacio aparece como máximo una vez por GP en directo. El cierre, un cambio de bandera, la pausa, los boxes del jugador, una repetición o la última vuelta retiran el panel. El giro de pantalla conserva el temporizador. Solo puede empezar con bandera verde y la pestaña visible. Si se salta una ventana entera, se pierde esa oportunidad. La primera vuelta, la última, los sprints, las carreras simuladas al instante y las demás sesiones quedan excluidos.

## Anuncios de Google

La [configuración compartida de publicidad](../PUBLICIDAD.md) también se aplica al GP. Con AdSense activado y un bloque válido para el dispositivo, la oportunidad se abre cuando el jugador pausa la carrera durante las vueltas de uno de los tres espacios. El bloque permanece durante la pausa y se retira al reanudar. Las pausas automáticas del juego quedan excluidas. Cada ventana se consume una sola vez. Si el jugador sigue corriendo sin pausar, no se solicita ese anuncio. Los 12 segundos de la tabla corresponden exclusivamente a las promociones internas en directo.

Con `REACT_APP_PREVIEW_RACE_BREAKS=true` en desarrollo se prueban las tres promociones internas desde la salida. Esta prueba tiene prioridad sobre AdSense en carrera y se ignora en producción.

## Sustituir las promociones internas

Editar [RACE_BREAKS](../../overcut/frontend/src/modules/common/components/AdVignetteConfig.js). Cada campaña tiene un identificador único, una duración en milisegundos, un enlace y textos en español e inglés. Al indicar una imagen en `imageUrl`, el panel muestra esa creatividad con `title` como texto alternativo. Para una campaña propia de texto, dejar la imagen vacía y configurar `title`, `es`, `en` y `targetUrl`. El enlace se abre en otra pestaña. Las campañas internas usan recursos de OverCut y no requieren una cuenta de anuncios.

## Comprobación

En [el mánager](http://localhost:3000/#/careerMode/manager), con publicidad aceptada, dirigir una carrera en directo y avanzar de vuelta en vuelta hasta cada una. En Baréin a 57 vueltas aparecen en las vueltas 2, 13 y 27. En la vista compacta, tocar un piloto, Tiempos, Equipo o Radio para abrir su panel. Tocar de nuevo para cerrarlo. El indicador de bandera abre las condiciones y el radar. Deslizar horizontalmente la barra superior para acceder a las demás cámaras y a los saltos de tiempo.

Las pruebas de `RaceBreak`, `hudC1`, `driverCard.flag` y `three/post` cubren el temporizador, el consentimiento, los cambios de panel, los resultados y el presupuesto de píxeles. La validación visual se realizó en Chromium con Playwright, con ratón y emulación táctil. Estos controles de presentación corresponden a RF-WKD-02, RF-CMD-02 a 04, RF-3D-04 y RNF-02/05/08/09/10 del SRS. Se mantiene la independencia del motor y de los datos de temporada del apartado 7.2.
