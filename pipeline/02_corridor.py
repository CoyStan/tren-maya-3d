"""Perfil del terreno, trazo por segmentos y analisis Hansen/UMD del corredor.

Entrada : .cache/route_raw.json, .cache/hansen/*.tif (GFC-2025-v1.13), teselas Terrarium z12
Salida  : public/data/route.json, public/data/corridor.json

Metodo del corredor (reproducible):
 1. Eje de cada tramo desde OSM, proyectado a UTM.
 2. Franjas de 50, 100, 250 y 1000 m a cada lado del eje.
 3. Se suman pixeles de Hansen con dosel en 2000 >= 30 % cuyo ano de perdida es 2001..2025.
 La perdida NO se atribuye por si sola al ferrocarril: incluye incendios, agricultura y urbanizacion.
"""
import io, json, warnings, math, concurrent.futures as cf, urllib.request
from pathlib import Path
warnings.filterwarnings("ignore", category=DeprecationWarning)
import numpy as np, rasterio
from PIL import Image
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.merge import merge
from shapely.geometry import LineString, mapping
from shapely.ops import transform, unary_union

ROOT = Path(__file__).resolve().parents[1]; C, OUT = ROOT / ".cache", ROOT / "public/data"
raw = json.loads((C / "route_raw.json").read_text())
Z = 12
tiles = {}
def fetch(k):
    f = C / f"terrarium/{Z}_{k[0]}_{k[1]}.png"
    if not f.exists():
        f.parent.mkdir(exist_ok=True)
        f.write_bytes(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png", timeout=60).read())
    a = np.asarray(Image.open(f).convert("RGB"), dtype=float)
    return k, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
def px(lon, lat):
    n = 2 ** Z * 256
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
def elev(lon, lat):
    x, y = px(lon, lat); x -= .5; y -= .5
    x0, y0 = math.floor(x), math.floor(y); fx, fy = x - x0, y - y0; v = 0
    for i, wx in ((0, 1 - fx), (1, fx)):
        for j, wy in ((0, 1 - fy), (1, fy)):
            X, Y = x0 + i, y0 + j; v += wx * wy * tiles[(X // 256, Y // 256)][Y % 256, X % 256]
    return v

STEP = 50.0  # m
def resample(t):
    cs = t["coords"]; k = 111320
    cum = [0]
    for (a, b), (c, d) in zip(cs, cs[1:]): cum.append(cum[-1] + math.hypot((c - a) * k * math.cos(math.radians(b)), (d - b) * 110650))
    n = max(2, round(cum[-1] / STEP)); out = []; i = 0
    for s in np.linspace(0, cum[-1], n + 1):
        while i < len(cs) - 2 and cum[i + 1] < s: i += 1
        f = (s - cum[i]) / max(1e-9, cum[i + 1] - cum[i])
        out.append((cs[i][0] + f * (cs[i + 1][0] - cs[i][0]), cs[i][1] + f * (cs[i + 1][1] - cs[i][1]), t["bridge"][i]))
    return out, cum[-1]
S = {t["id"]: resample(t) for t in raw}
need = set()
for pts, _ in S.values():
    for lo, la, _b in pts:
        x, y = px(lo, la)
        for dx in (-1, 1):
            for dy in (-1, 1): need.add((int((x + dx) // 256), int((y + dy) // 256)))
with cf.ThreadPoolExecutor(12) as ex: tiles.update(dict(ex.map(fetch, need)))
print("teselas DEM", len(tiles))

def smooth(a, w):
    k = np.hanning(w + 2)[1:-1]; k /= k.sum(); return np.convolve(np.pad(a, w // 2, mode="edge"), k, mode="valid")[:len(a)]

# --- Hansen
H = [C / f"hansen/%s_{t}.tif" for t in ("20N_090W", "20N_100W", "30N_090W", "30N_100W")]
box = (-92.3, 17.1, -86.6, 21.3)
def mosaic(l):
    ds = [rasterio.open(str(p) % l) for p in H]; a, tr = merge(ds, bounds=box); return a[0], tr
loss, tr = mosaic("lossyear"); tc, _ = mosaic("treecover2000")
print("hansen", loss.shape)
fwd = Transformer.from_crs(4326, 32616, always_xy=True).transform; inv = Transformer.from_crs(32616, 4326, always_xy=True).transform
rows = np.arange(loss.shape[0]); lat = tr.f + tr.e * (rows + .5)
area = (111320 * np.cos(np.radians(lat)) * tr.a) * (110650 * -tr.e) / 1e4  # ha por pixel
mask_forest = tc >= 30
def zonal(geom_ll):
    x0, y0, x1, y1 = geom_ll.bounds
    c0, r0 = int((x0 - tr.c) / tr.a) - 1, int((y1 - tr.f) / tr.e) - 1; c1, r1 = int((x1 - tr.c) / tr.a) + 2, int((y0 - tr.f) / tr.e) + 2
    w = rasterio.windows.Window(c0, r0, c1 - c0, r1 - r0)
    m = rasterize([(mapping(geom_ll), 1)], out_shape=(r1 - r0, c1 - c0), transform=rasterio.windows.transform(w, tr), dtype="uint8").astype(bool)
    A = np.broadcast_to(area[r0:r1, None], m.shape); L = loss[r0:r1, c0:c1]; F = mask_forest[r0:r1, c0:c1]
    mf = m & F
    return dict(area=float(A[m].sum()), forest2000=float(A[mf].sum()), years=[float(A[mf & (L == y)].sum()) for y in range(1, 26)])

BUF = [50, 100, 250, 1000]; corr = []; route = []; lines_u = []
for t in raw:
    pts, length = S[t["id"]]
    ln = LineString([(p[0], p[1]) for p in pts]); lu = transform(fwd, ln); lines_u.append(lu)
    res = {str(b): zonal(transform(inv, lu.buffer(b, cap_style=2))) for b in BUF}
    # ano de desmonte observado por kilometro: ano modal de perdida Hansen (2019..2025) a <=60 m del eje
    km = max(1, round(length / 1000)); obs = []
    for i in range(km):
        a, b = i * lu.length / km, (i + 1) * lu.length / km
        seg = LineString([lu.interpolate(a + (b - a) * j / 6) for j in range(7)])
        z = zonal(transform(inv, seg.buffer(60, cap_style=2))); y = z["years"][18:]
        tot = sum(y); obs.append((2019 + int(np.argmax(y))) if tot > 0.06 * z["area"] and tot > .6 else 0)
    corr.append(dict(tramo=t["id"], km=round(length / 1000, 1), buffers={k: dict(area=round(v["area"], 1), forest2000=round(v["forest2000"], 1), years=[round(x, 1) for x in v["years"]]) for k, v in res.items()}, clearedYearByKm=obs))
    e = np.array([elev(p[0], p[1]) for p in pts]); br = np.array([p[2] for p in pts])
    g = smooth(e, 9); deck = smooth(e, 41)
    deck = np.maximum(deck, smooth(np.maximum(deck, g), 21))
    # sobre puentes y viaductos el tablero libra el terreno; las rampas se suavizan
    lift = np.where(br > 0, 9.0 if t["id"] == 5 else 7.0, 1.8); lift = smooth(lift, 15)
    z = deck + lift
    if t["id"] == 1:  # Puente Boca del Cerro: el DEM no resuelve el tablero; riel a 17.4 m del espejo del rio (26.6 m), rampas de 1.5 km
        d = np.array([math.hypot((p[0] + 91.49113) * 106300, (p[1] - 17.426958) * 110700) for p in pts]); w = np.clip((1650 - d) / 1500, 0, 1); w = w * w * (3 - 2 * w)
        z = z * (1 - w) + 44.0 * w; br = np.where(d < 118, 1, br)
    route.append(dict(id=t["id"], km=round(length / 1000, 2), viaductKm=t["viaductKm"], step=round(length / (len(pts) - 1), 3),
        pts=[[round(p[0], 6), round(p[1], 6)] for p in pts], ground=[round(float(v), 1) for v in g], deck=[round(float(v), 1) for v in z], bridge="".join(str(int(b)) for b in br), stations=t["stations"]))
    y = res["100"]["years"]
    print(f"T{t['id']} franja 100 m: {res['100']['area']:.0f} ha, dosel2000 {res['100']['forest2000']:.0f}, perdida 2019-2025 {sum(y[18:]):.0f} ha", [round(v) for v in y[15:]], "km con desmonte observado", sum(o > 0 for o in obs), "/", km)
union = {str(b): zonal(transform(inv, unary_union([lu.buffer(b, cap_style=2) for lu in lines_u]))) for b in BUF}
union = {k: dict(area=round(v["area"], 1), forest2000=round(v["forest2000"], 1), years=[round(x, 1) for x in v["years"]]) for k, v in union.items()}
(OUT / "route.json").write_text(json.dumps(route, separators=(",", ":")))
(OUT / "corridor.json").write_text(json.dumps(dict(source="Hansen/UMD/Google/USGS/NASA GFC-2025-v1.13", canopyThreshold=30, buffersM=BUF, firstYear=2001, tramos=corr, union=union), separators=(",", ":")))
print((OUT / "route.json").stat().st_size // 1024, "KB")
