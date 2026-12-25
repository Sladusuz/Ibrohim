#!/usr/bin/env python3
"""OpenStreetMap (ODbL) -> public/city/tashkent.json va src/exterior/CITY.md

    python3 osm2city.py map.osm [qoshni1.osm ...]

map.osm  : bbox 69.240,41.309,69.258,41.322 (https://api.openstreetmap.org/api/0.6/map?bbox=...)
qoshni*  : atrofdagi shunday kataklar (ixtiyoriy) - faqat uzoqdagi binolar va katta yo'llar olinadi.

Koordinatalar: metr, x = o'ngga, z = tomoshabin tomonga (+z = mehmonxona kirishi, haqiqatda janub).
Boshlang'ich nuqta = mehmonxona (xaritadagi "Hotel tower" o'rni). Xarita 5.47 gradus burilgan: ko'chalar o'qlarga parallel.
Faqat standart kutubxona.
"""
import json, math, os, sys, zlib, collections
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LON0, LAT0 = 69.249, 41.3155
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110950
CENTER = (243.2, 87.3)          # "Hotel tower" (balandligi 128 m qism) markazi, mahalliy metrda
ANGLE = math.radians(5.47)      # ko'chalar qiyaligi
SHIFT = (8.0, 29.0)             # mehmonxona yerosti maydoni haqiqiy minoradan biroz shimol-g'arbga (kirish oldida ko'cha sig'ishi uchun)
CA, SA = math.cos(ANGLE), math.sin(ANGLE)
# mehmonxonaning o'z maydoni: bu yerda boshqa bino va yo'l bo'lmaydi
PLOT = (-60.0, -40.0, 59.5, 60.0)   # x0, z0, x1, z1


def tr(lon, lat):
    x = (lon - LON0) * KX - CENTER[0]
    z = -(lat - LAT0) * KZ - CENTER[1]
    return (x * CA + z * SA + SHIFT[0], -x * SA + z * CA + SHIFT[1])


def num(v, d=None):
    try:
        return float(str(v).split(';')[0].replace('m', '').replace(',', '.').strip())
    except Exception:
        return d


def load(path):
    r = ET.parse(path).getroot()
    nodes, ntags = {}, {}
    for n in r.findall('node'):
        i = n.get('id')
        nodes[i] = tr(float(n.get('lon')), float(n.get('lat')))
        t = {x.get('k'): x.get('v') for x in n.findall('tag')}
        if t:
            ntags[i] = t
    ways = {}
    for w in r.findall('way'):
        refs = [x.get('ref') for x in w.findall('nd') if x.get('ref') in nodes]
        ways[w.get('id')] = ({x.get('k'): x.get('v') for x in w.findall('tag')}, refs)
    rels = []
    for rel in r.findall('relation'):
        t = {x.get('k'): x.get('v') for x in rel.findall('tag')}
        m = [(x.get('type'), x.get('ref'), x.get('role')) for x in rel.findall('member')]
        rels.append((rel.get('id'), t, m))
    return nodes, ntags, ways, rels


def rings(ids, ways):
    """way bo'laklaridan yopiq halqalar yig'ish (node id bo'yicha)"""
    seg = [list(ways[i][1]) for i in ids if i in ways and len(ways[i][1]) > 1]
    out = []
    while seg:
        cur = seg.pop()
        grow = True
        while cur[0] != cur[-1] and grow:
            grow = False
            for k, s in enumerate(seg):
                if s[0] == cur[-1]:
                    cur += s[1:]
                elif s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s[:-1] + cur
                elif s[0] == cur[0]:
                    cur = s[::-1][:-1] + cur
                else:
                    continue
                seg.pop(k)
                grow = True
                break
        if cur[0] == cur[-1] and len(cur) > 3:
            out.append(cur)
    return out


def area2(p):
    return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2


def area(p):
    return abs(area2(p))


def centroid(p):
    return (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))


def inside(p, x, z):
    c = False
    for i in range(len(p)):
        (x1, z1), (x2, z2) = p[i - 1], p[i]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            c = not c
    return c


def dp(p, eps):
    """Douglas-Peucker"""
    if len(p) < 3:
        return p
    (ax, az), (bx, bz) = p[0], p[-1]
    dx, dz = bx - ax, bz - az
    l = math.hypot(dx, dz)
    best, bi = -1, 0
    for i in range(1, len(p) - 1):
        x, z = p[i]
        d = abs((x - ax) * dz - (z - az) * dx) / l if l > 1e-6 else math.hypot(x - ax, z - az)
        if d > best:
            best, bi = d, i
    if best <= eps:
        return [p[0], p[-1]]
    return dp(p[:bi + 1], eps)[:-1] + dp(p[bi:], eps)


def poly(p, eps=0.35):
    """yopiq halqa -> takrorlanmas, soddalashtirilgan, soat miliga teskari (x-z da musbat bo'lmagan) kontur"""
    if len(p) > 1 and p[0] == p[-1]:
        p = p[:-1]
    if len(p) > 5 and eps:
        k = max(range(len(p)), key=lambda i: math.dist(p[i], p[0]))
        p = dp(p[:k + 1], eps)[:-1] + dp(p[k:] + [p[0]], eps)[:-1]
    return p


def clip_half(p, axis, lim, keep_less):
    out = []
    ok = lambda q: (q[axis] <= lim) if keep_less else (q[axis] >= lim)
    for i in range(len(p)):
        a, b = p[i - 1], p[i]
        if ok(b):
            if not ok(a):
                t = (lim - a[axis]) / (b[axis] - a[axis])
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            out.append(b)
        elif ok(a):
            t = (lim - a[axis]) / (b[axis] - a[axis])
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def clip_plot(p):
    """mehmonxona maydoniga kirgan konturni bir tomonga qirqadi (eng ko'p yuza qoladigan tomon)"""
    xs, zs = [q[0] for q in p], [q[1] for q in p]
    x0, z0, x1, z1 = PLOT
    if max(xs) <= x0 or min(xs) >= x1 or max(zs) <= z0 or min(zs) >= z1:
        return p
    opts = [clip_half(p, 0, x0, True), clip_half(p, 0, x1, False), clip_half(p, 1, z0, True), clip_half(p, 1, z1, False)]
    best = max(opts, key=lambda q: area(q) if len(q) > 2 else 0)
    if len(best) < 3 or area(best) < max(40, 0.3 * area(p)):
        return None
    return best


def clip_line(p, box, keep_inside=True):
    """siniq chiziqni to'rtburchak ichida (yoki tashqarisida) qoladigan bo'laklarga ajratadi"""
    x0, z0, x1, z1 = box
    out, cur = [], []
    ins = lambda q: x0 <= q[0] <= x1 and z0 <= q[1] <= z1

    def cuts(a, b):
        ts = [0.0, 1.0]
        for ax, lim in ((0, x0), (0, x1), (1, z0), (1, z1)):
            d = b[ax] - a[ax]
            if abs(d) > 1e-9:
                t = (lim - a[ax]) / d
                if 0 < t < 1:
                    ts.append(t)
        return sorted(ts)

    for a, b in zip(p, p[1:]):
        ts = cuts(a, b)
        for t0, t1 in zip(ts, ts[1:]):
            q0 = (a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0)
            q1 = (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)
            m = ((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
            if ins(m) == keep_inside:
                if cur and math.dist(cur[-1], q0) < 0.01:
                    cur.append(q1)
                else:
                    if len(cur) > 1:
                        out.append(cur)
                    cur = [q0, q1]
            else:
                if len(cur) > 1:
                    out.append(cur)
                cur = []
    if len(cur) > 1:
        out.append(cur)
    return out


def flat(p):
    return [round(v, 1) for q in p for v in q]


def rnd(i, salt=0):
    return (zlib.crc32(f'{i}:{salt}'.encode()) & 0xffffff) / 0x1000000


DRIVE = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link',
         'secondary_link', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service')
# nomi ma'lum binolar (OSM way id) -> fasad turi
LANDMARK = {'1056268200': 'mall', '1076824766': 'congress', '1076824765': 'congress', '663102409': 'hilton',
            '1061009060': 'office119', '985496258': 'res115', '1330404732': 'bomi', '1091887669': 'sqb',
            '1091887668': 'asaka', '1091887670': 'aloqa', '790949474': 'planetarium', '95513981': 'conservatory',
            '528058882': 'palace', '790949485': 'mosque'}
TV_TOWER = '106621995'


def kind_of(t, h, a):
    b = t.get('building') or t.get('building:part') or ''
    lv = num(t.get('building:levels'), 0)
    if b == 'yes' and 5 <= lv <= 12 and not (t.get('office') or t.get('amenity') or t.get('shop') or t.get('tourism')):
        return 'apt'
    if h >= 45:
        return 'glass'
    if b == 'roof':
        return 'roof'
    if h < 5.5 or a < 70:
        return 'small'
    if b in ('apartments', 'residential', 'house', 'detached', 'dormitory'):
        return 'apt'
    if t.get('office') == 'government' or b in ('university', 'school', 'public', 'government', 'college') or t.get('amenity') in ('theatre', 'arts_centre', 'university', 'townhall'):
        return 'civic'
    return 'com'


def height_of(i, t, a):
    h = num(t.get('height'))
    if h:
        return h
    l = num(t.get('building:levels'))
    if l:
        return l * 3.2 + 0.8
    if t.get('building') in ('apartments', 'residential'):
        return 19.5 if a > 700 else 13
    if a < 60:
        return 3.4
    if a < 250:
        return 4.5 + 3 * rnd(i)
    return 8 + 7 * rnd(i)


def main(paths):
    nodes, ntags, ways, rels = load(paths[0])
    corners = [tr(lo, la) for lo in (69.240, 69.258) for la in (41.309, 41.322)]
    bounds = [round(min(c[0] for c in corners)), round(min(c[1] for c in corners)), round(max(c[0] for c in corners)), round(max(c[1] for c in corners))]
    wide = (bounds[0] - 120, bounds[1] - 120, bounds[2] + 120, bounds[3] + 120)
    in_core = lambda c: bounds[0] - 30 <= c[0] <= bounds[2] + 30 and bounds[1] - 30 <= c[1] <= bounds[3] + 30
    pts = lambda refs: [nodes[r] for r in refs]

    # ---------- binolar ----------
    outlines, parts = [], []
    for i, (t, refs) in ways.items():
        if len(refs) < 4 or refs[0] != refs[-1]:
            continue
        if t.get('building') and t.get('building') != 'no':
            outlines.append((i, t, [pts(refs)]))
        elif t.get('building:part') and t.get('building:part') != 'no':
            parts.append((i, t, [pts(refs)]))
    for i, t, m in rels:
        if t.get('type') != 'multipolygon' or not (t.get('building') or t.get('building:part')):
            continue
        outer = rings([r for ty, r, ro in m if ty == 'way' and ro != 'inner'], ways)
        inner = rings([r for ty, r, ro in m if ty == 'way' and ro == 'inner'], ways)
        for o in outer:
            P = pts(o)
            holes = [pts(h) for h in inner if inside(P, *centroid(pts(h)))]
            (outlines if t.get('building') else parts).append(('r' + i, t, [P] + holes))
    tv = None
    if TV_TOWER in ways:
        tv = centroid(pts(ways[TV_TOWER][1])[:-1])
    near_tv = lambda c: tv and math.dist(c, tv) < 28
    tv_h = max([num(t.get('height'), 0) for _, t, r in parts if near_tv(centroid(r[0][:-1]))] or [0])

    part_info = [(i, t, r, centroid(r[0][:-1])) for i, t, r in parts]
    keep = []
    covered_low = set()
    for i, t, r in outlines:
        P = r[0][:-1]
        c = centroid(P)
        if i == TV_TOWER or near_tv(c):
            continue
        mine = [p for p in part_info if inside(P, *p[3])]
        frac = 0.0
        if mine:
            xs, zs = [q[0] for q in P], [q[1] for q in P]
            hit = tot = 0
            for a in range(24):
                for b in range(24):
                    x = min(xs) + (max(xs) - min(xs)) * (a + .5) / 24
                    z = min(zs) + (max(zs) - min(zs)) * (b + .5) / 24
                    if inside(P, x, z) and not any(inside(h, x, z) for h in r[1:]):
                        tot += 1
                        hit += any(inside(p[2][0], x, z) for p in mine)
            frac = hit / max(1, tot)
        known = num(t.get('height')) or num(t.get('building:levels'))
        if frac > .8 or (not known and frac > .35):
            continue
        h = height_of(i, t, area(P))
        for p in mine:          # konturdan past qismlar ko'rinmaydi
            ph = num(p[1].get('height')) or (num(p[1].get('building:levels'), 0) * 3.2 + .8)
            if ph <= h + .5:
                covered_low.add(p[0])
        keep.append((i, t, r, False))
    for i, t, r in parts:
        c = centroid(r[0][:-1])
        if i in covered_low or near_tv(c):
            continue
        keep.append((i, t, r, True))

    named = [(i, t, r[0][:-1]) for i, t, r in outlines]
    buildings = []
    clipped_mall = False
    for i, t, r, is_part in keep:
        P = poly(r[0])
        if len(P) < 3:
            continue
        c = centroid(P)
        if not in_core(c):
            continue
        lm = LANDMARK.get(i)
        if not lm and is_part:      # qism qaysi nomli bino ichida?
            for oi, ot, O in named:
                if inside(O, *c):
                    lm = LANDMARK.get(oi) or ('nestone' if ot.get('name') == 'Nest One' else None)
                    break
        if t.get('name') == 'Nest One':
            lm = 'nestone'
        a0 = area(P)
        h = height_of(i, t, a0)
        mh = num(t.get('min_height'), 0)
        if lm == 'congress' and not num(t.get('height')):
            h = 14
        Q = clip_plot(P)
        if Q is None:
            continue
        if Q is not P and lm == 'mall':
            clipped_mall = True
        if area(Q) < 9:
            continue
        holes = [flat(poly(x)) for x in r[1:]]
        k = lm or kind_of(t, h, area(Q))
        if lm == 'nestone' and h < 60:
            k = 'nestbase'
        b = {'p': flat(Q), 'h': round(h, 1), 'k': k, 's': int(rnd(i, 3) * 1000)}
        if mh:
            b['y'] = round(mh, 1)
        if holes:
            b['i'] = holes
        nm = t.get('name')
        if nm:
            b['n'] = nm
        buildings.append(b)
    buildings.sort(key=lambda b: math.hypot(*centroid([(b['p'][j], b['p'][j + 1]) for j in range(0, len(b['p']), 2)])))

    # ---------- yo'llar ----------
    segs, walks, crossings, ditches = [], [], [], []
    for i, (t, refs) in ways.items():
        h = t.get('highway')
        P = pts(refs)
        if len(P) < 2:
            continue
        if t.get('waterway') in ('canal', 'ditch', 'stream', 'river', 'drain') and not t.get('tunnel'):
            for q in clip_line(P, wide):
                for q2 in clip_line(q, PLOT, False):
                    ditches.append({'w': {'river': 12, 'canal': 9}.get(t['waterway'], 2.6), 'p': flat(dp(q2, .5))})
        if not h or t.get('area') == 'yes':
            continue
        if t.get('tunnel') not in (None, 'no') or num(t.get('layer'), 0) < 0:
            continue
        if h in DRIVE:
            ow = 1 if t.get('oneway') == 'yes' or t.get('junction') == 'roundabout' else 0
            base = h.replace('_link', '')
            lanes = int(num(t.get('lanes'), 0)) or ({'primary': 3, 'secondary': 3, 'trunk': 3}.get(base, 1) if ow else {'primary': 4, 'secondary': 4, 'service': 1}.get(base, 2))
            if h.endswith('_link') and not t.get('lanes'):
                lanes = 1
            if h == 'service':
                w = 5.0 if lanes == 1 else lanes * 3.0
                if t.get('service') in ('parking_aisle', 'driveway'):
                    w = 4.4
            else:
                w = max(5.0, lanes * 3.3 + (.9 if base in ('primary', 'secondary', 'trunk') else .4))
            w = num(t.get('width'), w)
            cls = 3 if base in ('motorway', 'trunk', 'primary') else 2 if base in ('secondary', 'tertiary') else 1 if h != 'service' else 0
            if h.endswith('_link'):
                cls = min(cls, 2)
            for q in clip_line(P, wide):
                for q2 in clip_line(q, PLOT, False):
                    segs.append({'c': cls, 'w': round(w, 1), 'ow': ow, 'l': lanes, 'n': t.get('name', ''), 'p': q2})
        elif h in ('footway', 'path', 'pedestrian', 'cycleway', 'steps', 'corridor'):
            if t.get('footway') == 'crossing' or t.get('cycleway') == 'crossing':
                if 4 < math.dist(P[0], P[-1]) < 40:
                    crossings.append([round(v, 1) for v in (*P[0], *P[-1])])
                continue
            if h == 'corridor' or t.get('indoor') == 'yes':
                continue
            k = 'cycle' if h == 'cycleway' else 'side' if t.get('footway') == 'sidewalk' else 'ped' if h == 'pedestrian' else 'foot'
            w = num(t.get('width'), {'cycle': 2.4, 'side': 2.6, 'ped': 6.0, 'foot': 2.4}[k])
            for q in clip_line(P, wide):
                for q2 in clip_line(q, PLOT, False):
                    walks.append({'k': k, 'w': round(w, 1), 'p': flat(dp(q2, .3))})
    # bir xil ko'chaning bo'laklari ulanadi (chiziqlar va mashina yo'llari uzluksiz bo'lsin)
    groups = collections.defaultdict(list)
    for s in segs:
        groups[(s['c'], s['w'], s['ow'], s['l'], s['n'])].append(s['p'])
    roads = []
    key = lambda q: (round(q[0], 1), round(q[1], 1))
    for (c, w, ow, l, n), lines in groups.items():
        starts = collections.defaultdict(list)
        for k, line in enumerate(lines):
            starts[key(line[0])].append(k)
        ends = collections.Counter(key(line[-1]) for line in lines)
        used = set()
        order = sorted(range(len(lines)), key=lambda k: ends[key(lines[k][0])] > 0)
        for k in order:
            if k in used:
                continue
            used.add(k)
            cur = list(lines[k])
            while True:
                nxt = next((j for j in starts[key(cur[-1])] if j not in used), None)
                if nxt is None:
                    break
                used.add(nxt)
                cur += lines[nxt][1:]
            r = {'c': c, 'w': w, 'ow': ow, 'l': l, 'p': flat(dp(cur, .25))}
            if n:
                r['n'] = n
            roads.append(r)
    roads.sort(key=lambda r: r['c'])

    # ---------- maydonlar ----------
    areas = collections.defaultdict(list)

    def add_area(kind, P, holes=()):
        P = poly(P, .4)
        if len(P) < 3:
            return
        xs, zs = [q[0] for q in P], [q[1] for q in P]
        if max(xs) < wide[0] or min(xs) > wide[2] or max(zs) < wide[1] or min(zs) > wide[3]:
            return
        if kind in ('water', 'pool'):
            P = clip_plot(P)
            if P is None:
                return
        a = {'o': flat(P)}
        hs = [flat(poly(h, .4)) for h in holes]
        if hs:
            a['i'] = [h for h in hs if len(h) > 5]
        areas[kind].append(a)

    def area_kind(t):
        if t.get('location') == 'underground' or t.get('tunnel') == 'yes':
            return None
        if t.get('natural') == 'water' or t.get('water'):
            return 'water'
        if t.get('amenity') == 'fountain':
            return 'water'
        if t.get('leisure') == 'swimming_pool':
            return 'pool'
        if t.get('landuse') in ('grass', 'meadow', 'village_green', 'flowerbed') or t.get('leisure') in ('garden',) or t.get('natural') in ('grassland', 'scrub'):
            return 'grass'
        if t.get('leisure') == 'park' or t.get('natural') == 'wood':
            return 'park'
        if t.get('highway') == 'pedestrian' or (t.get('highway') == 'footway' and t.get('area') == 'yes'):
            return 'plaza'
        if t.get('amenity') == 'parking' and t.get('parking', 'surface') == 'surface':
            return 'parking'
        if t.get('leisure') == 'pitch':
            return 'pitch'
        return None

    for i, (t, refs) in ways.items():
        k = area_kind(t)
        if k and len(refs) > 3 and refs[0] == refs[-1]:
            if t.get('highway') == 'pedestrian' and t.get('area') != 'yes':
                continue
            add_area(k, pts(refs))
    for i, t, m in rels:
        k = area_kind(t)
        if k and t.get('type') == 'multipolygon':
            outer = rings([r for ty, r, ro in m if ty == 'way' and ro != 'inner'], ways)
            inner = rings([r for ty, r, ro in m if ty == 'way' and ro == 'inner'], ways)
            for o in outer:
                P = pts(o)
                add_area(k, P, [pts(h) for h in inner if inside(P, *centroid(pts(h)))])

    # ---------- nuqtalar ----------
    trees, benches, signals, stops, founts = [], [], [], [], []
    for i, t in ntags.items():
        p = nodes[i]
        if not in_core(p) or (PLOT[0] < p[0] < PLOT[2] and PLOT[1] < p[1] < PLOT[3]):
            continue
        q = [round(p[0], 1), round(p[1], 1)]
        if t.get('natural') == 'tree':
            trees += q
        elif t.get('amenity') == 'bench':
            benches += q
        elif t.get('highway') == 'traffic_signals':
            signals += q
        elif t.get('highway') == 'bus_stop':
            stops += q
        elif t.get('amenity') == 'fountain':
            founts += q
    for i, (t, refs) in ways.items():
        if t.get('natural') == 'tree_row' and len(refs) > 1:
            P = pts(refs)
            for a, b in zip(P, P[1:]):
                n = max(1, int(math.dist(a, b) / 7))
                for k in range(n):
                    trees += [round(a[0] + (b[0] - a[0]) * k / n, 1), round(a[1] + (b[1] - a[1]) * k / n, 1)]

    # ---------- asosiy hovuz: raqsga tushuvchi favvora o'rni ----------
    fountain = None
    waters = [[(a['o'][j], a['o'][j + 1]) for j in range(0, len(a['o']), 2)] for a in areas['water']]
    if waters:
        W = max(waters, key=area)

        def dist_edge(x, z):
            best = 1e9
            for j in range(len(W)):
                (ax, az), (bx, bz) = W[j - 1], W[j]
                dx, dz = bx - ax, bz - az
                u = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / ((dx * dx + dz * dz) or 1)))
                best = min(best, math.hypot(x - ax - dx * u, z - az - dz * u))
            return best

        xs, zs = [q[0] for q in W], [q[1] for q in W]
        best = (-1, 0, 0)
        for a in range(80):
            for b in range(80):
                x = min(xs) + (max(xs) - min(xs)) * a / 79
                z = min(zs) + (max(zs) - min(zs)) * b / 79
                if inside(W, x, z):
                    d = dist_edge(x, z)
                    if d > best[0]:
                        best = (d, x, z)
        r, x, z = best
        # eng uzun erkin yo'nalish
        dirs = []
        for k in range(36):
            a = math.pi * k / 36
            reach = []
            for sgn in (1, -1):
                s = 0
                while s < 90 and inside(W, x + math.cos(a) * sgn * s, z + math.sin(a) * sgn * s):
                    s += 1
                reach.append(s)
            dirs.append((min(reach), a))
        half, a = max(dirs)
        fountain = {'x': round(x, 1), 'z': round(z, 1), 'r': round(r, 1), 'half': half, 'a': round(a, 3)}

    # ---------- uzoq shahar (qo'shni kataklar) ----------
    far_b, far_r, seen = [], [], set()
    for path in paths[1:]:
        n2, _, w2, _ = load(path)
        for i, (t, refs) in w2.items():
            if i in seen or i in ways and len(ways[i][1]) == len(refs) and in_core(centroid([n2[r] for r in refs] or [(0, 0)])):
                continue
            seen.add(i)
            P = [n2[r] for r in refs]
            if len(P) < 2:
                continue
            if t.get('building') and len(P) > 3:
                P = P[:-1]
                c = centroid(P)
                if in_core(c) or math.hypot(*c) > 2400:
                    continue
                e = max(range(len(P)), key=lambda j: math.dist(P[j - 1], P[j]))
                rot = math.atan2(P[e][1] - P[e - 1][1], P[e][0] - P[e - 1][0])
                cs, sn = math.cos(rot), math.sin(rot)
                U = [q[0] * cs + q[1] * sn for q in P]
                V = [-q[0] * sn + q[1] * cs for q in P]
                wd, dd = max(U) - min(U), max(V) - min(V)
                if wd * dd < 90:
                    continue
                fill = min(1.0, area(P) / (wd * dd))
                uc, vc = (max(U) + min(U)) / 2, (max(V) + min(V)) / 2
                h = height_of(i, t, area(P))
                sc = math.sqrt(max(.5, fill))
                far_b.append((area(P) * (h + 4) / (300 + math.hypot(*c)) ** 1.3, [round(uc * cs - vc * sn), round(uc * sn + vc * cs), round(wd * sc), round(dd * sc), round(-rot, 2), round(h)]))
            elif t.get('highway', '').replace('_link', '') in ('trunk', 'primary', 'secondary', 'tertiary') and not t.get('tunnel'):
                for q in clip_line(P, (-2600, -2600, 2600, 2600)):
                    for q2 in clip_line(q, tuple(wide), False):
                        far_r.append({'w': 18 if 'primary' in t['highway'] or t['highway'] == 'trunk' else 10, 'p': [round(v) for p in dp(q2, 2.5) for v in p]})
    far_b.sort(reverse=True)

    data = {
        'attribution': "Xarita ma'lumotlari: OpenStreetMap hissadorlari (ODbL) https://www.openstreetmap.org/copyright",
        'origin': {'lon0': LON0, 'lat0': LAT0, 'center': CENTER, 'angleDeg': round(math.degrees(ANGLE), 2), 'shift': SHIFT},
        'units': 'm; x=o\'ng, z=kirish tomoni (janub); nuqtalar [x,z,x,z,...]',
        'bounds': bounds, 'plot': PLOT,
        'hotel': {'entrance': [0, 44], 'door': [0, 43.45], 'tower': [-23, -16, 23, 16], 'podium': [-56, -30, 56, 44]},
        'roads': roads, 'paths': walks, 'ditches': ditches, 'crossings': crossings,
        'areas': areas, 'buildings': buildings, 'trees': trees, 'benches': benches, 'signals': signals,
        'stops': stops, 'fountains': founts, 'fountain': fountain, 'tvTower': [round(tv[0], 1), round(tv[1], 1), round(tv_h)] if tv else None,
        'far': {'buildings': [b for _, b in far_b[:2000]], 'roads': far_r},
    }
    out = os.path.join(ROOT, 'public', 'city', 'tashkent.json')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    write_md(data, clipped_mall)
    print(f"binolar {len(buildings)} | yo'llar {len(roads)} | yo'laklar {len(walks)} | o'tish joylari {len(crossings)} | daraxtlar {len(trees) // 2} | "
          f"maydonlar { {k: len(v) for k, v in areas.items()} } | uzoq bino {len(data['far']['buildings'])}/{len(far_b)} | {os.path.getsize(out) // 1024} KB")
    print('chegara', bounds, 'favvora', fountain, 'teleminora', data['tvTower'])


def write_md(d, clipped_mall):
    pairs = lambda p: ' '.join(f'{p[j]:g},{p[j + 1]:g}' for j in range(0, len(p), 2))
    L = ["# Tashkent City tashqi sahnasi - koordinatalar", '',
         "Xarita ma'lumotlari: OpenStreetMap hissadorlari (ODbL), https://www.openstreetmap.org/copyright", '',
         'Fayl `tools/city/osm2city.py` tomonidan yaratilgan - qo\'lda tahrirlanmaydi. To\'liq ma\'lumot: `public/city/tashkent.json`.', '',
         '## Koordinata tizimi', '',
         "Birlik - metr. `x` o'ngga, `z` mehmonxona kirishi tomonga (haqiqatda janub), `y` tepaga. Boshlang'ich nuqta - mehmonxona.",
         f"Geografik -> sahna: `x0=(lon-{LON0})*{KX:.1f} - {CENTER[0]}`, `z0=-(lat-{LAT0})*{KZ} - {CENTER[1]}`, "
         f"keyin {math.degrees(ANGLE):.2f} gradus burish va ({SHIFT[0]:g}, {SHIFT[1]:g}) ga siljitish.",
         f"Xarita chegarasi (x0, z0, x1, z1): `{d['bounds']}`.", '',
         '## Mehmonxona va kirish', '',
         "- Kirish (aylanma eshik): `x=0, z=43.45`; maydoncha balandligi 0.3 m; soyabon `x -13.5..13.5, z 44.75..56.2`.",
         '- Minora: `x -23..23, z -16..16`. Podium konturi (to\'qnashuv): `x -56..56, z -30..44`.',
         f"- Mehmonxona maydoni (boshqa bino va yo'l yo'q): `{list(d['plot'])}`.",
         "- Haqiqatdan farqi: podium orqa tomoni qisqartirilgan" + (", savdo markazining janubiy chekkasi mehmonxonaga joy berish uchun qirqilgan." if clipped_mall else '.'), '',
         '- Mehmonxona aylanma yo\'lagi (`DRIVEWAY`, eni 5.4 m) `src/exterior/layout.js` da: (-50,66) (-40,63) (-30,56) (-20,52.6) (20,52.6) (30,56) (40,63) (50,66).',
         '- Ko\'l ustidagi ko\'priklar JSON da emas: `paths` ning `water` konturi ichidan o\'tadigan qismlari ko\'prik hisoblanadi.', '',
         '## JSON maydonlari', '',
         '- `roads[]`: `{c: 3 bosh ko\'cha|2|1|0 xizmat yo\'li, w: kengligi, ow: bir tomonlama (yo\'nalish = nuqtalar tartibi), l: tasmalar, n, p}`; o\'ng tomonlama harakat.',
         '- `paths[]`: `{k: foot|ped|cycle|side, w, p}`; `crossings[]`: `[x1,z1,x2,z2]`.',
         '- `buildings[]`: `{p: kontur, h: balandlik, y?: pastki balandlik, k: tur, i?: ichki hovlilar, n?}` (mehmonxonaga yaqinlari birinchi).',
         '- `areas.{water,pool,grass,park,plaza,parking,pitch}[]`: `{o: kontur, i?: teshiklar}`; `trees`, `benches`, `signals`, `stops`: `[x,z,...]`.', '',
         "## Avtomobil yo'llari (o'q chiziqlari)", '', 'Format: `sinf kenglik tasmalar yo\'nalish(1=bir tomonlama) nomi: x,z x,z ...`', '', '```']
    for r in reversed(d['roads']):
        L.append(f"{r['c']} {r['w']:g} {r['l']} {r['ow']} {r.get('n', '-')}: {pairs(r['p'])}")
    L += ['```', '', "## Bino konturlari (to'qnashuv uchun)", '', 'Format: `balandlik tur [nomi]: x,z x,z ...` (yopiq kontur; mehmonxonaga yaqinidan boshlab)', '', '```']
    for b in d['buildings']:
        L.append(f"{b['h']:g} {b['k']}{' ' + b['n'] if 'n' in b else ''}{' y=%g' % b['y'] if 'y' in b else ''}: {pairs(b['p'])}")
    L += ['```', '', '## Suv havzalari (yurib bo\'lmaydi)', '', '```']
    L += [pairs(a['o']) for a in d['areas'].get('water', [])]
    L += ['```', '']
    path = os.path.join(ROOT, 'src', 'exterior', 'CITY.md')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
