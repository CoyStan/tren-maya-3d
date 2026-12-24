"""Evidencia satelital fechada: Sentinel-2 L2A (Copernicus) antes, durante y despues.

Busca en el catalogo STAC publico de Element84 la escena con menos nubes DENTRO de cada recuadro
(mascara SCL, no el porcentaje de la escena), recorta color real y calcula NDVI en una franja de
40 m del eje contra una franja de referencia de 500 a 1000 m.

Uso: python pipeline/04_sentinel.py [id ...]   Con identificadores solo procesa esos sitios y conserva los demas.
"""
import json, math, sys, urllib.request, warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.windows import from_bounds
from pyproj import Transformer
from shapely.geometry import LineString, box
from shapely.ops import transform as T
warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / "public"
SITES = [
 ("t5s-selva", "Tramo 5 Sur, selva entre Akumal y Tulum", "Section 5 South, forest between Akumal and Tulum", 5, 20.405, -87.334),
 ("tulum-aeropuerto", "Estación y aeropuerto de Tulum", "Tulum Airport and station", 6, 20.165, -87.655),
 ("cancun", "Estación Cancún Aeropuerto", "Cancún Airport station", 5, 21.022, -86.884),
 ("boca-del-cerro", "Puente Boca del Cerro, río Usumacinta", "Boca del Cerro bridge, Usumacinta River", 1, 17.428, -91.487),
 ("palenque", "Estación Palenque", "Palenque station", 1, 17.533, -91.982),
 ("merida-teya", "Estación Mérida Teya", "Mérida Teya station", 3, 20.9294, -89.5144),
 ("xpujil", "Xpujil, carretera federal 186", "Xpujil, Federal Highway 186", 7, 18.520, -89.405),
 ("calakmul", "Conhuás, borde norte de Calakmul", "Conhuás, northern edge of Calakmul", 7, 18.532, -89.900),
 ("bacalar", "Estación Bacalar", "Bacalar station", 6, 18.705, -88.402),
 ("edzna", "Estación Edzná", "Edzná station", 2, 19.590, -90.370),
]
WIN = [("before", "2018-12-01", "2020-02-28"), ("during", "2022-10-01", "2023-08-31"), ("after", "2025-10-01", "2026-12-20")]
HALF = 3000  # m
route = json.loads((OUT / "data/route.json").read_text())
def search(lat, lon, a, b):
    d = .02; body = dict(collections=["sentinel-2-l2a"], bbox=[lon - d, lat - d, lon + d, lat + d], datetime=f"{a}T00:00:00Z/{b}T23:59:59Z", query={"eo:cloud_cover": {"lt": 45}}, limit=100)
    q = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", json.dumps(body).encode(), {"content-type": "application/json"})
    return json.load(urllib.request.urlopen(q, timeout=60))["features"]
def read(href, lat, lon, n, rs=Resampling.bilinear, half=HALF):
    with rasterio.open(href) as ds:
        x, y = Transformer.from_crs(4326, ds.crs, always_xy=True).transform(lon, lat)
        w = from_bounds(x - half, y - half, x + half, y + half, ds.transform)
        if w.col_off < 0 or w.row_off < 0 or w.col_off + w.width > ds.width or w.row_off + w.height > ds.height: return None
        a = ds.read(window=w, out_shape=(ds.count, n, n), resampling=rs); return a, ds.crs, (x, y)
def bad(f, lat, lon):
    try:
        r = read(f["assets"]["scl"]["href"], lat, lon, 150, Resampling.nearest)
        if r is None: return 9
        s = r[0][0]; return float(np.isin(s, (0, 1, 3, 8, 9, 10)).mean() + .5 * (s == 7).mean())
    except Exception: return 9
def do(site):
    sid, es, en, tr, lat, lon = site; rec = dict(id=sid, es=es, en=en, tramo=tr, center=[lon, lat], scenes=[])
    for tag, a, b in WIN:
        fs = search(lat, lon, a, b); fs.sort(key=lambda f: f["properties"]["eo:cloud_cover"]); best = None
        for f in fs[:28]:
            k = bad(f, lat, lon)
            if best is None or k < best[0]: best = (k, f)
            if k < .002: break
        k, f = best
        if k > 1: print("sin escena", sid, tag); continue
        vis, crs, (x, y) = read(f["assets"]["visual"]["href"], lat, lon, 900, Resampling.cubic)
        im = np.moveaxis(vis[:3], 0, -1).astype(float) / 255
        im = np.clip((im - .015) / .74, 0, 1) ** .7  # realce comun a las tres fechas
        Image.fromarray((im * 255).astype("uint8")).save(OUT / f"evidence/{sid}-{tag}.webp", quality=82, method=6)
        off = -1000 if f["properties"].get("earthsearch:boa_offset_applied") is False and float(f["properties"].get("s2:processing_baseline", 0) or 0) >= 4 else 0
        red, nir = (np.clip(read(f["assets"][c]["href"], lat, lon, 600)[0][0].astype(float) + off, 1, None) for c in ("red", "nir"))
        nd = (nir - red) / (nir + red)
        lines = [T(Transformer.from_crs(4326, crs, always_xy=True).transform, LineString(t["pts"])).intersection(box(x - HALF, y - HALF, x + HALF, y + HALF)) for t in route]
        lines = [l for l in lines if not l.is_empty]; tf = rasterio.transform.from_bounds(x - HALF, y - HALF, x + HALF, y + HALF, 600, 600)
        ras = lambda g: rasterize([(q, 1) for q in g], out_shape=(600, 600), transform=tf).astype(bool)
        core = ras([l.buffer(20) for l in lines]); ref = ras([l.buffer(1000) for l in lines]) & ~ras([l.buffer(500) for l in lines])
        inv = Transformer.from_crs(crs, 4326, always_xy=True).transform; sw, ne = inv(x - HALF, y - HALF), inv(x + HALF, y + HALF)
        rec["bbox"] = [round(v, 5) for v in (*sw, *ne)]
        rec["scenes"].append(dict(tag=tag, date=f["properties"]["datetime"][:10], id=f["id"], cloudInFrame=round(k * 100, 1), ndviCorridor=round(float(np.median(nd[core])), 3), ndviReference=round(float(np.median(nd[ref])), 3),
            image=f"evidence/{sid}-{tag}.webp", item=f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{f['id']}", cog=f["assets"]["visual"]["href"]))
        print(sid, tag, rec["scenes"][-1]["date"], round(k, 3), rec["scenes"][-1]["ndviCorridor"], rec["scenes"][-1]["ndviReference"], flush=True)
    return rec
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES", GDAL_HTTP_MAX_RETRY=4, GDAL_HTTP_RETRY_DELAY=1), ThreadPoolExecutor(5) as ex: recs = list(ex.map(do, [s for s in SITES if s[0] in sys.argv[1:]] if sys.argv[1:] else SITES))
if sys.argv[1:]: done = {r["id"]: r for r in json.loads((OUT / "data/satellite_evidence.json").read_text())["sites"]} | {r["id"]: r for r in recs}; recs = [done[s[0]] for s in SITES]
(OUT / "data/satellite_evidence.json").write_text(json.dumps(dict(source="Copernicus Sentinel-2 L2A (ESA), catálogo STAC Earth Search de Element84 en AWS Open Data", frameMeters=2 * HALF, method="NDVI mediano a 20 m o menos del eje contra una franja de referencia de 500 a 1000 m", sites=recs), ensure_ascii=False, indent=1))
