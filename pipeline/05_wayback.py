"""Capturas unicas de Esri World Imagery Wayback por sitio, con su fecha real de adquisicion.

Wayback publica versiones, no capturas: una misma imagen puede repetirse en decenas de versiones, o volver a
procesarse sin ser una toma nueva. Para cada sitio de `Evidencia satelital`:

1. Recorre TODO el catalogo de `waybackconfig.json` en la tesela central (nivel 17). El indice `tilemap` dice que
   version es dueña de cada tesela, asi que basta saltar de dueña en dueña hasta llegar a febrero de 2014.
2. Lee SRC_DATE2 (fecha de adquisicion) en el servicio de metadatos de cada version dueña.
3. Si los metadatos devuelven dos fechas en el mismo punto, decide comparando pixeles con las tomas ya identificadas.
4. Agrupa por fecha de adquisicion y exige que las tomas de fechas distintas tambien sean imagenes distintas.
5. Para cada toma elige la version con mas detalle, mejor cobertura del encuadre y proceso mas reciente, y descarga
   las teselas del encuadre para confirmar que existen y no estan vacias.

Escribe src/data/captures.ts. Uso: python pipeline/05_wayback.py [carpeta de laminas de revision]
"""
import datetime as dt, hashlib, io, json, math, re, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]; CACHE = ROOT / ".cache/wayback"; CACHE.mkdir(parents=True, exist_ok=True)
SHEETS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CONFIG = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json"
WB = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery"
# Punto de vista de cada sitio: la obra ocupa el centro. En los tres sitios de selva es un punto del eje de la via.
SITES = {
 "t5s-selva": (-87.34433, 20.37437), "tulum-aeropuerto": (-87.6555, 20.1660), "cancun": (-86.875095, 21.028292),
 "boca-del-cerro": (-91.49113, 17.42702), "palenque": (-91.978854, 17.533363), "merida-teya": (-89.514437, 20.92937),
 "xpujil": (-89.37792, 18.51318), "calakmul": (-89.89218, 18.53012), "bacalar": (-88.397406, 18.708712), "edzna": (-90.369521, 19.588927),
}
FRAME = (1.0, .75)  # km a cada lado del centro que deben tener teselas completas
NET = ThreadPoolExecutor(16)
SAME = .8  # correlacion minima para reconocer una toma ya vista. Los casos ambiguos quedaron por debajo de .63 o por encima de .92
CLASH = .3  # misma fecha declarada e imagenes sin parecido: los metadatos de esa version no describen lo que muestra

def get(url):
    f = CACHE / hashlib.md5(url.encode()).hexdigest()
    if f.exists(): return f.read_bytes()
    for k in range(7):
        try: b = urllib.request.urlopen(url, timeout=60).read(); break
        except urllib.error.HTTPError as e:
            if e.code == 404: raise
            time.sleep(2 ** k)
        except OSError: time.sleep(2 ** k)
    else: raise RuntimeError(url)
    f.write_bytes(b); return b
def frac(lng, lat, z): n = 2 ** z; return (lng + 180) / 360 * n, (1 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / math.pi) / 2 * n
def merc(lng, lat): x, y = frac(lng, lat, 0); return (x - .5) * 40075016.6856, (.5 - y) * 40075016.6856

releases = sorted((re.search(r"\d{4}-\d\d-\d\d", v["itemTitle"])[0], int(k), v["metadataLayerUrl"]) for k, v in json.loads(get(CONFIG)).items())
IDS = [i for _, i, _ in releases]; DATE = {i: d for d, i, _ in releases}; META = {i: m for _, i, m in releases}
assert len(set(DATE.values())) == len(releases) and releases[0][0] == "2014-02-20", "catalogo incompleto"

def owners(lng, lat, z=17):
    x, y = map(int, frac(lng, lat, z)); k = len(IDS) - 1; out = []
    while k >= 0:
        t = json.loads(get(f"{WB}/MapServer/tilemap/{IDS[k]}/{z}/{y}/{x}"))
        if t["data"][0] == 0: k -= 1; continue
        o = (t.get("select") or [IDS[k]])[0]; out.append(o); k = IDS.index(o) - 1
    return out[::-1]
def scenes(rel, lng, lat, z):
    """Huellas de las tomas que cubren el encuadre en un nivel de zoom, segun los metadatos de esa version."""
    x, y = merc(lng, lat); k = 1 / math.cos(math.radians(lat)); w, h = FRAME[0] * 1000 * k, FRAME[1] * 1000 * k
    q = urllib.parse.urlencode(dict(f="json", geometry=f"{x-w},{y-h},{x+w},{y+h}", geometryType="esriGeometryEnvelope", inSR=3857, outSR=3857, spatialRel="esriSpatialRelIntersects", outFields="SRC_DATE2,NICE_DESC,SRC_DESC,SRC_RES,SAMP_RES", returnGeometry="true"))
    out = []
    for f in json.loads(get(f"{META[rel]}/{23 - z}/query?{q}"))["features"]:
        a = f["attributes"]; g = Polygon()
        for r in f["geometry"]["rings"]: g = g.symmetric_difference(Polygon(r).buffer(0))
        out.append(dict(date=str(dt.date(1970, 1, 1) + dt.timedelta(milliseconds=a["SRC_DATE2"])), by=a["NICE_DESC"], sat=a["SRC_DESC"], res=a["SRC_RES"], px=a["SAMP_RES"], geom=g))
    return out
def at(ss, lng, lat): p = Point(merc(lng, lat)); return [s for s in ss if s["geom"].contains(p)]
def cover(ss, date, lng, lat):
    x, y = merc(lng, lat); k = 1000 / math.cos(math.radians(lat)); g = unary_union([s["geom"] for s in ss if s["date"] == date]); n = [(i, j) for i in np.linspace(-1, 1, 15) for j in np.linspace(-1, 1, 11)]
    return sum(g.contains(Point(x + i * FRAME[0] * k, y + j * FRAME[1] * k)) for i, j in n) / len(n)
def span(lng, lat, z):
    m = 40075016.6856 * math.cos(math.radians(lat)) / 2 ** z; x, y = frac(lng, lat, z)
    return range(int(x - FRAME[0] * 1000 / m), int(x + FRAME[0] * 1000 / m) + 1), range(int(y - FRAME[1] * 1000 / m), int(y + FRAME[1] * 1000 / m) + 1)
def full(rel, lng, lat, z):
    xs, ys = span(lng, lat, z)
    return all(all(json.loads(get(f"{WB}/MapServer/tilemap/{rel}/{z}/{y}/{x}/{min(32, xs[-1] - x + 1)}/{min(32, ys[-1] - y + 1)}"))["data"]) for x in xs[::32] for y in ys[::32])
def mosaic(rel, lng, lat, z, xs=None, ys=None):
    if xs is None: x, y = map(int, frac(lng, lat, z)); xs, ys = range(x - 2, x + 3), range(y - 2, y + 3)
    im = Image.new("RGB", (256 * len(xs), 256 * len(ys))); list(NET.map(lambda t: get(f"{WB}/WMTS/1.0.0/default028mm/MapServer/tile/{rel}/{z}/{t[1]}/{t[0]}"), [(x, y) for x in xs for y in ys]))
    for i, x in enumerate(xs):
        for j, y in enumerate(ys): im.paste(Image.open(io.BytesIO(get(f"{WB}/WMTS/1.0.0/default028mm/MapServer/tile/{rel}/{z}/{y}/{x}"))).convert("RGB"), (256 * i, 256 * j))
    return im
def alike(a, b):
    """Pico de la correlacion de fase entre dos mosaicos: resiste cambios de tono y corrimientos de ortorrectificacion."""
    f = []
    for im in (a, b): v = np.asarray(im.convert("L").resize((640, 640)), float); v -= v.mean(); f.append(np.fft.fft2(v * np.outer(np.hanning(640), np.hanning(640))))
    r = f[0] * np.conj(f[1]); r /= np.abs(r) + 1e-9; w = np.fft.fftfreq(640); r *= np.exp(-(w[:, None] ** 2 + w[None] ** 2) / (2 * .12 ** 2))
    c = np.fft.ifft2(r).real; return float(c.max() / (np.exp(-(w[:, None] ** 2 + w[None] ** 2) / (2 * .12 ** 2)).mean()))

def site(sid):
    lng, lat = SITES[sid]; own = owners(lng, lat); img = {o: mosaic(o, lng, lat, 17) for o in own}; here = {o: at(scenes(o, lng, lat, 17), lng, lat) for o in own}
    log = [f"== {sid}: {len(own)} versiones con tesela central propia"]
    # la misma tesela sigue publicada hasta la siguiente dueña: los metadatos de esa ultima version dan una segunda lectura de la fecha
    last = {o: {q["date"] for q in at(scenes(IDS[IDS.index(own[k + 1]) - 1] if k + 1 < len(own) else IDS[-1], lng, lat, 17), lng, lat)} for k, o in enumerate(own)}
    date = {o: s[0]["date"] for o, s in here.items() if len({q["date"] for q in s}) == 1}
    for o in own:
        if o in date:
            if date[o] not in last[o]: log.append(f"   {DATE[o]} dice {date[o]}, la ultima version con la misma tesela dice {sorted(last[o])}")
            continue
        # metadatos con dos fechas: la toma ya vista en otra version se reconoce por pixeles; si ninguna coincide, es la que falta
        ds = sorted({q["date"] for q in here[o]}); score = {d: max((alike(img[o], img[p]) for p in own if date.get(p) == d), default=None) for d in ds}
        hit = [d for d, v in score.items() if v is not None and v > SAME]; rest = [d for d, v in score.items() if v is None]; pick = hit if hit else rest
        log.append(f"   {DATE[o]} ambigua {score} -> {pick} | segunda lectura {sorted(last[o])}"); assert len(pick) == 1, (sid, o, score); date[o] = pick[0]
    for o in list(own):  # una version cuya imagen contradice a la version corregida posterior de la misma fecha no sirve como evidencia de esa fecha
        peers = [p for p in own if IDS.index(p) > IDS.index(o) and date[p] == date[o]]
        if peers and max(alike(img[o], img[p]) for p in peers) < CLASH: log.append(f"   {DATE[o]} descartada: su imagen no es la toma del {date[o]}"); own.remove(o)
    days = sorted({date[o] for o in own}); out = []
    for d in days:
        alt = []
        for o in (o for o in own if date[o] == d):
            ss = scenes(o, lng, lat, 17); z = max(z for z in (17, 18, 19) if all(full(o, lng, lat, q) and (q == 17 or {k["date"] for k in at(scenes(o, lng, lat, q), lng, lat)} == {d}) for q in range(17, z + 1)))  # acercarse no debe cambiar de toma
            alt.append((z, round(cover(ss, d, lng, lat), 2), DATE[o], o))
        z, c, r, o = max(alt); m = next(q for q in here[o] if q["date"] == d)
        for lvl in {16, 17, z}:  # niveles 16 y 17: todo el encuadre; nivel maximo: 5 x 5 teselas al centro (el indice ya confirmo el resto)
            xs, ys = span(lng, lat, lvl); x, y = map(int, frac(lng, lat, lvl)); xs, ys = (xs, ys) if lvl < 18 else (range(x - 2, x + 3), range(y - 2, y + 3)); a = np.asarray(mosaic(o, lng, lat, lvl, xs, ys), float)
            for i in range(len(xs)):
                for j in range(len(ys)): assert a[256 * j:256 * j + 256, 256 * i:256 * i + 256].std() > 1.5, ("tesela vacia", sid, d, lvl, xs[i], ys[j])
        wide = [z2 for z2 in (16, 15, 14) if {q["date"] for q in at(scenes(o, lng, lat, z2), lng, lat)} >= {d}]
        out.append(dict(date=d, rel=r, id=o, by=m["by"], sat=m["sat"], res=m["res"], px=m["px"], z=z, cover=c)); log.append(f"   {d} {m['by']} {m['sat']} {m['res']} m | version {r} ({o}) nivel {z} | encuadre {c:.0%} | misma toma en niveles {wide} | {len(alt)} procesos")
    far = [(round(alike(img[a], img[b]), 3), DATE[a], DATE[b]) for i, a in enumerate(own) for b in own[i + 1:] if date[a] != date[b]]; near = [(round(alike(img[a], img[b]), 3), DATE[a], DATE[b]) for i, a in enumerate(own) for b in own[i + 1:] if date[a] == date[b]]
    log.append(f"   fechas distintas, correlacion maxima {sorted(far)[-3:]} | misma fecha, minima {sorted(near)[:3]}")
    assert max(far)[0] < SAME, ("dos fechas con la misma imagen", sid, max(far))
    if SHEETS:
        SHEETS.mkdir(parents=True, exist_ok=True); im = Image.new("RGB", (400 * min(6, len(out)), 420 * math.ceil(len(out) / 6)))
        for i, q in enumerate(out): im.paste(mosaic(q["id"], lng, lat, 17).resize((396, 396)), (400 * (i % 6), 420 * (i // 6))); ImageDraw.Draw(im).text((400 * (i % 6) + 6, 420 * (i // 6) + 400), f"{sid} {q['date']} {q['sat']} v{q['rel']}", fill="white")
        im.save(SHEETS / f"{sid}.png")
    return out, log, far
with ThreadPoolExecutor(6) as ex: res = dict(zip(SITES, ex.map(site, SITES)))
for s, (o, log, far) in res.items(): print("\n".join(log))
SAT = {"WV02": "WorldView-2", "WV03": "WorldView-3", "WV03_VNIR": "WorldView-3", "WV04": "WorldView-4", "GE01": "GeoEye-1", "Ikonos": "IKONOS", **{f"LG0{i}": f"WorldView Legion {i}" for i in range(1, 7)}}
row = lambda c: "    { " + ", ".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in {**c, "sat": SAT[c["sat"]]}.items()) + " },"
body = "\n".join(f"  {json.dumps(s)}: {{ center: [{SITES[s][0]}, {SITES[s][1]}], shots: [\n" + "\n".join(map(row, o)) + "\n  ] }," for s, (o, *_) in res.items())
(ROOT / "src/data/captures.ts").write_text(f"""// Generado por pipeline/05_wayback.py. No editar a mano.
/** Toma satelital unica: date es la fecha de adquisicion (SRC_DATE2), rel e id la version de Wayback que la muestra, res la resolucion del sensor y px la de la imagen publicada, en metros, z el ultimo nivel con teselas y cover la parte del encuadre que ocupa. */
export interface Shot {{ date: string; rel: string; id: number; by: string; sat: string; res: number; px: number; z: number; cover: number }}
/** Versiones del catalogo revisadas, de la primera a la ultima. */
export const CATALOG = {{ releases: {len(releases)}, from: '{releases[0][0]}', to: '{releases[-1][0]}' }}
export const CAPTURES: Record<string, {{ center: [number, number]; shots: Shot[] }}> = {{
{body}
}}
""")
print("total", sum(len(o) for o, *_ in res.values()))
