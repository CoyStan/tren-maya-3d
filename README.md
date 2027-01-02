# Tren Maya 3D

**Cronología satelital y reconstrucción 3D, 2018 a 2026** · Parte de México 3D

[Español](#español) · [English](#english) · [Metodología](docs/METHODOLOGY.md) · [Fuentes](docs/SOURCES.md)

![Vista general del circuito](docs/img/circuito.jpg)

## Español

Un mapa 3D del circuito completo del Tren Maya. Muestra qué se construyó, cuándo y dónde, con imágenes satelitales fechadas, modelos 3D de las obras principales y las cifras de cada fuente una junto a la otra.

El proyecto no toma postura a favor ni en contra. Cada cifra lleva fuente, fecha, método y alcance.

### Qué incluye

- **Línea de tiempo** de diciembre de 2018 a diciembre de 2026, con reproducción a cuatro velocidades y cinco etapas por kilómetro.
- **Recorrido** en seis capítulos, con fecha, cámara y comparación propias.
- **Comparador** antes y después en cualquier punto, sobre 14 versiones de Esri Wayback. Indica la fecha de captura, que suele ser anterior a la de publicación.
- **Trenes en movimiento** y cámara de seguimiento.
- **Siete tramos y 34 estaciones** con ficha, fuentes y pérdida arbórea por año.
- **Evidencia satelital** de diez sitios: 85 capturas únicas de alta resolución, con su fecha real de adquisición, tras revisar las 200 versiones de Esri Wayback. Incluye tres escenas Sentinel-2 con NDVI por sitio.
- **Península año por año** con los mosaicos Sentinel-2 cloudless de EOX: 2016 y de 2018 a 2025.
- **Capas** de pérdida arbórea por año, áreas naturales protegidas y accesos kársticos.
- **12 modelos de detalle** hechos en Blender: tren, viaducto, puente, cinco estaciones y cuatro monumentos. Se abren desde «Modelos 3D» o con un toque en el mapa. Cada ficha distingue lo construido de lo interpretado.
- **9 modelos genéricos** para vía, terraplén, viaducto y las demás estaciones. En total, 21 archivos GLB y 12.8 MB, con los de detalle cargados después de la primera vista.
- Español e inglés, escritorio y móvil.

| Viaducto sobre karst, Tramo 5 Sur | Estación Mérida Teya |
|---|---|
| ![Viaducto](docs/img/viaducto.jpg) | ![Teya](docs/img/teya.jpg) |

### Ejecutar

Requiere Node 22 o posterior y conexión a internet: las imágenes y el relieve se cargan en vivo.

```bash
npm install
npm run dev        # desarrollo
npm run build      # comprueba tipos y compila en dist/
npm run preview    # sirve dist/ en http://127.0.0.1:4173
```

Para GitHub Pages: `VITE_BASE=/tren-maya-3d/ npm run build`. El flujo `.github/workflows/pages.yml` lo hace en cada envío a `main`, una vez que Pages use «GitHub Actions» como origen.

### Arquitectura

TypeScript y Vite, sin framework de interfaz ni servidor.

| Ruta | Contenido |
|---|---|
| `src/data/content.ts` | Todo el contenido editorial y sus fuentes, en español e inglés |
| `src/data/captures.ts`, `src/data/cloudless.ts` | Capturas únicas por sitio y mosaicos anuales, generados por `pipeline/` |
| `src/data/heroes.ts` | Posición, rumbo, cámara y nota de cada modelo de detalle |
| `src/core.ts` | Estado, geometría del eje y fechas por kilómetro |
| `src/map.ts` | MapLibre: imágenes, relieve, capas y comparador |
| `src/three/` | Capa de Three.js: obra, estaciones, trenes y sombras |
| `src/ui/` | Interfaz y gráficas |
| `src/visit.ts` | En un teléfono: volver a abrir el mapa si pierde los gráficos, y cerrar con Atrás lo que está abierto |
| `public/data/` | Datos procesados que usa el sitio |
| `pipeline/` | Scripts que generan los datos y los modelos |

### Enlaces directos

Los parámetros van después de `#` y se separan con `&`.

| Parámetro | Ejemplo | Efecto |
|---|---|---|
| `cap` | `cap=3` | Abre un capítulo, de 1 a 6 |
| `t` | `t=2023.5` | Fecha en años decimales |
| `v` | `v=-91.491,17.427,16.5,60,150` | Longitud, latitud, zoom, inclinación y rumbo |
| `cmp` | `cmp=2019-12-12,2026-12-17` | Abre el comparador. También acepta capturas de un sitio, `cmp=cancun/2015-04-25,cancun/2024-11-05`, o años de Sentinel-2, `cmp=2016,2025` |
| `tren` | `tren=-88.0,20.75` | Sigue un tren desde ese punto |
| `modelo` | `modelo=estacion_palenque` | Vuela a un modelo de detalle, con el nombre de su archivo en `public/models/blender/` |
| `panel` | `panel=cobertura` | `tramos`, `modelos`, `evidencia`, `cobertura` o `fuentes` |
| `tramo` | `panel=tramos&tramo=6` | Ficha de un tramo |
| `base` | `base=papel` | `sync`, `actual`, `2019` o `papel` |
| `capas` | `capas=gfw,anp,karst` | Activa superposiciones |
| `lang` | `lang=en` | Inglés |

### Ampliar

- **Agregar una fuente o una cifra**: añade la entrada a `SOURCES` en `src/data/content.ts` y cita su clave.
- **Actualizar las capturas únicas**: ejecuta `pipeline/05_wayback.py`, que reescribe `src/data/captures.ts`. Para los mosaicos anuales, `pipeline/06_cloudless.py`.
- **Editar modelos genéricos**: cambia `pipeline/models/*.mjs` y ejecuta `npm run models`.
- **Cambiar un modelo de detalle**: reemplaza su GLB en `public/models/blender/`, ajusta su entrada en `src/data/heroes.ts` y ejecuta `npm run models` para actualizar el inventario.
- **Regenerar datos**: `pip install -r pipeline/requirements.txt`, luego los scripts de `pipeline/` en orden numérico. La descarga inicial ocupa unos 1.2 GB.

## English

A 3D map of the full Tren Maya loop. It shows what was built, when and where, using dated satellite imagery, 3D models of the main works, and each source's figures side by side.

The project takes no position for or against. Every figure carries its source, date, method and scope.

### What is inside

- **Timeline** from December 2018 to December 2026, with four playback speeds and five stages per kilometre.
- **Story** in six chapters, each with its own date, camera and comparison.
- **Before and after comparator** anywhere on the map, over 14 Esri Wayback releases. It shows the capture date, which is usually earlier than the release date.
- **Moving trains** and a chase camera.
- **Seven sections and 34 stations**, with facts, sources and yearly tree-cover loss.
- **Satellite evidence** for ten sites: 85 distinct high-resolution captures with their real acquisition dates, after checking all 200 Esri Wayback releases. Each site also has three Sentinel-2 scenes with NDVI.
- **The peninsula year by year** with EOX Sentinel-2 cloudless mosaics: 2016 and 2018 to 2025.
- **Overlays** for yearly tree-cover loss, protected areas and karst entrances.
- **12 detailed models** made in Blender: train, viaduct, bridge, five stations and four monuments. Open them from "3D models" or by tapping the map. Each card separates what was built from what is interpreted.
- **9 generic models** for track, embankment, viaduct and the other stations. In all, 21 GLB files and 12.8 MB, with the detailed ones loading after the first view.
- Spanish and English, desktop and mobile.

### Run

Needs Node 22 or later and an internet connection: imagery and terrain load live.

```bash
npm install
npm run dev        # development
npm run build      # type-check and build to dist/
npm run preview    # serve dist/ at http://127.0.0.1:4173
```

For GitHub Pages: `VITE_BASE=/tren-maya-3d/ npm run build`. The workflow in `.github/workflows/pages.yml` does this on every push to `main`, once Pages is set to use GitHub Actions.

### Architecture and extension

TypeScript and Vite, with no UI framework and no server. The tables above list the folders and the link parameters.

- **Add a source or a figure**: add the entry to `SOURCES` in `src/data/content.ts` and cite its key.
- **Refresh the unique captures**: run `pipeline/05_wayback.py`, which rewrites `src/data/captures.ts`. For the yearly mosaics, run `pipeline/06_cloudless.py`.
- **Edit generic models**: change `pipeline/models/*.mjs` and run `npm run models`.
- **Replace a detailed model**: swap its GLB in `public/models/blender/`, adjust its entry in `src/data/heroes.ts` and run `npm run models` to refresh the inventory.
- **Rebuild the data**: `pip install -r pipeline/requirements.txt`, then run the `pipeline/` scripts in numeric order. The first download takes about 1.2 GB.

## Licencias / Licenses

Código / code: [MIT](LICENSE). Modelos / models: CC BY 4.0. Datos / data: la licencia de cada fuente, detallada en / each source's license, listed in [docs/SOURCES.md](docs/SOURCES.md).
