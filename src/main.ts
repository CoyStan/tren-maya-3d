import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/source-serif-4/wght-italic.css'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LngLat } from 'maplibre-gl'
import './style.css'
import { keepGraphics, lastVisit } from './visit'
import { CHAPTERS } from './data/content'
import { heroOf, toGeo } from './data/heroes'
import { C, T0, T1, clamp, isSmall, latOf, lngOf, loadData, set, state, subscribe, yearOf } from './core'
import { LATEST, attach, createMap, imagery } from './map'
import { Scene3D } from './three/scene'
import { HOME, covered, fitZoom, mountUI, type View } from './ui/ui'

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
async function start() {
  const data = await loadData(); await Promise.all(['16px TrenSerif', '16px TrenSans', '16px "Source Serif 4 Variable"'].map((f) => document.fonts.load(f)))
  const prev = lastVisit(), q = new URLSearchParams(prev ? '' : location.hash.slice(1)), v = q.get('v')?.split(',').map(Number)
  if (prev) Object.assign(state, prev.state, { follow: false }) // el telefono le quito los graficos: vuelve como estaba, no como dice el enlace
  if (q.has('t')) state.t = clamp(+q.get('t')!, T0, T1); if (q.get('lang') === 'en') state.lang = 1; if (q.has('base')) state.base = q.get('base') as typeof state.base; if (q.has('panel')) state.panel = q.get('panel')!; if (q.has('tramo')) state.tramo = +q.get('tramo')!
  for (const k of q.get('capas')?.split(',') ?? []) if (k in state.layers) state.layers[k as keyof typeof state.layers] = true
  const view = prev?.view ?? (v?.length === 5 ? { center: [v[0], v[1]] as [number, number], zoom: v[2], pitch: v[3], bearing: v[4] } : HOME()), map = createMap(document.getElementById('map')!, data, view), scene = new Scene3D(data)
  await new Promise<void>((r) => map.once('style.load', () => r())); attach(map, scene)

  // --- camara de seguimiento: orbita alrededor del tren, con arrastre y rueda
  const orbit = { az: 146, el: 12, dist: isSmall() ? 150 : 105, head: NaN }, canvas = map.getCanvas(), handlers = [map.dragPan, map.dragRotate, map.scrollZoom, map.touchZoomRotate, map.touchPitch, map.doubleClickZoom, map.keyboard]
  let drag: [number, number] | null = null
  canvas.addEventListener('pointerdown', (e) => { if (state.follow) drag = [e.clientX, e.clientY] }); addEventListener('pointerup', () => (drag = null))
  addEventListener('pointermove', (e) => { if (!drag || !state.follow) return; orbit.az += (e.clientX - drag[0]) * .3; orbit.el = clamp(orbit.el + (e.clientY - drag[1]) * .12, 5, 65); drag = [e.clientX, e.clientY] })
  canvas.addEventListener('wheel', (e) => { if (state.follow) { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * .001), 45, 900) } }, { passive: false })
  const chase = (dt: number) => {
    const p = scene.followPose(); if (!p) return; const h = (Math.atan2(p.dx, -p.dy) * 180) / Math.PI; if (Number.isNaN(orbit.head)) orbit.head = h; orbit.head += (((h - orbit.head + 540) % 360) - 180) * Math.min(1, dt * 2.2)
    const a = ((orbit.head + 180 - orbit.az) * Math.PI) / 180, e = (orbit.el * Math.PI) / 180, m = 1 / C / Math.cos((latOf(p.y) * Math.PI) / 180), back = 34, tx = p.x - p.dx * back * m, ty = p.y - p.dy * back * m, r = orbit.dist * Math.cos(e)
    const o = map.calculateCameraOptionsFromTo(new LngLat(lngOf(tx + Math.sin(a) * r * m), latOf(ty - Math.cos(a) * r * m)), p.z + 3 + orbit.dist * Math.sin(e), new LngLat(lngOf(tx), latOf(ty)), p.z + 3); map.jumpTo(o)
  }
  const follow = (on: boolean, next = false, at?: [number, number], pick = -1) => {
    if (on) { const c = at ?? (map.getCenter().toArray() as [number, number]); if (pick >= 0) scene.follow = pick; else if (next) { let i = scene.follow; do i = (i + 1) % scene.trains.length; while (state.t < scene.trains[i].open && i !== scene.follow); scene.follow = i } else { if (state.t < 2023.96) set({ t: T1 }); scene.follow = scene.nearestTrain(...c); if (at) scene.stage(scene.follow, ...at) }
      map.stop(); orbit.head = NaN; map.setCenterClampedToGround(false); handlers.forEach((h) => h.disable()); set({ follow: true, hero: '', compare: null, playing: false, layers: { ...state.layers, trenes: true } }) }
    else { map.setCenterClampedToGround(true); handlers.forEach((h) => h.enable()); set({ follow: false }); const z = map.getZoom(); map.easeTo({ zoom: Math.min(z, 16), pitch: 58, duration: calm ? 0 : 900 }) }
  }
  const pad = () => isSmall() ? covered() : innerWidth > 1000 ? { left: document.body.classList.contains('storying') ? 330 : 0, right: document.body.classList.contains('sheeted') ? 440 : document.body.classList.contains('storying') ? 0 : 230, top: 0, bottom: 60 } : { left: 0, right: 0, top: 0, bottom: document.body.classList.contains('storying') ? innerHeight * .34 : 60 }
  let dest: View | null = null; map.on('moveend', () => { dest = null }) // vuelo en curso
  const fly = (c: View, ms = 3200) => { if (!calm) dest = c; requestAnimationFrame(() => { const { fit, ...v } = c, o = { ...v, zoom: !isSmall() || fit ? c.zoom : c.zoom < 7 ? fitZoom() : c.zoom - .75, padding: pad() }; if (calm) map.jumpTo(o); else { map.flyTo({ ...o, duration: ms, essential: true }); dest = c } }) }
  /** En telefono, vuelve a centrar la vista en la parte del mapa que queda libre cuando se abre o se cierra una hoja. */
  const settle = () => { if (!isSmall() || state.follow) return; if (dest) fly(dest, 1800); else if (!map.isMoving()) calm ? map.jumpTo({ padding: pad() }) : map.easeTo({ padding: pad(), duration: 380 }) }
  let arrived = false
  /** Acercamiento a un modelo de detalle, con la fecha en que ya esta terminado. */
  const focus = (id: string, ms = 3600) => {
    const h = heroOf(id); if (!h) return; arrived = false; if (state.follow) follow(false); const done = h.station ? yearOf(data.stations.find((s) => s.id === h.station)!.open) : h.to ?? (h.rail ? 2024.7 : 0)
    set({ hero: id, compare: null, playing: false, panel: '', ...(state.t < done ? { t: T1 } : {}) }); const wide = Math.min(innerWidth * .86, (innerHeight - 190) * 1.3) / h.size // telefono: el modelo ocupa el ancho libre
    fly({ center: toGeo(h, ...(h.cam.lift ?? [0, 0])), fit: true, zoom: isSmall() ? Math.log2((wide * C * Math.cos((h.lat * Math.PI) / 180)) / 512) : h.cam.zoom, pitch: h.cam.pitch, bearing: h.cam.bearing }, ms)
  }
  map.on('moveend', (e) => { // la ficha se cierra al alejarse; antes de llegar solo la cierra un gesto del usuario
    const h = heroOf(state.hero); if (!h || map.isMoving()) return; const away = map.getZoom() < 14 || Math.hypot(map.getCenter().lng - h.lng, map.getCenter().lat - h.lat) > .012
    if (!away) arrived = true; else if (arrived || e.originalEvent) set({ hero: '' })
  })
  const chapter = (i: number, ms?: number) => { const c = CHAPTERS[i]; if (state.follow) follow(false); set({ chapter: i, hero: '', t: c.date, playing: false, base: 'sync', compare: null, panel: '', tramo: 0, layers: { ...state.layers, gfw: false, anp: !!c.layers?.includes('anp'), karst: !!c.layers?.includes('karst') } }); fly(c.cam, ms) }
  const ui = mountUI(data, map, scene, { fly, chapter: (i) => chapter(i), follow, focus, settle }, prev?.open); keepGraphics(map, ui.open); if (prev) map.jumpTo(prev.view); else if (isSmall()) map.jumpTo({ ...(v?.length === 5 ? {} : HOME()), padding: pad() })
  subscribe((c) => { if (c.has('panel') && innerWidth > 1000 && !state.follow) map.easeTo({ padding: pad(), duration: calm ? 0 : 700 }) }); if (state.panel && innerWidth > 1000) map.jumpTo({ padding: pad() })
  if (isSmall()) { const tidy = () => { const a = document.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact'); if (a) { a.classList.remove('maplibregl-compact-show'); map.off('sourcedata', tidy) } }; map.on('sourcedata', tidy); tidy() } // la atribucion arranca plegada en su boton
  if (q.has('cap')) { ui.startStory(clamp(+q.get('cap')! - 1, 0, CHAPTERS.length - 1)); if (q.has('t')) set({ t: +q.get('t')! }) }
  if (q.has('cmp')) { const [a, b] = q.get('cmp')!.split(','); set({ compare: { before: imagery(a ?? '') ? a : '2019-12-12', after: imagery(b ?? '') ? b : LATEST } }) }
  if (q.has('modelo')) { ui.closeCover(); focus(q.get('modelo')!, 1) }
  if (q.has('tren')) follow(true, false, q.get('tren')!.split(',').map(Number) as [number, number])
  if (prev?.state.follow) follow(true, false, prev.view.center)

  let last = performance.now(), acc = 0
  const loop = (now: number) => {
    const dt = Math.min(.1, (now - last) / 1000); last = now; if (state.playing) { const t = state.t + dt * .15 * state.speed; set(t >= T1 ? { t: T1, playing: false } : { t }) }
    if (state.layers.trenes && !document.hidden) { scene.step(dt); acc += dt; const live = state.follow || state.playing || map.isMoving(); if (live || acc > (map.getZoom() < 10 ? .066 : .03)) { acc = 0; if (state.follow) chase(dt); map.triggerRepaint() } }
    ui.frame(); requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop); document.body.classList.add('ready')
}
start().catch((e) => { console.error(e); document.body.classList.add('failed') })
