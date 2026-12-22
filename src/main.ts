import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/source-serif-4/wght-italic.css'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LngLat } from 'maplibre-gl'
import './style.css'
import { CHAPTERS } from './data/content'
import { C, T0, T1, clamp, latOf, lngOf, loadData, sample, set, state, subscribe } from './core'
import { LATEST, attach, createMap } from './map'
import { Scene3D } from './three/scene'
import { HOME, mountUI } from './ui/ui'

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
async function start() {
  const data = await loadData(); await Promise.all(['16px TrenSerif', '16px TrenSans', '16px "Source Serif 4 Variable"'].map((f) => document.fonts.load(f)))
  const q = new URLSearchParams(location.hash.slice(1)), v = q.get('v')?.split(',').map(Number)
  if (q.has('t')) state.t = clamp(+q.get('t')!, T0, T1); if (q.get('lang') === 'en') state.lang = 1; if (q.has('base')) state.base = q.get('base') as typeof state.base; if (q.has('panel')) state.panel = q.get('panel')!; if (q.has('tramo')) state.tramo = +q.get('tramo')!
  for (const k of q.get('capas')?.split(',') ?? []) if (k in state.layers) state.layers[k as keyof typeof state.layers] = true
  const view = v?.length === 5 ? { center: [v[0], v[1]] as [number, number], zoom: v[2], pitch: v[3], bearing: v[4] } : HOME(), map = createMap(document.getElementById('map')!, data, view), scene = new Scene3D(data)
  await new Promise<void>((r) => map.once('style.load', () => r())); attach(map, scene)

  // --- camara de seguimiento: orbita alrededor del tren, con arrastre y rueda
  const orbit = { az: 34, el: 13, dist: innerWidth <= 760 ? 150 : 105, head: NaN }, canvas = map.getCanvas(), handlers = [map.dragPan, map.dragRotate, map.scrollZoom, map.touchZoomRotate, map.touchPitch, map.doubleClickZoom, map.keyboard]
  let drag: [number, number] | null = null
  canvas.addEventListener('pointerdown', (e) => { if (state.follow) drag = [e.clientX, e.clientY] }); addEventListener('pointerup', () => (drag = null))
  addEventListener('pointermove', (e) => { if (!drag || !state.follow) return; orbit.az += (e.clientX - drag[0]) * .3; orbit.el = clamp(orbit.el + (e.clientY - drag[1]) * .12, 5, 65); drag = [e.clientX, e.clientY] })
  canvas.addEventListener('wheel', (e) => { if (state.follow) { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * .001), 45, 900) } }, { passive: false })
  const chase = (dt: number) => {
    const p = scene.followPose(); if (!p) return; const h = (Math.atan2(p.dx, -p.dy) * 180) / Math.PI; if (Number.isNaN(orbit.head)) orbit.head = h; orbit.head += (((h - orbit.head + 540) % 360) - 180) * Math.min(1, dt * 2.2)
    const a = ((orbit.head + 180 - orbit.az) * Math.PI) / 180, e = (orbit.el * Math.PI) / 180, m = 1 / C / Math.cos((latOf(p.y) * Math.PI) / 180), back = 34, tx = p.x - p.dx * back * m, ty = p.y - p.dy * back * m, r = orbit.dist * Math.cos(e)
    const o = map.calculateCameraOptionsFromTo(new LngLat(lngOf(tx + Math.sin(a) * r * m), latOf(ty - Math.cos(a) * r * m)), p.z + 3 + orbit.dist * Math.sin(e), new LngLat(lngOf(tx), latOf(ty)), p.z + 3); map.jumpTo(o)
  }
  const follow = (on: boolean, next = false, at?: [number, number]) => {
    if (on) { const c = at ?? (map.getCenter().toArray() as [number, number]); if (next) { let i = scene.follow; do i = (i + 1) % scene.trains.length; while (state.t < scene.trains[i].open && i !== scene.follow); scene.follow = i } else { if (state.t < 2023.96) set({ t: T1 }); scene.follow = scene.nearestTrain(...c); if (at) scene.stage(scene.follow, ...at) }
      map.stop(); orbit.head = NaN; map.setCenterClampedToGround(false); handlers.forEach((h) => h.disable()); set({ follow: true, compare: null, playing: false, layers: { ...state.layers, trenes: true } }) }
    else { map.setCenterClampedToGround(true); handlers.forEach((h) => h.enable()); set({ follow: false }); const z = map.getZoom(); map.easeTo({ zoom: Math.min(z, 16), pitch: 58, duration: calm ? 0 : 900 }) }
  }
  const pad = () => innerWidth > 1000 ? { left: document.body.classList.contains('storying') ? 330 : 0, right: document.body.classList.contains('sheeted') ? 440 : document.body.classList.contains('storying') ? 0 : 230, top: 0, bottom: 60 } : { left: 0, right: 0, top: 0, bottom: document.body.classList.contains('storying') ? innerHeight * .34 : 60 }
  const fly = (c: { center: [number, number]; zoom: number; pitch: number; bearing: number }, ms = 3200) => { const small = innerWidth <= 760; requestAnimationFrame(() => { const o = { ...c, zoom: c.zoom - (small ? .75 : 0), padding: pad() }; calm ? map.jumpTo(o) : map.flyTo({ ...o, duration: ms, essential: true }) }) }
  const chapter = (i: number, ms?: number) => { const c = CHAPTERS[i]; if (state.follow) follow(false); set({ chapter: i, t: c.date, playing: false, base: 'sync', compare: null, panel: '', tramo: 0, layers: { ...state.layers, gfw: false, anp: !!c.layers?.includes('anp'), karst: !!c.layers?.includes('karst') } }); const k = c.cam.at && scene.karst ? sample(scene.karst.p, scene.karst.s) : null; fly(k ? { ...c.cam, center: [lngOf(k.x), latOf(k.y)] } : c.cam, ms) }
  const ui = mountUI(data, map, scene, { fly, chapter: (i) => chapter(i), follow })
  subscribe((c) => { if (c.has('panel') && innerWidth > 1000 && !state.follow) map.easeTo({ padding: pad(), duration: calm ? 0 : 700 }) }); if (state.panel && innerWidth > 1000) map.jumpTo({ padding: pad() })
  if (innerWidth <= 760) map.once('idle', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
  if (q.has('cap')) { ui.startStory(clamp(+q.get('cap')! - 1, 0, CHAPTERS.length - 1)); if (q.has('t')) set({ t: +q.get('t')! }) }
  if (q.has('cmp')) { const [a, b] = q.get('cmp')!.split(','); set({ compare: { before: a || '2019-12-12', after: b || LATEST } }) }
  if (q.has('tren')) follow(true, false, q.get('tren')!.split(',').map(Number) as [number, number])

  let last = performance.now(), acc = 0
  const loop = (now: number) => {
    const dt = Math.min(.1, (now - last) / 1000); last = now; if (state.playing) { const t = state.t + dt * .15 * state.speed; set(t >= T1 ? { t: T1, playing: false } : { t }) }
    if (state.layers.trenes && !document.hidden) { scene.step(dt); acc += dt; const live = state.follow || state.playing || map.isMoving(); if (live || acc > (map.getZoom() < 10 ? .066 : .03)) { acc = 0; if (state.follow) chase(dt); map.triggerRepaint() } }
    ui.frame(); requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop); document.body.classList.add('ready')
}
start().catch((e) => { console.error(e); document.body.classList.add('failed') })
