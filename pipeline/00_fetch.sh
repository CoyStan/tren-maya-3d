#!/bin/bash
# Descarga los insumos crudos en .cache/ (unos 1.2 GB, casi todo Hansen). Uso: bash pipeline/00_fetch.sh
# Orden completo: 00_fetch.sh, 01_route.py, 02_corridor.py, 03_layers.py, 04_sentinel.py
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p .cache/hansen .cache/anp; cd .cache
ov() { [ -s "$2" ] || curl -sf -A 'geodata-build/1.0' --data-urlencode "data=[out:json][timeout:180];$1" https://overpass-api.de/api/interpreter -o "$2"; echo "$2"; }
ov 'relation(id:16306076,16306077,16306078,16306079,16306080,16306081,16306082);out body;way(r);out tags geom;' tracks.json
ov 'way["railway"~"^(rail|construction|proposed)$"](17.3,-92.2,21.6,-86.7);out tags geom;' allrail.json
ov 'way(id:1161550501,1168901165,1230979803,1231429530,1231434589,1231436198,1233347522,1233358244,1233358899,1236749097,1237191096,1237191098,1237337318,1237428097,1237428560,1237429059,1237429332,1237430289,1237431003,1237431333,1237432410,1237936389,1240504327,1268475814,1268476694,1313270101,1315341909,1373252844,1374275730,1374278147,1459941084,1520678877,1520678878,1520678880);out tags geom;' stgeom.json
ov '(nwr["natural"="cave_entrance"](19.4,-90.4,21.6,-86.7);nwr["natural"="sinkhole"](19.4,-90.4,21.6,-86.7);nwr["name"~"[Cc]enote"]["natural"](19.4,-90.4,21.6,-86.7););out tags center;' caves.json
for l in lossyear treecover2000; do for t in 30N_100W 30N_090W 20N_100W 20N_090W; do
  [ -s "hansen/${l}_$t.tif" ] || curl -sf -o "hansen/${l}_$t.tif" "https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/Hansen_GFC-2025-v1.13_${l}_$t.tif"; echo "hansen/${l}_$t.tif"; done; done
# El servidor de CONANP entrega una cadena TLS incompleta, por eso -k
ls anp/*.shp >/dev/null 2>&1 || { curl -skf -o anp.zip https://sig.conanp.gob.mx/storage/descargas/files/shape/232-ANP_ITRF08_19162026.zip; python3 -m zipfile -e anp.zip anp; }
