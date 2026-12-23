import { Model } from './lib.mjs'
// --- modulos de via de 25 m, instanciados sobre el trazo real (eje a lo largo de Z, riel en y = 0)
const M = 25
function trackMats(m) { m.mat('balasto', 0x8b857b, { rough: 1 }); m.mat('durmiente', 0xc9c3b6, { rough: .9 }); m.mat('riel', 0x9a8f86, { rough: .3, metal: .85 }); m.mat('concreto', 0xd9d5cb, { rough: .85 }); m.mat('pilote', 0x7c2f3c, { rough: .7 }); m.mat('terraplen', 0xcdb68f, { rough: 1 }); m.mat('acero', 0xb9bebd, { rough: .4, metal: .7 }) }
function oneTrack(m, x, bed) {
  const w = 1.75, y = -.36; m.quad('balasto', [x - w, y, M / 2], [x + w, y, M / 2], [x + w, y, -M / 2], [x - w, y, -M / 2])
  for (const s of [-1, 1]) { const a = [x + s * w, y, M / 2], b = [x + s * (w + .75), y - .5, M / 2], c = [b[0], b[1], -M / 2], d = [a[0], a[1], -M / 2]; s > 0 ? m.quad('balasto', a, b, c, d) : m.quad('balasto', d, c, b, a) }
  for (let i = 0; i < 34; i++) m.box('durmiente', [x, y - .03, -M / 2 + (i + .5) * M / 34], [2.5, .17, .27], { bottom: false })
  for (const s of [-1, 1]) m.box('riel', [x + s * .7525, -.2, 0], [.075, .2, M], { bottom: false })
}
const mk = (name, fn, title) => { const f = () => { const m = new Model(name, { ao: 2.2, ground: false }); trackMats(m); fn(m); return { model: m, meta: { title } } }; Object.defineProperty(f, 'name', { value: name }); return f }
export const modules = [
  mk('via-sencilla', (m) => oneTrack(m, 0), 'Módulo de vía sencilla, 25 m'),
  mk('via-doble', (m) => { oneTrack(m, -2.25); oneTrack(m, 2.25) }, 'Módulo de vía doble, 25 m'),
  mk('terraplen', (m) => { const t = 5.9, y = -.84, b = 13, yb = -7; m.quad('terraplen', [-t, y, M / 2], [t, y, M / 2], [t, y, -M / 2], [-t, y, -M / 2]); m.quad('terraplen', [t, y, M / 2], [b, yb, M / 2], [b, yb, -M / 2], [t, y, -M / 2]); m.quad('terraplen', [-b, yb, M / 2], [-t, y, M / 2], [-t, y, -M / 2], [-b, yb, -M / 2]) }, 'Módulo de terraplén, 25 m'),
  mk('viaducto', (m) => {
    m.box('concreto', [0, -1.15, 0], [11.6, .32, M + .05]); for (const s of [-1, 1]) { m.box('concreto', [s * 5.65, -.85, 0], [.28, 1.05, M + .05]); m.box('acero', [s * 5.65, .2, 0], [.08, .5, M]) }
    for (const x of [-4, -1.35, 1.35, 4]) { m.box('concreto', [x, -2.75, 0], [.95, .3, M - .5]); m.box('concreto', [x, -2.5, 0], [.36, 1.4, M - .5]) }
  }, 'Módulo de viaducto, 25 m'),
  mk('pila', (m) => { for (const x of [-3, 3]) m.cyl('pilote', [x, -1, 0], .78, .78, 1, 12, { top: false }) }, 'Par de pilotes, altura unitaria'),
  mk('cabezal', (m) => { m.box('concreto', [0, -4.15, 0], [10.4, 1.4, 1.9]); for (const x of [-3, 3]) m.cyl('concreto', [x, -4.4, 0], 1, 1, .3, 12) }, 'Cabezal de pila'),
  mk('catenaria', (m) => {
    for (const s of [-1, 1]) { m.beam('acero', [s * 4.95, -.7, 0], [s * 4.95, 7.1, 0], .22); m.beam('acero', [s * 4.95, 6.5, 0], [s * 1.9, 6.3, 0], .09); m.beam('acero', [s * 4.95, 5.2, 0], [s * 1.9, 6.3, 0], .07); m.beam('acero', [s * 2.25, 5.35, -M], [s * 2.25, 5.35, M], .035); m.beam('acero', [s * 2.25, 6.3, -M], [s * 2.25, 5.75, 0], .035); m.beam('acero', [s * 2.25, 5.75, 0], [s * 2.25, 6.3, M], .035) }
  }, 'Postes e hilos de catenaria, 50 m'),
]
