# Metodología

Cómo se obtuvo cada dato, qué es medición y qué es interpretación. [English summary](#english-summary) al final.

## 1. Trazo y estaciones

El eje sale de siete relaciones de OpenStreetMap, 16306076 a 16306082. `pipeline/01_route.py` arma un grafo con las vías reales y toma el camino más corto que pasa, en orden, por las estaciones de cada tramo. Ninguna geometría se dibujó a mano.

| Tramo | Eje medido en OSM (km) | Longitud oficial (km) |
|---|---:|---:|
| 1 · Palenque a Escárcega | 226.2 | 226 |
| 2 · Escárcega a Calkiní | 240.9 | 234 |
| 3 · Calkiní a Izamal | 142.5 | 159 |
| 4 · Izamal a Cancún | 245.6 | 239 |
| 5 · Cancún a Tulum | 112.0 | 111 |
| 6 · Tulum a Chetumal | 252.6 | 255.8 |
| 7 · Chetumal a Escárcega | 273.5 | 254.5 |
| **Total** | **1,493.4** | **1,554** |

Las cifras no coinciden por dos motivos. El eje no suma laderos, patios ni segundas vías, y los límites entre tramos no siempre caen en la misma estación. Las longitudes oficiales por tramo tampoco suman 1,554 km: provienen de documentos de fechas distintas.

La cuenta oficial es de 34 puntos de servicio: 20 estaciones y 14 paraderos.

## 2. Fechas y etapas de obra

La línea de tiempo muestra cinco etapas por kilómetro: trazo, desmonte, terraplén o viaducto, vía y operación.

- **Apertura**: documentada. Procede de comunicados y prensa fechada.
- **Desmonte**: año en que Hansen detecta más pérdida arbórea en ese kilómetro, a 60 m o menos del eje. Sin señal clara, se usa una ventana editorial por tramo. **El momento dentro del año es ilustrativo**: Hansen solo informa el año. La fecha se ajusta para no salir de la ventana del tramo ni rebasar la apertura.
- **Terraplén y vía**: **interpolados** al 32% y al 68% del lapso entre desmonte y apertura.

Las etapas intermedias son una ayuda visual, no un registro de obra. El kilometraje por etapa que aparece junto a la línea de tiempo hereda esa limitación.

## 3. Imágenes satelitales

### Esri World Imagery Wayback

Cada versión tiene una fecha de **publicación**, distinta de la fecha de **captura**. Una versión publicada en 2019 puede mostrar una imagen de 2015. El comparador consulta los metadatos de Esri para el centro de la vista y muestra ambas fechas.

Ejemplo medido en el Tramo 5 Sur, latitud 20.405: la versión del 16 de diciembre de 2020 muestra una captura del 7 de diciembre de 2019, y la del 17 de diciembre de 2026, una del 31 de diciembre de 2023.

La resolución también varía. Las versiones anteriores a diciembre de 2022 llegan al nivel 17 en casi todo el corredor; las posteriores, al 18. Donde falta una tesela de 2018 o 2019 se amplía la del nivel anterior.

### Sentinel-2

Nueve sitios con tres escenas cada uno. `pipeline/04_sentinel.py` elige la escena con menos nubes **dentro del recuadro**, no en la escena completa.

Para cada fecha se calcula el NDVI mediano a 20 m o menos del eje y en una franja de referencia de 500 a 1,000 m. La referencia separa el efecto de la obra del efecto de la temporada. En la selva del Tramo 5 Sur:

| Fecha | NDVI en el eje | NDVI de referencia |
|---|---:|---:|
| 3 de diciembre de 2019 | 0.957 | 0.952 |
| 1 de mayo de 2023 | 0.126 | 0.762 |
| 30 de enero de 2026 | 0.142 | 0.898 |

Las imágenes tienen ajuste de tono para que se lean bien. El NDVI se calcula con los datos originales. Identificador, enlace y nubosidad de cada escena están en `public/data/satellite_evidence.json`.

## 4. Pérdida de cobertura arbórea

`pipeline/02_corridor.py` cuenta los píxeles de Hansen/UMD v1.13 dentro de franjas de 50, 100, 250 y 1,000 m a cada lado del eje. Un píxel cuenta si tenía 30% o más de dosel en 2000 y registró pérdida.

Pérdida de 2019 a 2025 a 100 m por lado:

| Tramo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Hectáreas | 547 | 1,166 | 577 | 659 | 1,081 | 2,084 | 1,841 | 7,955 |

**Límites de la medición**

- La pérdida no se atribuye solo al tren. Incluye incendios, agricultura, urbanización y otras obras.
- La franja incluye pérdidas ajenas a la vía y excluye bancos de material y caminos alejados.
- Hansen no distingue selva de plantaciones ni mide la recuperación posterior.
- Desde 2015 el algoritmo detecta mejor la pérdida, así que comparar con años previos exige cautela.

## 5. Cifras que no miden lo mismo

El panel de cobertura arbórea pone tres tipos de cifra lado a lado:

1. **Oficial**: superficie forestal declarada en una manifestación de impacto o autorizada por SEMARNAT.
2. **Independiente**: superficie transformada que CCMSS, SICAMFOR o CartoCrítica identificaron en imágenes.
3. **Propia**: pérdida de dosel dentro de una franja fija.

La diferencia entre ellas no equivale por sí sola a una irregularidad ni a un error. Los periodos y los límites también difieren. Donde no encontramos una cifra pública, el panel dice «sin dato».

Las cifras del INAH por tramo tienen fechas de corte distintas y no deben sumarse. El balance final de marzo de 2026 se cita aparte.

## 6. Áreas protegidas y karst

Los polígonos son los oficiales de CONANP (232 áreas federales, 2026), simplificados para la web. Kilómetros del eje dentro de cada una, con sus límites actuales:

| Área | km |
|---|---:|
| Balam Kú | 51.0 |
| Calakmul | 10.8 |
| Los Petenes | 7.7 |
| Wanha' | 5.0 |
| Cañón del Usumacinta | 4.8 |
| Felipe Carrillo Puerto | 0.8 |

Algunas áreas se decretaron o ampliaron durante la obra. Balam Kú pasó a ser federal en agosto de 2023.

La zona kárstica es una envolvente de los accesos a cuevas y cenotes registrados en OSM. **No representa la extensión real de los sistemas subterráneos.** El sitio no publica coordenadas de cavernas sensibles.

## 7. Modelos 3D

Los 22 modelos se generan con código en `pipeline/models/` y se comprimen con Meshopt. Sus dimensiones parten de documentos de obra y de la planta visible en ortofoto.

| Modelo | Base | Interpretación |
|---|---|---|
| Tren X'Trapolis | Composición y colores publicados | Detalles de cabina e interior |
| Palenque, Teya, Chichén Itzá, Cancún | Planta en ortofoto y fotografías | Alturas y piezas menores |
| Tulum | Diseño publicado por Aidia Studio | Interpretación de ese diseño |
| Otras 29 estaciones | Un modelo tipo orientado a la vía | **No reproducen cada edificio** |
| Puente Boca del Cerro | Armadura de 220 m, claros de 30, 160 y 30 m | Rasante a 17.4 m sobre el agua |
| Puente de 1950 | Arco visible en fotografía e imagen | Secciones de las piezas |
| Viaducto kárstico | Pilotes y trabes del Tramo 5 Sur | **Cenote ilustrativo**; gálibo de 12.6 m |
| Monumentos | Dimensiones arqueológicas publicadas | Erosión y acabados |

**Otras convenciones de la escena**

- De lejos, trenes y edificios se dibujan ampliados. Recuperan su escala al acercarse.
- El relieve procede de un modelo global con celdas de unos 30 m. La altura del terraplén es aproximada.
- La posición, la frecuencia y la velocidad de los trenes son simuladas. No reflejan el horario real.

## 8. Precisiones

- El puente ferroviario nuevo de Boca del Cerro es una **armadura metálica**. El arco que aparece en muchas fotografías es el puente de 1950.
- Al 22 de diciembre de 2026 el transporte de carga no opera. Su inicio se reprogramó para enero de 2027.
- Varios documentos oficiales se consultaron en copias alojadas por terceros. `SOURCES.md` lo indica en cada caso.

## English summary

- **Alignment**: shortest path over real OpenStreetMap tracks through each section's stations. The measured axis is 1,493.4 km against an official 1,554 km, because sidings, yards and second tracks are excluded.
- **Dates**: opening dates are documented. Clearing dates come from the Hansen loss peak, or from an editorial window where the signal is unclear. The position within the year is illustrative. Embankment and track stages are interpolated and serve only as a visual aid.
- **Imagery**: Esri release dates differ from capture dates, and the comparator shows both. Sentinel-2 scenes were chosen for low cloud inside each frame, and NDVI is compared against a reference band 500 to 1,000 m away.
- **Tree-cover loss**: Hansen/UMD v1.13, canopy of 30% or more, inside fixed bands. About 7,955 ha within 100 m of each side from 2019 to 2025. This includes fire, farming and other works, so it cannot be attributed to the railway alone.
- **Comparing figures**: official, independent and own figures measure different things over different periods. A gap between them is not by itself evidence of wrongdoing or error.
- **Models**: 29 of the 34 stations use one generic model. The cenote under the viaduct is illustrative. The karst overlay is an envelope of mapped entrances, not the true extent of the caves. Train positions and speeds are simulated.
