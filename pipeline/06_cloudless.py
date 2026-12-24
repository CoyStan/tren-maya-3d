"""Mosaicos anuales Sentinel-2 cloudless (EOX) utilizables sobre la peninsula. Cierra ante la duda.

Lee del catalogo WMTS de EOX que años existen y con que licencia. Un año solo se publica si TODAS las teselas de prueba,
a lo largo del trazo y en cinco niveles de zoom, responden 200 con CORS abierto y contienen imagen: el servicio devuelve 200
tambien para teselas en blanco, asi que el codigo de respuesta no basta. Escribe src/data/cloudless.ts.
"""
import io, json, math, re, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]; EOX = "https://tiles.maps.eox.at/wmts/1.0.0/"
route = json.loads((ROOT / "public/data/route.json").read_text()); pts = [p for t in route for p in t["pts"][::max(1, len(t["pts"]) // 12)]]
caps = urllib.request.urlopen(EOX + "WMTSCapabilities.xml", timeout=60).read().decode()
layers = {}
for b in re.findall(r"<Layer>(.*?)</Layer>", caps, re.S):
    m = re.search(r"<ows:Identifier>(s2cloudless(?:-\d{4})?_3857)<", b)
    if m: layers[int(re.search(r"layer for (\d{4})", b)[1])] = (m[1], re.search(r"Copernicus Sentinel data ([\d &amp;]+)\)", b)[1].replace("&amp;", "y"), re.search(r"licenses/([\w-]+)/", b)[1])
def tile(lng, lat, z): n = 2 ** z; return int((lng + 180) / 360 * n), int((1 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / math.pi) / 2 * n)
def bad(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={"Origin": "https://coystan.github.io"}), timeout=60); a = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB"), float)
    if r.headers["access-control-allow-origin"] not in ("*", "https://coystan.github.io"): return "sin CORS"
    return "en blanco" if (a.min(axis=2) > 250).mean() > .25 or a.std() < .8 else None  # techos y pistas saturan hasta 3% de una tesela real
ok = []
for y, (layer, data, lic) in sorted(layers.items()):
    urls = sorted({f"{EOX}{layer}/default/GoogleMapsCompatible/{z}/{t[1]}/{t[0]}.jpg" for z in (6, 8, 10, 12, 14) for t in (tile(p[0], p[1], z) for p in pts)})
    with ThreadPoolExecutor(12) as ex: r = [x for x in ex.map(bad, urls) if x]
    print(y, layer, f"{len(urls)} teselas, {len(r)} fallan", set(r) or "", "" if r else "SE PUBLICA")
    if not r: ok.append(dict(year=str(y), layer=layer, data=data, license=lic))
rows = "\n".join("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in o.items()) + " }," for o in ok)
(ROOT / "src/data/cloudless.ts").write_text(f"""// Generado por pipeline/06_cloudless.py. No editar a mano.
/** Mosaicos anuales con imagen completa sobre el trazo. data: años de las tomas Copernicus Sentinel-2 que los forman. */
export const CLOUDLESS: {{ year: string; layer: string; data: string; license: string }}[] = [
{rows}
]
""")
