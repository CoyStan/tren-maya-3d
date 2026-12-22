import { Model, V } from './lib.mjs'
// Estaciones trazadas en planta sobre ortofoto: pixeles de recorte -> metros (x este, z sur) respecto a la coordenada de la estacion.
const px = (s) => (x, y) => [(x - 450) * s, (y - 450) * s]
const up3 = (m, mat, a, b, c) => { const n = V.cross(V.sub(b, a), V.sub(c, a)); n[1] >= 0 ? m.tri(mat, a, b, c) : m.tri(mat, a, c, b) }
const dn3 = (m, mat, a, b, c) => { const n = V.cross(V.sub(b, a), V.sub(c, a)); n[1] < 0 ? m.tri(mat, a, b, c) : m.tri(mat, a, c, b) }
const RAIL = .6
function base(m) {
  m.mat('piso', 0xd8d0c2, { rough: .95 }); m.mat('anden', 0xe4ded2, { rough: .9 }); m.mat('via', 0x7f786e, { rough: 1 }); m.mat('riel', 0x9a8f86, { rough: .3, metal: .85 })
  m.mat('blanco', 0xf4f1ea, { rough: .55 }); m.mat('vidrio', 0x8fb4bd, { rough: .08, metal: .2, alpha: .45 }); m.mat('acero', 0x4a4d4f, { rough: .45, metal: .6 }); m.mat('verde', 0x5f7f45, { rough: 1 }); m.mat('copa', 0x4c6f3a, { rough: 1 }); m.mat('luz', 0xffe7bd, { emissive: 0xffd9a0, glow: .5 })
}
function strip(m, a, b, w, fn) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI; m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ang, () => fn(L, w)) } // eje local Z = direccion a->b
const track = (m, L) => { m.box('via', [0, 0, 0], [3.6, .38, L], { bottom: false }); for (const s of [-1, 1]) m.box('riel', [s * .7525, .38, 0], [.09, .22, L], { bottom: false }) }
function canopy(m, L, w, { mat = 'blanco', h = 6.2, post = 'acero', step = 9, y = 1.55, fold = .7 } = {}) {
  m.box('anden', [0, 0, 0], [w - 1.2, y, L + 8], { bottom: false }); for (const s of [-1, 1]) m.box('luz', [s * (w / 2 - .85), y, 0], [.14, .02, L + 6], { bottom: false })
  const a = [-w / 2, h + fold, 0], b = [0, h, 0], c = [w / 2, h + fold, 0], t = .32, z = L / 2
  for (const [p, q] of [[a, b], [b, c]]) { const f = (r, dy, zz) => [r[0], r[1] + dy, zz]; m.quad(mat, f(p, t, z), f(q, t, z), f(q, t, -z), f(p, t, -z)); m.quad(mat, f(p, 0, -z), f(q, 0, -z), f(q, 0, z), f(p, 0, z)); m.quad(mat, f(p, 0, z), f(q, 0, z), f(q, t, z), f(p, t, z)); m.quad(mat, f(q, 0, -z), f(p, 0, -z), f(p, t, -z), f(q, t, -z)) }
  for (const s of [-1, 1]) { const x = s * w / 2, q = [[x, h + fold, z], [x, h + fold, -z], [x, h + fold + t, -z], [x, h + fold + t, z]]; m.quad(mat, ...(s > 0 ? q : q.reverse())) }
  const n = Math.max(2, Math.round(L / step)); for (let i = 0; i <= n; i++) { const zz = -z + 1.5 + i * (L - 3) / n; m.box(post, [0, y, zz], [.42, h - y, .42]); for (const s of [-1, 1]) m.beam(post, [0, h - 1.5, zz], [s * w * .42, h + fold * .84, zz], .18) }
}
function tree(m, x, z, h = 6, r = 2.4) { m.cyl('acero', [x, 0, z], .16, .12, h * .55, 5, { top: false }); m.cyl('copa', [x, h * .4, z], r * .75, r, h * .22, 7, { top: false }); m.cyl('copa', [x, h * .62, z], r, r * .35, h * .38, 7) }
const mk = (name, title, opts, fn) => { const f = () => { const m = new Model(name, opts); base(m); fn(m); return { model: m, meta: { title } } }; Object.defineProperty(f, 'name', { value: name }); return f }

const palenque = mk('estacion-palenque', 'Estación Palenque', { ao: 18, crease: 12 }, (m) => {
  const P = px(.5694); m.mat('oxido', 0xa5492d, { rough: .6, metal: .15 }); m.mat('jade', 0x2f7f5c, { rough: .42, metal: .2 }); m.mat('jade-claro', 0x4a9a73, { rough: .42, metal: .2 }); m.mat('bambu', 0xb98a52, { rough: .8 }); m.mat('concreto', 0xcfc8ba, { rough: .85 }); m.mat('azul', 0x4d8fae, { rough: .06, metal: .35, alpha: .62 })
  const ctr = P(447, 650), R = 67
  // plaza circular y anillo de sombra
  // la jardineria ya se ve en la ortofoto: aqui solo el anillo, sus columnas y el arbolado
  m.ring('oxido', ctr, R - 5.5, R + 1, 5.6, .5, 72)
  for (let i = 0; i < 36; i++) { const t = i / 36 * 6.2832; m.cyl('concreto', [ctr[0] + Math.cos(t) * (R - 2.2), .3, ctr[1] + Math.sin(t) * (R - 2.2)], .3, .3, 5.3, 6, { top: false }) }
  for (let i = 0; i < 34; i++) { const t = i * 2.4, r = 30 + (i * 37 % 26); tree(m, ctr[0] + Math.cos(t) * r, ctr[1] + Math.sin(t) * r, 6 + i % 4, 2.6) }
  // cubierta plegada
  const W = (x, y, h) => { const p = P(x, y); return [p[0], h, p[1]] }
  const v = [W(555, 410, 12), W(570, 422, 9), W(572, 490, 11.5), W(542, 588, 9), W(497, 612, 12.5), W(420, 590, 8.6), W(415, 548, 11), W(440, 528, 9), W(470, 478, 12)], Pk = W(497, 535, 25), Q = W(540, 455, 21), S = W(519, 545, 20), Rr = W(530, 500, 18)
  const F = [[Q, v[0], v[1]], [Q, v[1], v[2]], [Q, v[2], Rr], [Rr, v[2], v[3]], [S, Rr, v[3]], [S, v[3], v[4]], [Pk, S, v[4]], [Pk, v[4], v[5]], [Pk, v[5], v[6]], [Pk, v[6], v[7]], [Pk, v[7], v[8]], [Pk, v[8], Q], [Q, v[8], v[0]]], low = (p) => [p[0], p[1] - .7, p[2]]
  F.forEach((f, i) => { up3(m, i % 2 ? 'jade' : 'jade-claro', ...f); dn3(m, 'bambu', ...f.map(low)) }); up3(m, 'azul', Pk, S, Rr); up3(m, 'azul', Pk, Rr, Q)
  // costillas y nervaduras de lamina
  const edges = new Map(); F.forEach((f) => f.forEach((a, i) => { const b = f[(i + 1) % 3]; edges.set([a, b].map((p) => p.join()).sort().join('|'), [a, b]) }))
  for (const [a, b] of edges.values()) m.beam('oxido', V.add(a, [0, .1, 0]), V.add(b, [0, .1, 0]), .6, .5)
  for (const f of F) { const n = 7; for (let k = 1; k < n; k++) m.beam('jade', V.add(V.lerp(f[0], f[1], k / n), [0, .06, 0]), V.add(V.lerp(f[0], f[2], k / n), [0, .06, 0]), .1, .12) }
  for (let k = 1; k < 6; k++) { m.beam('oxido', V.lerp(Pk, Q, k / 6), V.lerp(S, Rr, k / 6), .2); }
  v.forEach((a, i) => { const b = v[(i + 1) % v.length], t = V.lerp(a, b, .5); m.quad('oxido', a, low(a), low(b), b); m.quad('oxido', b, low(b), low(a), a); const inn = V.lerp(t, Pk, .16); const foot = [inn[0], 0, inn[2]]; for (const q of [.1, .9]) { const top = V.lerp(a, b, q); m.beam('concreto', foot, [top[0] * .9 + Pk[0] * .1, top[1] + .2, top[2] * .9 + Pk[2] * .1], 1.0, .7) } })
  // muros de vidrio y celosia remetidos
  const ins = v.map((a) => V.lerp([a[0], 0, a[2]], [Pk[0], 0, Pk[2]], .22)); ins.forEach((a, i) => { const b = ins[(i + 1) % ins.length], h0 = v[i][1] + 1.6, h1 = v[(i + 1) % 9][1] + 1.6; m.quad('vidrio', a, b, [b[0], h1, b[2]], [a[0], h0, a[2]]); const n = Math.round(V.len(V.sub(a, b)) / 2.2); for (let k = 0; k <= n; k++) { const p = V.lerp(a, b, k / n); m.beam('acero', p, [p[0], h0 + (h1 - h0) * k / n, p[2]], .14) } for (const y of [4.2, 7.6]) m.beam('acero', [a[0], y, a[2]], [b[0], y, b[2]], .14) })
  const fl = v.map((a) => [a[0], a[2]]); for (let i = 1; i < 8; i++) up3(m, 'piso', [fl[0][0], .35, fl[0][1]], [fl[i][0], .35, fl[i][1]], [fl[i + 1][0], .35, fl[i + 1][1]])
  // andenes y vias
  strip(m, P(558.6, 404.2), P(650.2, 187.4), 13, (L, w) => { m.at(9, 0, 0, 0, () => track(m, L + 40)); canopy(m, L, w, { mat: 'oxido', h: 7.2, post: 'concreto' }) })
  strip(m, P(310, 430), P(440, 525), 7, (L, w) => { m.box('oxido', [0, 5, 0], [w, .4, L]); for (let i = 0; i < 9; i++) m.box('concreto', [0, 0, -L / 2 + 3 + i * (L - 6) / 8], [.5, 5, .5]) }); strip(m, P(540, 565), P(655, 590), 7, (L, w) => { m.box('oxido', [0, 5, 0], [w, .4, L]); for (let i = 0; i < 8; i++) m.box('concreto', [0, 0, -L / 2 + 3 + i * (L - 6) / 7], [.5, 5, .5]) })
})

const cancun = mk('estacion-cancun', 'Estación Cancún Aeropuerto', { ao: 20, crease: 20 }, (m) => {
  const H = 142, y = (x, z) => 15 + (x + z) * .02, T = 2.2; m.mat('cubierta', 0xf7f5ef, { rough: .35, metal: .05 }); m.mat('atrio', 0x1f3338, { rough: .06, metal: .5, alpha: .72 }); m.mat('madera', 0xb58857, { rough: .8 })
  m.box('piso', [0, 0, 0], [H + 26, .5, H + 26], { bottom: false }); const h = H / 2, a = 23.5
  // cubierta con vacio central acristalado
  for (const [x0, x1, z0, z1] of [[-h, h, -h, -a], [-h, h, a, h], [-h, -a, -a, a], [a, h, -a, a]]) { const c = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], t = c.map(([x, z]) => [x, y(x, z) + T, z]), b = c.map(([x, z]) => [x, y(x, z), z]); m.quad('cubierta', ...t); m.quad('madera', ...[...b].reverse()); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad('cubierta', b[i], b[j], t[j], t[i]) } }
  const g = [[-a, a], [a, a], [a, -a], [-a, -a]].map(([x, z]) => [x, y(x, z) + T + .2, z]), top = [0, y(0, 0) + T + 5.5, 0]; for (let i = 0; i < 4; i++) { m.tri('atrio', g[i], g[(i + 1) % 4], top); m.beam('cubierta', g[i], top, .45) ; for (let k = 1; k < 8; k++) { m.beam('cubierta', V.lerp(g[i], g[(i + 1) % 4], k / 8), V.lerp(V.lerp(g[i], g[(i + 1) % 4], k / 8), top, .97), .16); m.beam('cubierta', V.lerp(g[i], top, k / 8), V.lerp(g[(i + 1) % 4], top, k / 8), .16) } }
  // reticula espacial inferior
  const N = 14; for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) { const p = -h + i * H / N, q0 = -h + j * H / N, q1 = q0 + H / N; if (Math.abs(p) < a - 1 && Math.abs((q0 + q1) / 2) < a) continue; m.beam('cubierta', [p, y(p, q0) - .15, q0], [p, y(p, q1) - .15, q1], .3, .5); m.beam('cubierta', [q0, y(q0, p) - .15, p], [q1, y(q1, p) - .15, p], .3, .5) }
  for (let i = 1; i < N; i++) for (const s of [-1, 1]) { const p = -h + i * H / N; if (Math.abs(p) < a) for (const e of [-1, 1]) m.beam('acero', [e * h, y(e * h, p) + T + .05, p], [e * a, y(e * a, p) + T + .05, p], .12, .1); m.beam('acero', [p, y(p, s * h) + T + .05, s * h], [p, y(p, s * a) + T + .05, s * a], .12, .1) }
  // columnas arbol
  for (const cx of [-54, -32, 32, 54, 0]) for (const cz of [-54, -32, 0, 32, 54]) { if (cx === 0 && cz === 0) continue; const f = [cx, .5, cz], k = [cx, 7.5, cz]; m.cyl('blanco', f, .62, .5, 7, 8, { top: false }); for (const [dx, dz] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) m.beam('blanco', k, [cx + dx, y(cx + dx, cz + dz) - .2, cz + dz], .42) }
  // fachadas
  const w = 60; for (const [ax, az, bx, bz] of [[-w, w, w, w], [w, w, w, -w], [w, -w, -w, -w], [-w, -w, -w, w]]) { m.quad('vidrio', [ax, .5, az], [bx, .5, bz], [bx, y(bx, bz), bz], [ax, y(ax, az), az]); for (let k = 0; k <= 30; k++) { const x = ax + (bx - ax) * k / 30, z = az + (bz - az) * k / 30; m.beam('acero', [x, .5, z], [x, y(x, z), z], .16) } for (const yy of [4.5, 8.5, 12]) m.beam('acero', [ax, yy, az], [bx, yy, bz], .14) }
  m.box('blanco', [0, 7, -40], [100, .5, 26]); m.box('blanco', [0, 7, 40], [100, .5, 26]); m.box('madera', [-30, .5, -40], [22, 6.5, 18]); m.box('madera', [30, .5, 40], [22, 6.5, 18])
  // andenes en peine hacia el poniente
  for (let i = 0; i < 8; i++) { const z = -44 + i * 12.5; m.at(-126, 0, z, 90, () => track(m, 130)); if (i % 2 === 0) m.at(-126, 0, z + 6.25, 90, () => canopy(m, 116, 8.4, { h: 6.4 })) }
  for (let i = 0; i < 30; i++) tree(m, 78 + (i % 3) * 7, -76 + (i / 3 | 0) * 16, 7 + i % 3, 2.8)
})

const teya = mk('estacion-merida-teya', 'Estación Mérida Teya', { ao: 14, crease: 20 }, (m) => {
  const P = px(.5577), poly = (...a) => a.map(([x, y]) => P(x, y)); m.mat('terracota', 0xb9684a, { rough: .85 }); m.mat('techo', 0xd9b59b, { rough: .9 }); m.mat('boveda', 0x5b96b5, { rough: .06, metal: .35, alpha: .6 }); m.mat('celosia', 0xf3eee4, { rough: .7 })
  m.prism('piso', 'piso', poly([215, 290], [420, 310], [410, 640], [180, 560]), 0, .4)
  const blk = (pts, h, lat) => { m.prism('terracota', 'techo', pts, .4, h); let c = [0, 0]; pts.forEach((p) => { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length })
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L], s = ((p[0] + q[0]) / 2 - c[0]) * n[0] + ((p[1] + q[1]) / 2 - c[1]) * n[1] > 0 ? 1 : -1, off = .5 * s; m.beam('techo', [p[0], h + .45, p[1]], [q[0], h + .45, q[1]], .6, .9)
      if (!lat || L < 12) return; const k = Math.round(L / 2.4), A = (t, y) => [p[0] + (q[0] - p[0]) * t + n[0] * off, y, p[1] + (q[1] - p[1]) * t + n[1] * off]; for (let j = 1; j < k; j++) { m.rod('celosia', A(j / k, 1), A(Math.min(1, (j + 1) / k), h - 1), .13); m.rod('celosia', A(j / k, 1), A((j - 1) / k, h - 1), .13) } for (const y of [1, h - 1]) m.beam('celosia', A(0, y), A(1, y), .3) }) }
  blk(poly([270, 375], [305, 390], [255, 535], [213, 520]), 12, 1); blk(poly([345, 405], [395, 410], [390, 480], [340, 595], [283, 585], [300, 540]), 12.6, 1); blk(poly([247, 305], [278, 313], [262, 375], [218, 365]), 8, 0)
  // boveda de vidrio
  const A = P(310, 395), B = P(345, 405), C = P(295, 545), D = P(260, 535), n = 22, k = 8, pt = (i, j) => { const t = i / n, a = V.lerp([A[0], 0, A[1]], [D[0], 0, D[1]], t), b = V.lerp([B[0], 0, B[1]], [C[0], 0, C[1]], t), p = V.lerp(a, b, j / k); return [p[0], 11.5 + 6.5 * Math.sin(Math.PI * j / k), p[2]] }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { up3(m, 'boveda', pt(i, j), pt(i, j + 1), pt(i + 1, j + 1)); up3(m, 'boveda', pt(i, j), pt(i + 1, j + 1), pt(i + 1, j)); m.rod('blanco', pt(i, j), pt(i, j + 1), .16); if (j) m.rod('blanco', pt(i, j), pt(i + 1, j), .1) } for (const i of [0, n]) { for (let j = 0; j < k; j++) { const p = pt(i, j), q = pt(i, j + 1); m.quad('vidrio', [p[0], .4, p[2]], [q[0], .4, q[2]], q, p) } }
  // el segundo par se recorre 3.3 m para que la via principal de OSM quede entre andenes
  for (const [a, b, off, tr] of [[P(467, 325), P(342, 665), 0, [-3, 3]], [P(526, 350), P(407, 690), 3.3, [-3]]]) strip(m, a, b, 0, (L) => m.at(off, 0, 0, 0, () => { for (const x of [-10.5, 10.5]) m.at(x, 0, 0, 0, () => canopy(m, L, 9.5, { h: 6.8 })); for (const x of tr) m.at(x, 0, 0, 0, () => track(m, L + 40)) }))
  strip(m, P(335, 130), P(270, 295), 0, (L) => { for (let i = 0; i < 9; i++) { const z = -L / 2 + (i + .5) * L / 9, d = L / 18; for (const f of [1, -1]) { const q = [[-9, 5, z], [9, 5, z], [9, 7.4, z + f * d], [-9, 7.4, z + f * d]]; m.quad('blanco', ...q); m.quad('blanco', ...q.reverse()) } for (const x of [-7, 7]) m.box('acero', [x, 0, z], [.3, 5, .3]) } m.box('piso', [0, 0, 0], [22, .3, L + 6], { bottom: false }) })
  for (let i = 0; i < 34; i++) { const p = P(150 + (i * 53 % 60), 260 + i * 11); tree(m, p[0], p[1], 6 + i % 4, 2.6) }
})

const chichen = mk('estacion-chichen-itza', 'Estación Chichén Itzá', { ao: 14, crease: 20 }, (m) => {
  const P = px(.5585), c = P(410, 540); m.mat('piedra', 0xe9e2d2, { rough: .9 }); m.mat('terraza', 0xb8b1a4, { rough: .95 }); m.mat('madera', 0xa9794a, { rough: .8 })
  m.prism('terraza', 'terraza', [P(338, 440), P(502, 480), P(485, 640), P(312, 622)], 0, .8)
  m.at(c[0], .8, c[1], 6, () => {
    const H = 36.5, a = 16, h = 9.5; for (const [x0, x1, z0, z1] of [[-H, H, -H, -a], [-H, H, a, H], [-H, -a, -a, a], [a, H, -a, a]]) { const X = (x0 + x1) / 2, Z = (z0 + z1) / 2; m.box('blanco', [X, h, Z], [x1 - x0, 1.1, z1 - z0]); }
    for (const s of [-1, 1]) { m.box('blanco', [0, h + 1.1, s * (H - .3)], [2 * H, .9, .6]); m.box('blanco', [s * (H - .3), h + 1.1, 0], [.6, .9, 2 * H - 1.2]); m.box('blanco', [0, h + 1.1, s * (a + .3)], [2 * a + 1.2, .9, .6]); m.box('blanco', [s * (a + .3), h + 1.1, 0], [.6, .9, 2 * a], {}) }
    for (let i = 0; i <= 14; i++) { const p = -H + 1.2 + i * (2 * H - 2.4) / 14; for (const s of [-1, 1]) { m.box('blanco', [p, 0, s * (H - 1.2)], [.55, h, 1.5]); if (i && i < 14) m.box('blanco', [s * (H - 1.2), 0, p], [1.5, h, .55]) } }
    for (let i = 0; i <= 8; i++) { const p = -a - .7 + i * (2 * a + 1.4) / 8; for (const s of [-1, 1]) { m.cyl('blanco', [p, 0, s * (a + .7)], .35, .35, h, 8, { top: false }); if (i && i < 8) m.cyl('blanco', [s * (a + .7), 0, p], .35, .35, h, 8, { top: false }) } }
    // nucleos con talud y tablero
    for (const [x, z, w, d] of [[-26, -26, 17, 17], [26, -26, 17, 17], [26, 26, 17, 17], [-26, 26, 17, 17]]) { m.box('piedra', [x, 0, z], [w, h, d]); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) m.box('madera', [x + s * (w / 2 + .06), 1 + k * 1.35, z], [.12, .5, d - 2]) }
    for (const s of [-1, 1]) { m.quad('vidrio', [-17, 0, s * 26], [17, 0, s * 26], [17, h, s * 26], [-17, h, s * 26]); m.quad('vidrio', [s * 26, 0, -17], [s * 26, 0, 17], [s * 26, h, 17], [s * 26, h, -17]) }
    m.box('verde', [0, 0, 0], [26, .4, 26], { bottom: false }); for (let i = 0; i < 9; i++) tree(m, -9 + (i % 3) * 9, -9 + (i / 3 | 0) * 9, 7.5 + i % 3, 2.7)
  })
  // puente peatonal y volumenes sobre las vias
  strip(m, P(425, 490), P(450, 290), 14, (L) => { m.box('blanco', [0, 8.6, 0], [13, .8, L]); m.box('blanco', [0, 13.2, 0], [14, .6, L]); for (let i = 0; i <= 16; i++) { const z = -L / 2 + i * L / 16; for (const s of [-1, 1]) m.box('blanco', [s * 6.3, 9.4, z], [.35, 3.8, .35]); if (i % 4 === 2) for (const s of [-1, 1]) m.box('blanco', [s * 5, 0, z], [1, 8.6, 1.4]) } for (const s of [-1, 1]) m.quad('vidrio', [s * 6.2, 9.4, -L / 2], [s * 6.2, 9.4, L / 2], [s * 6.2, 13.2, L / 2], [s * 6.2, 13.2, -L / 2]) })
  for (const q of [P(427, 250), P(490, 262)]) m.at(q[0], 0, q[1], 9, () => { for (const x of [-7.5, 7.5]) for (const z of [-15.5, -3, 15.5]) m.box('blanco', [x, 0, z], [1.6, 13.4, 1.8]); m.box('blanco', [0, 13.4, 0], [18.4, 1.2, 36]); m.box('blanco', [0, 8.4, 0], [18, .8, 35]); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) m.box('madera', [s * 8.9, 9.2, -16 + i * 2.9], [.2, 4.2, .5]) })
  strip(m, P(285, 205), P(640, 275), 0, (L) => { canopy(m, L, 9, { h: 6.6 }) }); strip(m, P(280, 258), P(625, 325), 0, (L) => canopy(m, L, 9, { h: 6.6 }))
  for (let i = 0; i < 30; i++) { const p = P(300 + i * 7.5, 665 + (i % 3) * 12); tree(m, p[0], p[1], 6.5 + i % 4, 2.7) }
})

const tulum = mk('estacion-tulum', 'Estación Tulum', { ao: 16, crease: 48 }, (m) => {
  const P = px(.5603), c = P(405, 290); m.mat('grc', 0xefe5d0, { rough: .7 }); m.mat('madera', 0xb07c48, { rough: .75 }); m.mat('claraboya', 0x7fb0b4, { rough: .06, metal: .3, alpha: .5 })
  m.at(c[0] + 7.2, 0, c[1] + 12, 58.3, () => { // eje local Z a lo largo de la via; la via principal pasa en x = -37.7
    const La = 85, wid = (u) => 31 * Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.1), .72) * (1 - .1 * u), S = (u, v) => { const w = wid(u), e = Math.pow(Math.max(0, 1 - u * u), .55), k = Math.abs(v), y = 3.1 * (1 - e) * .6 + 14.4 * e * Math.pow(Math.max(0, 1 - k ** 2.3), .62) + 1.1 * Math.cos(v * 9.42) * e * (k < .8 ? 1 : 0) * .55 - .0; return [v * w, Math.max(.05, y), u * La] }
    const nu = 34, nv = 14, q = (i, j) => S(-1 + 2 * i / nu, -1 + 2 * j / nv), clampI = (i) => Math.max(0, Math.min(nu, i)), cj = (j) => Math.max(0, Math.min(nv, j)), in_ = (p) => [p[0] * .975, Math.max(0, p[1] - .75), p[2]]
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { if ((i + j) % 2) continue // centro de rombo
      const cs = [q(clampI(i - 1), j), q(i, cj(j + 1)), q(clampI(i + 1), j), q(i, cj(j - 1))], ce = q(i, j), v = Math.abs(-1 + 2 * j / nv), edge = i < 3 || i > nu - 3 || j < 1 || j > nv - 1, k = edge ? 0 : .36 + .34 * (1 - v)
      if (edge) { for (let a = 0; a < 4; a++) { up3(m, 'grc', cs[a], cs[(a + 1) % 4], ce); dn3(m, 'madera', in_(cs[a]), in_(cs[(a + 1) % 4]), in_(ce)) } continue }
      const inn = cs.map((p) => V.lerp(ce, p, k)); for (let a = 0; a < 4; a++) { const b = (a + 1) % 4; up3(m, 'grc', cs[a], cs[b], inn[b]); up3(m, 'grc', cs[a], inn[b], inn[a]); dn3(m, 'madera', in_(cs[a]), in_(cs[b]), in_(inn[b])); dn3(m, 'madera', in_(cs[a]), in_(inn[b]), in_(inn[a])); const s = [inn[a], inn[b], in_(inn[b]), in_(inn[a])]; m.quad('madera', ...s); m.quad('madera', ...s.reverse()) }
      up3(m, 'claraboya', inn[0], inn[1], inn[2]); up3(m, 'claraboya', inn[0], inn[2], inn[3]) }
    for (const s of [-1, 1]) for (let i = 2; i < nu - 2; i += 1) { const a = S(-1 + 2 * i / nu, s), b = S(-1 + 2 * (i + 1) / nu, s); m.beam('grc', a, b, .9, .7) }
    m.box('piso', [0, 0, 0], [40, .35, 128], { bottom: false }); m.box('madera', [-14, .35, -14], [10, 4, 26]); m.box('madera', [-14, .35, 22], [10, 4, 22])
    m.at(-48.6, 0, 0, 0, () => canopy(m, 190, 9, { mat: 'grc', h: 6.8, fold: .9 })); m.box('anden', [-30.6, 0, 0], [5, 1.55, 176], { bottom: false })
    for (let i = 0; i < 40; i++) tree(m, 42 + (i % 4) * 7, -84 + i * 4.3, 6 + i % 4, 2.7)
  })
})
// Estacion tipo: volumetria generica para las estaciones sin levantamiento propio. Eje Z a lo largo de la via, edificio hacia +X
const tipo = mk('estacion-tipo', 'Estación tipo (volumetría genérica)', { ao: 12, crease: 24 }, (m) => {
  m.mat('madera', 0xb07c48, { rough: .8 }); m.mat('teja', 0xc9714c, { rough: .8 })
  m.at(9, 0, 0, 0, () => canopy(m, 120, 8, { h: 6 })); m.box('piso', [31, 0, 0], [34, .4, 70], { bottom: false })
  const W = 24, D = 54, n = 14, y = (t) => 8.4 + 3.2 * Math.sin(Math.PI * t); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, X = (t) => 18 + t * W; m.quad('blanco', [X(a), y(a), D / 2], [X(b), y(b), D / 2], [X(b), y(b), -D / 2], [X(a), y(a), -D / 2]); m.quad('madera', [X(a), y(a) - .5, -D / 2], [X(b), y(b) - .5, -D / 2], [X(b), y(b) - .5, D / 2], [X(a), y(a) - .5, D / 2]); for (const s of [-1, 1]) { const q = [[X(a), y(a) - .5, s * D / 2], [X(b), y(b) - .5, s * D / 2], [X(b), y(b), s * D / 2], [X(a), y(a), s * D / 2]]; m.quad('blanco', ...(s > 0 ? q : q.reverse())) } }
  for (const x of [18, 42]) { m.beam('blanco', [x, 8.2, -D / 2], [x, 8.2, D / 2], .5); for (let i = 0; i <= 9; i++) m.beam('blanco', [x, .4, -D / 2 + i * D / 9], [x, 8.2, -D / 2 + i * D / 9], .45) }
  m.box('teja', [30, .4, -17], [18, 5.4, 14]); m.box('teja', [30, .4, 17], [18, 5.4, 14]); for (const x of [20, 40]) m.quad('vidrio', [x, .4, -25], [x, .4, 25], [x, 8.4, 25], [x, 8.4, -25])
  for (let i = 0; i < 12; i++) tree(m, 54 + (i % 2) * 8, -38 + i * 7, 6 + i % 3, 2.6)
})
export const stations = [tipo, palenque, cancun, teya, chichen, tulum]
