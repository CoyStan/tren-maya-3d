// Constructor procedural minimo: sopa de triangulos por material, normales con angulo de pliegue,
// oclusion ambiental horneada en COLOR_0 y exportacion glTF 2.0 con Meshopt.
// Ejes: +X este, +Y arriba, -Z norte, metros, base en y = 0 (estandar de monumentos de Mexico 3D).
import { Document, Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { statSync } from 'node:fs'

const srgb = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 })
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(...a), norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] },
  lerp: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
}
export class Model {
  constructor(name, { ao = 14, crease = 32, ground = true } = {}) { this.name = name; this.mats = new Map(); this.stack = [(p) => p]; this.o = { ao, crease, ground } }
  mat(id, color, { metal = 0, rough = .7, emissive = 0, glow = 1, alpha = 1, twoSided = false } = {}) {
    this.mats.set(id, { id, color, metal, rough, emissive, glow, alpha, twoSided, tris: [] }); return id
  }
  // transformacion local: desplazamiento y giro sobre Y (grados, horario visto desde arriba)
  at(x, y, z, rotDeg, fn) {
    const r = -rotDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), up = this.stack.at(-1)
    this.stack.push((p) => up([p[0] * c + p[2] * s + x, p[1] + y, -p[0] * s + p[2] * c + z])); fn(); this.stack.pop()
  }
  tri(m, a, b, c) {
    const f = this.stack.at(-1), [A, B, C] = [a, b, c].map((p) => { const q = f(p); return this.o.ground ? [q[0], Math.max(0, q[1]), q[2]] : q })
    if (V.len(V.cross(V.sub(B, A), V.sub(C, A))) < 1e-5) return
    this.mats.get(m).tris.push(A, B, C)
  }
  quad(m, a, b, c, d) { this.tri(m, a, b, c); this.tri(m, a, c, d) }
  box(m, [x, y, z], [w, h, d], { top = true, bottom = true } = {}) { // centro en planta, y = base
    const X = w / 2, Z = d / 2, q = (sx, yy, sz) => [x + sx * X, yy, z + sz * Z], a = y, b = y + h
    this.quad(m, q(-1, a, 1), q(1, a, 1), q(1, b, 1), q(-1, b, 1)); this.quad(m, q(1, a, -1), q(-1, a, -1), q(-1, b, -1), q(1, b, -1))
    this.quad(m, q(1, a, 1), q(1, a, -1), q(1, b, -1), q(1, b, 1)); this.quad(m, q(-1, a, -1), q(-1, a, 1), q(-1, b, 1), q(-1, b, -1))
    if (top) this.quad(m, q(-1, b, 1), q(1, b, 1), q(1, b, -1), q(-1, b, -1)); if (bottom) this.quad(m, q(-1, a, -1), q(1, a, -1), q(1, a, 1), q(-1, a, 1))
  }
  beam(m, a, b, w = .4, h = w, caps = false) {
    const d = V.norm(V.sub(b, a)); let s = V.cross(d, [0, 1, 0]); if (V.len(s) < .02) s = [1, 0, 0]; s = V.norm(s); const u = V.norm(V.cross(s, d))
    const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => V.add(V.mul(s, i * w / 2), V.mul(u, j * h / 2)))
    for (let i = 0; i < 4; i++) { const p = k[i], q = k[(i + 1) % 4]; this.quad(m, V.add(a, q), V.add(a, p), V.add(b, p), V.add(b, q)) }
    if (caps) { this.quad(m, ...k.map((p) => V.add(a, p))); this.quad(m, ...k.map((p) => V.add(b, p)).reverse()) }
  }
  rod(m, a, b, r = .1) { // seccion triangular, para reticulas densas
    const d = V.norm(V.sub(b, a)); let s = V.cross(d, [0, 1, 0]); if (V.len(s) < .02) s = [1, 0, 0]; s = V.norm(s); const u = V.norm(V.cross(s, d))
    const k = [0, 1, 2].map((i) => { const t = i * 2.0944 + 1.5708; return V.add(V.mul(s, Math.cos(t) * r), V.mul(u, Math.sin(t) * r)) })
    for (let i = 0; i < 3; i++) { const p = k[i], q = k[(i + 1) % 3]; this.quad(m, V.add(a, p), V.add(a, q), V.add(b, q), V.add(b, p)) }
  }
  cyl(m, [x, y, z], r0, r1, h, n = 10, { top = true } = {}) {
    for (let i = 0; i < n; i++) {
      const t0 = i / n * 2 * Math.PI, t1 = (i + 1) / n * 2 * Math.PI, p = (t, r, yy) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r]
      this.quad(m, p(t1, r0, y), p(t0, r0, y), p(t0, r1, y + h), p(t1, r1, y + h)); if (top && r1 > .01) this.tri(m, [x, y + h, z], p(t1, r1, y + h), p(t0, r1, y + h))
    }
  }
  prism(mSide, mTop, pts, y0, y1, { bottom = false } = {}) { // poligono convexo [x,z]; cualquier sentido
    let ar = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; ar += p[0] * q[1] - q[0] * p[1] }); if (ar > 0) pts = [...pts].reverse()
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; this.quad(mSide, [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]) })
    for (let i = 1; i < pts.length - 1; i++) { this.tri(mTop, [pts[0][0], y1, pts[0][1]], [pts[i][0], y1, pts[i][1]], [pts[i + 1][0], y1, pts[i + 1][1]]); if (bottom) this.tri(mTop, [pts[0][0], y0, pts[0][1]], [pts[i + 1][0], y0, pts[i + 1][1]], [pts[i][0], y0, pts[i][1]]) }
  }
  ring(m, [x, z], r0, r1, y, h, n = 48) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, p = (t, r, yy) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r]
      this.quad(m, p(a, r0, y + h), p(b, r0, y + h), p(b, r1, y + h), p(a, r1, y + h)); this.quad(m, p(b, r0, y), p(a, r0, y), p(a, r1, y), p(b, r1, y))
      this.quad(m, p(b, r1, y), p(a, r1, y), p(a, r1, y + h), p(b, r1, y + h)); this.quad(m, p(a, r0, y), p(b, r0, y), p(b, r0, y + h), p(a, r0, y + h))
    }
  }
  async write(dir) {
    const mats = [...this.mats.values()].filter((m) => m.tris.length), all = mats.flatMap((m) => m.tris)
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of all) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]) }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(all.flat()), 3)); const bvh = new MeshBVH(g), ray = new Ray()
    const dirs = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + .5) / 40 * 2, r = Math.sqrt(1 - y * y), t = i * 2.39996; dirs.push([Math.cos(t) * r, y, Math.sin(t) * r]) }
    const cosC = Math.cos(this.o.crease * Math.PI / 180), doc = new Document().setLogger(new Logger(Logger.Verbosity.ERROR)); doc.createBuffer(); const mesh = doc.createMesh(this.name); let tris = 0
    mats.forEach((m, panel) => {
      const n = m.tris.length / 3, fn = []; for (let i = 0; i < n; i++) fn.push(V.norm(V.cross(V.sub(m.tris[i * 3 + 1], m.tris[i * 3]), V.sub(m.tris[i * 3 + 2], m.tris[i * 3]))))
      const key = (p) => p.map((v) => Math.round(v * 200)).join(), map = new Map(); m.tris.forEach((p, i) => { const k = key(p); map.has(k) ? map.get(k).push(i) : map.set(k, [i]) })
      const N = new Float32Array(n * 9), P = new Float32Array(m.tris.flat()), C = new Uint8Array(n * 12), cache = new Map()
      m.tris.forEach((p, i) => {
        const f = fn[i / 3 | 0]; let s = [0, 0, 0]; for (const j of map.get(key(p))) { const q = fn[j / 3 | 0]; if (V.dot(f, q) > cosC) s = V.add(s, q) } s = V.norm(s); N.set(s, i * 3)
        const ck = key(p) + s.map((v) => v.toFixed(1)); let ao = cache.get(ck)
        if (ao === undefined) {
          let hit = 0, tot = 0; const o = V.add(p, V.mul(s, .06))
          for (const d of dirs) { const c = V.dot(d, s); if (c <= .05) continue; tot += c; ray.origin.set(...o); ray.direction.set(...d); const h = bvh.raycastFirst(ray, DoubleSide); let t = h ? h.distance : 1e9; if (this.o.ground && d[1] < 0) t = Math.min(t, (o[1] - lo[1] + .05) / -d[1]); if (t < this.o.ao) hit += c * (1 - t / this.o.ao) ** .7 }
          ao = Math.round(255 * Math.max(.2, 1 - .86 * hit / tot)); cache.set(ck, ao)
        }
        C.set([ao, ao, ao, 255], i * 4)
      })
      const acc = (t, a, norm) => doc.createAccessor().setType(t).setArray(a).setNormalized(!!norm)
      const mt = doc.createMaterial(m.id).setBaseColorFactor([...srgb(m.color), m.alpha]).setMetallicFactor(m.metal).setRoughnessFactor(m.rough).setDoubleSided(m.twoSided || m.alpha < 1)
      if (m.emissive) mt.setEmissiveFactor(srgb(m.emissive).map((v) => v * m.glow)); if (m.alpha < 1) mt.setAlphaMode('BLEND')
      mesh.addPrimitive(doc.createPrimitive().setMaterial(mt).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('COLOR_0', acc('VEC4', C, true)).setAttribute('_PANEL', acc('SCALAR', new Uint8Array(n * 3).fill(panel)))); tris += n
    })
    doc.createScene().addChild(doc.createNode(this.name).setMesh(mesh)); doc.getRoot().getAsset().generator = 'tren-maya-3d'
    await MeshoptEncoder.ready; await MeshoptDecoder.ready
    await doc.transform(weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10 }))
    const file = `${dir}/${this.name}.glb`; await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(file, doc)
    const kb = statSync(file).size / 1000; console.log(`${this.name.padEnd(26)} ${String(tris).padStart(6)} tri  ${kb.toFixed(0).padStart(4)} KB  y ${lo[1].toFixed(2)}..${hi[1].toFixed(2)}`)
    return { id: this.name, file: `models/${this.name}.glb`, triangles: tris, bytes: statSync(file).size, height_m: +(hi[1] - lo[1]).toFixed(2), attributes: ['NORMAL', '_PANEL'], panels: Object.fromEntries(mats.map((m, i) => [i, m.id])) }
  }
}
