import { ACCOUNTS, SOURCES, TREES } from '../data/content'
import { num, tr, type Data } from '../core'

const ink = '#6f6553', grid = '#e2d8c2'
export const link = (k: string, txt?: string) => { const s = SOURCES[k]; return `<a href="${s.url}" target="_blank" rel="noopener" title="${s.title}">${txt ?? s.by}</a>` }
export const sumYears = (d: Data, band: string, tramos: number[]) => { if (tramos.length === d.corridor.length && d.corridorUnion?.[band]) return d.corridorUnion[band].years; const out = Array(25).fill(0) as number[]; for (const c of d.corridor) if (tramos.includes(c.tramo)) c.buffers[band].years.forEach((v, i) => (out[i] += v)); return out }

/** Columnas de perdida arborea por año, 2016 a 2025; el periodo previo a la obra queda en tono neutro. */
export function yearBars(d: Data, band: string, tramos: number[]) {
  const y = sumYears(d, band, tramos).slice(15), W = 520, H = 210, L = 44, B = 24, T = 18, max = Math.max(...y, 1), step = [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => max / s <= 4.2)!, top = Math.ceil(max / step) * step, X = (i: number) => L + ((i + .5) * (W - L)) / 10, Y = (v: number) => T + (H - T - B) * (1 - v / top), peak = y.indexOf(Math.max(...y))
  let s = ''; for (let v = 0; v <= top; v += step) s += `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? grid : '#bfb294'}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${num(v)}</text>`
  y.forEach((v, i) => { const x = X(i) - 11, h = Math.max(0, H - B - Y(v)), r = Math.min(4, h); const tip = `${2016 + i}: ${num(v, v < 100 ? 1 : 0)} ha`
    s += `<g class="hit" data-tip="${tip}" tabindex="0" role="img" aria-label="${tip}"><rect x="${X(i) - (W - L) / 20}" y="${T}" width="${(W - L) / 10}" height="${H - T - B}" fill="transparent"/><path d="M${x} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${22 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="${i < 3 ? '#b5a98f' : '#c4622d'}"/></g><text x="${X(i)}" y="${H - 7}" text-anchor="middle">${2016 + i}</text>${i === peak ? `<text class="v" x="${X(i)}" y="${Y(v) - 6}" text-anchor="middle">${num(v)}</text>` : ''}` })
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" style="--c:${ink}">${s}</svg>`
}
const SER: [string, string][] = [['#008f86', ''], ['#c4622d', ''], ['#6a5fa8', '']]
/** Barras agrupadas: cifra oficial, evaluacion independiente y medicion propia. Cada fila conserva alcance y fecha. */
export function accounts(d: Data) {
  const names = [tr(['Oficial (MIA o autorización)', 'Official (impact statement or permit)']), tr(['Evaluación independiente', 'Independent assessment']), tr(['Medición de este sitio, Hansen, 100 m por lado, 2019 a 2025', 'Measured here, Hansen, 100 m each side, 2019 to 2025'])], max = 2400
  const rows = ACCOUNTS.map((a) => { const own = sumYears(d, '100', a.tramos).slice(18).reduce((p, c) => p + c, 0), vals: [number | null, string, string | null][] = [[a.official, tr(a.officialNote), a.src[0]], [a.indep, tr(a.indepNote), a.src[1]], [own, tr(['Pérdida de cobertura arbórea mapeada por cualquier causa. No prueba causalidad ni ilegalidad.', 'Mapped tree-cover loss from any cause. Not proof of causation or illegality.']), 'hansen']]
    return `<div class="acc"><h4>${tr(a.row)}</h4>${vals.map(([v, n, k], i) => `<div class="bar" ${v === null ? '' : `data-tip="${names[i]}: ${num(v, i < 2 && v % 1 ? 1 : 0)} ha"`}><span class="ln"><i style="width:${v === null ? 0 : (v / max) * 82}%;background:${SER[i][0]}"></i><b>${v === null ? `<span class="none">${tr(['sin dato', 'no figure'])}</span>` : num(v)}</b></span><small>${n}${k ? ` · ${link(k, tr(['fuente', 'source']))}` : ''}</small></div>`).join('')}</div>` }).join('')
  return `<ul class="legend">${names.map((n, i) => `<li><i style="background:${SER[i][0]}"></i>${n}</li>`).join('')}</ul>${rows}`
}
export function trees() { return TREES.map((t) => `<div class="bar tree" data-tip="${tr(t.who)}: ${num(t.v, t.v % 1 ? 3 : 0)} M"><span class="ln"><i style="width:${t.v * 7.4}%;background:${t.kind === 'oficial' ? SER[0][0] : SER[1][0]}"></i><b>${t.v % 1 ? num(t.v, 1) : `≥ ${t.v}`} M</b></span><small>${tr(t.who)}. ${tr(t.note)}${t.src ? ` · ${link(t.src, tr(['fuente', 'source']))}` : ''}</small></div>`).join('') }
