"""Trazo y estaciones desde OpenStreetMap.

Entrada : .cache/tracks.json, .cache/allrail.json, .cache/stgeom.json (Overpass, ver docs/METHODOLOGY.md)
Salida  : public/data/route.json, public/data/stations.json

El eje de cada tramo es el camino mas corto sobre el grafo real de vias de OSM que
pasa, en orden, por sus estaciones. No se dibuja ninguna geometria a mano.
"""
import heapq, json, math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
C, OUT = ROOT / ".cache", ROOT / "public/data"
R = 6371008.8

def dist(a, b):
    la1, la2 = math.radians(a[1]), math.radians(b[1])
    dx = math.radians(b[0] - a[0])
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dx / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# numero oficial, id, nombre, way de OSM, tipo, tramo(s), fecha de apertura al publico
ST = [
 (1,"palenque","Palenque",1236749097,"estacion",[1],"2023-12-31"),
 (2,"boca-del-cerro","Boca del Cerro",1237337318,"estacion",[1],"2023-12-31"),
 (3,"tenosique","Tenosique",1237432410,"paradero",[1],"2023-12-31"),
 (4,"el-triunfo","El Triunfo",1237431003,"estacion",[1],"2023-12-31"),
 (5,"candelaria","Candelaria",1374278147,"paradero",[1],"2023-12-31"),
 (6,"escarcega","Escárcega",1237430289,"estacion",[1,2,7],"2023-12-31"),
 (7,"carrillo-puerto","Carrillo Puerto (Champotón)",1237431333,"paradero",[2],"2023-12-31"),
 (8,"edzna","Edzná",1230979803,"estacion",[2],"2023-12-31"),
 (9,"campeche","San Francisco de Campeche",1231429530,"estacion",[2],"2023-12-15"),
 (10,"tenabo","Tenabo",1233347522,"paradero",[2],"2023-12-15"),
 (11,"hecelchakan","Hecelchakán",1237936389,"paradero",[2],"2023-12-15"),
 (12,"calkini","Calkiní",1233358244,"paradero",[2,3],"2023-12-15"),
 (13,"maxcanu","Maxcanú",1233358899,"paradero",[3],"2023-12-15"),
 (14,"uman","Umán",1237191096,"paradero",[3],"2023-12-15"),
 (15,"merida-teya","Mérida Teya",1237191098,"estacion",[3],"2023-12-15"),
 (16,"tixkokob","Tixkokob",1237428097,"paradero",[3],"2023-12-15"),
 (17,"izamal","Izamal",1237428560,"estacion",[3,4],"2023-12-15"),
 (18,"chichen-itza","Chichén Itzá",1373252844,"estacion",[4],"2023-12-15"),
 (19,"valladolid","Valladolid",1231434589,"estacion",[4],"2023-12-15"),
 (20,"nuevo-xcan","Nuevo Xcán",1237429332,"paradero",[4],"2023-12-15"),
 (21,"leona-vicario","Leona Vicario",1237429059,"paradero",[4],"2023-12-15"),
 (22,"cancun-aeropuerto","Cancún Aeropuerto",1231436198,"estacion",[4,5],"2023-12-15"),
 (23,"puerto-morelos","Puerto Morelos",1268476694,"estacion",[5],"2024-02-29"),
 (24,"playa-del-carmen","Playa del Carmen",1268475814,"estacion",[5],"2024-02-29"),
 (25,"tulum","Tulum",1315341909,"estacion",[5,6],"2024-09-20"),
 (26,"tulum-aeropuerto","Tulum Aeropuerto",1240504327,"estacion",[6],"2024-09-20"),
 (27,"felipe-carrillo-puerto","Felipe Carrillo Puerto",1374275730,"estacion",[6],"2024-09-20"),
 (28,"limones-chacchoben","Limones-Chacchoben",1313270101,"paradero",[6],"2024-12-15"),
 (29,"bacalar","Bacalar",1168901165,"estacion",[6],"2024-12-15"),
 (30,"chetumal-aeropuerto","Chetumal Aeropuerto",1161550501,"estacion",[6,7],"2024-12-15"),
 (31,"nicolas-bravo-kohunlich","Nicolás Bravo-Kohunlich",1520678880,"paradero",[7],"2024-12-15"),
 (32,"xpujil","Xpujil",1459941084,"estacion",[7],"2024-12-15"),
 (33,"calakmul","Calakmul",1520678878,"paradero",[7],"2024-12-15"),
 (34,"centenario","Centenario",1520678877,"paradero",[7],"2024-12-15"),
]
TR = {1:[1,2,3,4,5,6], 2:[6,7,8,9,10,11,12], 3:[12,13,14,15,16,17], 4:[17,18,19,20,21,22],
      5:[22,23,24,25], 6:[25,26,27,28,29,30], 7:[30,31,32,33,34,6]}

def load(f): return json.loads((C / f).read_text())["elements"]

ways = {}
relw = set()
for e in load("tracks.json"):
    if e["type"] == "way": ways[e["id"]] = e; relw.add(e["id"])
for e in load("allrail.json"):
    ways.setdefault(e["id"], e)

G = defaultdict(list); P = {}
def key(p): return (round(p["lon"], 7), round(p["lat"], 7))
for w in ways.values():
    t = w.get("tags", {})
    if t.get("railway") not in ("rail", "construction", "proposed"): continue
    # se prefieren las vias que OSM asigna a la relacion oficial del Tren Maya
    pen = 1.0 if w["id"] in relw and not t.get("service") else 1.35 if "Tren Maya" in t.get("name", "") else 3.0
    b = t.get("bridge"); g = w["geometry"]
    for a, c in zip(g, g[1:]):
        a, c = key(a), key(c); d = dist(a, c)
        G[a].append((c, d * pen, d, b)); G[c].append((a, d * pen, d, b))

geo = {e["id"]: e for e in load("stgeom.json")}
def obb(pts):
    """rectangulo orientado minimo de la huella: centro, largo, ancho y rumbo del eje largo"""
    la0 = sum(p[1] for p in pts) / len(pts); lo0 = sum(p[0] for p in pts) / len(pts)
    k = math.cos(math.radians(la0)) * 111320; q = [((x - lo0) * k, (y - la0) * 110574) for x, y in pts]
    best = None
    for (x1, y1), (x2, y2) in zip(q, q[1:]):
        if math.hypot(x2 - x1, y2 - y1) < 1: continue
        th = math.atan2(y2 - y1, x2 - x1); c, s = math.cos(-th), math.sin(-th)
        u = [x * c - y * s for x, y in q]; v = [x * s + y * c for x, y in q]
        w, h = max(u) - min(u), max(v) - min(v)
        if best is None or w * h < best[0]:
            cu, cv = (max(u) + min(u)) / 2, (max(v) + min(v)) / 2
            best = (w * h, cu * c + cv * s, -cu * s + cv * c, w, h, th)
    _, cx, cy, w, h, th = best
    if h > w: w, h, th = h, w, th + math.pi / 2
    return lo0 + cx / k, la0 + cy / 110574, w, h, (90 - math.degrees(th)) % 180

nodes = list(G)
main_nodes = [key(p) for i in relw for p in ways[i]["geometry"] if ways[i]["tags"].get("railway") == "rail" and not ways[i]["tags"].get("service")]
stations = []
for n, sid, name, wid, kind, tr, date in ST:
    pts = [(p["lon"], p["lat"]) for p in geo[wid]["geometry"]]
    lon, lat, L, W, brg = obb(pts)
    snap = min(main_nodes, key=lambda q: dist(q, (lon, lat)))
    stations.append(dict(n=n, id=sid, name=name, kind=kind, tramos=tr, open=date, lng=round(lon, 6), lat=round(lat, 6),
        footprint=dict(length=round(L, 1), width=round(W, 1), bearing=round(brg, 1), osm=f"https://www.openstreetmap.org/way/{wid}"),
        _snap=snap, trackDist=round(dist(snap, (lon, lat)))))
by = {s["n"]: s for s in stations}

def path(a, b):
    D = {a: 0}; prev = {}; pq = [(0, a)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == b: break
        if d > D[u]: continue
        for v, c, L, br in G[u]:
            nd = d + c
            if nd < D.get(v, 1e18): D[v] = nd; prev[v] = (u, L, br); heapq.heappush(pq, (nd, v))
    assert b in prev, (a, b)
    out = []; u = b
    while u != a: p, L, br = prev[u]; out.append((u, L, br)); u = p
    return [(a, 0, None)] + out[::-1]

tramos = []
for t, seq in TR.items():
    pts, br, s_at = [], [], []
    for i, j in zip(seq, seq[1:]):
        pp = path(by[i]["_snap"], by[j]["_snap"])
        if not pts: pts.append(pp[0][0]); s_at.append((by[i]["id"], 0))
        for u, L, b in pp[1:]:
            pts.append(u); br.append(1 if b else 0)
        s_at.append((by[j]["id"], len(pts) - 1))
    cum = [0]
    for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + dist(a, b))
    vi = sum(c2 - c1 for c1, c2, b in zip(cum, cum[1:], br) if b)
    tramos.append(dict(id=t, km=round(cum[-1] / 1000, 2), viaductKm=round(vi / 1000, 2),
        coords=[[round(x, 6), round(y, 6)] for x, y in pts], bridge=br,
        stations=[dict(id=i, km=round(cum[k] / 1000, 3)) for i, k in s_at]))
    print(f"T{t}: {cum[-1]/1000:7.1f} km  {len(pts)} vertices  puente/viaducto {vi/1000:.1f} km")
print("total", round(sum(t["km"] for t in tramos), 1), "| distancia estacion-via max", max((s["trackDist"], s["id"]) for s in stations))
for s in stations: s.pop("_snap")
(C / "route_raw.json").write_text(json.dumps(tramos))
(OUT / "stations.json").write_text(json.dumps(stations, ensure_ascii=False, indent=1))
