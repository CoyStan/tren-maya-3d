import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { C, base, chain, clamp, kLat, lngOf, latOf, mx, my, sample, smooth, state, yearOf, type Data, type Path, type Pose } from '../core'
import { HEROES, TRAIN, toLocal, type Hero } from '../data/heroes'
import { ribbon, type Ribbon } from './ribbon'
import { skylight } from './sky'

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material }
interface Placed { id: string; x: number; y: number; lat: number; group: THREE.Object3D; elev: () => number | null; yaw: number; from: number; to: number; min: number; size: number; scale: THREE.Vector3; bounds: THREE.Box3 | null }
interface Train { a: number; b: number; open: number; s: number; dir: 1 | -1; at: THREE.Vector3[] }
/** Tramo de via propia de un modelo sobre un trazo: metros inicial y final, vias que usan los trenes y signo del eje lateral. */
interface Tie { a: number; b: number; hero: Hero; path: Path }
interface Job { id: string; x: number; y: number; run: () => Promise<unknown> }
// tren de cuatro coches, 98 m: centro de cada coche en el archivo y altura de la cabeza de riel bajo el origen
const CARS = [36.474, 11.817, -11.817, -36.474], CUTS = [23.633, 0, -23.633], NOSE = 49, TRAIN_LEN = 98, TREAD = .03
const UP = new THREE.Vector3(0, 1, 0), SUN = 236

/** Materiales del viaducto que se repiten en los modulos contiguos: obra y electrificacion, sin terreno. */
const DECK = new Set(['acoustic', 'acoustic_frame', 'ballast', 'concrete', 'concrete_dark', 'copper', 'insulator', 'neoprene', 'parapet', 'pvc_white', 'sleeper', 'steel_galv', 'steel_rail', 'steel_rail_top'])

export class Scene3D implements CustomLayerInterface {
  id = 'tren3d'; type = 'custom' as const; renderingMode = '3d' as const
  map!: MlMap; renderer!: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.Camera(); rib!: Ribbon
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); placed: Placed[] = []; trains: Train[] = []; ties: Tie[] = []; cars: THREE.InstancedMesh[][] = [[], [], [], []]; jobs: Job[] = []; busy = 0; flowing = false; queue: Promise<unknown> = Promise.resolve(); prime = false; azimuth = SUN; inverse = new THREE.Matrix4(); project = new THREE.Matrix4(); world = new THREE.Group(); near = new THREE.Group()
  mods: Record<string, THREE.InstancedMesh[]> = {}; nearKey = ''; anchor = { x: 0, y: 0 }; sun = new THREE.DirectionalLight(0xffedd2, 3.3); shadow!: THREE.Mesh; dots!: THREE.Points; trainScale = 1; mpp = 1; follow = 0; warp = 1; loaded = 0
  constructor(public data: Data) { // vias propias de los modelos: ahi no se dibujan modulos genericos
    for (const hero of HEROES) if (hero.trackZ) for (const path of data.paths) {
      const w = toLocal(hero, lngOf(path.x[0]), latOf(path.y[0])); let at = 0, bd = Math.hypot(...w); for (let i = 0; i < path.n; i++) { const d = Math.hypot(...toLocal(hero, lngOf(path.x[i]), latOf(path.y[i]))); if (d < bd) { bd = d; at = i } } if (bd > 60) continue
      let a = Infinity, b = -Infinity; for (let s = Math.max(0, at * path.step - 320); s <= Math.min((path.n - 1) * path.step, at * path.step + 320); s++) { const q = sample(path, s), z = toLocal(hero, lngOf(q.x), latOf(q.y))[1]; if (z >= hero.trackZ[0] && z <= hero.trackZ[1]) { a = Math.min(a, s); b = Math.max(b, s) } }
      if (b > a) this.ties.push({ a, b, hero, path })
    }
  }

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; const r = (this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true }))
    r.autoClear = false; r.debug.checkShaderErrors = import.meta.env.DEV; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap
    this.scene.environment = skylight(r); this.scene.environmentIntensity = .8; r.resetState()
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .25
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xf4f1ea, 0x9a8a68, .45), this.world, this.near)
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x14100a, opacity: .42 })); const sm = this.shadow.material as THREE.ShadowMaterial
    Object.assign(sm, { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -600 }); this.shadow.receiveShadow = true; this.shadow.renderOrder = -7; this.scene.add(this.shadow)
    this.rib = ribbon(this.data.paths, (p, s) => this.ties.some((t) => t.path === p && t.hero.water && Math.abs(s - (t.a + t.b) / 2) < t.hero.water)); this.scene.add(this.rib.group); this.initTrains(); const seeds = this.seeds(); void this.debut(seeds, () => this.scene.add(seeds)).then(() => this.scene.remove(seeds)); void this.load()
  }
  private async glb(id: string) { const g = (await this.loader.loadAsync(`${base}models/${id}.glb`)).scene; this.loaded++; this.map.triggerRepaint(); return g }
  private parts(g: THREE.Object3D): Part[] { // descuantiza para poder instanciar
    const out: Part[] = []; g.updateMatrixWorld(true); g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const geo = m.geometry.clone()
      for (const k of ['position', 'normal']) { const a = geo.getAttribute(k); if (!a) continue; const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); geo.setAttribute(k, new THREE.BufferAttribute(f, 3)) }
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
    const d = this.data
    const modules = ['via-sencilla', 'via-doble', 'terraplen', 'viaducto', 'pila', 'cabezal', 'catenaria']
    const jobs: Promise<unknown>[] = modules.map(async (id) => { this.mods[id] = this.parts(await this.glb(id)).map((p) => { const m = new THREE.InstancedMesh(p.geometry, id === 'terraplen' ? this.earth(p.material) : p.material, 1400); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = id !== 'terraplen' && id !== 'catenaria' && !id.startsWith('via-'); this.near.add(m); return m }); this.nearKey = '' })
    const put = (id: string, lng: number, lat: number, o: Partial<Placed> = {}) => { jobs.push(this.glb(id).then((g) => { this.add(g, id, lng, lat, o) })) }
    put('puente-boca-del-cerro-1950', -91.49113 + .0000400, 17.426958 + .000157, { elev: () => 26.6, size: 250 })
    // estaciones tipo, alineadas al eje
    jobs.push(this.glb('estacion-tipo').then((g) => { for (const s of d.stations) { if (HEROES.some((h) => h.station === s.id)) continue; const p = d.paths.find((q) => q.id === s.tramos[0])!, q = sample(p, p.stations.find((z) => z.id === s.id)!.km * 1000)
      const sx = (mx(s.lng) - q.x) * C, sy = (my(s.lat) - q.y) * C, right = -q.dy * sx + q.dx * sy > 0, yaw = Math.atan2(-q.dx, -q.dy) + (right ? 0 : Math.PI), k = s.kind === 'paradero' ? .72 : 1, o = yearOf(s.open)
      this.add(g.clone(), 'estacion:' + s.id, lngOf(q.x), latOf(q.y), { elev: () => q.z - .75, yaw, from: o - .95, to: o - .25, size: 140, scale: new THREE.Vector3(1, k, k) }) } }))
    await Promise.all(jobs); this.nearKey = ''; this.map.triggerRepaint(); this.stream()
  }

  /** Modelos de detalle: llegan despues de la primera vista completa, o de inmediato si la camara ya esta cerca. */
  private stream() {
    this.jobs = [{ id: TRAIN.id, x: -1, y: -1, run: () => this.loadTrain() }, ...HEROES.map((h) => ({ id: h.id, x: mx(h.lng), y: my(h.lat), run: () => this.loadHero(h) }))]
    const near = () => this.map.getZoom() > 11, go = () => { if (this.flowing) return; this.flowing = true; this.pump() }, thrifty = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    if (near()) return go(); this.map.on('move', () => { if (near()) go() }); if (!thrifty) { this.map.once('idle', go); setTimeout(go, 6000) }
  }
  private pump() {
    const c = this.map.getCenter(), x = mx(c.lng), y = my(c.lat), far = (j: Job) => j.x < 0 ? .0004 : Math.hypot(j.x - x, j.y - y)
    while (this.busy < 3 && this.jobs.length) { this.jobs.sort((a, b) => far(a) - far(b)); const j = this.jobs.shift()!; this.busy++; j.run().catch((e) => console.error(`modelo ${j.id}`, e)).finally(() => { this.busy--; this.pump() }) }
    if (!this.busy && !this.jobs.length) document.documentElement.dataset.models = 'ready'
  }
  private finish(m: THREE.Mesh) { // sombras solo de superficies opacas; filtrado anisotropico para pisos vistos de canto
    const t = m.material as THREE.MeshStandardMaterial; m.castShadow = !t.transparent; m.receiveShadow = true; m.frustumCulled = false; for (const k of ['map', 'normalMap', 'roughnessMap'] as const) if (t[k]) t[k]!.anisotropy = 8
  }
  /** Variantes del sombreador de sombras (doble cara, recorte por textura, instancias) que usaran los modelos: se compilan en el primer cuadro. */
  private seeds() {
    const g = new THREE.Group(), geo = new THREE.PlaneGeometry(.01, .01), tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); tex.needsUpdate = true
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const cut of [false, true]) { const m = new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, ...(cut ? { map: tex, alphaTest: .5 } : {}) }); const a = new THREE.Mesh(geo, m); g.add(a); if (!cut) { const b = new THREE.InstancedMesh(geo, m, 1); b.setMatrixAt(0, new THREE.Matrix4()); g.add(b) } }
    g.traverse((o) => { o.castShadow = true; o.frustumCulled = false }); return g
  }
  /** Estrena los modelos de uno en uno: compila en segundo plano, agrega y dibuja un cuadro (sombras y texturas incluidas) antes de seguir con el siguiente. */
  private debut(o: THREE.Object3D, add: () => void) {
    return (this.queue = this.queue.then(async () => {
      const done = this.renderer.compileAsync(o, this.camera, this.scene); this.renderer.resetState(); await done.catch(() => {})
      add(); this.prime = true; await new Promise<void>((next) => { this.map.once('render', () => next()); this.map.triggerRepaint() }); this.prime = false
    }))
  }
  /** Transparencia gradual hacia el borde de la planta, para que el agua y la arena del modelo se fundan con la imagen satelital. */
  private soften(m: THREE.Mesh, h: Hero) {
    const t = m.material as THREE.MeshStandardMaterial, inner = m.matrixWorld.clone(), box = new THREE.Vector4(h.box[0], h.box[1], h.box[2], h.box[3]); t.transparent = true; t.depthWrite = t.name !== 'water'; m.renderOrder = t.name === 'water' ? 1 : 0
    t.onBeforeCompile = (s) => { s.uniforms.uIn = { value: inner }; s.uniforms.uBox = { value: box }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uIn; varying vec2 vPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPl = (uIn * vec4(position, 1.)).xz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBox; varying vec2 vPl;').replace('#include <opaque_fragment>', 'float edge = min(min(vPl.x - uBox.x, uBox.y - vPl.x), uBox.w - vPl.y); diffuseColor.a *= smoothstep(.5, 17., edge);\n#include <opaque_fragment>') }
  }
  /** Pilotes en seco: quita del color por vertice el tinte verde azulado que llevan bajo el agua del cenote. */
  private dry(g: THREE.BufferGeometry) {
    const a = g.getAttribute('color'); if (!a) return g; const f = new Float32Array(a.count * 3), o = g.clone(); for (let i = 0; i < a.count; i++) { const r = a.getX(i), w = Math.max(r, a.getY(i), a.getZ(i)), c = [r, a.getY(i), a.getZ(i)]; f.set(w - r > .06 ? [w, w * .97, w * .92] : c, i * 3) }
    return o.setAttribute('color', new THREE.BufferAttribute(f, 3))
  }
  private async loadHero(h: Hero) {
    const g = await this.glb(`blender/${h.id}`), body = new THREE.Group(), tie = this.ties.find((t) => t.hero === h); g.position.x = h.dx ?? 0; g.updateMatrixWorld(true)
    g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; this.finish(m); if (h.hide?.includes((m.material as THREE.Material).name)) m.visible = false; if (h.fade?.includes((m.material as THREE.Material).name)) this.soften(m, h) }); body.add(g)
    if (h.id === 'tramo5_karst_viaduct') for (const z of [-80, 80]) { const c = g.clone(); c.position.z = z; c.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const id = (m.material as THREE.Material).name; if (!DECK.has(id)) m.visible = false; else if (id === 'concrete') m.geometry = this.dry(m.geometry) }); body.add(c) } // modulos contiguos: mismo viaducto, sin corte de terreno
    const o = h.station ? yearOf(this.data.stations.find((s) => s.id === h.station)!.open) : 0, i = tie ? Math.round((tie.a + tie.b) / 2 / tie.path.step) * 4 : 0
    const when = h.station ? { from: o - .95, to: o - .25 } : h.to ? { from: h.from!, to: h.to } : tie ? { from: tie.path.dates[i + 1] - .1, to: tie.path.dates[i + 2] } : {}
    await this.debut(body, () => this.add(body, h.id, h.lng, h.lat, { elev: () => h.base, yaw: (h.yaw * Math.PI) / 180, min: h.min ?? 0, size: h.size, bounds: new THREE.Box3(new THREE.Vector3(h.box[0], h.rail && h.rail > 20 ? h.rail - 12 : 0, h.box[2]), new THREE.Vector3(h.box[1], h.h, h.box[3])), ...when }))
  }
  /** Parte la composicion en sus cuatro coches para que se articule en curva; cada pieza se instancia una vez por tren. */
  private async loadTrain() {
    const all = new THREE.Group()
    for (const { geometry, material } of this.parts(await this.glb(`blender/${TRAIN.id}`))) {
      const p = geometry.getAttribute('position'), ix = geometry.index!, bins: number[][] = [[], [], [], []]
      for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], z = (p.getZ(t[0]) + p.getZ(t[1]) + p.getZ(t[2])) / 3, k = CUTS.findIndex((c) => z > c); bins[k < 0 ? 3 : k].push(...t) }
      bins.forEach((b, k) => { if (!b.length) return; const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(geometry.attributes)) g.setAttribute(n, a); g.setIndex(b); const m = new THREE.InstancedMesh(g, material, this.trains.length); m.count = 0; this.finish(m); m.userData.car = k; all.add(m) })
    }
    await this.debut(all, () => { for (const m of [...all.children] as THREE.InstancedMesh[]) { this.world.add(m); this.cars[m.userData.car].push(m) } })
  }
  /** Desplazamiento lateral de la via en metros, positivo a la derecha del avance. En vias dobles hay una por sentido; junto a un modelo se funde con las suyas, y fuera de el conserva la del borde. */
  private lane(p: Path, s: number, dir: 1 | -1) {
    const own = p.double ? 2.25 * dir : 0; let shift = own, blend = 0
    for (const t of this.ties) { if (t.path !== p) continue; const w = 1 - smooth(0, 170, Math.max(t.a - s, s - t.b, 0)); if (w <= 0) continue
      const h = t.hero, q = sample(p, clamp(s, t.a, t.b)), a = (h.yaw * Math.PI) / 180, sign = -q.dy * Math.cos(a) - q.dx * Math.sin(a) > 0 ? 1 : -1, x = toLocal(h, lngOf(q.x), latOf(q.y))[0] - (h.dx ?? 0), L = h.tracks!.map((v) => (v - x) * sign), to = dir > 0 ? Math.max(...L) : Math.min(...L); shift = own * (1 - w) + to * w; blend = w }
    return { shift, blend }
  }
  private add(g: THREE.Object3D, id: string, lng: number, lat: number, o: Partial<Placed>) {
    const wrap = new THREE.Group(); wrap.add(g); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) this.finish(m) }); wrap.visible = false; this.world.add(wrap)
    this.placed.push({ id, x: mx(lng), y: my(lat), lat, group: wrap, elev: () => 0, yaw: 0, from: 0, to: 0, min: 0, size: 100, scale: new THREE.Vector3(1, 1, 1), bounds: null, ...o })
  }
  private initTrains() {
    const o = (id: number) => this.data.paths[id - 1].offset, end = this.data.total, st = (t: number, id: string) => o(t) + this.data.paths[t - 1].stations.find((s) => s.id === id)!.km
    const S: [number, number, string, number][] = [[st(2, 'campeche'), st(4, 'cancun-aeropuerto'), '2023-12-15', 4], [0, st(3, 'merida-teya'), '2023-12-31', 3], [st(4, 'valladolid'), st(5, 'playa-del-carmen'), '2024-02-29', 2], [st(5, 'cancun-aeropuerto'), st(6, 'felipe-carrillo-puerto'), '2024-09-20', 3], [st(5, 'playa-del-carmen'), end, '2024-12-15', 4], [st(7, 'chetumal-aeropuerto'), end, '2024-12-15', 2]]
    for (const [a, b, iso, n] of S) for (let i = 0; i < n; i++) this.trains.push({ a: a + .02, b: b - .02, open: yearOf(iso), s: a + ((i + .37) / n) * (b - a), dir: i % 2 ? -1 : 1, at: [] })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trains.length * 3), 3))
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uS: { value: 12 }, uA: { value: 1 } }, vertexShader: 'uniform float uS; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = uS; }',
      fragmentShader: 'uniform float uA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float ring = smoothstep(1., .86, d), core = smoothstep(.62, .5, d); gl_FragColor = vec4(mix(vec3(1.,.98,.93), vec3(.05,.36,.35), core), ring * uA); }' })); this.dots.frustumCulled = false; this.dots.renderOrder = 20; this.scene.add(this.dots)
  }
  /** Elige el tren activo mas cercano a un punto [lng, lat]. */
  nearestTrain(lng: number, lat: number) { let b = 0, bd = 1e9; const x = mx(lng), y = my(lat); this.trains.forEach((t, i) => { if (state.t < t.open) return; const [p, s] = chain(this.data, t.s), q = sample(p, s), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = i } }); return b }
  /** Coloca un tren a unos metros antes de un punto, para que la escena arranque junto a el. */
  stage(i: number, lng: number, lat: number, back = 1.2) { const x = mx(lng), y = my(lat); let b = 0, bd = 1e9; for (const p of this.data.paths) for (let j = 0; j < p.n; j += 2) { const d = Math.hypot(p.x[j] - x, p.y[j] - y); if (d < bd) { bd = d; b = p.offset + (j * p.step) / 1000 } } const t = this.trains[i]; t.s = clamp(b - t.dir * back, t.a, t.b) }

  step(dt: number) { // avance de trenes; la velocidad visual crece con la distancia de camara
    const v = (this.warp * 160) / 3600; for (const t of this.trains) { t.s += t.dir * v * dt; const L = (TRAIN_LEN * this.trainScale) / 1000; if (t.s > t.b) { t.s = t.b - L; t.dir = -1 } else if (t.s < t.a) { t.s = t.a + L; t.dir = 1 } } // al invertir la marcha, la cabina de cola pasa a ser la delantera
  }
  followPose(): Pose | null { const t = this.trains[this.follow]; if (!t || state.t < t.open) return null; const [p, s] = chain(this.data, t.s), q = sample(p, s); if (t.dir < 0) { q.dx *= -1; q.dy *= -1; q.dz *= -1 } return q }

  /** Modelo o tren bajo un punto de la pantalla, en pixeles CSS. */
  pick(px: number, py: number): { hero: string } | { train: number } | null { if (this.map.getLayoutProperty(this.id, 'visibility') === 'none') return null
    const c = this.map.getCanvas(), nx = (px / c.clientWidth) * 2 - 1, ny = 1 - (py / c.clientHeight) * 2; let best: { hero: string } | null = null, bd = Infinity
    if (state.layers.trenes) for (let i = 0, d0 = Infinity, hit = -1; i <= this.trains.length; i++) { if (i === this.trains.length) { if (hit >= 0) return { train: hit }; break } for (const p of this.trains[i].at) { const v = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(this.project); if (v.w <= 0) continue; const d = Math.hypot(((v.x / v.w - nx) / 2) * c.clientWidth, ((v.y / v.w - ny) / 2) * c.clientHeight); if (d < Math.max(11, (15 * this.trainScale) / this.mpp * .8) && d < d0) { d0 = d; hit = i } } }
    const at = (z: number) => { const v = new THREE.Vector4(nx, ny, z, 1).applyMatrix4(this.inverse); return new THREE.Vector3(v.x / v.w, v.y / v.w, v.z / v.w) }, o = at(0), ray = new THREE.Ray(o, at(.9).sub(o).normalize())
    for (const p of this.placed) { if (!p.bounds || !p.group.visible) continue; p.group.updateMatrixWorld(true); const hit = ray.clone().applyMatrix4(p.group.matrixWorld.clone().invert()).intersectBox(p.bounds, new THREE.Vector3()); if (hit) { const d = hit.applyMatrix4(p.group.matrixWorld).distanceTo(o); if (d < bd) { bd = d; best = { hero: p.id } } } }
    return best
  }

  private buildNear(cx: number, cy: number, zoom: number) {
    const R = clamp(this.mpp * 1500, 900, 4200), key = `${Math.round(cx * C / 350)},${Math.round(cy * C / 350)},${Math.round(R / 400)},${state.t.toFixed(3)}`; this.near.visible = zoom > 12.9; if (!this.near.visible || key === this.nearKey) return; this.nearKey = key; this.anchor = { x: cx, y: cy }
    const n: Record<string, number> = {}, m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), t = state.t
    const push = (id: string, q: Pose, k: number, lift = 0, sy = 1, len = 1, side = 0) => { const L = this.mods[id]; if (!L) return; const i = n[id] ?? 0; if (i >= 1400) return; Z.set(-q.dx, -q.dz, -q.dy); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); m.makeBasis(X.multiplyScalar(k), Y.multiplyScalar(k * sy), Z.multiplyScalar(k * len)); m.setPosition((q.x - cx) * C - q.dy * side * k, (q.z + lift) * k, (q.y - cy) * C + q.dx * side * k); for (const q2 of L) q2.setMatrixAt(i, m); n[id] = i + 1 }
    for (const p of this.data.paths) {
      let lo = -1, hi = -1; for (let i = 0; i < p.n; i += 4) if (Math.hypot(p.x[i] - cx, p.y[i] - cy) * C < R * 1.06) { if (lo < 0) lo = i; hi = i } if (lo < 0) continue
      const ties = this.ties, a = Math.floor((lo * p.step) / 25), b = Math.ceil((hi * p.step) / 25)
      for (let j = a; j < b; j++) { let s = (j + .5) * 25, len = 1; if (s > (p.n - 1) * p.step) break; let lo = j * 25, hi = lo + 25; for (const t of ties) if (t.path === p) { if (lo >= t.a && lo < t.b) lo = t.b; if (hi > t.a && hi <= t.b) hi = t.a } if (hi - lo < .5) continue; if (hi - lo < 25) { s = (lo + hi) / 2; len = (hi - lo) / 25 } const q = sample(p, s); if (Math.hypot(q.x - cx, q.y - cy) * C > R) continue; const D = [0, 1, 2, 3].map((f) => p.dates[q.i * 4 + f]); if (t < D[1]) continue
        const k = kLat(latOf(q.y)), g = smooth(D[1], D[1] + (D[2] - D[1]) * .75, t), odd = j % 2 === 0, lane = this.lane(p, s, 1), back = p.double && lane.blend ? this.lane(p, s, -1) : lane, wide = p.double && lane.blend > 0, along = (dir: 1 | -1): Pose => { if (!lane.blend) return q; const u = (this.lane(p, hi, dir).shift - this.lane(p, lo, dir).shift) / (hi - lo); return { ...q, dx: q.dx - q.dy * u, dy: q.dy + q.dx * u } }
        if (q.bridge && !(p.id === 1 && Math.abs(s - 58956) < 600)) { const h = Math.max(1, q.z - q.ground - 1), up = smooth(0, .55, g); if (odd || p.id !== 5) push('pila', { ...q, dz: 0 }, k, -h - 1 + (h - 2.6) * up, Math.max(.05, (h - 2.6) * up)); if (g > .5 && (odd || p.id !== 5)) push('cabezal', { ...q, dz: 0 }, k); if (g > .68) push('viaducto', q, k, 0, 1, len) }
        else { const sy = clamp((q.z - q.ground + .7) / 7, .24, 2); const lift = .84 * (sy - 1) - (1 - g) * 1.7, over = len + .05; if (wide) { push('terraplen', along(1), k, lift, sy, over, lane.shift - 2.25); push('terraplen', along(-1), k, lift - .05, sy, over, back.shift + 2.25) } else push('terraplen', q, k, lift, sy, over) }
        if (t > D[2]) { if (wide) { push('via-sencilla', along(1), k, 0, 1, len, lane.shift); push('via-sencilla', along(-1), k, 0, 1, len, back.shift) } else push(p.double ? 'via-doble' : 'via-sencilla', along(1), k, 0, 1, len, p.double ? 0 : lane.shift); if (t > D[2] + .1 && p.electric(s / 1000) && j % 2 === 0 && len === 1 && lane.blend < .2) push('catenaria', q, k) }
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
    this.project.copy(P); this.inverse.copy(P).invert(); const elev = this.map.getTerrain() ? this.map.getCameraTargetElevation() : 0, wc = e[7] * elev * k0 + e[15]; this.mpp = C / (512 * 2 ** zoom); const mppReal = this.mpp / k0
    this.rib.place(ox, oy); this.warp = clamp((9 * mppReal) / 44, 1.0, 900)
    const fade = 1 - smooth(13.1, 14.5, zoom), t = state.t
    this.rib.line.forEach((m, i) => { const u = m.uniforms; u.uT.value = t; u.uPx.value = clamp(4.5 + (zoom - 6) * .75, 4.5, 8.5) * (H < 700 ? .85 : 1); u.uMpp.value = this.mpp; u.uWc.value = wc; u.uDash.value = 2 ** Math.round(Math.log2(this.mpp * 11)); u.uOpacity.value = fade; u.uDim.value = state.tramo && state.tramo !== i + 1 ? .38 : 1 })
    const cu = this.rib.clear.uniforms; cu.uT.value = t; cu.uPx.value = 0; cu.uMpp.value = this.mpp; cu.uWc.value = wc; cu.uMeters.value = 46 * k0; cu.uOpacity.value = smooth(12.2, 13.6, zoom) * .8
    for (const o of this.rib.group.children) o.visible = o.name === 'line' ? fade > .01 : zoom > 12.2
    this.buildNear(ox, oy, zoom); this.near.position.set((this.anchor.x - ox) * C, 0, (this.anchor.y - oy) * C)
    // modelos: escala real de cerca, miniatura legible de lejos
    for (const p of this.placed) {
      const far = Math.hypot(p.x - ox, p.y - oy) * C, grow = p.to ? smooth(p.from, p.to, t) : 1, s = p.min ? Math.max(1, (p.min * this.mpp) / (p.size * kLat(p.lat))) : 1
      const vis = (this.prime && p === this.placed.at(-1)) || grow > .01 && (p.min ? true : zoom > 12) && (s > 1.5 || far < 14000 * k0); p.group.visible = vis; if (!vis) continue
      const z = p.elev(); const k = kLat(p.lat); p.group.position.set((p.x - ox) * C, (z ?? 5) * k, (p.y - oy) * C); p.group.rotation.y = p.yaw; p.group.scale.set(p.scale.x * k * s, p.scale.y * k * s * grow, p.scale.z * k * s)
    }
    // trenes
    const show = state.layers.trenes, far = zoom < 10.3; this.trainScale = clamp((52 * mppReal) / TRAIN_LEN, 1, 26); const pos = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, S = this.trainScale; this.dots.visible = show && far; let q: Pose
    const Z = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), mtx = new THREE.Matrix4()
    let n = 0; this.trains.forEach((tn, ti) => {
      const on = show && t >= tn.open; tn.at = []; if (far) { if (on) { const [p, s] = chain(this.data, tn.s); q = sample(p, s); pos.setXYZ(ti, (q.x - ox) * C, q.z * k0, (q.y - oy) * C); tn.at.push(new THREE.Vector3((q.x - ox) * C, q.z * k0, (q.y - oy) * C)) } else pos.setXYZ(ti, 0, -1e9, 0); return }
      if (!on || !this.cars[0].length) return; const [hp, hs] = chain(this.data, tn.s), head = sample(hp, hs); if (Math.hypot(head.x - ox, head.y - oy) * C > 60000) return
      CARS.forEach((c, ci) => { const [p, s] = chain(this.data, clamp(tn.s - (tn.dir * (NOSE - c) * S) / 1000, .012, this.data.total - .012)), a = sample(p, s)
        const k = kLat(latOf(a.y)), side = S < 2 ? this.lane(p, s, tn.dir).shift * (2 - Math.max(1, S)) : 0; Z.set(a.dx * tn.dir, a.dz * tn.dir, a.dy * tn.dir); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X)
        const x = (a.x - ox) * C - a.dy * side * k, y = (a.z - TREAD * S) * k, z = (a.y - oy) * C + a.dx * side * k; mtx.makeBasis(X.multiplyScalar(k * S), Y.multiplyScalar(k * S), Z.multiplyScalar(k * S)); mtx.setPosition(x - Z.x * c, y - Z.y * c, z - Z.z * c)
        for (const m of this.cars[ci]) m.setMatrixAt(n, mtx); tn.at.push(new THREE.Vector3(x, y + 2 * k * S, z)) }); n++
    }); for (const set of this.cars) for (const m of set) { m.count = n; m.instanceMatrix.needsUpdate = true }
    pos.needsUpdate = true
    // sol y sombras alrededor del punto de interes
    const span = clamp(this.mpp * 900, 160, 1500), gy = (elev || 0) * k0, near = zoom > 13.8; this.sun.target.position.set(0, gy, 0); const site = near ? HEROES.find((h) => h.sun && Math.hypot(mx(h.lng) - ox, my(h.lat) - oy) * C < 900) : undefined, turn = ((((site?.sun ?? SUN) - this.azimuth) % 360) + 540) % 360 - 180; this.azimuth += Math.abs(turn) < .5 || !state.hero ? turn : turn * .12 // el sol gira hacia la fachada principal al llegar a un modelo
    const az = (this.azimuth * Math.PI) / 180; this.sun.position.set(Math.sin(az) * span * .9, gy + span * 1.12, -Math.cos(az) * span * .9); this.scene.environmentRotation.y = ((SUN - this.azimuth) * Math.PI) / 180; this.sun.shadow.autoUpdate = near || this.prime; this.sun.shadow.intensity = near ? 1 : 0; this.shadow.visible = near; this.shadow.position.set(0, gy + .35, 0); this.shadow.scale.set(span * 2, 1, span * 2)
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 1; sc.far = span * 4; sc.updateProjectionMatrix()
    this.renderer.resetState(); this.renderer.render(this.scene, this.camera); this.renderer.resetState(); if (Math.abs(turn) > .5) this.map.triggerRepaint()
  }
}
