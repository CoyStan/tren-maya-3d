import { t } from '../i18n'

/** Modelos de detalle hechos en Blender (public/models/blender). Metros, +Y arriba, y = 0 en el terreno, via a lo largo de Z. */
export interface Hero {
  id: string
  lng: number; lat: number
  /** Giro sobre Y en grados: 0 deja +X al este y -Z al norte. */
  yaw: number
  /** Cota del terreno nivelado, en metros sobre el nivel del mar. */
  base: number
  /** Planta en coordenadas del modelo: x min, x max, z min, z max. Altura en metros. */
  box: [number, number, number, number]; h: number
  /** Cabeza de riel sobre la base, eje de las vias que usa el trazo y tramo de Z que ya trae via propia. */
  rail?: number; tracks?: number[]; trackZ?: [number, number]
  /** Ajuste lateral para que una via del modelo coincida con el eje real. */
  dx?: number
  /** Margen en metros en el que el relieve pasa de la cota nivelada a la natural. Sin valor, el relieve no se toca. */
  grade?: number
  /** Cota del relieve en funcion de z local, cuando la planta no es horizontal. */
  slope?: (z: number) => number
  /** Rumbo del sol en grados, dentro del arco anual de estas latitudes, para que la fachada principal reciba luz. */
  sun?: number
  /** Materiales que se desvanecen en el borde de la planta para unirse con la imagen. */
  fade?: string[]
  /** Metros a cada lado del centro sin franja de desmonte: el cauce bajo un puente. */
  water?: number
  /** Materiales del archivo que no se dibujan. */
  hide?: string[]
  station?: string; from?: number; to?: number; min?: number; size: number
  cam: { zoom: number; pitch: number; bearing: number; lift?: [number, number] }
}

const byCompass = (minusZ: number) => -minusZ, byFront = (plusZ: number) => 180 - plusZ

export const HEROES: Hero[] = [
  { id: 'tramo5_karst_viaduct', lng: -87.328479, lat: 20.402669, yaw: byCompass(204.5), base: 13.6, box: [-14.9, 10.1, -40, 40], h: 33.8, rail: 26, tracks: [-2.25, 2.25], trackZ: [-120, 120], grade: 90, size: 130, sun: 288, cam: { zoom: 18.75, pitch: 72, bearing: 134 } },
  { id: 'puente_boca_del_cerro', lng: -91.49113, lat: 17.426958, yaw: byCompass(284.5), base: 6.68, box: [-11, 11, -130, 130], h: 61, rail: 37.32, tracks: [-2.2], trackZ: [-130, 130], dx: 2.2, water: 126, hide: ['karst', 'plinth', 'bronze', 'water', 'leaf', 'leafcard', 'bark'], from: 2022.2, to: 2023.35, min: 40, size: 250, cam: { zoom: 17.7, pitch: 70, bearing: 338 } },
  { id: 'estacion_palenque', station: 'palenque', lng: -91.979373, lat: 17.533185, yaw: byCompass(22.8), base: 67.7, box: [-77.4, 77.4, -101, 104.3], h: 27.7, rail: 7.24, tracks: [-5.72], trackZ: [-101, 0], grade: 120, size: 200, cam: { zoom: 18, pitch: 66, bearing: 58 } },
  { id: 'estacion_tulum', station: 'tulum', lng: -87.453829, lat: 20.246893, yaw: byCompass(58.1), base: 15.6, box: [-66.9, 66.9, -121.9, 121.9], h: 25.7, rail: 1.22, tracks: [0, 11.5], trackZ: [-119, 119], dx: -2.75, grade: 120, size: 220, sun: 196, cam: { zoom: 17.95, pitch: 64, bearing: 12 } },
  { id: 'estacion_cancun_aeropuerto', station: 'cancun-aeropuerto', lng: -86.872957, lat: 21.028318, yaw: byCompass(266.1), base: 12.9, box: [-81.9, 81.9, -116.9, 140.9], h: 32.4, grade: 120, min: 34, size: 230, sun: 112, cam: { zoom: 17.75, pitch: 64, bearing: 300 } },
  { id: 'estacion_merida_teya', station: 'merida-teya', lng: -89.51443, lat: 20.92899, yaw: byCompass(20.5), base: 13.4, box: [-134.9, 36.9, -78.9, 78.9], h: 20.8, rail: 1.23, tracks: [-0.5], trackZ: [-77, 77], grade: 120, min: 34, size: 190, sun: 262, cam: { zoom: 18, pitch: 62, bearing: 140, lift: [-45, 0] } },
  { id: 'estacion_chichen_itza', station: 'chichen-itza', lng: -88.548985, lat: 20.72017, yaw: byFront(190.4), base: 32, box: [-51.5, 52.6, -42.5, 46.8], h: 14.4, grade: 100, size: 130, sun: 214, cam: { zoom: 18.6, pitch: 64, bearing: 42 } },
  { id: 'chichen_itza_kukulkan', lng: -88.568641, lat: 20.682989, yaw: byFront(23.8), base: 33, box: [-41.2, 41, -41, 41.2], h: 30, grade: 90, min: 34, size: 82, hide: ['turf'], sun: 72, cam: { zoom: 18.9, pitch: 67, bearing: 176 } },
  { id: 'palenque_inscripciones', lng: -92.046948, lat: 17.483606, yaw: byFront(32.8), base: 153, box: [-45.6, 46.5, -44.8, 34.9], h: 38.2, grade: 80, min: 30, size: 90, sun: 74, cam: { zoom: 18.8, pitch: 66, bearing: 234 } },
  { id: 'tulum_el_castillo', lng: -87.428919, lat: 20.214649, yaw: byFront(110.5), base: -1.1, box: [-27, 72.5, -14.8, 51.4], h: 19.1, grade: 45, slope: (z) => { const t = Math.max(0, Math.min(1, (z - 10) / 28)); return 9.1 - 11.6 * t * t * (3 - 2 * t) }, min: 28, size: 100, sun: 96, fade: ['water', 'sand'], cam: { zoom: 18.7, pitch: 66, bearing: 318, lift: [20, 8] } },
  { id: 'calakmul_estructura_ii', lng: -89.810497, lat: 18.105076, yaw: byFront(11.1), base: 260, box: [-62.2, 61.1, -79, 77.2], h: 45, grade: 90, min: 36, size: 140, sun: 66, cam: { zoom: 18.2, pitch: 64, bearing: 214 } },
]
export const TRAIN = { id: 'tren_maya_trainset' } as const
export const heroOf = (id: string) => HEROES.find((h) => h.id === id)
export const heroAt = (station: string) => HEROES.find((h) => h.station === station)
export const heroName = (id: string) => t(`hero.${id}.name`)
export const heroPlace = (id: string) => t(`hero.${id}.place`)
export const heroNote = (id: string) => t(`hero.${id}.note`)

const rad = Math.PI / 180
/** Metros en coordenadas del modelo de un punto geografico, con el mismo radio esferico que usa el mapa. */
export function toLocal(h: Hero, lng: number, lat: number): [number, number] {
  const e = (lng - h.lng) * 111320 * Math.cos(h.lat * rad), s = (h.lat - lat) * 111320, c = Math.cos(h.yaw * rad), n = Math.sin(h.yaw * rad); return [e * c - s * n, e * n + s * c]
}
export function toGeo(h: Hero, x: number, z: number): [number, number] {
  const c = Math.cos(h.yaw * rad), n = Math.sin(h.yaw * rad); return [h.lng + (x * c + z * n) / (111320 * Math.cos(h.lat * rad)), h.lat - (-x * n + z * c) / 111320]
}
/** Relieve nivelado bajo cada modelo: cota plana en la planta y transicion suave hasta el terreno natural. */
export function graded(lng: number, lat: number, z: number) {
  for (const h of HEROES) {
    if (!h.grade || Math.abs(lat - h.lat) > .004 || Math.abs(lng - h.lng) > .004) continue
    const [x, y] = toLocal(h, lng, lat), long = h.trackZ && h.trackZ[1] > h.box[3] ? h.trackZ : [h.box[2], h.box[3]], m = h.slope ? 0 : 18
    const d = Math.hypot(Math.max(h.box[0] - x, x - h.box[1], 0), Math.max(long[0] - y, y - long[1], 0)), t = Math.max(0, Math.min(1, (d - m) / h.grade)), w = 1 - t * t * (3 - 2 * t)
    if (w > 0) z = z * (1 - w) + (h.slope ? h.slope(y) : h.base) * w
  }
  return z
}
