# Calles de boxes del Atlas

## Cobertura de este corte

Se han registrado 149 vías de servicio para los recorridos cerrados. En 109 casos hay ejes cartográficos en `ways.json`, siete proceden de [ortofotografía](PHOTO.md) y en Chicago se usa el [plano del evento de 2025](https://www.nascarchicago.com/wp-content/uploads/sites/1039/2025/06/05/CHI-25-1288109-2025-CSR-Course-Map-Clubs-1.pdf) y la ortofoto. Los otros 32 conservan la marca `apron`. Representan una vía provisional sobre una zona despejada cuando falta evidencia suficiente de la ruta exacta de competición. No mezclar revisiones del trazado y de los boxes.

El registro vive en coordenadas métricas de la escena. `registry.py` elige la rama, el lado y el intervalo de garajes. `deck.py` encaja la superficie en la malla y mide la cota en la entrada y la salida. `pack.py` vincula la geometría y los puntos de cronometraje a la revisión del circuito. Desde la raíz, con el Python y las variables de la [guía del Atlas](../README.md), se puede reconstruir el registro antes de compilar.

```powershell
& $python tools/assets/atlas/pit/registry.py
& $python tools/assets/atlas/pit/pack.py --review
```

Consultar los controles de [contacto con el firme](check.md) y [tráfico y servicio](traffic.md). Una trayectoria libre de obstáculos en la malla comprueba la jugabilidad. La documentación de la época determina la confianza geográfica.

## Criterios de registro y comprobación

RF-SIM-10/12, RF-3D-01/02/03/04, RF-CAR-02/03, RNF-02/03/04/05/06/07/08/09 y SRS §7.2.

1. Medir el recorrido de entrada, parada y salida que dibuja el juego respecto a la escena de cada circuito cerrado. Conservar una comparación por sede.
2. Partir de los viales cartografiados y del mismo marco local de metros que emplea Blender. Identificar las ramas que sirven a la variante elegida. Comprobar la continuidad, el lado de acceso, la curvatura, los desniveles y el paso por la meta antes de usar una ruta.
3. Distinguir las posiciones medidas de las estimaciones. Excluir las vías de servicio ajenas al trazado y las calles de otra época. Mantener el comportamiento de las temporadas históricas y las sesiones guardadas.
4. Verificar los recorridos con el motor, la cámara, la malla exportada y la comprobación de contacto con la superficie. Registrar limitaciones y repetir las pruebas tras cada actualización de datos.
