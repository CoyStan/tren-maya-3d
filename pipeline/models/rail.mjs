import { Model } from './lib.mjs'
// Tren X'Trapolis Tsiimin K'aak. Libreria de color tomada de fotografias en Wikimedia Commons.
const L = 25.6, W = 2.96, H = 4.25
function palette(m) {
  m.mat('blanco', 0xeef0ea, { rough: .28, metal: .05 }); m.mat('turquesa', 0x0d7f7e, { rough: .3, metal: .15 }); m.mat('verde', 0x35b28c, { rough: .32, metal: .1 })
  m.mat('cristal', 0x0b1417, { rough: .08, metal: .55 }); m.mat('carbon', 0x23282a, { rough: .6, metal: .3 }); m.mat('techo', 0x0f5f61, { rough: .45, metal: .15 }); m.mat('oro', 0xc9a24a, { rough: .35, metal: .6 })
  m.mat('luz', 0xffffff, { emissive: 0xfff3d6, glow: 1, rough: .4 }); m.mat('ventana', 0x101b1e, { rough: .08, metal: .5, emissive: 0xffd9a0, glow: .012 }); m.mat('acero', 0x8d9292, { rough: .4, metal: .8 })
}
// perfil lateral de abajo a arriba: [media anchura, altura, material de la banda que inicia]
const PROF = [[1.18, .38, 'carbon'], [1.34, .75, 'turquesa'], [1.45, 1.12, 'blanco'], [1.48, 1.62, 'oro'], [1.48, 1.7, 'ventana'], [1.475, 2.72, 'verde'], [1.46, 2.98, 'blanco'], [1.40, 3.28, 'turquesa'], [1.22, 3.66, 'techo'], [.86, 3.88, 'techo'], [0, 3.96, 'techo']]
const sect = (z, k = {}) => PROF.map(([w, h]) => { const { sw = 1, top = 9, bot = 0 } = k; return [w * sw, Math.max(bot, Math.min(top, h)), z] })
function skin(m, A, B, band) {
  for (let i = 0; i < PROF.length - 1; i++) { const t = band ? band(i) : PROF[i][2]; for (const s of [1, -1]) { const q = [A[i], A[i + 1], B[i + 1], B[i]].map((p) => [p[0] * s, p[1], p[2]]); s > 0 ? m.quad(t, q[0], q[1], q[2], q[3]) : m.quad(t, q[3], q[2], q[1], q[0]) } }
}
function under(m, z0, z1) {
  m.quad('carbon', [-1.18, .38, z0], [1.18, .38, z0], [1.18, .38, z1], [-1.18, .38, z1])
  for (const z of [z0 + 3.6, z1 - 3.6]) if (z > z0) { m.box('carbon', [0, .22, z], [2.3, .42, 3.1]); for (const dz of [-1.15, 1.15]) for (const x of [-.76, .76]) m.at(x, .46, z + dz, 0, () => { const n = 14; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = (t, xx) => [xx, Math.sin(t) * .44, Math.cos(t) * .44]; m.quad('acero', p(a, -.07), p(b, -.07), p(b, .07), p(a, .07)); m.tri('acero', [.07, 0, 0], p(a, .07), p(b, .07)); m.tri('acero', [-.07, 0, 0], p(b, -.07), p(a, -.07)) } }) }
}
function roofKit(m, z0, z1) {
  for (const z of [z0 + 4.4, (z0 + z1) / 2 + 3, z1 - 4.4]) { m.box('blanco', [0, 3.86, z], [1.7, .34, 3.0], { bottom: false }); for (const dz of [-.8, 0, .8]) m.box('carbon', [0, 4.2, z + dz], [1.1, .03, .5], { bottom: false }) }
}
function doors(m, zs) { for (const z of zs) for (const s of [-1, 1]) { const x = s * 1.487; m.box('blanco', [x, .98, z], [.05, 2.15, 1.66]); m.box('cristal', [x + s * .02, 1.65, z - .4], [.04, 1.2, .56]); m.box('cristal', [x + s * .02, 1.65, z + .4], [.04, 1.2, .56]) } }
function mullions(m, z0, z1) { for (let z = z0; z < z1; z += 2.1) for (const s of [-1, 1]) m.box('carbon', [s * 1.482, 1.72, z], [.03, .98, .1]) }
function trenCabina() { // cabina hacia -Z
  const m = new Model('tren-cabina', { ao: 3, crease: 40, ground: false }); palette(m); const z1 = L / 2 - .3, zn = -L / 2 + 5.2
  skin(m, sect(zn), sect(z1)); under(m, zn - 1, z1); roofKit(m, zn + 1.5, z1); doors(m, [zn + 2.6, z1 - 5]); mullions(m, zn + 4.6, z1 - 7)
  // nariz: secciones que bajan y se estrechan
  const N = [[0, 1, 9, 0], [1.1, .995, 3.93, 0], [2.0, .985, 3.72, 0], [2.8, .965, 3.32, 0], [3.5, .935, 2.78, .02], [4.1, .89, 2.2, .06], [4.6, .8, 1.72, .12], [4.95, .64, 1.36, .2]].map(([d, sw, top, up]) => sect(zn - d, { sw, top, bot: .38 + up }))
  for (let k = 0; k < N.length - 1; k++) skin(m, N[k + 1], N[k], (i) => { const h = PROF[i][1]; if (k >= 1 && h >= 2.9 && k <= 4) return i >= 8 && k >= 1 ? 'cristal' : 'verde'; if (k >= 2 && h >= 1.62) return k <= 4 ? (i >= 6 ? 'cristal' : i >= 4 && k === 2 ? 'cristal' : 'verde') : 'turquesa'; if (h < 1.1) return 'turquesa'; return k >= 4 ? 'turquesa' : 'blanco' })
  const F = N.at(-1); for (let i = 0; i < PROF.length - 1; i++) m.quad('turquesa', [-F[i][0], F[i][1], F[i][2]], [-F[i + 1][0], F[i + 1][1], F[i + 1][2]], [F[i + 1][0], F[i + 1][1], F[i + 1][2]], [F[i][0], F[i][1], F[i][2]])
  // parabrisas: tapa entre costados en el techo inclinado
  // faro continuo envolvente
  const lz = zn - 4.32; for (const s of [-1, 1]) { m.quad(...(s > 0 ? ['luz', [0, 1.52, lz - .86], [1.02, 1.5, lz - .5], [1.02, 1.72, lz - .42], [0, 1.74, lz - .66]] : ['luz', [-1.02, 1.5, lz - .5], [0, 1.52, lz - .86], [0, 1.74, lz - .66], [-1.02, 1.72, lz - .42]])); m.quad(...(s > 0 ? ['luz', [1.02, 1.5, lz - .5], [1.36, 1.46, lz + .35], [1.36, 1.68, lz + .4], [1.02, 1.72, lz - .42]] : ['luz', [-1.36, 1.46, lz + .35], [-1.02, 1.5, lz - .5], [-1.02, 1.72, lz - .42], [-1.36, 1.68, lz + .4]])) }
  m.box('carbon', [0, .62, zn - 4.9], [.5, .32, .5]); for (const x of [-.35, .35]) m.box('luz', [x, 3.5, zn - 2.62], [.24, .14, .1])
  const E = sect(z1); for (let i = 0; i < PROF.length - 1; i++) m.quad('carbon', [E[i][0], E[i][1], z1], [E[i + 1][0], E[i + 1][1], z1], [-E[i + 1][0], E[i + 1][1], z1], [-E[i][0], E[i][1], z1])
  return { model: m, meta: { title: "Tren X'Trapolis Tsíimin K'áak · coche de cabina" } }
}
function trenCoche() {
  const m = new Model('tren-coche', { ao: 3, crease: 40, ground: false }); palette(m); const a = -L / 2 + .3, b = L / 2 - .3
  skin(m, sect(a), sect(b)); under(m, a, b); roofKit(m, a, b); doors(m, [a + 4.6, b - 4.6]); mullions(m, a + 6.6, b - 6)
  for (const [z, f] of [[a, -1], [b, 1]]) { const E = sect(z); for (let i = 0; i < PROF.length - 1; i++) { const q = [[E[i][0], E[i][1], z], [E[i + 1][0], E[i + 1][1], z], [-E[i + 1][0], E[i + 1][1], z], [-E[i][0], E[i][1], z]]; f > 0 ? m.quad('carbon', ...q) : m.quad('carbon', ...q.reverse()) } }
  for (const s of [-1, 1]) m.box('carbon', [0, .7, s * (L / 2)], [2.3, 2.9, .62]) // fuelle
  // pantografo
  const z = 3.1; m.box('acero', [0, 3.95, z], [1.3, .1, 1.5]); m.beam('acero', [-.5, 4.02, z + .7], [-.35, 4.75, z - .8], .06); m.beam('acero', [.5, 4.02, z + .7], [.35, 4.75, z - .8], .06); m.beam('acero', [-.35, 4.75, z - .8], [-.4, 5.45, z + .3], .05); m.beam('acero', [.35, 4.75, z - .8], [.4, 5.45, z + .3], .05); m.box('carbon', [0, 5.45, z + .3], [1.7, .06, .28])
  return { model: m, meta: { title: "Tren X'Trapolis Tsíimin K'áak · coche intermedio" } }
}
export const trains = [trenCabina, trenCoche]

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
