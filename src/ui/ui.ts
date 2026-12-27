import type { Map as MlMap } from 'maplibre-gl'
import { CHAPTERS, FOREST_NOTES, MILESTONES, SOURCES, TRAMOS, sourceBy, sourceDate, sourceTitle } from '../data/content'
import { PHASES, SMALL, T0, T1, base, clamp, isSmall, dateShort, dateText, kmByPhase, monthOf, num, set, state, subscribe, type Base, type Data, type Station } from '../core'
import { HEROES, TRAIN, heroAt, heroName, heroNote, heroOf, heroPlace } from '../data/heroes'
import { CAPTURES, CATALOG } from '../data/captures'
import { CLOUDLESS } from '../data/cloudless'
import { LANGS, esc, normalizeLang, persistLang, syncDocumentMeta, t } from '../i18n'
import { Before, LATEST, WAYBACK, captureDates, evidence, isShot, isYear, releaseAt, shotOf } from '../map'
import type { Scene3D } from '../three/scene'
import { accounts, link, sumYears, trees, yearBars } from './charts'

const $ = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector<E>(q)!
const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
const I = { play: icon('M8 5.5v13l10.5-6.5z'), pause: icon('M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z'), x: icon('M6 6l12 12M18 6L6 18'), prev: icon('M14.5 6l-6 6 6 6'), next: icon('M9.5 6l6 6-6 6'), up: icon('M6 14.5l6-6 6 6'), down: icon('M6 9.5l6 6 6-6'), layers: icon('M12 4l8.5 4.5L12 13 3.5 8.5zM4.5 12.5L12 16.5l7.5-4M4.5 16L12 20l7.5-4'), train: icon('M7 4h10a2 2 0 012 2v9a3 3 0 01-3 3H8a3 3 0 01-3-3V6a2 2 0 012-2zM5 11h14M9 14.7h.01M15 14.7h.01M8 18l-2 3M16 18l2 3'), split: icon('M12 3v18M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4'), book: icon('M5 5.5c2.5-1 5-1 7 .6 2-1.6 4.5-1.6 7-.6v13c-2.5-1-5-1-7 .6-2-1.6-4.5-1.6-7-.6zM12 6v13') }
const LOSS_CAVEAT = () => t('chart.lossCaveat')
const siteName = (s: { id: string; es: string }) => t(`site.${s.id}`) || s.es
const tramoKm = (kmOf: number) => num(kmOf, kmOf % 1 ? 1 : 0)
/** fit: el acercamiento ya esta calculado para esta pantalla. */
export interface View { center: [number, number]; zoom: number; pitch: number; bearing: number; fit?: boolean }
export interface Actions { settle: () => void; fly: (c: View) => void; chapter: (i: number) => void; follow: (on: boolean, next?: boolean, at?: [number, number], pick?: number) => void; focus: (id: string) => void }

export function mountUI(d: Data, map: MlMap, scene: Scene3D, act: Actions) {
  const before = new Before(map, $('#before')); let split = .5, band = '100', lossTramo = 0, station: Station | null = null, site = '', layersOpen = !isSmall() && innerWidth > 900, storyOpen = false, introOpen = !location.hash
  // Telefono: una sola hoja abierta a la vez. Plegadas, el recorrido y las fichas quedan en una barra sobre la linea de tiempo.
  let storyFull = false, infoOpen = false, tlOpen = false
  const fold = () => { storyFull = infoOpen = false; if (isSmall()) layersOpen = false; if (tlOpen) { tlOpen = false; timeline() } }
  /** Lo elegido en el mapa o en una lista, que en telefono se resume en la barra. */
  const subject = () => { if (!isSmall() || introOpen || state.follow) return ''; const p = state.panel, h = heroOf(state.hero); return p === 'tramos' && state.tramo ? `${t('ui.section')} ${state.tramo} · ${t(`tramo.${state.tramo}.name`)}` : p === 'estacion' && station ? station.name : p === 'evidencia' && site ? (([s]) => (s ? siteName(s) : ''))(d.sites.filter((x) => x.id === site)) : p === 'evidencia' && annual() ? t('ui.yucatanPeninsula') : !p && h ? heroName(h.id) : '' }

  // ---------- evidencia satelital: capturas unicas por sitio (Esri) y mosaicos anuales de la peninsula (Sentinel-2)
  const shots = (id: string) => CAPTURES[id].shots, annual = () => !!state.compare && isYear(state.compare.after), total = Object.values(CAPTURES).reduce((n, c) => n + c.shots.length, 0)
  const YEARS = { before: CLOUDLESS[0].year, after: CLOUDLESS.at(-1)!.year }
  /** De la primera captura desde 2014, siempre previa a la obra, a la mas reciente. */
  const ends = (id: string) => ({ before: `${id}/${shots(id).find((q) => q.date >= '2014')!.date}`, after: `${id}/${shots(id).at(-1)!.date}` })
  const countOf = (id: string) => t('ev.uniqueCaptures', { count: shots(id).length, from: shots(id)[0].date.slice(0, 4), to: shots(id).at(-1)!.date.slice(0, 4) })
  const tally = () => { const c = state.compare; return !c ? '' : isYear(c.after) ? t('ev.annualMosaics', { count: CLOUDLESS.length, from: YEARS.before, to: YEARS.after }) : isShot(c.after) ? countOf(c.after.split('/')[0]) : t('ev.publishedReleases', { count: WAYBACK.length }) }
  const switcher = () => `<div class="mode" role="group" aria-label="${esc(t('ev.imageryType'))}"><button data-mode="esri" aria-pressed="${!annual()}"><b>${esc(t('ev.highRes'))}</b><small>Esri Wayback, 2014-2026</small></button><button data-mode="s2" aria-pressed="${annual()}"><b>${esc(t('ev.yearlyPeninsula'))}</b><small>Sentinel-2, 10 m</small></button></div>`
  const nearest = () => { const c = map.getCenter(); return Object.entries(CAPTURES).map(([id, q]) => ({ id, km: Math.hypot((q.center[0] - c.lng) * 105, (q.center[1] - c.lat) * 111) })).sort((a, b) => a.km - b.km)[0] }
  const ready = () => { if (state.follow) act.follow(false); introOpen = false; if (isSmall()) fold(); split = isSmall() || innerWidth <= 1000 ? .5 : (innerWidth - 440) / 2 / innerWidth }
  const beside = () => (isSmall() || innerWidth > 1000 ? 'evidencia' : '') // en tableta la ficha taparia el comparador
  const openSite = (id: string) => { ready(); site = id; act.fly({ center: CAPTURES[id].center, zoom: 15.5, pitch: 0, bearing: 0, fit: true }); set({ panel: beside(), hero: '', tramo: 0, playing: false, compare: ends(id) }) }
  const openYears = () => { ready(); const near = map.getZoom() > 11, c = map.getCenter(); act.fly({ ...(near ? { center: [c.lng, c.lat], zoom: 12 } : isSmall() ? { center: HOME().center, zoom: HOME().zoom } : { center: [-89.3, 19.9] as [number, number], zoom: HOME().zoom - .6 }), pitch: 0, bearing: 0, fit: true }); set({ panel: beside(), hero: '', tramo: 0, playing: false, compare: YEARS }) }

  // ---------- encabezado
  const header = () => { const sm = isSmall(), at = $('#top nav')?.scrollLeft ?? 0; $('#top').innerHTML = `<a class="brand" href="#" data-home><b>Tren Maya 3D</b><span>${esc(t('header.subtitle'))}</span></a>
    <nav aria-label="${esc(t('nav.aria'))}">${([['recorrido', t('nav.story')], ['tramos', t('nav.sections')], ['modelos', t('nav.models')], ['evidencia', sm ? t('nav.evidenceShort') : t('nav.evidence')], ['cobertura', sm ? t('nav.coverShort') : t('nav.cover')], ['fuentes', t('nav.sources')]] as const).map(([k, n]) => `<button data-panel="${k}" aria-pressed="${k === 'recorrido' ? storyOpen && !(sm && over()) : state.panel === k || (sm && k === 'modelos' && !!state.hero)}">${esc(n)}</button>`).join('')}</nav>
    <div class="tools">${sm ? `<button class="caps" data-layers aria-expanded="${layersOpen}" aria-label="${esc(t('layers.title'))}">${I.layers}<span>${esc(t('layers.title'))}</span></button>` : ''}<div class="lang" role="group" aria-label="${esc(t('lang.aria'))}">${LANGS.map((l) => `<button type="button" data-lang="${l.code}" aria-pressed="${state.lang === l.code}" lang="${l.htmlLang}" title="${esc(l.label)}">${l.short}</button>`).join('')}</div></div>`; $('#top nav').scrollLeft = at }
  /** Algo elegido tapa el recorrido en telefono. */
  const over = () => !!state.panel || !!state.hero || state.follow

  // ---------- portada
  const intro = () => { const el = $('#intro'); el.hidden = !introOpen; document.body.classList.toggle('intro', introOpen); if (introOpen && isSmall()) el.innerHTML = `<div class="cover"><h1>${esc(t('intro.mobileTitle'))}</h1><p class="fine">${esc(t('intro.mobileFine'))}</p><div class="go"><button class="primary" data-start>${esc(t('intro.start'))}</button><button data-lapse>${esc(t('intro.watch'))}</button></div><button class="ico" data-free aria-label="${esc(t('intro.explore'))}">${I.x}</button></div>`
    else if (introOpen) el.innerHTML = `<div class="cover"><p class="eyebrow">México 3D · ${esc(t('intro.eyebrow'))}</p><h1>Tren Maya</h1><p class="lede">${esc(t('intro.lede'))}</p><div class="go"><button class="primary" data-start>${esc(t('intro.start'))}</button><button data-free>${esc(t('intro.explore'))}</button><button data-lapse>${esc(t('intro.watch'))}</button></div><p class="fine">${esc(t('intro.fine'))}</p></div>` }

  // ---------- recorrido
  const story = () => {
    const el = $('#story'); const sm = isSmall(), full = !sm || storyFull; el.hidden = !storyOpen || introOpen || (sm && (over() || tlOpen || layersOpen)); el.classList.toggle('open', sm && full); document.body.classList.toggle('storying', storyOpen && !introOpen); if (el.hidden) return; const i = Math.max(0, state.chapter), c = CHAPTERS[i]
    const prevKey = el.dataset.chapter, prevScroll = prevKey === c.id ? el.querySelector('.scroll')?.scrollTop ?? 0 : 0; el.dataset.chapter = c.id
    const step = (j: number, n: string, ic: string) => `<button class="ico" data-go="${j}" ${CHAPTERS[j] ? '' : 'disabled'} aria-label="${esc(n)}">${ic}</button>`
    if (!full) { el.innerHTML = `${step(i - 1, t('ui.prev'), I.prev)}<button class="tap" data-read aria-expanded="false"><span class="eyebrow">${i + 1} / ${CHAPTERS.length} · ${esc(t(`chapter.${c.id}.label`))}</span><span class="cue">${esc(t('story.read'))}${I.up}</span><b>${esc(t(`chapter.${c.id}.title`))}</b></button>${step(i + 1, t('ui.next'), I.next)}`; const b = el.querySelector<HTMLElement>('.tap b')!; if (b.scrollWidth > b.clientWidth) b.style.fontSize = Math.max(11.5, (parseFloat(getComputedStyle(b).fontSize) * (b.clientWidth - 1)) / b.scrollWidth) + 'px'; return } // el titulo se lee entero
    const bodies = Array.from({ length: c.bodyCount }, (_, k) => `<p>${esc(t(`chapter.${c.id}.body.${k}`))}</p>`).join('')
    el.innerHTML = `<header><p class="eyebrow">${i + 1} / ${CHAPTERS.length} · ${esc(t(`chapter.${c.id}.label`))}</p>${sm ? foldBtn() : `<button class="ico" data-close-story aria-label="${esc(t('ui.close'))}">${I.x}</button>`}</header><div class="scroll"><h2>${esc(t(`chapter.${c.id}.title`))}</h2>${bodies}
      <dl class="facts">${c.facts.map((f, k) => `<div><dt>${num(f.v, f.d ?? 0)}${f.unit ?? ''}</dt><dd>${esc(t(`chapter.${c.id}.fact.${k}`))}</dd></div>`).join('')}</dl>
      ${c.compare ? `<button class="wide" data-cmp>${I.split}${esc(state.compare ? t('story.closeCompare') : t('story.compare'))}</button>` : ''}${c.follow ? `<button class="wide" data-follow>${I.train}${esc(state.follow ? t('train.stopFollow') : t('train.follow'))}</button>` : ''}
      <p class="src">${esc(t('ui.sources'))}: ${c.src.map((k) => link(k, `${sourceBy(k).split(',')[0]} ${SOURCES[k].date.match(/20\d\d/g)!.at(-1)}`)).join(' · ')}</p></div>
      <footer>${step(i - 1, t('ui.prev'), I.prev)}<ol>${CHAPTERS.map((q, j) => { const title = t(`chapter.${q.id}.title`); return `<li><button data-go="${j}" ${j === i ? 'aria-current="step"' : ''} aria-label="${esc(title)}" title="${esc(title)}"></button></li>` }).join('')}</ol>${step(i + 1, t('ui.next'), I.next)}</footer>`
    $('#story .scroll').scrollTop = prevScroll
  }

  const foldBtn = () => `<button class="ico" data-fold aria-label="${esc(t('ui.collapse'))}">${I.down}</button>`

  // ---------- barra de lo elegido (telefono)
  const mini = () => { const el = $('#mini'), s = subject(); el.hidden = !s || infoOpen || layersOpen || tlOpen; el.innerHTML = el.hidden ? '' : `<button class="tap ${evidence() ? 'two' : ''}" data-info aria-expanded="false"><b>${esc(s)}</b>${evidence() ? `<small>${esc(tally())}</small>` : ''}<span class="cue">${esc(t('ui.info'))}${I.up}</span></button><button class="ico" data-drop aria-label="${esc(t('ui.close'))}">${I.x}</button>` }

  // ---------- capas
  const layers = () => {
    const el = $('#layers'); el.hidden = isSmall() && !layersOpen; el.classList.toggle('open', layersOpen); document.body.classList.toggle('layered', layersOpen); const radio = (b: Base, n: string, s = '') => `<label><input type="radio" name="base" value="${b}" ${state.base === b && !state.compare ? 'checked' : ''}><span>${esc(n)}${s ? `<small>${s}</small>` : ''}</span></label>`
    const sw = (k: keyof typeof state.layers, n: string, c: string) => `<label><input type="checkbox" data-layer="${k}" ${state.layers[k] ? 'checked' : ''}><i style="background:${c}"></i><span>${esc(n)}</span></label>`
    el.innerHTML = `${isSmall() ? `<header><h2>${esc(t('layers.title'))}</h2><button class="ico" data-layers aria-label="${esc(t('ui.close'))}">${I.x}</button></header>` : ''}<button class="toggle" data-layers aria-expanded="${layersOpen}">${I.layers}<span>${esc(t('layers.title'))}</span></button><div class="body"><fieldset><legend>${esc(t('layers.baseImagery'))}</legend>${radio('sync', t('layers.sync'), `<span id="rel"></span>`)}${radio('actual', t('layers.latest'))}${radio('2019', t('layers.sat2019'))}${radio('papel', t('layers.paper'))}</fieldset>
      <button class="wide ${state.compare ? 'on' : ''}" data-cmp>${I.split}${esc(t('layers.beforeAfter'))}</button>
      <fieldset><legend>${esc(t('layers.overlays'))}</legend>${sw('gfw', t('layers.gfw'), '#dc4f7e')}${state.layers.gfw ? `<div class="years" role="group" aria-label="${esc(t('layers.year'))}">${[0, 2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y) => `<button data-gfw="${y}" aria-pressed="${state.gfwYear === y}">${y ? `’${y % 100}` : esc(t('layers.allYears'))}</button>`).join('')}</div><p class="fine">${esc(LOSS_CAVEAT())}</p>` : ''}${sw('anp', t('layers.anp'), '#7fc28e')}${sw('karst', t('layers.karst'), '#39c3cf')}${state.layers.karst ? `<p class="fine">${esc(t('layers.karstNote'))}</p>` : ''}${sw('trenes', t('layers.trains'), '#0d7f7e')}<p class="fine">${esc(t('layers.trainsNote'))}</p></fieldset>
      <button class="wide ${state.follow ? 'on' : ''}" data-follow>${I.train}${esc(state.follow ? t('train.stopFollow') : t('train.follow'))}</button></div>`; rel()
  }
  const rel = () => { const e = document.getElementById('rel'); if (e) e.textContent = t('layers.published', { date: dateText(releaseAt(state.t).date) }) }

  // ---------- linea de tiempo
  const tl = $('#timeline'); let lanes: HTMLCanvasElement
  let kmT = -1
  const timeline = () => { kmT = -1
    document.body.classList.toggle('tl-open', isSmall() && tlOpen); tl.innerHTML = `<div class="ctl"><button class="play" data-play aria-label="${esc(t('tl.playPause'))}"></button><div class="when"><output id="date"></output><small id="mile"></small></div><div class="speed" role="group" aria-label="${esc(t('tl.speed'))}">${[.5, 1, 2, 4].map((s) => `<button data-speed="${s}" aria-pressed="${state.speed === s}">${s}×</button>`).join('')}</div><button class="rate" data-rate></button><button class="more" data-more aria-expanded="${tlOpen}" aria-label="${esc(t('tl.progressBySection'))}">${tlOpen ? I.down : I.up}</button></div>
      <div class="track"><div class="marks">${MILESTONES.map((m) => { const lbl = t(`milestone.${m.id}`), [mo, yr] = monthOf(m.t); return `<button data-t="${m.t + .004}" class="${m.big ? 'big' : ''}" style="left:${pct(m.t)}%" data-tip="${esc(`${lbl} · ${mo} ${yr}`)}" aria-label="${esc(lbl)}"></button>` }).join('')}</div><div class="lanes"><canvas></canvas><ul>${TRAMOS.map((x) => `<li>T${x.id}</li>`).join('')}</ul></div><input type="range" id="scrub" min="${T0}" max="${T1}" step=".005" aria-label="${esc(t('tl.date'))}"><div class="cursor"></div><div class="axis">${[2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => `<span style="left:${pct(y)}%">${y}</span>`).join('')}</div></div>
      <ul class="phases">${PHASES.map((p, i) => `<li><i style="background:${p.color}"></i><span>${esc(t(p.nameKey))}</span><b id="ph${i}"></b></li>`).join('')}</ul>`
    lanes = tl.querySelector('canvas')!; drawLanes(); tick(); play()
  }
  const pct = (tt: number) => ((tt - T0) / (T1 - T0)) * 100
  const drawLanes = () => { const w = lanes.clientWidth || 600, h = lanes.clientHeight || 42, r = Math.min(2, devicePixelRatio), g = lanes.getContext('2d')!; lanes.width = w * r; lanes.height = h * r; g.scale(r, r)
    if (isSmall() && !tlOpen) { for (let x = 0; x < w; x += 2) { const k = kmByPhase(d, T0 + ((x + 1) / w) * (T1 - T0)), tot = k.reduce((a, b) => a + b); let y = 0; for (let f = 4; f >= 0; f--) { const hh = (k[f] / tot) * h; g.fillStyle = f ? PHASES[f].color : '#ddd0b3'; g.fillRect(x, y, 2, hh); y += hh } } return } // plegada: el circuito completo en una sola pista
    const lh = h / 7
    d.paths.forEach((p, j) => { for (let x = 0; x < w; x += 2) { const tt = T0 + ((x + 1) / w) * (T1 - T0), n = [0, 0, 0, 0, 0]; for (let i = 0; i < p.n; i += 60) { let f = 0; while (f < 4 && p.dates[i * 4 + f] <= tt) f++; n[f]++ } let y = j * lh + 1, tot = n.reduce((a, b) => a + b); for (let f = 4; f >= 0; f--) { const hh = (n[f] / tot) * (lh - 2); g.fillStyle = f ? PHASES[f].color : '#ddd0b3'; g.fillRect(x, y, 2, hh); y += hh } } }) }

  const tick = () => { const [m, y, ms] = monthOf(state.t); $('#date').innerHTML = `<span>${esc(isSmall() && !tlOpen ? ms : m)}</span> ${y}`; ($('#scrub') as HTMLInputElement).value = String(state.t); (tl.querySelector('.cursor') as HTMLElement).style.left = pct(state.t) + '%'; const last = MILESTONES.findLast((q) => q.t <= state.t + .002); $('#mile').textContent = last ? t(`milestone.${last.id}`) : ''
    if (Math.abs(kmT - state.t) > .015 || kmT < 0) { kmT = state.t; const k = kmByPhase(d, state.t); k.forEach((v, i) => ($('#ph' + i).textContent = num(Math.round(v)) + ' km')); rel() } }
  const play = () => { const b = tl.querySelector('.play')!; b.innerHTML = state.playing ? I.pause : I.play; const v = tl.querySelector('.rate')!; v.textContent = `${state.speed}×`; v.setAttribute('aria-label', `${t('tl.speed')} ${state.speed}×`); tl.querySelectorAll<HTMLElement>('[data-speed]').forEach((e) => e.setAttribute('aria-pressed', String(+e.dataset.speed! === state.speed))) }

  // ---------- comparador
  const cmpEl = $('#compare'); let capTimer = 0
  const place = () => { $('#before').style.clipPath = `inset(0 ${(1 - split) * 100}% 0 0)`; $('#swipe').style.left = split * 100 + '%'; $('#swipe').setAttribute('aria-valuenow', String(Math.round(split * 100))) }
  const compare = () => {
    const c = state.compare; document.body.classList.toggle('comparing', !!c); $('#before').hidden = $('#swipe').hidden = cmpEl.hidden = !c; if (!c) { before.hide(); return }
    $('#before').hidden = false; before.show(c.before); place(); const sm = isSmall(), dated = isYear(c.after) || isShot(c.after), f = (document.activeElement as HTMLElement | null)?.dataset ?? {}
    const pick = (side: 'before' | 'after', n: string, i: number) => { const v = c[side], all = options(v), k = all.findIndex((o) => o.v === v), arrow = (dir: number, txt: string, ic: string) => dated ? `<button class="ico" data-step="${side}:${dir}" ${all[k + dir] ? '' : 'disabled'} aria-label="${esc(`${n}: ${txt}`)}">${ic}</button>` : ''
      return `<div class="pick">${arrow(-1, t('cmp.prevDate'), I.prev)}<label><b>${esc(n)}</b><select data-cmp-${side}>${all.map((o) => `<option value="${o.v}" ${o.v === v ? 'selected' : ''}>${esc(o.n)}</option>`).join('')}</select><small id="cap${i}">${esc(about(v))}</small></label>${arrow(1, t('cmp.nextDate'), I.next)}</div>` }
    cmpEl.classList.toggle('dated', dated); cmpEl.innerHTML = `<div class="over">${switcher()}<span>${esc(tally())}</span></div>${pick('before', t('ev.before'), 0)}${pick('after', t('ev.after'), 1)}<button class="ico" data-cmp aria-label="${esc(t('ui.close'))}">${I.x}</button>`
    const q = f.step ? `[data-step="${f.step}"]` : 'cmpBefore' in f ? '[data-cmp-before]' : 'cmpAfter' in f ? '[data-cmp-after]' : sm ? '' : f.mode ? `[data-mode="${f.mode}"]` : ''; if (q) cmpEl.querySelector<HTMLElement>(q)?.focus({ preventScroll: true }); captures()
  }
  /** Fechas entre las que se puede elegir: capturas del sitio, años de Sentinel-2 o, fuera de los sitios, versiones publicadas. */
  const options = (v: string) => isYear(v) ? CLOUDLESS.map((q) => ({ v: q.year, n: q.year })) : isShot(v) ? shots(v.split('/')[0]).map((q) => ({ v: `${v.split('/')[0]}/${q.date}`, n: innerWidth < 1280 ? dateShort(q.date) : dateText(q.date) })) : WAYBACK.map((w) => ({ v: w.date, n: isSmall() ? dateShort(w.date) : dateText(w.date) }))
  const about = (v: string) => { const sm = isSmall(), q = shotOf(v), y = CLOUDLESS.find((x) => x.year === v)
    if (q) return sm ? t('cmp.capturedShort') : (innerWidth < 1280 ? t('cmp.capturedMid', { sat: q.sat, res: num(q.res, 2) }) : t('cmp.capturedFull', { sat: q.sat, res: num(q.res, 2) }))
    if (y) return sm ? t('cmp.mosaicShort') : y.data === y.year ? t('cmp.mosaicAnnual') : t('cmp.mosaicScenes', { years: y.data.replace(' y ', ` ${t('ui.and')} `) })
    return sm ? t('cmp.checkingShort') : t('cmp.checkingFull') }
  const captures = () => { clearTimeout(capTimer); if (!state.compare) return; capTimer = window.setTimeout(async () => { const c = state.compare, sm = isSmall(); if (!c || map.isMoving()) return; const q = map.getCenter(), z = map.getZoom()
    await Promise.all([c.before, c.after].map(async (v, i) => { if (isYear(v)) return; const s = shotOf(v), at = s ? CAPTURES[v.split('/')[0]].center : null; let text = about(v)
      if (!at || z < 15 || Math.hypot((q.lng - at[0]) * Math.cos(q.lat * Math.PI / 180), q.lat - at[1]) > .003) { // lejos del punto verificado puede verse otra toma
        const r = await captureDates(v, q.lng, q.lat, z), n = r.map(sm ? dateShort : dateText).join(` ${t('ui.or')} `); if (s) { if (r.length && !r.includes(s.date)) text = sm ? t('cmp.hereShort', { dates: n }) : t('cmp.hereFull', { dates: n }) }
        else text = sm ? (n ? t('cmp.capShort', { dates: n }) : z < 10 ? t('cmp.zoomShort') : t('cmp.unavailShort')) : n ? t('cmp.capFull', { dates: n }) : z < 10 ? t('cmp.zoomFull') : t('cmp.unavailFull') }
      const e = document.getElementById('cap' + i); if (e && state.compare === c) e.textContent = text })) }, 500) }
  map.on('moveend', captures)
  const swipe = $('#swipe'); swipe.addEventListener('pointerdown', (e) => { swipe.setPointerCapture(e.pointerId); const mv = (q: PointerEvent) => { split = clamp(q.clientX / innerWidth, .03, .97); place() }; swipe.addEventListener('pointermove', mv); swipe.addEventListener('pointerup', () => swipe.removeEventListener('pointermove', mv), { once: true }) }); swipe.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { split = clamp(split + (e.key === 'ArrowLeft' ? -.03 : .03), .03, .97); place(); e.preventDefault() } })

  // ---------- fichas laterales
  const head = (eyebrow: string, h: string) => `<header><div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(h)}</h2></div>${subject() ? foldBtn() : `<button class="ico" data-close aria-label="${esc(t('ui.close'))}">${I.x}</button>`}</header>`
  const row = (k: string, v: string, raw = false) => `<div><dt>${esc(k)}</dt><dd>${raw ? v : esc(v)}</dd></div>`
  const sheets: Record<string, () => string> = {
    tramos: () => { if (!state.tramo) return head(t('tramos.eyebrow'), t('tramos.title')) + `<div class="scroll"><p>${esc(t('tramos.intro'))}</p><ol class="list">${TRAMOS.map((trm) => `<li><button data-tramo="${trm.id}"><b>${trm.id}</b><span>${esc(t(`tramo.${trm.id}.name`))}<small>${tramoKm(trm.kmOf)} km · ${esc(t(`tramo.${trm.id}.states`))}</small></span></button></li>`).join('')}</ol></div>`
      const trm = TRAMOS[state.tramo - 1], p = d.paths[state.tramo - 1], y = sumYears(d, '100', [trm.id]).slice(18).reduce((a, b) => a + b, 0)
      return head(`${t('ui.section')} ${trm.id} · ${t(`tramo.${trm.id}.states`)}`, t(`tramo.${trm.id}.name`)) + `<div class="scroll"><dl class="facts"><div><dt>${tramoKm(trm.kmOf)} km</dt><dd>${esc(t('tramos.officialLength'))}</dd></div><div><dt>${num(p.km, 1)} km</dt><dd>${esc(t('tramos.osmAxis'))}</dd></div><div><dt>${num(y)} ha</dt><dd>${esc(t('tramos.loss100m'))}</dd></div></dl>
      <dl class="rows">${row(t('tramos.builder'), t(`tramo.${trm.id}.builder`))}${row(t('tramos.track'), t(`tramo.${trm.id}.track`))}${row(t('tramos.power'), t(`tramo.${trm.id}.power`))}${row(t('tramos.open'), t(`tramo.${trm.id}.open`))}${row(t('tramos.area'), t(`tramo.${trm.id}.area`))}${row(t('tramos.inah'), t(`tramo.${trm.id}.inah`))}${row(t('tramos.works'), t(`tramo.${trm.id}.works`))}</dl>
      <h3>${esc(t('tramos.lossHeading'))}</h3><p class="fine">${esc(t('tramos.lossNote'))}</p>${yearBars(d, '100', [trm.id])}<p class="fine">${esc(LOSS_CAVEAT())}</p>
      <h3>${esc(t('tramos.stations'))}</h3><p class="chips">${p.stations.map((s) => { const q = d.stations.find((z) => z.id === s.id)!; return `<button data-station="${q.id}">${esc(q.name)}</button>` }).join('')}</p><p class="src">${esc(t('ui.sources'))}: ${trm.src.map((k) => link(k, sourceTitle(k))).join(' · ')}</p><button class="text" data-tramo="0">${esc(t('tramos.seeAll'))}</button></div>` },
    estacion: () => { if (!station) return ''; const s = station; return head(`${s.kind === 'estacion' ? t('station.station') : t('station.stop')} ${s.n} / 34`, s.name) + `<div class="scroll"><dl class="rows">${row(t('tramos.open'), dateText(s.open))}${row(t('ui.section'), s.tramos.map((x) => `<button class="text" data-tramo="${x}">${x}. ${esc(t(`tramo.${x}.name`))}</button>`).join('<br>'), true)}${row(t('station.model3d'), heroAt(s.id) ? heroNote(heroAt(s.id)!.id) : t('station.genericModel'))}</dl><button class="wide" data-fly-station>${esc(t('station.zoomTo'))}</button></div>` },
    modelos: () => head(t('models.eyebrow'), t('models.title')) + `<div class="scroll"><p>${esc(t('models.intro'))}</p><ol class="list models"><li><button data-hero="${TRAIN.id}"><span>${esc(heroName(TRAIN.id))}<small>${esc(heroPlace(TRAIN.id))}</small></span></button></li>${HEROES.map((h) => `<li><button data-hero="${h.id}"><span>${esc(heroName(h.id))}<small>${esc(heroPlace(h.id))}</small></span></button></li>`).join('')}</ol><p class="fine">${esc(t('models.train'))}: ${esc(heroNote(TRAIN.id))}</p><p class="fine">${esc(t('models.genericNote'))}</p></div>`,
    evidencia: () => { const s = d.sites.find((x) => x.id === site); if (!s) return head('Esri Wayback · Copernicus Sentinel-2', t('ev.title')) + `<div class="scroll">${switcher()}<p>${esc(t('ev.intro', { total }))}</p><div class="grid">${d.sites.map((x) => `<button data-site="${x.id}"><img src="${base}${x.scenes[0].image}" alt="" loading="lazy"><img src="${base}${x.scenes.at(-1)!.image}" alt="" loading="lazy"><span>${esc(siteName(x))}<small>${esc(countOf(x.id)).replace(' · ', ' · <i>')}</i></small></span></button>`).join('')}</div><p class="fine">${esc(t('ev.thumbNote'))}</p></div>`
      const a = s.scenes[0], b = s.scenes.at(-1)!, w = [t('ev.before'), t('ev.during'), t('ev.after')]
      return head(`${t('ui.section')} ${s.tramo} · ${t('ev.title')}`, siteName(s)) + `<div class="scroll"><h3>${esc(countOf(s.id))}</h3><p class="fine">${esc(t('ev.shotHint'))}</p>
      <ol class="shots">${shots(s.id).map((q) => { const v = `${s.id}/${q.date}`, on = state.compare?.after === v, was = state.compare?.before === v; return `<li><button data-shot="${v}" aria-pressed="${on}"><b>${esc(dateText(q.date))}</b><small>${esc(q.sat)} · ${num(q.res, 2)} m</small><em>${esc(on ? t('ev.after') : was ? t('ev.before') : '')}</em></button></li>` }).join('')}</ol>
      <button class="wide" data-fly-site>${I.split}${esc(t('ev.backToSite'))}</button>
      <h3>${esc(t('ev.ndviHeading'))}</h3><div class="duo"><img src="${base}${b.image}" alt="${esc(dateText(b.date))}"><img class="top" src="${base}${a.image}" alt="${esc(dateText(a.date))}"><i></i><input type="range" min="0" max="100" value="50" aria-label="${esc(t('ev.compareAria'))}"><span class="l">${esc(dateText(a.date))}</span><span class="r">${esc(dateText(b.date))}</span></div>
      <table><thead><tr><th>${esc(t('ev.scene'))}</th><th>${esc(t('ev.ndviAxis'))}</th><th>${esc(t('ev.reference'))}</th></tr></thead><tbody>${s.scenes.map((q, i) => `<tr><td><a href="${q.item}" target="_blank" rel="noopener">${esc(w[i])}, ${esc(dateText(q.date))}</a></td><td><span class="nd"><i style="width:${q.ndviCorridor * 100}%"></i></span>${num(q.ndviCorridor, 2)}</td><td><span class="nd ref"><i style="width:${q.ndviReference * 100}%"></i></span>${num(q.ndviReference, 2)}</td></tr>`).join('')}</tbody></table>
      <p class="fine">${esc(t('ev.refNote'))}</p><p class="src">bbox ${s.bbox.join(', ')}</p><button class="text" data-site="">${esc(t('ev.seeAll'))}</button></div>` },
    cobertura: () => { const T = lossTramo ? [lossTramo] : [1, 2, 3, 4, 5, 6, 7], y = sumYears(d, band, T), tot = y.slice(18).reduce((a, b) => a + b, 0), pre = y.slice(15, 18).reduce((a, b) => a + b, 0) / 3
      return head(t('cover.eyebrow'), t('cover.title')) + `<div class="scroll"><p>${esc(t('cover.intro'))}</p>
      <h3>${esc(t('cover.hectaresHeading'))}</h3>${accounts(d)}
      <h3>${esc(t('cover.lossByYear'))}</h3><div class="filters"><label>${esc(t('ui.section'))}<select data-loss><option value="0">${esc(t('cover.allSeven'))}</option>${TRAMOS.map((trm) => `<option value="${trm.id}" ${lossTramo === trm.id ? 'selected' : ''}>${trm.id}. ${esc(t(`tramo.${trm.id}.name`))}</option>`).join('')}</select></label><label>${esc(t('cover.bandEachSide'))}<select data-band>${['50', '100', '250', '1000'].map((b) => `<option value="${b}" ${band === b ? 'selected' : ''}>${num(+b)} m</option>`).join('')}</select></label></div>
      <p><b class="fig">${num(tot)} ha</b> ${esc(t('cover.summary', { pre: num(pre) }))}</p>${yearBars(d, band, T)}<details><summary>${esc(t('cover.showTable'))}</summary><table><tbody>${y.slice(15).map((v, i) => `<tr><td>${2016 + i}</td><td>${num(v, 1)} ha</td></tr>`).join('')}</tbody></table></details>
      <p class="fine">Hansen GFC v1.13, ${esc(t('cover.canopyThreshold'))} ${lossTramo ? '' : `${esc(t('cover.dedupNote'))} `}${esc(LOSS_CAVEAT())} ${link('hansen', t('cover.dataLink'))}</p>
      <h3>${esc(t('cover.treesHeading'))}</h3>${trees()}${FOREST_NOTES.map((n) => `<h3>${esc(t(`forestNote.${n.id}.h`))}</h3><p>${esc(t(`forestNote.${n.id}.p`))}</p><p class="src">${n.src.map((k) => link(k, sourceTitle(k))).join(' · ')}</p>`).join('')}</div>` },
    fuentes: () => { const g: readonly ('oficial' | 'independiente' | 'prensa' | 'datos')[] = ['oficial', 'independiente', 'prensa', 'datos']
      return head(t('sources.eyebrow'), t('sources.title')) + `<div class="scroll"><p>${esc(t('sources.p1'))}</p><p>${esc(t('sources.p2', { releases: CATALOG.releases, total }))}</p><p>${esc(t('sources.p3'))}</p>${g.map((k) => `<h3>${esc(t(`sources.group.${k}`))}</h3><ul class="refs">${Object.entries(SOURCES).filter(([, s]) => s.kind === k).map(([id, s]) => `<li><a href="${s.url}" target="_blank" rel="noopener">${esc(sourceTitle(id))}</a><small>${esc(sourceBy(id))}, ${esc(sourceDate(id))}</small></li>`).join('')}</ul>`).join('')}</div>` },
  }
  const sheet = () => { const el = $('#sheet'), f = sheets[state.panel]
    if (isSmall()) { const k = [state.panel, state.tramo, site, state.lang].join(), y = !el.hidden && el.dataset.k === k ? el.querySelector('.scroll')?.scrollTop ?? 0 : 0; el.hidden = !f || introOpen || layersOpen || tlOpen || (!!subject() && !infoOpen); document.body.classList.toggle('sheeted', !el.hidden); el.dataset.k = k; if (!el.hidden) { el.innerHTML = f(); const s = el.querySelector('.scroll'); if (s) s.scrollTop = y } return }
    el.hidden = !f || introOpen; document.body.classList.toggle('sheeted', !!f); if (f) { const y = el.dataset.k === state.panel ? el.querySelector('.scroll')?.scrollTop ?? 0 : 0; el.dataset.k = state.panel; el.innerHTML = f(); const s = el.querySelector('.scroll'); if (s) s.scrollTop = y } }
  const openStation = (id: string) => { station = d.stations.find((s) => s.id === id)!; set({ panel: '' }); queueMicrotask(() => set({ panel: 'estacion' })) }

  // ---------- nota del modelo en pantalla
  const caption = () => { const el = $('#caption'), h = heroOf(state.hero), sm = isSmall(); el.hidden = !h || introOpen || (sm && (!infoOpen || !!state.panel)); document.body.classList.toggle('captioned', !el.hidden); if (h) el.innerHTML = `<div><p class="eyebrow">${esc(heroPlace(h.id))}</p><b>${esc(heroName(h.id))}</b><p>${esc(heroNote(h.id))}</p></div>${sm ? foldBtn() : `<button class="ico" data-close-hero aria-label="${esc(t('ui.close'))}">${I.x}</button>`}` }
  const show = (id: string) => { introOpen = false; if (storyOpen) storyOpen = false; if (isSmall()) fold(); intro(); layers(); if (id === TRAIN.id) { set({ panel: '', hero: '' }); act.follow(true, true) } else act.focus(id); story(); header(); sheet(); caption() }

  // ---------- seguimiento
  const chase = $('#chase'); let chaseAt = 0
  const follow = () => { chase.hidden = !state.follow; document.body.classList.toggle('following', state.follow); if (state.follow) { chase.innerHTML = `<span class="dot"></span><b>X’Trapolis Tsíimin K’áak</b><span id="chasekm"></span><button data-next-train>${esc(t('train.next'))}</button><button class="ico" data-follow aria-label="${esc(t('ui.exit'))}">${I.x}</button>`; chaseAt = 0; chaseInfo() } }
  const chaseInfo = () => { if (!state.follow || performance.now() - chaseAt < 250) return; chaseAt = performance.now(); const q = scene.followPose(), e = document.getElementById('chasekm'); if (q && e) e.textContent = `${t('ui.section')} ${q.path.id} · km ${num((q.i * q.path.step) / 1000, 1)} · 160 km/h` }

  // ---------- eventos
  /** Redibuja las hojas de telefono y mide lo que tapan, para colocar la atribucion y centrar el mapa en lo visible. */
  let shape = ''
  const dock = () => { const k = isSmall() ? [introOpen, storyOpen && !over(), storyFull, infoOpen, tlOpen, layersOpen, !!state.compare, state.follow, !!subject(), state.panel].join() : ''; if (k === shape) return; const first = !shape; shape = k; document.body.style.setProperty('--covered', isSmall() ? covered().bottom + 'px' : '0px'); document.body.classList.toggle('raised', isSmall() && covered().bottom > innerHeight * .4); if (k && !first) act.settle() }
  const panes = () => { header(); intro(); story(); layers(); sheet(); caption(); mini(); dock() }
  const all = () => { syncDocumentMeta(state.lang); timeline(); compare(); follow(); panes() }
  const startStory = (i: number) => { introOpen = false; storyOpen = true; if (isSmall()) { layersOpen = false; if (tlOpen) { tlOpen = false; timeline() } } act.chapter(i); intro(); header(); layers(); sheet(); story() }
  const toggleCompare = () => { const c = state.chapter >= 0 && storyOpen ? CHAPTERS[state.chapter].compare : null; split = .5; if (isSmall()) fold(); if (!state.compare && state.follow) act.follow(false); if (!state.compare && !c) { const n = nearest(); if (map.getZoom() > 13.5 && n.km < 1) return openSite(n.id); if (map.getZoom() < 10) return openYears() } set({ compare: state.compare ? null : c ?? { before: '2019-12-12', after: LATEST } }) }
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button,a[data-home]'); if (!b) return; const D = b.dataset, sm = isSmall(); let to = '' // foco tras redibujar
    if (sm) { if (introOpen && ['play', 't', 'rate', 'more', 'layers'].some((k) => k in D)) introOpen = false; if (state.follow && (+D.tramo! || D.station || D.site)) act.follow(false); queueMicrotask(() => { panes(); if (to) document.querySelector<HTMLElement>(to)?.focus({ preventScroll: true }) }) }
    if ('read' in D) { storyFull = true; to = '#story [data-fold]' }
    else if ('info' in D) { infoOpen = true; to = '#sheet:not([hidden]) [data-fold], #caption:not([hidden]) [data-fold]' }
    else if ('fold' in D) { fold(); to = '#story:not([hidden]) .tap, #mini:not([hidden]) .tap' }
    else if ('drop' in D) { if (site || evidence()) set({ compare: null }); site = ''; set({ panel: '', hero: '', tramo: 0 }) }
    else if ('more' in D) { const on = !tlOpen; fold(); tlOpen = on; timeline(); to = '#timeline .more' }
    else if ('rate' in D) set({ speed: ({ 1: 2, 2: 4, 4: .5 } as Record<number, number>)[state.speed] ?? 1 })
    else if ('home' in D) { e.preventDefault(); fold(); introOpen = true; storyOpen = false; if (state.follow) act.follow(false); set({ panel: '', hero: '', compare: null, chapter: -1, tramo: 0, t: T1, playing: false }); act.fly(HOME()); all() }
    else if ('panel' in D) { introOpen = false; if (sm) fold(); if (D.panel === 'recorrido') { if (storyOpen && !(sm && over())) { storyOpen = false; story(); header() } else startStory(Math.max(0, state.chapter)) } else { const again = state.panel === D.panel && !subject(); site = D.panel === 'evidencia' || sm ? '' : site; if (innerWidth < 1500) storyOpen = false; set({ panel: again ? '' : D.panel!, ...(sm ? { hero: '', tramo: 0 } : {}), ...(D.panel === 'tramos' ? { tramo: 0 } : {}) }); intro(); story(); layers(); header(); sheet() } }
    else if ('lang' in D) { const next = normalizeLang(D.lang); if (next && next !== state.lang) { persistLang(next, true); set({ lang: next }) } }
    else if ('start' in D) { storyFull = false; startStory(0) }
    else if ('free' in D || 'lapse' in D) { introOpen = false; intro(); sheet(); act.fly(HOME()); if ('lapse' in D) set({ t: 2020.3, playing: true, base: 'sync' }) }
    else if ('closeStory' in D) { storyOpen = false; story(); header() }
    else if ('go' in D) startStory(+D.go!)
    else if ('cmp' in D) toggleCompare()
    else if ('follow' in D) { if (sm) fold(); act.follow(!state.follow) } else if ('nextTrain' in D) act.follow(true, true)
    else if ('layers' in D) { const on = !layersOpen; if (sm) fold(); layersOpen = on; layers(); if (sm) to = on ? '#layers header [data-layers]' : '#top [data-layers]' }
    else if ('gfw' in D) set({ gfwYear: +D.gfw! })
    else if ('play' in D) set({ playing: !state.playing, ...(state.t >= T1 - .01 && !state.playing ? { t: 2020.3 } : {}) })
    else if ('speed' in D) set({ speed: +D.speed! })
    else if ('t' in D) set({ t: +D.t!, playing: false })
    else if ('hero' in D) show(D.hero!)
    else if ('closeHero' in D) set({ hero: '' })
    else if ('close' in D) set({ panel: '', tramo: 0 })
    else if ('tramo' in D) { set({ tramo: +D.tramo!, panel: 'tramos' }); if (+D.tramo!) { const p = d.paths[+D.tramo! - 1], xs = [...p.x], ys = [...p.y], w = innerWidth; act.fly({ center: [((Math.min(...xs) + Math.max(...xs)) / 2) * 360 - 180, (d.stations.find((s) => s.id === p.stations[0].id)!.lat + d.stations.find((s) => s.id === p.stations.at(-1)!.id)!.lat) / 2], zoom: Math.min(9.6, Math.log2((w * .5) / ((Math.max(...xs) - Math.min(...xs)) * 512)), Math.log2((innerHeight * .5) / ((Math.max(...ys) - Math.min(...ys)) * 512))), pitch: 38, bearing: 0, ...(sm ? { fit: true, zoom: Math.min(10, Math.log2((w - 100) / ((Math.max(...xs) - Math.min(...xs)) * 512)), Math.log2((innerHeight * .5) / ((Math.max(...ys) - Math.min(...ys)) * 512))) } : {}) }) } }
    else if ('station' in D) { openStation(D.station!); if (sm) act.fly({ center: [station!.lng, station!.lat], zoom: 16.1, pitch: 62, bearing: 24 }) }
    else if ('flyStation' in D && station && heroAt(station.id)) show(heroAt(station.id)!.id)
    else if ('flyStation' in D && station) act.fly({ center: [station.lng, station.lat], zoom: 16.1, pitch: 62, bearing: 24 })
    else if ('site' in D) { if (D.site) openSite(D.site); else { site = ''; if (sm) fold(); set({ compare: null }) } sheet(); const s = $('#sheet').querySelector('.scroll'); if (s) s.scrollTop = 0 }
    else if ('flySite' in D) openSite(site)
    else if ('shot' in D) { if (state.compare && isShot(state.compare.after)) set({ compare: { ...state.compare, after: D.shot! } }); else { openSite(D.shot!.split('/')[0]); set({ compare: { ...state.compare!, after: D.shot! } }) } if (sm) fold() }
    else if ('step' in D && state.compare) { const [side, n] = D.step!.split(':') as ['before' | 'after', string], allOpts = options(state.compare[side]), o = allOpts[allOpts.findIndex((x) => x.v === state.compare![side]) + +n]; if (o) set({ compare: { ...state.compare, [side]: o.v } }) }
    else if ('mode' in D) { if (D.mode === 's2') { if (!annual()) openYears() } else if (annual()) { if (site) openSite(site); else if (map.getZoom() < 11) openSite(nearest().id); else set({ compare: { before: '2019-12-12', after: LATEST } }) } }
  })
  // Safari de iOS solo mueve un range desde su pulgar: con el dedo, la posicion se lee directamente de la pista
  let slid: HTMLInputElement | null = null
  const slide = (e: PointerEvent) => { const r = slid!.getBoundingClientRect(), u = clamp((e.clientX - r.left) / r.width, 0, 1); if (slid!.id === 'scrub') set({ t: T0 + u * (T1 - T0), playing: false }); else { slid!.value = String(u * 100); (slid!.closest('.duo') as HTMLElement).style.setProperty('--p', u * 100 + '%') } }
  document.addEventListener('pointerdown', (e) => { const x = e.target as HTMLInputElement; if (e.pointerType === 'mouse' || !x.matches?.('#scrub, .duo input')) return; if (introOpen && isSmall()) { introOpen = false; panes() } slid = x; slide(e) })
  document.addEventListener('pointermove', (e) => { if (slid) slide(e) }); for (const k of ['pointerup', 'pointercancel'] as const) document.addEventListener(k, () => (slid = null))
  document.addEventListener('touchstart', (e) => { if ((e.target as HTMLElement).id === 'scrub') e.preventDefault() }, { passive: false })
  // Deslizar: hacia abajo pliega la hoja, hacia arriba la abre
  let pull: { y: number; el: HTMLElement; open: boolean } | null = null
  document.addEventListener('pointerdown', (e) => { if (!isSmall()) return; const h = (e.target as HTMLElement).closest<HTMLElement>('#story > header, #sheet > header, #layers > header, #caption, .tap'); if (h) pull = { y: e.clientY, el: h.closest<HTMLElement>('#story, #sheet, #layers, #caption, #mini')!, open: !h.matches('.tap') } })
  document.addEventListener('pointermove', (e) => { if (pull?.open) pull.el.style.transform = `translateY(${Math.max(0, e.clientY - pull.y)}px)` })
  document.addEventListener('pointerup', (e) => { if (!pull) return; const { y, el, open } = pull, dy = e.clientY - y; pull = null; el.style.transform = ''; if (open ? dy > 44 : dy < -28) el.querySelector<HTMLElement>(open ? '[data-fold], [data-close], header [data-layers]' : '.tap')?.click() })
  document.addEventListener('pointercancel', () => { if (pull) pull.el.style.transform = ''; pull = null })
  document.addEventListener('input', (e) => { const x = e.target as HTMLInputElement; if (slid) return; if (x.id === 'scrub') set({ t: +x.value, playing: false }); else if (x.closest('.duo')) (x.closest('.duo') as HTMLElement).style.setProperty('--p', x.value + '%') })
  document.addEventListener('change', (e) => { const x = e.target as HTMLInputElement; if (x.name === 'base') { if (isSmall()) { fold(); panes() } set({ base: x.value as Base, compare: null }) } else if (x.dataset.layer) set({ layers: { ...state.layers, [x.dataset.layer]: x.checked } }); else if ('cmpBefore' in x.dataset) set({ compare: { ...state.compare!, before: x.value } }); else if ('cmpAfter' in x.dataset) set({ compare: { ...state.compare!, after: x.value } }); else if ('loss' in x.dataset) { lossTramo = +x.value; sheet() } else if ('band' in x.dataset) { band = x.value; sheet() } })
  addEventListener('keydown', (e) => { if ((e.target as HTMLElement).matches('input,select,textarea,button')) return; if (e.key === ' ') { e.preventDefault(); set({ playing: !state.playing }) } if (e.key === 'Escape') { if (state.follow) act.follow(false); else set({ panel: '', hero: '', compare: null, tramo: 0 }) } if (storyOpen && e.key === 'ArrowRight') startStory(Math.min(CHAPTERS.length - 1, state.chapter + 1)); if (storyOpen && e.key === 'ArrowLeft') startStory(Math.max(0, state.chapter - 1)) })
  const tip = $('#tip'); document.addEventListener('pointermove', (e) => { const h = (e.target as HTMLElement).closest?.<HTMLElement>('[data-tip]'); tip.hidden = !h; if (h) { tip.textContent = h.dataset.tip!; tip.style.left = clamp(e.clientX, 90, innerWidth - 90) + 'px'; tip.style.top = e.clientY - 14 + 'px' } })
  map.on('click', (e) => { if (isSmall()) { const up = storyFull || infoOpen || tlOpen || layersOpen; fold(); if (introOpen) introOpen = false; panes(); if (up) return } if (state.follow) return; const s = map.queryRenderedFeatures(e.point, { layers: ['estacion-punto', 'estacion-nombre'] })[0]; if (s) return openStation(s.properties.id); const m = scene.pick(e.point.x, e.point.y); if (m && 'train' in m) return act.follow(true, false, undefined, m.train); if (m) return show(m.hero); const r = map.queryRenderedFeatures(e.point, { layers: ['ruta-toque'] })[0]; if (r && map.getZoom() < 14) return set({ tramo: r.properties.id, panel: 'tramos' }); if (isSmall() && state.panel && !subject()) set({ panel: '' }) })
  map.on('mousemove', (e) => { map.getCanvas().style.cursor = !state.follow && map.queryRenderedFeatures(e.point, { layers: ['estacion-punto', 'estacion-nombre', ...(map.getZoom() < 14 ? ['ruta-toque'] : [])] }).length || (!state.follow && !map.isMoving() && scene.pick(e.point.x, e.point.y)) ? 'pointer' : '' })
  addEventListener('resize', () => { drawLanes(); if (state.compare) place(); if (isSmall()) { shape += ' '; dock() } }); SMALL.addEventListener('change', () => { fold(); layersOpen = !isSmall(); all() })
  subscribe((c) => { if (['panel', 'tramo', 'hero', 'follow'].some((k) => c.has(k as keyof typeof state))) infoOpen = false; if (c.has('lang')) return all(); if (c.has('t')) tick(); if (c.has('playing') || c.has('speed')) play(); if (c.has('compare')) { compare(); story() } if (c.has('compare') || c.has('layers') || c.has('gfwYear') || c.has('base') || c.has('follow')) layers(); if (c.has('follow')) { follow(); story() } if (c.has('panel') || c.has('tramo')) { sheet(); header() } else if (c.has('compare') && state.panel === 'evidencia') sheet(); if (c.has('hero')) caption(); if (isSmall() && ['panel', 'tramo', 'hero', 'follow', 'compare'].some((k) => c.has(k as keyof typeof state))) panes() })
  const q = new URLSearchParams(location.hash.slice(1)); if (q.has('cap')) { storyOpen = true; layersOpen = !isSmall() } if (q.has('sitio')) site = q.get('sitio')!; if (isSmall()) layersOpen = false
  all(); return { frame: chaseInfo, startStory, closeCover: () => { introOpen = false; intro(); panes() } }
}
/** Todo el circuito (5.2 grados de longitud) dentro del ancho o del alto libre. */
export const fitZoom = () => Math.log2(Math.min((innerWidth - 40) / 5.6, (innerHeight - 200) / 4.6) * 360 / 512)
export const HOME = (): View => isSmall() ? { center: [-89.45, 19.3], zoom: fitZoom(), pitch: 20, bearing: 0 } : { center: [-89.5, 19.15], zoom: Math.min(7.15, 6.35 + (innerWidth - 1000) / 1100), pitch: 40, bearing: -8 }
/** Margenes del mapa que tapan las barras y hojas de telefono, sin contar su animacion. */
export function covered() {
  const allEls = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.offsetHeight), H = document.body.clientHeight, low = allEls('#timeline, #intro, #story, #mini, #chase, #sheet, #caption, #layers'), wide = low.filter((e) => e.offsetWidth > innerWidth * .7)
  return { top: Math.max(0, ...allEls('#top, #compare').map((e) => e.offsetTop + e.offsetHeight)), bottom: H - Math.min(H, ...wide.map((e) => e.offsetTop)), left: Math.max(0, ...low.filter((e) => !wide.includes(e)).map((e) => e.offsetWidth)), right: 0 }
}
