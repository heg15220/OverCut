# Publicidad durante el Gran Premio

El panel se integra en la vista en directo del mánager. La carrera sigue avanzando y el jugador conserva los controles. El panel se activa únicamente si el usuario ha permitido la publicidad. Si el consentimiento está pendiente, se revoca o se vuelve a abrir la configuración, el espacio queda libre.

## Programación

| Promoción inicial | Ventana de distancia del líder | Duración máxima |
| --- | --- | --- |
| OverCut Games | 30 % a menos del 45 % | 12 segundos reales |
| OverCut F1Hub | 65 % a menos del 80 % | 12 segundos reales |

Cada espacio aparece como máximo una vez por GP en directo. El cierre, un cambio de bandera, la pausa, los boxes del jugador, una repetición o el final de la ventana retiran el panel. El giro de pantalla conserva el temporizador. Solo puede empezar con bandera verde y la pestaña visible. Si se salta una ventana entera, se pierde esa oportunidad. La primera vuelta, la última, los sprints, las carreras simuladas al instante y las demás sesiones quedan excluidos.

## Sustituir las promociones

Editar [RACE_BREAKS](../../overcut/frontend/src/modules/common/components/AdVignetteConfig.js). Cada campaña tiene un identificador único, una duración en milisegundos, un enlace y textos en español e inglés. Al indicar una imagen en `imageUrl`, el panel muestra esa creatividad con `title` como texto alternativo. Para una campaña propia de texto, dejar la imagen vacía y configurar `title`, `es`, `en` y `targetUrl`. El enlace se abre en otra pestaña. Las campañas iniciales usan recursos de OverCut y no requieren una cuenta de anuncios. El panel no añade un SDK ni envía métricas de impresiones.

## Comprobación

En [el mánager](http://localhost:3000/#/careerMode/manager), con publicidad aceptada, dirigir una carrera en directo y avanzar de vuelta en vuelta hasta entrar en cada ventana. En Baréin a 57 vueltas la primera empieza durante la vuelta 18 y la segunda durante la 38. El momento exacto depende de la fracción de vuelta y de las condiciones de la sesión. En la vista compacta, tocar un piloto, Tiempos, Equipo o Radio para abrir su panel. Tocar de nuevo para cerrarlo. El indicador de bandera abre las condiciones y el radar. Deslizar horizontalmente la barra superior para acceder a las demás cámaras y a los saltos de tiempo.

Las pruebas de `RaceBreak`, `hudC1`, `driverCard.flag` y `three/post` cubren el temporizador, el consentimiento, los cambios de panel, los resultados y el presupuesto de píxeles. La validación visual se realizó en Chromium con Playwright, con ratón y emulación táctil. Estos controles de presentación corresponden a RF-WKD-02, RF-CMD-02 a 04, RF-3D-04 y RNF-02/05/08/09/10 del SRS. Se mantiene la independencia del motor y de los datos de temporada del apartado 7.2.
