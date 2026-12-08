# Respaldo de GLB del 08/12/2026

`diffassets.py` compara `overcut/frontend/public/manager-assets` con las releases de heg15220/overcut-manager-assets
(`remote.tsv`, listado con gh) y escribe `need.tsv` (750 ficheros, 1,4 GB: coches con neumáticos separados y alerones,
7 circuitos nuevos, mecánicos y 158 miniaturas). `upload_0812.sh` los sube a releases `<grupo>-20261208`; es
re-ejecutable (salta lo ya subido). Registro en `upload.log`.

Reanudar: `bash tools/assets/releases-20261208/upload_0812.sh tools/assets/releases-20261208 >> tools/assets/releases-20261208/upload.log 2>&1`
