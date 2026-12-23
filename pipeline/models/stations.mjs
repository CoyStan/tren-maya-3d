import { Model } from './lib.mjs'
function base(m) {
  m.mat('piso', 0xd8d0c2, { rough: .95 }); m.mat('anden', 0xe4ded2, { rough: .9 }); m.mat('via', 0x7f786e, { rough: 1 }); m.mat('riel', 0x9a8f86, { rough: .3, metal: .85 })
  m.mat('blanco', 0xf4f1ea, { rough: .55 }); m.mat('vidrio', 0x8fb4bd, { rough: .08, metal: .2, alpha: .45 }); m.mat('acero', 0x4a4d4f, { rough: .45, metal: .6 }); m.mat('verde', 0x5f7f45, { rough: 1 }); m.mat('copa', 0x4c6f3a, { rough: 1 }); m.mat('luz', 0xffe7bd, { emissive: 0xffd9a0, glow: .5 })
}
function canopy(m, L, w, { mat = 'blanco', h = 6.2, post = 'acero', step = 9, y = 1.55, fold = .7 } = {}) {
  m.box('anden', [0, 0, 0], [w - 1.2, y, L + 8], { bottom: false }); for (const s of [-1, 1]) m.box('luz', [s * (w / 2 - .85), y, 0], [.14, .02, L + 6], { bottom: false })
  const a = [-w / 2, h + fold, 0], b = [0, h, 0], c = [w / 2, h + fold, 0], t = .32, z = L / 2
  for (const [p, q] of [[a, b], [b, c]]) { const f = (r, dy, zz) => [r[0], r[1] + dy, zz]; m.quad(mat, f(p, t, z), f(q, t, z), f(q, t, -z), f(p, t, -z)); m.quad(mat, f(p, 0, -z), f(q, 0, -z), f(q, 0, z), f(p, 0, z)); m.quad(mat, f(p, 0, z), f(q, 0, z), f(q, t, z), f(p, t, z)); m.quad(mat, f(q, 0, -z), f(p, 0, -z), f(p, t, -z), f(q, t, -z)) }
  for (const s of [-1, 1]) { const x = s * w / 2, q = [[x, h + fold, z], [x, h + fold, -z], [x, h + fold + t, -z], [x, h + fold + t, z]]; m.quad(mat, ...(s > 0 ? q : q.reverse())) }
  const n = Math.max(2, Math.round(L / step)); for (let i = 0; i <= n; i++) { const zz = -z + 1.5 + i * (L - 3) / n; m.box(post, [0, y, zz], [.42, h - y, .42]); for (const s of [-1, 1]) m.beam(post, [0, h - 1.5, zz], [s * w * .42, h + fold * .84, zz], .18) }
}
function tree(m, x, z, h = 6, r = 2.4) { m.cyl('acero', [x, 0, z], .16, .12, h * .55, 5, { top: false }); m.cyl('copa', [x, h * .4, z], r * .75, r, h * .22, 7, { top: false }); m.cyl('copa', [x, h * .62, z], r, r * .35, h * .38, 7) }
const mk = (name, title, opts, fn) => { const f = () => { const m = new Model(name, opts); base(m); fn(m); return { model: m, meta: { title } } }; Object.defineProperty(f, 'name', { value: name }); return f }

// Estacion tipo: volumetria generica para las estaciones sin levantamiento propio. Eje Z a lo largo de la via, edificio hacia +X
const tipo = mk('estacion-tipo', 'Estación tipo (volumetría genérica)', { ao: 12, crease: 24 }, (m) => {
  m.mat('madera', 0xb07c48, { rough: .8 }); m.mat('teja', 0xc9714c, { rough: .8 })
  m.at(9, 0, 0, 0, () => canopy(m, 120, 8, { h: 6 })); m.box('piso', [31, 0, 0], [34, .4, 70], { bottom: false })
  const W = 24, D = 54, n = 14, y = (t) => 8.4 + 3.2 * Math.sin(Math.PI * t); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, X = (t) => 18 + t * W; m.quad('blanco', [X(a), y(a), D / 2], [X(b), y(b), D / 2], [X(b), y(b), -D / 2], [X(a), y(a), -D / 2]); m.quad('madera', [X(a), y(a) - .5, -D / 2], [X(b), y(b) - .5, -D / 2], [X(b), y(b) - .5, D / 2], [X(a), y(a) - .5, D / 2]); for (const s of [-1, 1]) { const q = [[X(a), y(a) - .5, s * D / 2], [X(b), y(b) - .5, s * D / 2], [X(b), y(b), s * D / 2], [X(a), y(a), s * D / 2]]; m.quad('blanco', ...(s > 0 ? q : q.reverse())) } }
  for (const x of [18, 42]) { m.beam('blanco', [x, 8.2, -D / 2], [x, 8.2, D / 2], .5); for (let i = 0; i <= 9; i++) m.beam('blanco', [x, .4, -D / 2 + i * D / 9], [x, 8.2, -D / 2 + i * D / 9], .45) }
  m.box('teja', [30, .4, -17], [18, 5.4, 14]); m.box('teja', [30, .4, 17], [18, 5.4, 14]); for (const x of [20, 40]) m.quad('vidrio', [x, .4, -25], [x, .4, 25], [x, 8.4, 25], [x, 8.4, -25])
  for (let i = 0; i < 12; i++) tree(m, 54 + (i % 2) * 8, -38 + i * 7, 6 + i % 3, 2.6)
})
export const stations = [tipo]
