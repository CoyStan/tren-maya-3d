"""Capas vectoriales: ANP oficiales (CONANP), cenotes y cuevas (OSM), limites estatales (Natural Earth)."""
import json, math, re, urllib.request, warnings
from pathlib import Path
import shapefile
from shapely.geometry import shape, mapping, box, Point, LineString
from shapely.ops import unary_union
from shapely import set_precision, make_valid
warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]; C, OUT = ROOT / ".cache", ROOT / "public/data"
AOI = box(-93.4, 16.6, -86.0, 22.0)
def clean(g, tol, p=1e-5): return set_precision(make_valid(g.simplify(tol)), p)
def dump(name, feats): 
    (OUT / name).write_text(json.dumps(dict(type="FeatureCollection", features=feats), ensure_ascii=False, separators=(",", ":"))); print(name, len(feats), (OUT / name).stat().st_size // 1024, "KB")

route = json.loads((OUT / "route.json").read_text())
line = {t["id"]: LineString(t["pts"]) for t in route}
KM = 111.32
# --- ANP federales, poligonos oficiales CONANP (232 ANP, corte 2026)
r = shapefile.Reader(str(next((C / "anp").glob("*.shp"))), encoding="utf8"); F = [f[0] for f in r.fields[1:]]
CAT = {"RB": "Reserva de la Biosfera", "PN": "Parque Nacional", "APFF": "Área de Protección de Flora y Fauna", "SANT": "Santuario", "MN": "Monumento Natural", "APRN": "Área de Protección de Recursos Naturales"}
SKIP = {"Caribe Mexicano", "Tiburón Ballena"}  # poligonos marinos que cubren toda la costa
feats = []
for sr in r.iterShapeRecords():
    a = dict(zip(F, sr.record)); g = shape(sr.shape.__geo_interface__)
    if not g.intersects(AOI) or a["NOMBRE"] in SKIP or a["SUPERFICIE"] < 400: continue
    g = clean(g, .0012 if a["SUPERFICIE"] > 20000 else .0002)
    k = math.cos(math.radians(g.centroid.y))
    d = min(l.distance(g) for l in line.values()) * KM * k
    cross = {str(t): round(l.intersection(g).length * KM * .96, 1) for t, l in line.items() if l.intersects(g)}
    name = a["NOMBRE"]
    if name.startswith("La porción norte"): name = "Isla Cozumel (porción norte y franja costera)"
    c = g.representative_point()
    feats.append(dict(type="Feature", geometry=mapping(g), properties=dict(name=name, cat=CAT.get(a["CAT_MANEJO"], a["CAT_MANEJO"]), ha=round(a["SUPERFICIE"]), decree=str(a["PRIM_DEC"])[:10], km=round(d, 1), cross=cross, lng=round(c.x, 4), lat=round(c.y, 4))))
feats.sort(key=lambda f: f["properties"]["km"])
for f in feats[:26]: print("  ", f["properties"]["name"], f["properties"]["ha"], "ha", f["properties"]["km"], "km", f["properties"]["cross"], f["properties"]["decree"])
dump("anp.geojson", feats)

# --- carso: accesos mapeados en OSM y envolvente de 2 km
pts = []; seen = set()
for e in json.loads((C / "caves.json").read_text())["elements"]:
    c = e.get("center", e); t = e["tags"]
    if "lat" not in c: continue
    q = (round(c["lng"] if "lng" in c else c["lon"], 4), round(c["lat"], 4))
    if q in seen: continue
    seen.add(q); pts.append(dict(type="Feature", geometry=dict(type="Point", coordinates=q), properties=dict(name=t.get("name", ""), kind="cueva" if t.get("natural") == "cave_entrance" else "cenote")))
dump("cenotes.geojson", pts)
P = [Point(p["geometry"]["coordinates"]) for p in pts]
env = unary_union([p.buffer(2 / KM) for p in P]).buffer(1.2 / KM).buffer(-1.2 / KM)
polys = [g for g in getattr(env, "geoms", [env])]
kf = [dict(type="Feature", geometry=mapping(clean(g, .002)), properties=dict(n=sum(g.contains(p) for p in P))) for g in polys]
dump("karst.geojson", [f for f in kf if f["properties"]["n"] >= 2])
for t, l in line.items():
    n = sum(l.distance(p) * KM < 1 for p in P); print("T", t, "accesos OSM a menos de 1 km:", n)

# --- estados
f = C / "admin1.json"
if not f.exists(): f.write_bytes(urllib.request.urlopen("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson", timeout=120).read())
st = []
for x in json.loads(f.read_text())["features"]:
    p = x["properties"]
    if p["adm0_a3"] not in ("MEX", "GTM", "BLZ"): continue
    g = shape(x["geometry"])
    if not g.intersects(AOI): continue
    st.append(dict(type="Feature", geometry=mapping(clean(g.intersection(AOI.buffer(.5)), .003, 1e-4)), properties=dict(name=p["name"], c=p["adm0_a3"])))
dump("states.geojson", st)
