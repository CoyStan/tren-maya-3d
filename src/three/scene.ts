import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { C, base, chain, clamp, kLat, lngOf, latOf, mx, my, sample, smooth, state, yearOf, type Data, type Path, type Pose } from '../core'
import { ribbon, type Ribbon } from './ribbon'

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material }
interface Placed { id: string; x: number; y: number; lat: number; group: THREE.Object3D; elev: () => number | null; yaw: number; from: number; to: number; min: number; size: number; lift: number; scale: THREE.Vector3; ready: boolean }
interface Train { a: number; b: number; open: number; s: number; dir: 1 | -1; cars: THREE.Object3D[]; pose: Pose | null; visible: boolean }
const CAR = 26.1, UP = new THREE.Vector3(0, 1, 0)

export class Scene3D implements CustomLayerInterface {
  id = 'tren3d'; type = 'custom' as const; renderingMode = '3d' as const
  map!: MlMap; renderer!: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.Camera(); rib!: Ribbon
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); placed: Placed[] = []; trains: Train[] = []; world = new THREE.Group(); near = new THREE.Group()
  mods: Record<string, THREE.InstancedMesh[]> = {}; nearKey = ''; anchor = { x: 0, y: 0 }; sun = new THREE.DirectionalLight(0xfff0d6, 3.1); shadow!: THREE.Mesh; dots!: THREE.Points; trainScale = 1; mpp = 1; follow = 0; warp = 1; loaded = 0; karst: { p: Path; s: number } | null = null
  constructor(public data: Data) { // el punto de viaducto mas cercano a la escena karstica
    const p = data.paths[4]; let best = 0, bd = 1e9; for (let i = 0; i < p.n; i++) { const q = Math.hypot(p.x[i] - mx(-87.334), p.y[i] - my(20.405)); if (q < bd && p.bridge[i]) { bd = q; best = i } } this.karst = { p, s: Math.round((best * p.step) / 25) * 25 }
  }

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; const r = (this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true }))
    r.autoClear = false; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    this.scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .5; r.resetState()
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .25
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xdfeaf2, 0x8a7a58, .55), this.world, this.near)
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x14100a, opacity: .42 })); const sm = this.shadow.material as THREE.ShadowMaterial
    Object.assign(sm, { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -600 }); this.shadow.receiveShadow = true; this.shadow.renderOrder = -7; this.scene.add(this.shadow)
    this.rib = ribbon(this.data.paths); this.scene.add(this.rib.group); this.initTrains(); void this.load()
  }
  private async glb(id: string) { const g = (await this.loader.loadAsync(`${base}models/${id}.glb`)).scene; this.loaded++; this.map.triggerRepaint(); return g }
  private parts(g: THREE.Object3D): Part[] { // descuantiza para poder instanciar
    const out: Part[] = []; g.updateMatrixWorld(true); g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const geo = m.geometry.clone()
      for (const k of ['position', 'normal']) { const a = geo.getAttribute(k), f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); geo.setAttribute(k, new THREE.BufferAttribute(f, 3)) }
      geo.applyMatrix4(m.matrixWorld); out.push({ geometry: geo, material: m.material as THREE.Material }) }); return out }

  /** Tierra del terraplen: ruido periodico de 25 m (sin costura entre modulos), corona clara y pie con tierra y pasto. */
  private earth(m: THREE.Material) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLoc;
float h2(vec2 p) { p.y = mod(p.y, 100.); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.y, per), b = mod(i.y + 1., per); return mix(mix(h2(vec2(i.x, a)), h2(vec2(i.x + 1., a)), f.x), mix(h2(vec2(i.x, b)), h2(vec2(i.x + 1., b)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 q = vec2(vLoc.x, vLoc.z + 12.5); float n1 = vn(q * .2, 5.), n2 = vn(q * .8 + 7., 20.), n3 = vn(q * 3.2 + 3., 80.), e = clamp((-.84 - vLoc.y) / 6.16, 0., 1.);
float veg = smoothstep(.34, .8, e * .75 + n1 * .38 + n2 * .3 - .22) * step(.001, e);
diffuseColor.rgb = mix(diffuseColor.rgb * (.74 + .2 * n1 + .16 * n2 + .14 * n3), vec3(.105, .125, .045) * (.7 + .5 * n2 + .5 * n3), veg * .86);`)
    }
    return m
  }
  private async load() {
    const d = this.data, st = (id: string) => d.stations.find((s) => s.id === id)!, dem = (lng: number, lat: number) => () => this.map.getTerrain() ? this.map.queryTerrainElevation([lng, lat]) : 0
    const modules = ['via-sencilla', 'via-doble', 'terraplen', 'viaducto', 'pila', 'cabezal', 'catenaria']
    const jobs: Promise<unknown>[] = modules.map(async (id) => { this.mods[id] = this.parts(await this.glb(id)).map((p) => { const m = new THREE.InstancedMesh(p.geometry, id === 'terraplen' ? this.earth(p.material) : p.material, 1400); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = id !== 'terraplen' && id !== 'catenaria' && !id.startsWith('via-'); this.near.add(m); return m }); this.nearKey = '' })
    jobs.push(Promise.all([this.glb('tren-cabina'), this.glb('tren-coche')]).then(([cab, car]) => { for (const t of this.trains) t.cars = [cab, car, car, cab].map((g) => { const c = g.clone(); c.traverse((o) => { o.castShadow = true; o.frustumCulled = false }); c.visible = false; this.world.add(c); return c }) }))
    const put = (id: string, lng: number, lat: number, o: Partial<Placed> & { scale3?: [number, number, number] } = {}) => { jobs.push(this.glb(id).then((g) => { this.add(g, id, lng, lat, { elev: dem(lng, lat), ...o }) })) }
    const rail = (sid: string, dy: number) => { const s = st(sid), p = d.paths.find((q) => q.id === s.tramos[0])!, km = p.stations.find((q) => q.id === sid)!.km; const e = sample(p, km * 1000).z + dy; return () => e }
    const rise = (sid: string) => { const o = yearOf(st(sid).open); return { from: o - .95, to: o - .25 } }
    // origen de cada planta: centro del recorte de ortofoto del que se trazo
    put('estacion-palenque', -91.9796, 17.53369, { elev: rail('palenque', -.6), ...rise('palenque'), size: 180 }); put('estacion-merida-teya', -89.51434, 20.92931, { elev: rail('merida-teya', -.6), ...rise('merida-teya'), min: 34, size: 210 })
    put('estacion-chichen-itza', -88.54876, 20.72061, { elev: rail('chichen-itza', -.6), ...rise('chichen-itza'), size: 230 }); put('estacion-cancun', -86.87275, 21.02836, { elev: rail('cancun-aeropuerto', -.6), ...rise('cancun-aeropuerto'), min: 34, size: 230 }); put('estacion-tulum', -87.45356, 20.24582, { elev: rail('tulum', -.6), ...rise('tulum'), size: 200 })
    put('puente-boca-del-cerro', -91.49113, 17.426958, { elev: () => 26.6, from: 2022.2, to: 2023.35, min: 40, size: 250 }); put('puente-boca-del-cerro-1950', -91.49113 + .0000400, 17.426958 + .000157, { elev: () => 26.6, size: 250 })
    put('castillo-kukulkan', -88.568641, 20.682989, { min: 34, size: 72 }); put('templo-inscripciones', -92.046947, 17.483605, { min: 30, size: 62 }); put('castillo-tulum', -87.428925, 20.214652, { min: 28, size: 50 }); put('calakmul-estructura-ii', -89.810497, 18.105076, { min: 36, size: 130 })
    // seccion karstica: se ancla al eje real del viaducto mas cercano al punto de la escena
    const { p: t5, s: ks } = this.karst!, best = Math.round(ks / t5.step), kp = sample(t5, ks)
    put('viaducto-karst-cenote', lngOf(kp.x), latOf(kp.y), { elev: () => kp.z - 12, yaw: Math.atan2(-kp.dy, kp.dx), from: t5.dates[best * 4 + 1] - .1, to: t5.dates[best * 4 + 2], size: 150 })
    // estaciones tipo, alineadas al eje
    jobs.push(this.glb('estacion-tipo').then((g) => { for (const s of d.stations) { if (['palenque', 'merida-teya', 'chichen-itza', 'cancun-aeropuerto', 'tulum'].includes(s.id)) continue; const p = d.paths.find((q) => q.id === s.tramos[0])!, q = sample(p, p.stations.find((z) => z.id === s.id)!.km * 1000)
      const sx = (mx(s.lng) - q.x) * C, sy = (my(s.lat) - q.y) * C, right = -q.dy * sx + q.dx * sy > 0, yaw = Math.atan2(-q.dx, -q.dy) + (right ? 0 : Math.PI), k = s.kind === 'paradero' ? .72 : 1, o = yearOf(s.open)
      this.add(g.clone(), 'estacion:' + s.id, lngOf(q.x), latOf(q.y), { elev: () => q.z - .75, yaw, from: o - .95, to: o - .25, size: 140, scale: new THREE.Vector3(1, k, k) }) } }))
    await Promise.all(jobs); this.nearKey = ''; this.map.triggerRepaint(); document.documentElement.dataset.models = 'ready'
  }
  private add(g: THREE.Object3D, id: string, lng: number, lat: number, o: Partial<Placed>) {
    const wrap = new THREE.Group(); wrap.add(g); g.traverse((m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false }); wrap.visible = false; this.world.add(wrap)
    this.placed.push({ id, x: mx(lng), y: my(lat), lat, group: wrap, elev: () => 0, yaw: 0, from: 0, to: 0, min: 0, size: 100, lift: 0, scale: new THREE.Vector3(1, 1, 1), ready: false, ...o })
  }
  private initTrains() {
    const o = (id: number) => this.data.paths[id - 1].offset, end = this.data.total, st = (t: number, id: string) => o(t) + this.data.paths[t - 1].stations.find((s) => s.id === id)!.km
    const S: [number, number, string, number][] = [[st(2, 'campeche'), st(4, 'cancun-aeropuerto'), '2023-12-15', 4], [0, st(3, 'merida-teya'), '2023-12-31', 3], [st(4, 'valladolid'), st(5, 'playa-del-carmen'), '2024-02-29', 2], [st(5, 'cancun-aeropuerto'), st(6, 'felipe-carrillo-puerto'), '2024-09-20', 3], [st(5, 'playa-del-carmen'), end, '2024-12-15', 4], [st(7, 'chetumal-aeropuerto'), end, '2024-12-15', 2]]
    for (const [a, b, iso, n] of S) for (let i = 0; i < n; i++) this.trains.push({ a: a + .3, b: b - .3, open: yearOf(iso), s: a + ((i + .37) / n) * (b - a), dir: i % 2 ? -1 : 1, cars: [], pose: null, visible: false })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trains.length * 3), 3))
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uS: { value: 12 }, uA: { value: 1 } }, vertexShader: 'uniform float uS; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = uS; }',
      fragmentShader: 'uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float ring = smoothstep(1., .86, d), core = smoothstep(.62, .5, d); gl_FragColor = vec4(mix(vec3(1.,.98,.93), vec3(.05,.36,.35), core), ring * uA); }' })); this.dots.frustumCulled = false; this.dots.renderOrder = 20; this.scene.add(this.dots)
  }
  /** Elige el tren activo mas cercano a un punto [lng, lat]. */
  nearestTrain(lng: number, lat: number) { let b = 0, bd = 1e9; const x = mx(lng), y = my(lat); this.trains.forEach((t, i) => { if (state.t < t.open) return; const [p, s] = chain(this.data, t.s), q = sample(p, s), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = i } }); return b }
  /** Coloca un tren a unos metros antes de un punto, para que la escena arranque junto a el. */
  stage(i: number, lng: number, lat: number, back = 1.2) { const x = mx(lng), y = my(lat); let b = 0, bd = 1e9; for (const p of this.data.paths) for (let j = 0; j < p.n; j += 2) { const d = Math.hypot(p.x[j] - x, p.y[j] - y); if (d < bd) { bd = d; b = p.offset + (j * p.step) / 1000 } } const t = this.trains[i]; t.s = clamp(b - t.dir * back, t.a, t.b) }

  step(dt: number) { // avance de trenes; la velocidad visual crece con la distancia de camara
    const v = (this.warp * 160) / 3600; for (const t of this.trains) { t.s += t.dir * v * dt; if (t.s > t.b) { t.s = t.b; t.dir = -1 } if (t.s < t.a) { t.s = t.a; t.dir = 1 } }
  }
  followPose(): Pose | null { const t = this.trains[this.follow]; if (!t || state.t < t.open) return null; const [p, s] = chain(this.data, t.s), q = sample(p, s); if (t.dir < 0) { q.dx *= -1; q.dy *= -1; q.dz *= -1 } return q }

  private buildNear(cx: number, cy: number, zoom: number) {
    const R = clamp(this.mpp * 1500, 900, 4200), key = `${Math.round(cx * C / 350)},${Math.round(cy * C / 350)},${Math.round(R / 400)},${state.t.toFixed(3)}`; this.near.visible = zoom > 12.9; if (!this.near.visible || key === this.nearKey) return; this.nearKey = key; this.anchor = { x: cx, y: cy }
    const n: Record<string, number> = {}, m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), t = state.t
    const push = (id: string, q: Pose, k: number, lift = 0, sy = 1, len = 1) => { const L = this.mods[id]; if (!L) return; const i = n[id] ?? 0; if (i >= 1400) return; Z.set(-q.dx, -q.dz, -q.dy); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); m.makeBasis(X.multiplyScalar(k), Y.multiplyScalar(k * sy), Z.multiplyScalar(k * len)); m.setPosition((q.x - cx) * C, (q.z + lift) * k, (q.y - cy) * C); for (const q2 of L) q2.setMatrixAt(i, m); n[id] = i + 1 }
    for (const p of this.data.paths) {
      let lo = -1, hi = -1; for (let i = 0; i < p.n; i += 4) if (Math.hypot(p.x[i] - cx, p.y[i] - cy) * C < R * 1.06) { if (lo < 0) lo = i; hi = i } if (lo < 0) continue
      const a = Math.floor((lo * p.step) / 25), b = Math.ceil((hi * p.step) / 25)
      for (let j = a; j < b; j++) { const s = (j + .5) * 25; if (s > (p.n - 1) * p.step) break; const q = sample(p, s); if (Math.hypot(q.x - cx, q.y - cy) * C > R) continue; const D = [0, 1, 2, 3].map((f) => p.dates[q.i * 4 + f]); if (t < D[1]) continue
        const boca = p.id === 1 && Math.hypot(q.x - mx(-91.49113), q.y - my(17.426958)) * C < 123, karst = this.karst && p === this.karst.p && Math.abs(s - this.karst.s) < 50; if (boca || karst) continue
        const k = kLat(latOf(q.y)), g = smooth(D[1], D[1] + (D[2] - D[1]) * .75, t), odd = j % 2 === 0
        if (q.bridge && !(p.id === 1 && Math.abs(s - 58956) < 600)) { const h = Math.max(1, q.z - q.ground - 1), up = smooth(0, .55, g); if (odd || p.id !== 5) push('pila', { ...q, dz: 0 }, k, -h - 1 + (h - 2.6) * up, Math.max(.05, (h - 2.6) * up)); if (g > .5 && (odd || p.id !== 5)) push('cabezal', { ...q, dz: 0 }, k); if (g > .68) push('viaducto', q, k) }
        else { const sy = clamp((q.z - q.ground + .7) / 7, .24, 2); push('terraplen', q, k, .84 * (sy - 1) - (1 - g) * 1.7, sy, 1.05) }
        if (t > D[2]) { push(p.double ? 'via-doble' : 'via-sencilla', q, k); if (t > D[2] + .1 && p.electric(s / 1000) && j % 2 === 0) push('catenaria', q, k) }
      }
    }
    for (const id in this.mods) for (const q of this.mods[id]) { q.count = n[id] ?? 0; q.instanceMatrix.needsUpdate = true }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const c = this.map.getCenter(), ox = mx(c.lng), oy = my(c.lat), k0 = kLat(c.lat), zoom = this.map.getZoom(), M = args.defaultProjectionData.mainMatrix as ArrayLike<number>, H = this.map.getCanvas().clientHeight
    const e: number[] = []; for (let i = 0; i < 4; i++) { e[i] = M[i] / C; e[4 + i] = M[8 + i] / C; e[8 + i] = M[4 + i] / C; e[12 + i] = M[i] * ox + M[4 + i] * oy + M[12 + i] }
    const P = new THREE.Matrix4().fromArray(e), inv = P.clone().invert(), eye = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(inv); eye.divideScalar(eye.w)
    // sesgo uniforme de profundidad hacia la camara: el relieve (z12) difiere de 1 a 3 m del perfil de obra y taparia vias y basamentos
    if (zoom > 12) { const ty = (this.map.getTerrain() ? this.map.getCameraTargetElevation() : 0) * k0, d = Math.hypot(eye.x, eye.y - ty, eye.z), f = 1 - Math.min(9, d * .12) / d, zw = (u: number) => { const a = new THREE.Vector4(eye.x * (1 - u), eye.y + (ty - eye.y) * u, eye.z * (1 - u), 1).applyMatrix4(P); return a.z / a.w }, b = zw(1) - zw(f), q = P.elements; for (let i = 0; i < 4; i++) q[i * 4 + 2] -= b * q[i * 4 + 3] }
    this.camera.matrixWorldAutoUpdate = false; this.camera.matrixWorld.makeTranslation(eye.x, eye.y, eye.z); this.camera.matrixWorldInverse.makeTranslation(-eye.x, -eye.y, -eye.z); this.camera.projectionMatrix.multiplyMatrices(P, this.camera.matrixWorld); this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    const elev = this.map.getTerrain() ? this.map.getCameraTargetElevation() : 0, wc = e[7] * elev * k0 + e[15]; this.mpp = C / (512 * 2 ** zoom); const mppReal = this.mpp / k0
    this.rib.place(ox, oy); this.warp = clamp((9 * mppReal) / 44, 1.0, 900)
    const fade = 1 - smooth(13.1, 14.5, zoom), t = state.t
    this.rib.line.forEach((m, i) => { const u = m.uniforms; u.uT.value = t; u.uPx.value = clamp(4.5 + (zoom - 6) * .75, 4.5, 8.5) * (H < 700 ? .85 : 1); u.uMpp.value = this.mpp; u.uWc.value = wc; u.uDash.value = 2 ** Math.round(Math.log2(this.mpp * 11)); u.uOpacity.value = fade; u.uDim.value = state.tramo && state.tramo !== i + 1 ? .38 : 1 })
    const cu = this.rib.clear.uniforms; cu.uT.value = t; cu.uPx.value = 0; cu.uMpp.value = this.mpp; cu.uWc.value = wc; cu.uMeters.value = 46 * k0; cu.uOpacity.value = smooth(12.2, 13.6, zoom) * .8
    for (const o of this.rib.group.children) o.visible = o.name === 'line' ? fade > .01 : zoom > 12.2
    this.buildNear(ox, oy, zoom); this.near.position.set((this.anchor.x - ox) * C, 0, (this.anchor.y - oy) * C)
    // modelos: escala real de cerca, miniatura legible de lejos
    for (const p of this.placed) {
      const far = Math.hypot(p.x - ox, p.y - oy) * C, grow = p.to ? smooth(p.from, p.to, t) : 1, s = p.min ? Math.max(1, (p.min * this.mpp) / (p.size * kLat(p.lat))) : 1
      const vis = grow > .01 && (p.min ? true : zoom > 12) && (s > 1.5 || far < 14000 * k0); p.group.visible = vis; if (!vis) continue
      const z = p.elev(); const k = kLat(p.lat); p.group.position.set((p.x - ox) * C, (z ?? 5) * k, (p.y - oy) * C); p.group.rotation.y = p.yaw; p.group.scale.set(p.scale.x * k * s, p.scale.y * k * s * grow, p.scale.z * k * s)
    }
    // trenes
    const show = state.layers.trenes, far = zoom < 10.3; this.trainScale = clamp((52 * mppReal) / 104, 1, 26); const pos = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, S = this.trainScale; this.dots.visible = show && far; let q: Pose
    const Z = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), mtx = new THREE.Matrix4()
    this.trains.forEach((tn, ti) => {
      const on = show && t >= tn.open; tn.visible = on; if (far) { if (on) { const [p, s] = chain(this.data, tn.s); q = sample(p, s); pos.setXYZ(ti, (q.x - ox) * C, q.z * k0, (q.y - oy) * C) } else pos.setXYZ(ti, 0, -1e9, 0) }
      tn.cars.forEach((car, ci) => { car.visible = on && !far; if (!car.visible) return; const [p, s] = chain(this.data, clamp(tn.s - (tn.dir * (ci * CAR * S)) / 1000, .02, this.data.total - .02)), a = sample(p, s); if (Math.hypot(a.x - ox, a.y - oy) * C > 60000) { car.visible = false; return }
        const k = kLat(latOf(a.y)), rev = (ci === 3 ? -1 : 1) * tn.dir, lat = p.double && S < 2 ? 2.25 * tn.dir : 0; Z.set(-a.dx * rev, -a.dz * rev, -a.dy * rev); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); const rx = -a.dy, ry = a.dx
        mtx.makeBasis(X.multiplyScalar(k * S), Y.multiplyScalar(k * S), Z.multiplyScalar(k * S)); mtx.setPosition((a.x - ox) * C + rx * lat * k, (a.z + .02) * k, (a.y - oy) * C + ry * lat * k); car.matrixAutoUpdate = false; car.matrix.copy(mtx); car.matrixWorldNeedsUpdate = true })
    }); pos.needsUpdate = true
    // sol y sombras alrededor del punto de interes
    const span = clamp(this.mpp * 900, 160, 1500), gy = (elev || 0) * k0, near = zoom > 13.8; this.sun.target.position.set(0, gy, 0); this.sun.position.set(-span * .75, gy + span * 1.15, span * .5); this.sun.castShadow = near; this.shadow.visible = near; this.shadow.position.set(0, gy + .35, 0); this.shadow.scale.set(span * 2, 1, span * 2)
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 1; sc.far = span * 4; sc.updateProjectionMatrix()
    this.renderer.resetState(); this.renderer.render(this.scene, this.camera); this.renderer.resetState()
  }
}
