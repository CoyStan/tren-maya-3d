import * as THREE from 'three'
import { C, PHASES, kLat, latOf, type Path } from '../core'

const col = (h: string) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})` }
const VERT = /* glsl */ `
attribute vec3 tangent3; attribute float side; attribute float dist; attribute vec4 dates; attribute float ground;
uniform float uPx, uMpp, uWc, uMeters, uUseGround, uBias; varying float vSide, vDist; varying vec4 vD; varying float vW;
void main() {
  vec3 p = position; if (uUseGround > .5) p.y = ground;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  float mpp = uMpp * max(c.w, .001) / uWc;                 // metros por pixel a la distancia del vertice
  float w = max(uMeters, uPx * mpp) * .5; vec3 n = normalize(vec3(-tangent3.z, 0., tangent3.x));
  c = projectionMatrix * modelViewMatrix * vec4(p + n * side * w, 1.); c.z -= uBias * c.w;
  gl_Position = c; vSide = side; vDist = dist; vD = dates; vW = w * 2. / mpp;
}`
const FRAG = /* glsl */ `
uniform float uT, uOpacity, uDash, uDim; varying float vSide, vDist; varying vec4 vD; varying float vW;
void main() {
  vec3 c = ${col(PHASES[0].color)}; float a = 1., edge = abs(vSide), aa = 1.5 / max(vW, 1.5); float core = 1. - smoothstep(.56 - aa, .56 + aa, edge);
  float hot = 0.;
  if (uT < vD.x) { float d = fract(vDist / uDash); a = (smoothstep(.0, .06, d) - smoothstep(.56, .62, d)) * .92; }
  else if (uT < vD.y) { c = ${col(PHASES[1].color)}; hot = 1. - (uT - vD.x) / .12; }
  else if (uT < vD.z) { c = ${col(PHASES[2].color)}; hot = 1. - (uT - vD.y) / .12; }
  else if (uT < vD.w) { c = ${col(PHASES[3].color)}; hot = 1. - (uT - vD.z) / .12; }
  else { c = ${col(PHASES[4].color)}; hot = 1. - (uT - vD.w) / .12; }
  c = mix(c, vec3(1., .96, .84), clamp(hot, 0., 1.) * .65);
  vec3 casing = uT < vD.x ? vec3(.10, .09, .06) : (uT >= vD.w ? vec3(1., .985, .94) : vec3(.12, .09, .06));
  c = mix(casing, c, core); a *= mix(uT < vD.x ? .35 : .9, 1., core); a *= 1. - smoothstep(1. - aa * 2., 1., edge);
  gl_FragColor = vec4(c, a * uOpacity * uDim); 
  #include <colorspace_fragment>
}`
const FRAG_CLEAR = /* glsl */ `
uniform float uT, uOpacity; varying float vSide, vDist; varying vec4 vD;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  if (uT < vD.x) discard; float g = n(vec2(vDist * .05, vSide * 3.)) * .6 + n(vec2(vDist * .23, vSide * 9.)) * .4; float e = 1. - smoothstep(.72 + g * .2, .86 + g * .14, abs(vSide));
  vec3 c = mix(vec3(.60, .47, .31), vec3(.80, .71, .56), g); float a = uT < vD.y ? .95 : .72; a *= smoothstep(0., .06, uT - vD.x);
  gl_FragColor = vec4(c, e * a * uOpacity);
  #include <colorspace_fragment>
}`
export interface Ribbon { group: THREE.Group; line: THREE.ShaderMaterial[]; clear: THREE.ShaderMaterial; place: (ox: number, oy: number) => void }
export function ribbon(paths: Path[], water: (p: Path, s: number) => boolean): Ribbon {
  const group = new THREE.Group(), line: THREE.ShaderMaterial[] = [], meshes: { m: THREE.Object3D; x: number; y: number }[] = []
  const uni = () => ({ uT: { value: 0 }, uOpacity: { value: 1 }, uPx: { value: 7 }, uMpp: { value: 1 }, uWc: { value: 1 }, uMeters: { value: 0 }, uDash: { value: 1000 }, uUseGround: { value: 0 }, uBias: { value: 0 }, uDim: { value: 1 } })
  // lista opaca con mezcla propia: se dibuja antes que los modelos y nunca los tapa
  const blend = { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.DoubleSide } as const
  const clear = new THREE.ShaderMaterial({ uniforms: uni(), vertexShader: VERT, fragmentShader: FRAG_CLEAR, ...blend }); clear.uniforms.uUseGround.value = 1; clear.uniforms.uBias.value = .0012
  for (const p of paths) {
    const st = 2, m = Math.floor((p.n - 1) / st) + 1, idx = Array.from({ length: m }, (_, i) => Math.min(p.n - 1, i * st)); if (idx[m - 1] !== p.n - 1) idx.push(p.n - 1)
    const N = idx.length, pos = new Float32Array(N * 6), tan = new Float32Array(N * 6), side = new Float32Array(N * 2), dist = new Float32Array(N * 2), dates = new Float32Array(N * 8), gr = new Float32Array(N * 2), ind: number[] = []
    idx.forEach((i, j) => {
      const k = kLat(latOf(p.y[i])), a = idx[Math.max(0, j - 1)], b = idx[Math.min(N - 1, j + 1)]
      for (const s of [0, 1]) { const v = j * 2 + s; pos.set([(p.x[i] - p.x[0]) * C, (p.deck[i] + .4) * k, (p.y[i] - p.y[0]) * C], v * 3); tan.set([(p.x[b] - p.x[a]) * C, 0, (p.y[b] - p.y[a]) * C], v * 3); side[v] = s ? 1 : -1; dist[v] = i * p.step * k; gr[v] = (p.ground[i] + .5) * k; for (let q = 0; q < 4; q++) dates[v * 4 + q] = p.dates[i * 4 + q] }
      if (j) { const v = j * 2; ind.push(v - 2, v - 1, v, v - 1, v + 1, v) }
    })
    const g = new THREE.BufferGeometry(), A = (n: string, a: Float32Array, s: number) => g.setAttribute(n, new THREE.BufferAttribute(a, s)); A('position', pos, 3); A('tangent3', tan, 3); A('side', side, 1); A('dist', dist, 1); A('dates', dates, 4); A('ground', gr, 1); g.setIndex(ind)
    const mat = new THREE.ShaderMaterial({ uniforms: uni(), vertexShader: VERT, fragmentShader: FRAG, ...blend, depthTest: false }); line.push(mat)
    const mesh = new THREE.Mesh(g, mat), dry = new THREE.BufferGeometry(), cl = new THREE.Mesh(dry, clear); for (const [k, a] of Object.entries(g.attributes)) dry.setAttribute(k, a); dry.setIndex(ind.filter((_, i) => { const j = Math.floor(i / 6); return !water(p, ((idx[j] + idx[j + 1]) / 2) * p.step) })); mesh.renderOrder = -8; cl.renderOrder = -9; mesh.frustumCulled = cl.frustumCulled = false; mesh.name = 'line'; cl.name = 'clear'; group.add(mesh, cl)
    for (const o of [mesh, cl]) meshes.push({ m: o, x: p.x[0], y: p.y[0] })
  }
  return { group, line, clear, place: (ox, oy) => { for (const q of meshes) q.m.position.set((q.x - ox) * C, 0, (q.y - oy) * C) } }
}
