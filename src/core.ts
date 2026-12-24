import type { FeatureCollection } from 'geojson'
import type { T2 } from './data/content'
import { HEROES, graded, toLocal } from './data/heroes'

export const C = 40075016.68557849 // circunferencia mercator: las unidades de escena son "metros mercator"
export const mx = (lng: number) => (lng + 180) / 360
export const my = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2
export const latOf = (y: number) => (Math.atan(Math.exp(Math.PI * (1 - 2 * y))) * 360) / Math.PI - 90
export const lngOf = (x: number) => x * 360 - 180
export const kLat = (lat: number) => 1 / Math.cos((lat * Math.PI) / 180)
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const base = import.meta.env.BASE_URL

/** Telefono: en vertical, o apaisado con poca altura. Debe coincidir con la consulta de style.css. */
export const SMALL = matchMedia('(max-width: 767px), (max-width: 960px) and (max-height: 500px)')
export const isSmall = () => SMALL.matches

export const T0 = 2018.917, T1 = 2026.97
export const yearOf = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'), y = d.getUTCFullYear(); return y + (d.getTime() - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) }

export interface Station { n: number; id: string; name: string; kind: 'estacion' | 'paradero'; tramos: number[]; open: string; lng: number; lat: number }
export interface Scene { tag: string; date: string; image: string; ndviCorridor: number; ndviReference: number; item: string; cloudInFrame: number }
export interface Site { id: string; es: string; en: string; tramo: number; center: [number, number]; bbox: number[]; scenes: Scene[] }
export interface CorridorBuffer { area: number; forest2000: number; years: number[] }
export interface CorridorTramo { tramo: number; km: number; buffers: Record<string, CorridorBuffer>; clearedYearByKm: number[] }
export interface Path { id: number; km: number; n: number; step: number; x: Float64Array; y: Float64Array; deck: Float32Array; ground: Float32Array; bridge: Uint8Array; dates: Float32Array; double: boolean; offset: number; electric: (km: number) => boolean; stations: { id: string; km: number }[] }
export interface Data { paths: Path[]; stations: Station[]; corridor: CorridorTramo[]; corridorUnion?: Record<string, CorridorBuffer>; sites: Site[]; total: number; cuts: [number, number, number][]; anp: FeatureCollection; cenotes: FeatureCollection; karst: FeatureCollection; states: FeatureCollection }

const get = async (f: string) => { const r = await fetch(`${base}data/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json() }
// Ventana de desmonte por tramo cuando Hansen no muestra una señal clara en ese kilometro (interpolacion editorial, ver METHODOLOGY)
const WINDOW: Record<string, [number, number]> = { 1: [2020.5, 2021.9], 2: [2020.5, 2022.2], 3: [2020.7, 2021.9], 4: [2020.45, 2022.3], '5n': [2021.4, 2022.4], '5s': [2022.2, 2023.1], 6: [2022.7, 2023.7], 7: [2022.6, 2023.8] }
const LEVEL = new Set(['chichen-itza', 'cancun-aeropuerto']) // estaciones de detalle separadas del eje: solo se nivela la via

export async function loadData(): Promise<Data> {
  const [route, stations, corridor, ev, anp, cenotes, karst, states] = await Promise.all(['route.json', 'stations.json', 'corridor.json', 'satellite_evidence.json', 'anp.geojson', 'cenotes.geojson', 'karst.geojson', 'states.geojson'].map(get))
  const open = new Map((stations as Station[]).map((s) => [s.id, yearOf(s.open)]))
  let offset = 0; const cuts: Data['cuts'] = [] // puntos donde la via corre en corte: longitud, latitud y cota del fondo
  const paths: Path[] = route.map((t: any) => {
    const n = t.pts.length, x = new Float64Array(n), y = new Float64Array(n), dates = new Float32Array(n * 4), deck = Float32Array.from(t.deck as number[]), ground = Float32Array.from(t.ground as number[])
    t.pts.forEach((p: number[], i: number) => { x[i] = mx(p[0]); y[i] = my(p[1]) })
    for (let i = 0; i < n; i++) ground[i] = graded(t.pts[i][0], t.pts[i][1], ground[i])
    const level = (at: number, z: number, flat: number, soft: number) => { for (let i = 0; i < n; i++) { const w = 1 - smooth(flat, flat + soft, Math.abs(i - at) * t.step); if (w > 0) deck[i] = deck[i] * (1 - w) + z * w } }
    for (const s of t.stations) if (LEVEL.has(s.id)) level((s.km * 1000) / t.step, ground[Math.min(n - 1, Math.round((s.km * 1000) / t.step))] + 1.05, 180, 520)
    for (const h of HEROES) if (h.rail) { let at = -1, bd = 60; for (let i = 0; i < n; i++) { const d = Math.hypot(...toLocal(h, t.pts[i][0], t.pts[i][1])); if (d < bd) { bd = d; at = i } } if (at >= 0) level(at, h.base + h.rail, 190, h.rail > 20 && h.grade ? 2400 : 520) } // la rasante llega a la cabeza de riel de cada modelo
    for (let i = 0; i < n; i++) if (t.bridge[i] !== '1' && ground[i] > deck[i] - .95) { ground[i] = deck[i] - 1.2; cuts.push([t.pts[i][0], t.pts[i][1], ground[i]]) }
    const years = corridor.tramos.find((c: CorridorTramo) => c.tramo === t.id).clearedYearByKm as number[]
    const opAt = (km: number) => { for (let i = 1; i < t.stations.length; i++) if (km <= t.stations[i].km + 1e-6 || i === t.stations.length - 1) return Math.max(open.get(t.stations[i - 1].id)!, open.get(t.stations[i].id)!); return T1 }
    const kmClear = years.map((yr, k) => {
      const op = opAt(k + .5), u = k / years.length, key = t.id === 5 ? (k < 49 ? '5n' : '5s') : String(t.id), [a, b] = WINDOW[key]
      const wave = .5 + .32 * Math.sin(k * .21 + t.id) + .12 * Math.sin(k * .83 + t.id * 2)
      let c = yr >= 2019 && yr + .5 < op ? yr + wave : a + (b - a) * (.5 * u + .5 * wave)
      return clamp(c, a, op - .8)
    })
    for (let i = 0; i < n; i++) {
      const km = (i * t.step) / 1000, f = clamp(km - .5, 0, kmClear.length - 1), k = Math.floor(f), c = kmClear[k] + (kmClear[Math.min(k + 1, kmClear.length - 1)] - kmClear[k]) * (f - k), op = opAt(km)
      dates.set([c, c + (op - c) * .32, c + (op - c) * .68, op], i * 4)
    }
    const p: Path = { id: t.id, km: t.km, n, step: t.step, x, y, deck, ground, bridge: Uint8Array.from(t.bridge, (c: string) => +c), dates, double: t.id >= 4 && t.id <= 6, offset, stations: t.stations,
      electric: (km) => t.id === 4 || t.id === 5 || t.id === 6 || (t.id === 3 && km > 90) || (t.id === 7 && km < 22) }
    offset += t.km; return p
  })
  return { paths, stations, corridor: corridor.tramos, corridorUnion: corridor.union, sites: ev.sites, total: offset, cuts, anp, cenotes, karst, states }
}

export interface Pose { x: number; y: number; z: number; ground: number; bridge: number; dx: number; dy: number; dz: number; path: Path; i: number }
/** Posicion y tangente a s metros del inicio del tramo. dx, dy en metros mercator; dz en metros. */
export function sample(p: Path, s: number): Pose {
  const f = clamp(s / p.step, 0, p.n - 1.0001), i = Math.floor(f), u = f - i, L = <T extends { [k: number]: number }>(a: T) => a[i] + (a[i + 1] - a[i]) * u
  const a = Math.max(0, i - 1), b = Math.min(p.n - 1, i + 2), ka = u, tan = (arr: Float64Array | Float32Array) => (arr[i + 1] - arr[a]) * (1 - ka) / (i + 1 - a) + (arr[b] - arr[i]) * ka / (b - i)
  const k = kLat(latOf(p.y[i])); let dx = tan(p.x) * C / k, dy = tan(p.y) * C / k, dz = tan(p.deck); const l = Math.hypot(dx, dy, dz) || 1
  return { x: L(p.x), y: L(p.y), z: L(p.deck), ground: L(p.ground), bridge: p.bridge[i], dx: dx / l, dy: dy / l, dz: dz / l, path: p, i }
}
/** km del circuito continuo (Tramos 1 a 7) a tramo y metros locales. */
export function chain(d: Data, km: number): [Path, number] { const p = d.paths.findLast((q) => km >= q.offset) ?? d.paths[0]; return [p, (km - p.offset) * 1000] }

export type Base = 'actual' | '2019' | 'sync' | 'papel'
export interface State { t: number; playing: boolean; speed: number; lang: 0 | 1; base: Base; layers: Record<'gfw' | 'anp' | 'karst' | 'trenes', boolean>; gfwYear: number; compare: { before: string; after: string } | null; tramo: number; chapter: number; follow: boolean; panel: string; hero: string }
export const state: State = { t: T1, playing: false, speed: 1, lang: 0, base: 'sync', layers: { gfw: false, anp: false, karst: false, trenes: true }, gfwYear: 0, compare: null, tramo: 0, chapter: -1, follow: false, panel: '', hero: '' }
type Fn = (changed: Set<keyof State>) => void
const subs: Fn[] = []; let pending: Set<keyof State> | null = null
export const subscribe = (f: Fn) => void subs.push(f)
export function set(patch: Partial<State>) {
  const first = !pending; pending ??= new Set()
  for (const k of Object.keys(patch) as (keyof State)[]) if (state[k] !== patch[k]) { (state as any)[k] = patch[k]; pending.add(k) }
  if (first) queueMicrotask(() => { const c = pending!; pending = null; if (c.size) subs.forEach((f) => f(c)) })
}
export const tr = (v: T2) => v[state.lang]
export const num = (v: number, d = 0) => v.toLocaleString(state.lang ? 'en-US' : 'es-MX', { minimumFractionDigits: d, maximumFractionDigits: d })
const M = [['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']]
export const monthOf = (t: number) => { const d = new Date(Date.UTC(Math.floor(t), 0, 1) + (t % 1) * 365.25 * 864e5); return [M[state.lang][d.getUTCMonth()], d.getUTCFullYear()] as const }
export const dateText = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return state.lang ? `${d} ${M[1][m - 1]} ${y}` : `${d} de ${M[0][m - 1]} de ${y}` }
export const dateShort = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${M[state.lang][m - 1].slice(0, 3)} ${y}` }
export const PHASES: { id: string; color: string; name: T2 }[] = [
  { id: 'trazo', color: '#f3ead6', name: ['Trazo proyectado', 'Planned route'] }, { id: 'desmonte', color: '#d0702c', name: ['Desmonte y derecho de vía', 'Clearing, right of way'] }, { id: 'terraplen', color: '#e3b95c', name: ['Terraplén, pilotes y viaducto', 'Embankment, piles, viaduct'] },
  { id: 'via', color: '#7d8fa3', name: ['Vía férrea y balasto', 'Track and ballast'] }, { id: 'operacion', color: '#19a59b', name: ['Operación comercial', 'In service'] } ]
/** Kilometros en cada fase a la fecha t. */
export function kmByPhase(d: Data, t: number) { const out = [0, 0, 0, 0, 0]; for (const p of d.paths) { const w = p.km / Math.ceil(p.n / 10); for (let i = 0; i < p.n; i += 10) { let f = 0; while (f < 4 && p.dates[i * 4 + f] <= t) f++; out[f] += w } } return out }
