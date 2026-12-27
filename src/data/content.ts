import { t } from '../i18n'

// Contenido editorial multilingue (ES, YUA, EN, PT). Cada afirmacion remite a una entrada de SOURCES.
export interface Source { by: string; byKey?: string; date: string; url: string; kind: 'oficial' | 'independiente' | 'prensa' | 'datos' }

const gob = 'https://www.gob.mx/cms/uploads/attachment/file/', inah = (y: number, n: number) => `https://www.inah.gob.mx/images/boletines/${y}/${n}/Boletin%20${n}.pdf`
export const SOURCES: Record<string, Source> = {
  ceremonia: { by: 'Expansión Política', date: '2018-12-16', kind: 'prensa', url: 'https://politica.expansion.mx/presidencia/2018/12/16/con-ritual-y-anuncios-amlo-da-banderazo-al-proyecto-del-tren-maya' },
  banderazoT4: { by: 'Infobae', date: '2020-06-01', kind: 'prensa', url: 'https://www.infobae.com/america/mexico/2020/06/01/amlo-dio-banderazo-a-construcion-del-tren-maya/' },
  banderazoT1: { by: 'ADN40', date: '2020-06-04', kind: 'prensa', url: 'https://www.adn40.mx/politica/2020-06-04-11-40/amlo-da-banderazo-al-primer-tramo-del-tren-maya-en-chiapas/' },
  fonT1a: { by: 'FONATUR', date: '2023-03-20', kind: 'oficial', url: gob + '810445/FONATUR_20032023.pdf' },
  fonT1b: { by: 'FONATUR', date: '2023-04-17', kind: 'oficial', url: gob + '817562/FONATUR_Tramo_1_17042023.pdf' },
  fonT2: { by: 'FONATUR', date: '2023-01', kind: 'oficial', url: gob + '797167/Tren_Maya_Tramo_2_Enero_2023.pdf' },
  fonT3: { by: 'FONATUR', date: '2023-01-30', kind: 'oficial', url: gob + '798894/FONATUR_Tramo_3_30_ene2023.pdf' },
  fonT567: { by: 'SEDENA y FONATUR', byKey: 'source.fonT567.by', date: '2023-06-19', kind: 'oficial', url: gob + '833085/tramo5_6_7-19062023.pdf' },
  fonTrenes: { by: 'FONATUR Tren Maya', date: '2023-02-27', kind: 'oficial', url: gob + '806379/Fonatur_Tren_Maya__27feb23.pdf' },
  bridgeweb: { by: 'Bridge design & engineering', date: '2023', kind: 'prensa', url: 'https://www.bridgeweb.com/Mayan-adventure/9357' },
  asf149: { by: 'Auditoría Superior de la Federación', byKey: 'source.asf149.by', date: '2024', kind: 'oficial', url: 'https://www.asf.gob.mx/Trans/Informes/IR2023c/Documentos/Auditorias/2023_0149_a.pdf' },
  asf147: { by: 'Auditoría Superior de la Federación', byKey: 'source.asf147.by', date: '2024', kind: 'oficial', url: 'https://www.asf.gob.mx/Trans/Informes/IR2023c/Documentos/Auditorias/2023_0147_a.pdf' },
  suspension: { by: 'Expansión Política', date: '2022-05-30', kind: 'prensa', url: 'https://politica.expansion.mx/estados/2022/05/30/juez-concede-suspension-definitiva-que-frena-obras-del-tramo-5-sur-del-tren-maya' },
  cec: { by: 'Comisión para la Cooperación Ambiental', byKey: 'source.cec.by', date: '2022', kind: 'oficial', url: 'https://www.cec.org/submissions/registry-of-submissions/tren-maya/' },
  profepa: { by: 'El Imparcial', date: '2024-05-03', kind: 'prensa', url: 'https://www.elimparcial.com/mexico/2024/05/03/profepa-confirma-severos-danos-ambientales-en-varias-cavernas-del-tramo-5-sur-del-tren-maya/' },
  com2902: { by: 'Tren Maya, S.A. de C.V.', date: '2024-02-29', kind: 'oficial', url: 'https://www.trenmaya.gob.mx/images/comunicado2902.pdf' },
  informe26: { by: 'Tren Maya, S.A. de C.V.', date: '2026', kind: 'oficial', url: 'http://www.trenmaya.gob.mx/pdf/programa_anual/INFORME%20DE%20AVANCE%20Y%20RESULTADOS%20DEL%20PROGRAMA%20INSTITUCIONAL%20DEL%20TREN%20MAYA%202025-2026.pdf' },
  inah69: { by: 'INAH', date: '2023-02-13', kind: 'oficial', url: inah(2023, 69) },
  inah253: { by: 'INAH', date: '2023-05-01', kind: 'oficial', url: inah(2023, 253) },
  inah361: { by: 'INAH', date: '2023-06-12', kind: 'oficial', url: inah(2023, 361) },
  inah423: { by: 'INAH', date: '2023-07-03', kind: 'oficial', url: inah(2023, 423) },
  inah444: { by: 'INAH', date: '2023-07-10', kind: 'oficial', url: inah(2023, 444) },
  inah7: { by: 'INAH', date: '2024-01-08', kind: 'oficial', url: inah(2024, 7) },
  inah111: { by: 'INAH', date: '2026-03-17', kind: 'oficial', url: 'https://www.inah.gob.mx/images/boletines/2026/111/Boletin_111.pdf' },
  miaF1: { by: 'El Universal', date: '2020-06', kind: 'prensa', url: 'https://www.eluniversal.com.mx/estados/gobierno-va-por-desmontar-mas-de-11-mil-arboles-en-fase-1-del-tren-maya' },
  miaT5S: { by: 'Documento difundido por Greenpeace México', byKey: 'source.miaT5S.by', date: '2022-06', kind: 'independiente', url: 'https://www.greenpeace.org/static/planet4-mexico-stateless/2022/06/cef3310e-resumen-comentarios-tramo-5-revisado.pdf' },
  miaT7: { by: 'SEDENA y FONATUR, copia alojada por Greenpeace México', byKey: 'source.miaT7.by', date: '2022-08', kind: 'oficial', url: 'https://www.greenpeace.org/static/planet4-mexico-stateless/2022/09/c66883d1-resumen-tm-t7-v00-final.pdf' },
  anaT7: { by: 'Greenpeace México', date: '2022-09', kind: 'independiente', url: 'https://www.greenpeace.org/static/planet4-mexico-stateless/2022/09/3f9d9f87-analisis-tecnicotm-t7.pdf' },
  entregaSep: { by: 'El Imparcial', date: '2024-09-30', kind: 'prensa', url: 'https://www.elimparcial.com/mexico/2024/09/30/amlo-hace-entrega-de-la-obra-completa-del-tren-maya-en-chetumal-quintana-roo/' },
  aperturaDic: { by: 'El Imparcial', date: '2024-12-16', kind: 'prensa', url: 'https://www.elimparcial.com/mexico/2024/12/16/claudia-sheinbaum-inaugura-ultimos-tramos-de-tren-maya-y-celebra-su-aniversario-en-quintana-roo/' },
  miaT6: { by: 'SEMARNAT, DGIRA', date: '2022', kind: 'oficial', url: 'https://apps1.semarnat.gob.mx:8443/dgiraDocs/documentos/qroo/resumenes/2022/23QR2022V0040.pdf' },
  autT6: { by: 'El Universal', date: '2022', kind: 'prensa', url: 'https://www.eluniversal.com.mx/estados/semarnat-autoriza-en-materia-ambiental-el-tramo-6-del-tren-maya/' },
  semarnat23: { by: 'Palco Quintanarroense', date: '2023-08', kind: 'prensa', url: 'https://www.palcoquintanarroense.com.mx/la-semarnat-rechaza-datos-de-organismo-sobre-la-cobertura-forestal-del-tren-maya' },
  arboles23: { by: 'Animal Político', date: '2023', kind: 'prensa', url: 'https://grupoanimal.mx/politica/arboles-talados-removidos-obras-tren-maya-gobierno' },
  arboles24: { by: 'Animal Político', date: '2024', kind: 'prensa', url: 'https://grupoanimal.mx/explicaciones/arboles-talados-tren-maya' },
  carto: { by: 'CartoCrítica y Sélvame del Tren, vía Mongabay Latam', byKey: 'source.carto.by', date: '2023-08-02', kind: 'independiente', url: 'https://es.mongabay.com/2023/08/mexico-organizaciones-denuncian-deforestacion-por-tren-maya/' },
  ccmss: { by: 'CCMSS y SICAMFOR', date: '2024-07-24', kind: 'independiente', url: 'https://www.ccmss.org.mx/wp-content/uploads/Boletin-de-prensa-Estudio-revela-que-GF-deforesto-mas-de-6-mil-ha-en-QRoo-por-Tren-Maya.pdf' },
  osm: { by: 'Colaboradores de OpenStreetMap', byKey: 'source.osm.by', date: '2026', kind: 'datos', url: 'https://www.openstreetmap.org/relation/16306082' },
  hansen: { by: 'Hansen/UMD/Google/USGS/NASA', date: '2026', kind: 'datos', url: 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html' },
  gfw: { by: 'Global Forest Watch, WRI', date: '2026', kind: 'datos', url: 'https://www.globalforestwatch.org/' },
  wayback: { by: 'Esri, Vantor, Earthstar Geographics', date: '2014 a 2026', kind: 'datos', url: 'https://livingatlas.arcgis.com/wayback/' },
  sentinel: { by: 'ESA y Element84', byKey: 'source.sentinel.by', date: '2019 a 2026', kind: 'datos', url: 'https://earth-search.aws.element84.com/v1' },
  cloudless: { by: 'EOX IT Services GmbH, con datos Copernicus Sentinel modificados', byKey: 'source.cloudless.by', date: '2016 a 2025', kind: 'datos', url: 'https://cloudless.eox.at/' },
  terrain: { by: 'Mapzen, AWS Open Data', date: '2018', kind: 'datos', url: 'https://registry.opendata.aws/terrain-tiles/' },
  conanp: { by: 'CONANP', date: '2026', kind: 'datos', url: 'https://sig.conanp.gob.mx/' },
  aidia: { by: 'Dezeen', date: '2021-06-14', kind: 'prensa', url: 'https://www.dezeen.com/2021/06/14/aidia-studio-tulum-train-station/' },
}

export const sourceTitle = (k: string) => t(`source.${k}.title`)
export const sourceBy = (k: string) => (SOURCES[k].byKey ? t(SOURCES[k].byKey!) : SOURCES[k].by)
export const sourceDate = (k: string) => {
  const d = SOURCES[k].date
  const m = d.match(/^(\d{4}) a (\d{4})$/)
  return m ? t('sources.dateRange', { from: m[1], to: m[2] }) : d
}

export interface Tramo { id: number; kmOf: number; src: string[] }
export const TRAMOS: Tramo[] = [
  { id: 1, kmOf: 226, src: ['fonT1a', 'fonT1b', 'miaF1', 'inah423'] },
  { id: 2, kmOf: 234, src: ['fonT2', 'miaF1', 'inah444'] },
  { id: 3, kmOf: 159, src: ['fonT3', 'miaF1', 'inah253'] },
  { id: 4, kmOf: 239, src: ['banderazoT4', 'inah361', 'carto'] },
  { id: 5, kmOf: 111, src: ['asf149', 'inah69', 'miaT5S', 'inah7', 'com2902', 'ccmss'] },
  { id: 6, kmOf: 255.8, src: ['fonT567', 'miaT6', 'autT6', 'entregaSep', 'aperturaDic', 'inah7', 'ccmss'] },
  { id: 7, kmOf: 254.5, src: ['fonT567', 'miaT7', 'anaT7', 'aperturaDic', 'inah7', 'ccmss'] },
]

export interface Cam { center: [number, number]; zoom: number; pitch: number; bearing: number }
export interface ChapterFact { v: number; d?: number; unit?: string }
export interface Chapter { id: string; date: number; bodyCount: number; facts: ChapterFact[]; cam: Cam; compare?: { before: string; after: string }; layers?: string[]; follow?: boolean; src: string[] }
export const CHAPTERS: Chapter[] = [
  { id: 'inicio', date: 2018.96, bodyCount: 2, cam: { center: [-89.35, 19.35], zoom: 6.75, pitch: 34, bearing: 0 },
    facts: [{ v: 1554, unit: ' km' }, { v: 34 }, { v: 5 }], src: ['ceremonia', 'banderazoT4', 'banderazoT1', 'miaF1'] },
  { id: 'boca', date: 2023.95, bodyCount: 2, cam: { center: [-91.49113, 17.42702], zoom: 17.25, pitch: 71, bearing: 152 }, compare: { before: '2018-12-14', after: '2026-12-17' },
    facts: [{ v: 160, unit: ' m' }, { v: 3031, unit: ' t' }, { v: 10530, unit: ' m³' }], src: ['fonT1a', 'bridgeweb'] },
  { id: 'karst', date: 2024.1, bodyCount: 3, cam: { center: [-87.328479, 20.402669], zoom: 18.1, pitch: 68, bearing: 134 }, compare: { before: '2020-12-16', after: '2026-12-17' }, layers: ['karst'],
    facts: [{ v: 42.1, d: 1, unit: ' km' }, { v: 485.5, d: 1, unit: ' ha' }, { v: 30 }], src: ['asf149', 'inah69', 'miaT5S', 'suspension', 'cec', 'profepa'] },
  { id: 'inah', date: 2023.55, bodyCount: 2, cam: { center: [-88.5686, 20.6829], zoom: 17.7, pitch: 66, bearing: 158 },
    facts: [{ v: 66662 }, { v: 170553, unit: ' ha' }, { v: 25 }], src: ['inah111', 'inah7'] },
  { id: 'calakmul', date: 2023.7, bodyCount: 2, cam: { center: [-89.925, 18.52], zoom: 11.9, pitch: 48, bearing: -14 }, compare: { before: '2019-12-12', after: '2026-12-17' }, layers: ['anp'],
    facts: [{ v: 126 }, { v: 51, d: 1, unit: ' km' }, { v: 1841, unit: ' ha' }], src: ['miaT7', 'informe26', 'hansen', 'conanp', 'ccmss'] },
  { id: 'circuito', date: 2026.95, bodyCount: 2, cam: { center: [-87.45365, 20.24655], zoom: 17.05, pitch: 64, bearing: 22 }, follow: true,
    facts: [{ v: 1334216 }, { v: 89.05, d: 2, unit: '%' }, { v: 20 }], src: ['com2902', 'entregaSep', 'aperturaDic', 'informe26', 'fonTrenes'] },
]

export const MILESTONES: { id: number; t: number; big?: boolean }[] = [
  { id: 0, t: 2018.957, big: true }, { id: 1, t: 2020.417, big: true }, { id: 2, t: 2022.244, big: true },
  { id: 3, t: 2022.41 }, { id: 4, t: 2023.956, big: true }, { id: 5, t: 2023.999 },
  { id: 6, t: 2024.162 }, { id: 7, t: 2024.72 }, { id: 8, t: 2024.956, big: true }, { id: 9, t: 2026.21 },
]

// Hectareas: alcance, fecha y metodo de cada cifra viajan con ella.
export interface Acc { id: number; official: number | null; indep: number | null; tramos: number[]; src: [string | null, string | null] }
export const ACCOUNTS: Acc[] = [
  { id: 0, tramos: [1, 2, 3], official: 606.04, indep: null, src: ['miaF1', null] },
  { id: 1, tramos: [4], official: null, indep: 1640, src: [null, 'carto'] },
  { id: 2, tramos: [5], official: 485.48, indep: 2015.3, src: ['miaT5S', 'ccmss'] },
  { id: 3, tramos: [6], official: 1459.05, indep: 2076, src: ['autT6', 'ccmss'] },
  { id: 4, tramos: [7], official: 1163.65, indep: 1927.2, src: ['anaT7', 'ccmss'] },
]

export const TREES: { id: number; v: number; kind: 'oficial' | 'independiente'; src?: string }[] = [
  { id: 0, v: 3.444, kind: 'oficial', src: 'arboles23' },
  { id: 1, v: 7, kind: 'oficial', src: 'arboles24' },
  { id: 2, v: 10, kind: 'independiente', src: 'carto' },
]

export const FOREST_NOTES: { id: number; src: string[] }[] = [
  { id: 0, src: ['semarnat23', 'carto'] },
  { id: 1, src: ['asf147'] },
  { id: 2, src: ['ccmss'] },
]
