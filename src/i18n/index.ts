import es from './es.json'
import yua from './yua.json'
import en from './en.json'
import pt from './pt.json'

export type Lang = 'es' | 'yua' | 'en' | 'pt'

export interface LangInfo {
  code: Lang
  short: string
  label: string
  htmlLang: string
  numLocale: string
}

export const LANGS: readonly LangInfo[] = [
  { code: 'es', short: 'ES', label: 'Español', htmlLang: 'es-MX', numLocale: 'es-MX' },
  { code: 'yua', short: 'MAY', label: "Maaya t'aan", htmlLang: 'yua', numLocale: 'es-MX' },
  { code: 'en', short: 'EN', label: 'English', htmlLang: 'en-US', numLocale: 'en-US' },
  { code: 'pt', short: 'PT', label: 'Português', htmlLang: 'pt-BR', numLocale: 'pt-BR' },
] as const

export const STORAGE_KEY = 'tren-maya-lang'

const DICTS: Record<Lang, Record<string, string>> = { es, yua, en, pt }
const INFO: Record<Lang, LangInfo> = {
  es: LANGS[0],
  yua: LANGS[1],
  en: LANGS[2],
  pt: LANGS[3],
}

export function normalizeLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null
  const v = raw.trim().toLowerCase()
  if (v === 'es' || v.startsWith('es-')) return 'es'
  if (v === 'yua' || v === 'may' || v.startsWith('yua-')) return 'yua'
  if (v === 'en' || v.startsWith('en-')) return 'en'
  if (v === 'pt' || v.startsWith('pt-')) return 'pt'
  return null
}

export function detectLang(): Lang {
  try {
    const queryLang = normalizeLang(new URLSearchParams(location.search).get('lang'))
    if (queryLang) return queryLang
    const hashLang = normalizeLang(new URLSearchParams(location.hash.slice(1)).get('lang'))
    if (hashLang) return hashLang
    const stored = normalizeLang(localStorage.getItem(STORAGE_KEY))
    if (stored) return stored
  } catch {
    // ignore storage/location errors
  }
  return 'es'
}

let currentLang: Lang = detectLang()

export const getLang = (): Lang => currentLang
export const langInfo = (lang: Lang = currentLang): LangInfo => INFO[lang]

export function persistLang(lang: Lang, syncUrl = true): void {
  currentLang = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // ignore storage errors
  }
  if (syncUrl) {
    try {
      const url = new URL(location.href)
      url.searchParams.set('lang', lang)
      history.replaceState(null, '', url.pathname + url.search + url.hash)
    } catch {
      // ignore history errors
    }
  }
}

export function setLangOnly(lang: Lang): void {
  currentLang = lang
}

export function t(key: string, params?: Record<string, string | number>, lang: Lang = currentLang): string {
  const dict = DICTS[lang]
  let text = dict[key] ?? DICTS.es[key] ?? key
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v))
    }
  }
  return text
}

const formatters = new Map<string, Intl.NumberFormat>()

export function fmtNum(value: number, decimals = 0, lang: Lang = currentLang): string {
  const locale = INFO[lang].numLocale
  const key = `${locale}:${decimals}`
  let nf = formatters.get(key)
  if (!nf) {
    nf = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    formatters.set(key, nf)
  }
  return nf.format(value)
}

export function esc(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export interface RichLink {
  href: string
  title?: string
  text?: string
}

/** Safe DOM-node rich-link renderer: turns `{key}` or `{key|label}` tokens into real anchor nodes with zero HTML injection. */
export function renderRichLinks(
  container: HTMLElement,
  template: string,
  links: Record<string, RichLink>,
): void {
  container.replaceChildren()
  const re = /\{([a-zA-Z0-9_.-]+)(?:\|([^}]+))?\}/g
  let last = 0
  for (const m of template.matchAll(re)) {
    const idx = m.index!
    if (idx > last) container.appendChild(document.createTextNode(template.slice(last, idx)))
    const spec = links[m[1]]
    if (spec) {
      const a = document.createElement('a')
      a.href = spec.href
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      if (spec.title) a.title = spec.title
      a.textContent = m[2] ?? spec.text ?? spec.href
      container.appendChild(a)
    } else {
      container.appendChild(document.createTextNode(m[0]))
    }
    last = idx + m[0].length
  }
  if (last < template.length) container.appendChild(document.createTextNode(template.slice(last)))
}

export function syncDocumentMeta(lang: Lang = currentLang): void {
  const info = INFO[lang]
  document.documentElement.lang = info.htmlLang
  document.title = t('meta.title', undefined, lang)
  const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (desc) desc.content = t('meta.description', undefined, lang)
  const mapEl = document.getElementById('map')
  if (mapEl) mapEl.setAttribute('aria-label', t('meta.mapAria', undefined, lang))
  const swipeEl = document.getElementById('swipe')
  if (swipeEl) swipeEl.setAttribute('aria-label', t('meta.swipeAria', undefined, lang))
  const failEl = document.getElementById('fail')
  if (failEl) failEl.textContent = t('meta.fail', undefined, lang)
}
