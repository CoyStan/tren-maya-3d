import { addProtocol, AttributionControl, Map as MlMap, NavigationControl, ScaleControl, setWorkerUrl, type LayerSpecification, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { isSmall, latOf, lngOf, mx, my, smooth, state, subscribe, yearOf, type Data } from './core'
import { t } from './i18n'
import { HEROES, graded } from './data/heroes'
import { CAPTURES, type Shot } from './data/captures'
import { CLOUDLESS } from './data/cloudless'
import type { Scene3D } from './three/scene'

setWorkerUrl(workerUrl)
/** Versiones de Esri World Imagery Wayback: fecha de publicacion e identificador WMTS. */
export const WAYBACK: { date: string; id: number }[] = ([['2018-12-14', 23448], ['2019-12-12', 4756], ['2020-12-16', 29260], ['2021-12-21', 26120], ['2022-06-08', 44710], ['2022-12-14', 45134], ['2023-06-29', 47963], ['2023-12-07', 56102], ['2024-06-27', 39767], ['2024-12-12', 16453], ['2025-06-26', 48925], ['2025-12-18', 13192], ['2026-04-30', 49059], ['2026-12-17', 12718]] as [string, number][]).map(([date, id]) => ({ date, id }))
export const LATEST = WAYBACK.at(-1)!.date
const tiles = (id: number) => [`https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${id}/{z}/{y}/{x}`]
/** Ultimo nivel con cobertura completa en el corredor: 17 antes de diciembre de 2022, 18 despues. */
const topZoom = (date: string) => date < '2022-12-14' ? 17 : 18
const wbSource = (id: number, top: number, checked: boolean) => ({ type: 'raster' as const, tiles: checked ? [`wayback://${id}/{z}/{y}/{x}`] : tiles(id), tileSize: 256, maxzoom: top, attribution: ESRI })
/** Indice de teselas de Esri por bloques de 8 x 8. Sin respuesta se da por existente. */
const blocks = new Map<string, Promise<{ data: number[]; location: { left: number; top: number; width: number } } | null>>()
const exists = async (id: number, z: number, y: number, x: number) => {
  const k = `${id}/${z}/${y & ~7}/${x & ~7}`; let b = blocks.get(k); if (!b) { b = fetch(`https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap/${k}/8/8`).then((r) => r.ok ? r.json() : null).catch(() => null); blocks.set(k, b) }
  const r = await b; if (!r?.data || !r.location) { blocks.delete(k); return true } return r.data[(y - r.location.top) * r.location.width + x - r.location.left] !== 0
}
/** Faltan teselas de nivel 17 en versiones antiguas y de 18 y 19 fuera de los sitios: donde no existe, se recorta la del nivel anterior. */
addProtocol('wayback', async ({ url }, ctl) => {
  let [id, z, y, x] = url.slice(10).split('/').map(Number), cut = 0; const by = y, bx = x
  while (z > 16 && cut < 3 && !(await exists(id, z, y, x))) { cut++; z--; y >>= 1; x >>= 1 }
  const res = await fetch(tiles(id)[0].replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x)), { signal: ctl.signal }); if (!res.ok) throw new Error(`wayback ${id}/${z}/${y}/${x}: ${res.status}`); if (!cut) return { data: await res.arrayBuffer() }
  const w = 256 >> cut, m = (1 << cut) - 1; return { data: await createImageBitmap(await res.blob(), (bx & m) * w, (by & m) * w, w, w, { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'high' }) }
})

// --- imagenes del comparador. Valor: fecha de una version de Wayback, 'sitio/fecha' de una captura unica o año de un mosaico Sentinel-2
export const isYear = (v: string) => /^\d{4}$/.test(v), isShot = (v: string) => v.includes('/')
export const shotOf = (v: string): Shot | undefined => { const [s, d] = v.split('/'); return CAPTURES[s]?.shots.find((q) => q.date === d) }
/** El comparador muestra evidencia (captura de un sitio o mosaico anual): la reconstruccion 3D no debe taparla. */
export const evidence = () => !!state.compare && (isYear(state.compare.after) || isShot(state.compare.after))
const terms = (k: string, n: string) => { const y = CLOUDLESS.filter((c) => c.license === k).map((c) => c.year); return `<a href="https://creativecommons.org/licenses/${k}/4.0/" target="_blank" rel="noopener">${n} 4.0</a> (${y.length > 1 ? `${y[0]}-${y.at(-1)}` : y[0]})` }
const EOX = `<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> © <a href="https://eox.at" target="_blank" rel="noopener">EOX</a>, ${terms('by', 'CC BY')}, ${terms('by-nc-sa', 'CC BY-NC-SA')}, Copernicus Sentinel`
export function imagery(v: string) {
  if (isYear(v)) { const c = CLOUDLESS.find((q) => q.year === v); return c ? { id: 's2' + v, source: { type: 'raster' as const, tiles: [`https://tiles.maps.eox.at/wmts/1.0.0/${c.layer}/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg`], tileSize: 256, maxzoom: 14, attribution: EOX } } : null }
  if (isShot(v)) { const q = shotOf(v); return q ? { id: `cap${q.id}-${q.z}`, source: wbSource(q.id, q.z, true) } : null }
  const w = WAYBACK.find((x) => x.date === v); return w ? { id: 'wb' + w.id, source: wbSource(w.id, topZoom(w.date), w.date < '2020') } : null
}
let cuts: Data['cuts'] = []
/** Relieve terrarium con los cortes de la via abiertos y el terreno nivelado bajo los modelos de detalle. Solo se reescriben las teselas que los contienen. */
addProtocol('relieve', async ({ url }, ctl) => {
  const [z, x, y] = url.slice(10).split('/').map(Number), res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, { signal: ctl.signal }), n = 2 ** z
  if (!res.ok) throw new Error(`relieve ${z}/${x}/${y}: ${res.status}`)
  const west = lngOf(x / n), east = lngOf((x + 1) / n), north = latOf(y / n), south = latOf((y + 1) / n), hit = z > 9 && typeof OffscreenCanvas !== 'undefined' && HEROES.some((h) => h.grade && h.lng > west - .004 && h.lng < east + .004 && h.lat > south - .004 && h.lat < north + .004), dig = z > 10 && typeof OffscreenCanvas !== 'undefined' ? cuts.filter((c) => c[0] > west - .002 && c[0] < east + .002 && c[1] > south - .002 && c[1] < north + .002) : []
  if (!hit && !dig.length) return { data: await res.arrayBuffer() }
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = bmp.width, g = new OffscreenCanvas(w, w).getContext('2d', { willReadFrequently: true })!; g.drawImage(bmp, 0, 0); const px = g.getImageData(0, 0, w, w), d = px.data
  const get = (k: number) => d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768, put = (k: number, m: number) => { const v = Math.round((m + 32768) * 256); d[k] = v >> 16; d[k + 1] = (v >> 8) & 255; d[k + 2] = v & 255 }
  if (dig.length) { const cell = (40075016.7 * Math.cos((((north + south) / 2) * Math.PI) / 180)) / n / w, flat = Math.max(60, cell * .8), out = flat + 110, R = Math.ceil(out / cell), low = new Map<number, number>()
    for (const [lng, lat, bed] of dig) { const cx = (mx(lng) * n - x) * w - .5, cy = (my(lat) * n - y) * w - .5; for (let j = Math.max(0, Math.floor(cy) - R); j <= Math.min(w - 1, Math.ceil(cy) + R); j++) for (let i = Math.max(0, Math.floor(cx) - R); i <= Math.min(w - 1, Math.ceil(cx) + R); i++) { const k = (j * w + i) * 4, a = get(k), t = smooth(flat, out, Math.hypot(i - cx, j - cy) * cell), b = bed + (a - bed) * t; if (b < a) low.set(k, Math.min(low.get(k) ?? a, b)) } }
    for (const [k, b] of low) put(k, b) }
  if (hit) for (let j = 0; j < w; j++) { const lat = latOf((y + (j + .5) / w) / n); for (let i = 0; i < w; i++) { const k = (j * w + i) * 4, a = get(k), b = graded(lngOf((x + (i + .5) / w) / n), lat, a); if (b !== a) put(k, b) } }
  return { data: await createImageBitmap(px, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }
})
const ESRI = 'Esri, Vantor, Earthstar Geographics', DEM = { type: 'raster-dem' as const, tiles: ['relieve://{z}/{x}/{y}'], encoding: 'terrarium' as const, tileSize: 256, maxzoom: 12, attribution: 'Mapzen Terrain Tiles' }
const SKY = { 'sky-color': '#a9c7d4', 'horizon-color': '#efe5cf', 'fog-color': '#e9dfc9', 'sky-horizon-blend': .7, 'horizon-fog-blend': .6, 'fog-ground-blend': .82, 'atmosphere-blend': 0 } as const
const raster = (id: string, source: string, visible: boolean): LayerSpecification => ({ id, type: 'raster', source, layout: { visibility: visible ? 'visible' : 'none' }, paint: { 'raster-saturation': -.1, 'raster-contrast': .04, 'raster-brightness-max': .97, 'raster-fade-duration': 350 } })
/** Version publicada mas reciente a la fecha t. */
export const releaseAt = (t: number) => WAYBACK.findLast((w) => yearOf(w.date) <= t + .001) ?? WAYBACK[0]
const wanted = () => state.compare ? state.compare.after : state.base === 'actual' ? LATEST : state.base === '2019' ? '2019-12-12' : state.base === 'sync' ? releaseAt(state.t).date : ''
const SERIF = ['TrenSerif'], SANS = ['TrenSans']

function style(data: Data): StyleSpecification {
  const routes = { type: 'FeatureCollection' as const, features: data.paths.map((p) => ({ type: 'Feature' as const, properties: { id: p.id }, geometry: { type: 'LineString' as const, coordinates: Array.from({ length: Math.ceil(p.n / 6) }, (_, i) => { const j = Math.min(p.n - 1, i * 6); return [p.x[j] * 360 - 180, (Math.atan(Math.exp(Math.PI * (1 - 2 * p.y[j]))) * 360) / Math.PI - 90] }) } })) }
  const stations = { type: 'FeatureCollection' as const, features: data.stations.map((s) => ({ type: 'Feature' as const, properties: { id: s.id, name: s.name.replace(' (Champotón)', ''), big: s.kind === 'estacion' ? 1 : 0, open: yearOf(s.open), rank: ['palenque', 'merida-teya', 'cancun-aeropuerto', 'tulum', 'campeche', 'chetumal-aeropuerto', 'chichen-itza', 'xpujil', 'escarcega', 'playa-del-carmen', 'valladolid', 'felipe-carrillo-puerto'].includes(s.id) ? 0 : s.kind === 'estacion' ? 1 : 2 }, geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] } })) }
  const seas = {
    type: 'FeatureCollection' as const,
    features: ([['gulf', -91.4, 20.9], ['caribbean', -86.25, 19.35]] as const).map(([id, x, y]) => ({
      type: 'Feature' as const,
      properties: {
        es: t(`sea.${id}`, undefined, 'es'),
        yua: t(`sea.${id}`, undefined, 'yua'),
        en: t(`sea.${id}`, undefined, 'en'),
        pt: t(`sea.${id}`, undefined, 'pt'),
      },
      geometry: { type: 'Point' as const, coordinates: [x, y] },
    })),
  }
  const parks = { type: 'FeatureCollection' as const, features: data.anp.features.map((f) => ({ type: 'Feature' as const, properties: { name: f.properties!.name }, geometry: { type: 'Point' as const, coordinates: [f.properties!.lng, f.properties!.lat] } })) }
  const open = ['<=', ['get', 'open'], ['global-state', 't']] as any
  return {
    version: 8, state: { t: { default: state.t } }, sky: SKY as any,
    sources: {
      dem: DEM, relief: { ...DEM }, papel: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, gfw: { type: 'raster', tiles: [gfwUrl()], tileSize: 256, maxzoom: 12, minzoom: 3, attribution: 'Hansen/UMD/Google/USGS/NASA, Global Forest Watch' },
      ...Object.fromEntries(WAYBACK.map((w) => ['wb' + w.id, imagery(w.date)!.source])),
      anp: { type: 'geojson', data: data.anp, attribution: 'CONANP' }, parks: { type: 'geojson', data: parks }, karst: { type: 'geojson', data: data.karst }, cenotes: { type: 'geojson', data: data.cenotes }, states: { type: 'geojson', data: data.states }, routes: { type: 'geojson', data: routes, attribution: '© OpenStreetMap' }, stations: { type: 'geojson', data: stations }, seas: { type: 'geojson', data: seas },
    },
    layers: [
      { id: 'fondo', type: 'background', paint: { 'background-color': '#ece4d2' } },
      { id: 'papel-relieve', type: 'hillshade', source: 'relief', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': .8, 'hillshade-shadow-color': '#8d7c5f', 'hillshade-highlight-color': '#fffaf0', 'hillshade-accent-color': '#c9b995', 'hillshade-illumination-direction': 315 } },
      { id: 'papel-bosque', type: 'fill', source: 'papel', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], layout: { visibility: 'none' }, paint: { 'fill-color': '#b9c4a0', 'fill-opacity': .45 } },
      { id: 'papel-agua', type: 'fill', source: 'papel', 'source-layer': 'water', layout: { visibility: 'none' }, paint: { 'fill-color': '#b9d0cd' } },
      { id: 'papel-vias', type: 'line', source: 'papel', 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false], layout: { visibility: 'none' }, paint: { 'line-color': '#fffdf6', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .6, 14, 5] } },
      ...WAYBACK.map((w) => raster('wb' + w.id, 'wb' + w.id, w.date === wanted())),
      { id: 'mar', type: 'fill', source: 'papel', 'source-layer': 'water', maxzoom: 10, filter: ['==', ['get', 'class'], 'ocean'], paint: { 'fill-color': '#1f5666', 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6.9, .8, 9.6, 0] } },
      { id: 'estados', type: 'line', source: 'states', paint: { 'line-color': '#fff6e2', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, .7, 10, 1.4], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, .5, 11, .25, 13, 0], 'line-dasharray': [3, 2] } },
      { id: 'gfw', type: 'raster', source: 'gfw', layout: { visibility: 'none' }, paint: { 'raster-opacity': .95, 'raster-resampling': 'nearest', 'raster-hue-rotate': 18, 'raster-saturation': .35 } },
      { id: 'anp-fill', type: 'fill', source: 'anp', layout: { visibility: 'none' }, paint: { 'fill-color': '#7fc28e', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, .34, 13, .2, 16, .05] } },
      { id: 'anp-line', type: 'line', source: 'anp', layout: { visibility: 'none' }, paint: { 'line-color': '#c9f0c4', 'line-width': 1.4 } },
      { id: 'karst-fill', type: 'fill', source: 'karst', layout: { visibility: 'none' }, paint: { 'fill-color': '#39c3cf', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, .28, 13, .18, 15.5, 0] } },
      { id: 'karst-line', type: 'line', source: 'karst', layout: { visibility: 'none' }, paint: { 'line-color': '#b8f3f3', 'line-width': 1.1, 'line-dasharray': [2, 2] } },
      { id: 'cenotes', type: 'circle', source: 'cenotes', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 1.6, 11, 3.4, 15, 7], 'circle-color': ['match', ['get', 'kind'], 'cueva', '#123c4a', '#22b8c4'], 'circle-stroke-color': '#e9ffff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 7, .5, 12, 1.4] } },
      { id: 'ruta-guia', type: 'line', source: 'routes', maxzoom: 11, layout: { visibility: 'none' }, paint: { 'line-color': '#fffaf0', 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, .85, 11, 0] } },
      { id: 'ruta-toque', type: 'line', source: 'routes', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 } },
      { id: 'estacion-punto', type: 'circle', source: 'stations', paint: { 'circle-pitch-alignment': 'map', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['case', ['==', ['get', 'rank'], 0], 4, 2.6], 11, 6.5, 14, 0], 'circle-color': ['case', open, '#fffaf0', '#6b6252'], 'circle-stroke-color': ['case', open, '#0b6a66', '#efe4cb'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 1.6, 12, 2.6, 14, 0] } },
      { id: 'mares', type: 'symbol', source: 'seas', maxzoom: 9, layout: { 'text-field': ['get', state.lang], 'text-font': SERIF, 'text-size': 17, 'text-letter-spacing': .22 }, paint: { 'text-color': '#d9ecee', 'text-opacity': .75 } },
      { id: 'anp-nombre', type: 'symbol', source: 'parks', minzoom: 7, layout: { visibility: 'none', 'text-field': ['get', 'name'], 'text-font': SERIF, 'text-size': 13, 'text-max-width': 9 }, paint: { 'text-color': '#e5ffe2', 'text-halo-color': '#143524', 'text-halo-width': 1.4 } },
      { id: 'cenote-nombre', type: 'symbol', source: 'cenotes', minzoom: 12.5, layout: { visibility: 'none', 'text-field': ['get', 'name'], 'text-font': SANS, 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top' }, paint: { 'text-color': '#e4ffff', 'text-halo-color': '#0b3440', 'text-halo-width': 1.3 } },
      { id: 'estacion-nombre', type: 'symbol', source: 'stations', layout: { 'symbol-sort-key': ['get', 'rank'], 'text-field': ['get', 'name'], 'text-font': SERIF, 'text-size': ['interpolate', ['linear'], ['zoom'], 6, ['case', ['==', ['get', 'rank'], 0], 14.5, 11.5], 12, 17], 'text-variable-anchor': ['top-left', 'bottom-left', 'top-right', 'left', 'right'], 'text-radial-offset': ['interpolate', ['linear'], ['zoom'], 6, .55, 13, 1.1, 15, 3.4], 'text-padding': 5, 'text-justify': 'auto' }, paint: { 'text-color': '#fffaf0', 'text-halo-color': 'rgba(24,20,12,.82)', 'text-halo-width': 1.5, 'text-opacity': ['step', ['zoom'], ['case', ['==', ['get', 'rank'], 0], 1, 0], 7.4, ['case', ['<', ['get', 'rank'], 2], 1, 0], 8.4, 1, 16.6, 0] } },
    ],
  }
}
const gfwUrl = () => { const [a, b] = state.gfwYear ? [state.gfwYear, state.gfwYear] : [2019, 2025]; return `https://tiles.globalforestwatch.org/umd_tree_cover_loss/v1.13/dynamic/{z}/{x}/{y}.png?start_year=${a}&end_year=${b}&tree_cover_density_threshold=30&render_type=true_color` }

export function createMap(el: HTMLElement, data: Data, view: { center: [number, number]; zoom: number; pitch: number; bearing: number }) {
  cuts = data.cuts
  const map = new MlMap({ container: el, style: style(data), ...view, minZoom: 5.2, maxZoom: 21.5, maxPitch: 82, maxBounds: isSmall() ? [[-98, 12], [-80.5, 27]] : [[-98, 13.5], [-80.5, 25.5]], attributionControl: false, canvasContextAttributes: { antialias: true, powerPreference: 'high-performance' }, pixelRatio: Math.min(devicePixelRatio, 2), fadeDuration: 250, hash: false })
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right'); map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right'); map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-right')
  return map
}
export function attach(map: MlMap, scene: Scene3D) {
  map.setTerrain({ source: 'dem', exaggeration: 1 }); map.addLayer(scene, 'mares')
  let shown: string | null = null, timer = 0; const extra = new Set<string>() // capas creadas para el comparador
  const vis = (id: string, on: boolean) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  const base = () => {
    const w = wanted(), raw = evidence(); vis('tren3d', !raw); vis('ruta-guia', raw && isYear(w)); if (w === shown) return; const prev = shown; shown = w
    for (const id of ['papel-relieve', 'papel-bosque', 'papel-agua', 'papel-vias']) vis(id, !w); vis('mar', !!w && !isYear(w)); for (const id of ['estacion-nombre', 'mares']) { map.setPaintProperty(id, 'text-color', w ? (id === 'mares' ? '#d9ecee' : '#fffaf0') : id === 'mares' ? '#4b7470' : '#28221a'); if (id !== 'mares') map.setPaintProperty(id, 'text-halo-color', w ? 'rgba(24,20,12,.82)' : 'rgba(250,246,236,.95)') } map.setPaintProperty('estados', 'line-color', w ? '#fff6e2' : '#a8977a')
    const im = imagery(w); if (im) { if (!map.getLayer(im.id)) { map.addSource(im.id, im.source); map.addLayer(raster(im.id, im.id, true), 'mar'); extra.add(im.id) } map.moveLayer(im.id, 'mar'); vis(im.id, true) } clearTimeout(timer)
    const clean = () => { const keep = shown ? imagery(shown)?.id : ''; WAYBACK.forEach((x) => { if ('wb' + x.id !== keep) vis('wb' + x.id, false) }); for (const id of extra) if (id !== keep) { map.removeLayer(id); map.removeSource(id); extra.delete(id) } }; if (w && prev) timer = window.setTimeout(clean, 1600); else clean() // la version previa permanece debajo mientras llegan las teselas nuevas
  }
  const layers = () => { vis('gfw', state.layers.gfw); for (const l of ['anp-fill', 'anp-line', 'anp-nombre']) vis(l, state.layers.anp); for (const l of ['karst-fill', 'karst-line', 'cenotes', 'cenote-nombre']) vis(l, state.layers.karst) }
  const seas = () => map.setLayoutProperty('mares', 'text-field', ['get', state.lang])
  let lastT = -1; subscribe((c) => {
    if (c.has('t') || c.has('base') || c.has('compare')) base(); if (c.has('layers')) layers(); if (c.has('gfwYear')) (map.getSource('gfw') as any).setTiles([gfwUrl()])
    if (c.has('t')) { const cut = data(state.t); if (cut !== lastT) { lastT = cut; map.setGlobalStateProperty('t', state.t) } }
    if (c.has('lang')) seas(); map.triggerRepaint()
  })
  const data = (t: number) => [2023.9, 2023.97, 2024.1, 2024.6, 2024.9].filter((x) => t > x).length
  map.setGlobalStateProperty('t', state.t); layers(); base(); seas()
}

/** Mapa ANTES del comparador: solo imagen y relieve, sincronizado con el principal. */
export class Before {
  map: MlMap | null = null; id = ''; private sync = () => { const m = this.main; this.map?.jumpTo({ center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch(), padding: m.getPadding() }) }
  constructor(private main: MlMap, private el: HTMLElement) {}
  show(v: string): void {
    const w = imagery(v)!, src = w.source
    if (!this.map) { const m = this.main; this.map = new MlMap({ container: this.el, interactive: false, attributionControl: false, center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch(), maxPitch: 82, minZoom: 5.2, maxZoom: 21.5, pixelRatio: Math.min(devicePixelRatio, 2), style: { version: 8, sky: SKY as any, sources: { dem: DEM, antes: src }, terrain: { source: 'dem', exaggeration: 1 }, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#ece4d2' } }, raster('antes', 'antes', true)] } }); this.main.on('move', this.sync) }
    else if (w.id !== this.id && this.map.isStyleLoaded()) { this.map.removeLayer('antes'); this.map.removeSource('antes'); this.map.addSource('antes', src); this.map.addLayer(raster('antes', 'antes', true)) } else if (w.id !== this.id) { this.hide(); return this.show(v) }
    this.id = w.id; this.sync()
  }
  hide() { this.main.off('move', this.sync); this.map?.remove(); this.map = null; this.id = ''; this.el.replaceChildren() }
}

let config: Promise<Record<string, { metadataLayerUrl: string }>> | null = null
const cache = new Map<string, string>()
/** Fechas reales de captura (no de publicacion) de la imagen en un punto, segun el servicio de metadatos de Esri. En algunas versiones de 2019 devuelve dos y no dice cual se ve. */
export async function captureDates(v: string, lng: number, lat: number, zoom: number): Promise<string[]> {
  const q = shotOf(v), w = q ? { id: q.id, top: q.z } : { id: WAYBACK.find((x) => x.date === v)?.id, top: topZoom(v) }; if (!w.id || zoom < 10) return []
  const layer = 23 - Math.round(Math.min(w.top, Math.max(10, zoom + 1))), key = [w.id, layer, lng.toFixed(3), lat.toFixed(3)].join(); if (cache.has(key)) return JSON.parse(cache.get(key)!)
  try {
    config ??= fetch('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json').then((r) => r.json()); const url = (await config)[w.id].metadataLayerUrl
    const q = new URLSearchParams({ f: 'json', geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'SRC_DATE2', returnGeometry: 'false' })
    const f = (await (await fetch(`${url}/${layer}/query?${q}`)).json()).features as { attributes: { SRC_DATE2: number | null } }[], out = [...new Set(f.flatMap((x) => x.attributes.SRC_DATE2 ? new Date(x.attributes.SRC_DATE2).toISOString().slice(0, 10) : []))].sort(); cache.set(key, JSON.stringify(out)); return out
  } catch { return [] }
}
