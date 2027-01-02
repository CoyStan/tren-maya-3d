// Lo que se nota al visitar el mapa con un telefono: cambiar de app y regresar, y tocar Atras con algo abierto.
// Es la version de este mapa de un archivo que propuse para Mexico 3D: https://github.com/CoyStan/mexico-3d/pull/50
import type { Map as MlMap } from 'maplibre-gl'
import { state, tr, type State } from './core'

/** Si el telefono quita los graficos otra vez antes de cinco minutos no le alcanza la memoria, y abrir el mapa sin preguntar seria no acabar nunca. */
const AGAIN = 5 * 60_000, KEY = 'visita'
/** Lo que la interfaz tiene abierto fuera de `state`. */
export interface Open { introOpen: boolean; storyOpen: boolean; site: string; station?: string }
const viewOf = (map: MlMap) => ({ center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), padding: map.getPadding() })
interface Visit { view: ReturnType<typeof viewOf>; state: State; open: Open }

/** Lo que quedo guardado en esta pestaña. Algunos navegadores no dejan guardar nada. */
function read(): { at?: number; visit?: Visit } { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } catch { return {} } }
function write(v: { at?: number; visit?: Visit }) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); return true } catch { return false } }

/** Abre la pagina de nuevo, como estaba, si el telefono le quito los graficos. Lo hace con poca memoria, casi siempre al cambiar de app. MapLibre rehace sus capas despues de eso, pero no las de Three.js. */
export function keepGraphics(map: MlMap, open: () => Open) {
  let lost = false
  const reopen = () => {
    if (!lost || document.hidden) return // mientras nadie lo ve no hay prisa, y podria perderlos otra vez
    lost = false; const again = Date.now() - (read().at ?? 0) < AGAIN
    if (write({ at: Date.now(), visit: { view: viewOf(map), state, open: open() } }) && !again) location.reload(); else ask()
  }
  // Se escucha al mapa y no al canvas: MapLibre 6 tambien avisa asi cuando un iPhone le cerro sus procesos, y entonces vuelve sin las capas de Three.js.
  map.on('webglcontextlost', () => { lost = true; reopen() }); document.addEventListener('visibilitychange', reopen)
}
/** Como estaba el mapa antes de abrirse de nuevo. Sirve una sola vez. */
export function lastVisit() { const { at, visit } = read(); if (visit) write({ at }); return visit }

/** Un aviso con un boton, por si abrir el mapa sin preguntar ya no sirvio. */
function ask() {
  const b = document.createElement('button'); b.textContent = tr(['Abrir de nuevo', 'Open again']); b.onclick = () => location.reload()
  document.getElementById('fail')!.replaceChildren(tr(['El celular pausó el mapa para liberar memoria.', 'Your phone paused the map to free up memory.']), b); document.body.classList.add('failed')
}

/** Lo que esta abierto, de abajo hacia arriba, y cuantos pasos lleva agregados al historial. */
const shown: (() => void)[] = []; let steps = 0
/** A cuantos pasos se va a quedar mientras se quitan los que sobran, y si falta acomodarlos. */
let going: number | undefined, waiting = false
/** Agrega o quita los pasos que hagan falta. Lo que cambia en un mismo instante se cuenta junto. */
function settle() {
  waiting = false; if (going !== undefined) return
  for (; steps < shown.length; steps++) { history.replaceState({ ...history.state, shown: steps }, ''); history.pushState({ steps: steps + 1 }, '') } // cada paso lleva anotado cuantas cosas quedan abiertas al volver a el
  if (steps > shown.length) { going = shown.length; history.go(going - steps) }
}
const old = history.state?.steps // al volver a cargar ya no hay nada abierto: se regresa al paso de antes de abrirlo
if (old) { history.replaceState(null, ''); history.go(-old) }
addEventListener('popstate', ({ state: s }) => {
  if (going !== undefined) { steps = going; going = undefined; return settle() } // mientras tanto se pudo abrir otra cosa
  const left = s?.shown ?? shown.length; if (shown.length <= left) return // un paso sin nota no es de aqui
  steps = left; for (const close of shown.splice(left).reverse()) close()
})
/** Hace que Atras cierre una ficha, una hoja o un modo. Devuelve una funcion que recibe si esta abierto; repetirla no hace nada. */
export function closeWithBack(close: () => void) {
  return (open: boolean) => {
    const at = shown.indexOf(close); if (open === (at >= 0)) return
    if (open) shown.push(close); else shown.splice(at, 1)
    if (!waiting) queueMicrotask(settle); waiting = true
  }
}
