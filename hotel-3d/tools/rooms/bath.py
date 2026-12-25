"""Hammom: marmar, yong'oq tumba, deraza yonida vanna, dush.  python tools/rooms/bath.py <bakeDir> [spp] [--preview]"""
import math
from lib import Room

W, D, H = 4.4, 3.8, 2.75
L = Room('bath', W, D, H, exposure=1.0, night=(14.0, .9))
X = W / 2

# ---------------------------------------------------------------- materials
beige = L.pbr('marble_beige', 'acg_marble_020', tile=(1.1, 1.375), color='#d3c6b4', rough=.2, joint=.0025, joint_color='#a89c8c', normal=.4)
floor = L.pbr('floor_marble', 'acg_marble_020', tile=(.9, .9), color='#b9ac9a', rough=.2, joint=.0025, joint_color='#857a6d', normal=.4)
black = L.pbr('marble_black', 'st_marble_038', tile=(1.5, 2.75), rough=.13, normal=.25, bright=1.15)
walnut = L.pbr('walnut', 'st_american_walnut_001', tile=1.1, color='#6a432c', rough_mul=.85, rotate=90)
towel = L.pbr('towel', 'acg_fabric_066', tile=.35, color='#e6e2da', rough=.95, normal=1.6, sheen=.3)
matfab = L.pbr('bathmat', 'cgbc_basic_carpet_001', tile=.6, color='#cfc8bc', rough=.95, normal=1.5)
ceiling = L.plain('ceiling', '#eeebe5', rough=.9)
ceramic = L.plain('ceramic', '#f4f2ee', rough=.07)
brass = L.metal('brass', 'brass', .22)
chrome = L.metal('chrome', 'chrome', .1)
dark = L.metal('gunmetal', 'black', .35)
glass = L.glass('shower_glass', '#e4f0ec', opacity=.03)
amber = L.glass('amber', '#8a4a14', opacity=.55, rough=.05)
pebble = L.plain('pebble_black', '#161515', rough=.45)

# ---------------------------------------------------------------- shell
WIN = (-1.75, .55, .92, 2.42)
NICHE = (2.45, 3.45, 1.05, 1.45)          # y0,y1,z0,z1 in the left (shower) wall
L.shell(floor, dict(left=black, right=beige, front=beige, back=beige), None,
        holes=dict(front=[WIN], left=[NICHE]))
L.recess('left', *NICHE, .11, black, back=black)
# ceiling: flat rim + raised tray with hidden LED cove
tx0, tx1, ty0, ty1, th = -X + .38, X - .38, .38, D - .38, H + .13
L.rect('z', H, -X, X, 0, D, ceiling, -1, holes=[(tx0, tx1, ty0, ty1)])
L.rect('z', th, tx0 - .12, tx1 + .12, ty0 - .12, ty1 + .12, ceiling, -1)
for a in ((tx0 - .12, ty0 - .12, ty1 + .12, 1), (tx1 + .12, ty0 - .12, ty1 + .12, -1)):
    L.rect('x', a[0], a[1], a[2], H + .0015, th, ceiling, a[3])   # +1.5 mm: chetlar ustma-ust tushmasin
L.rect('y', ty0 - .12, tx0 - .12, tx1 + .12, H + .0015, th, ceiling, 1)
L.rect('y', ty1 + .12, tx0 - .12, tx1 + .12, H + .0015, th, ceiling, -1)
# the lip that hides the strip
for c, s in (((0, ty0 - .005, H + .02), (tx1 - tx0 + .02, .01, .04)), ((0, ty1 + .005, H + .02), (tx1 - tx0 + .02, .01, .04)),
             ((tx0 - .005, D / 2, H + .02), (.01, ty1 - ty0, .04)), ((tx1 + .005, D / 2, H + .02), (.01, ty1 - ty0, .04))):
    L.box(c, s, ceiling, bevel=0, group='shell')
for p0, p1 in (((tx0 - .06, ty0, H + .006), (tx0 - .06, ty1, H + .006)), ((tx1 + .06, ty1, H + .006), (tx1 + .06, ty0, H + .006)),
               ((tx0, ty0 - .06, H + .006), (tx1, ty0 - .06, H + .006)), ((tx1, ty1 + .06, H + .006), (tx0, ty1 + .06, H + .006))):
    L.led(p0, p1, aim=(0, 0, 1), power=11, col='3500K', width=.02)
for x, y, p in ((-1.25, .8, 24), (.3, .8, 16), (1.72, 1.3, 26), (1.72, 2.3, 26), (.45, 3.1, 22), (-.45, 2.0, 20)):
    L.downlight(x, y, th, power=p * 2.3, angle=112)     # tray shiftida (th), H da emas

# ---------------------------------------------------------------- window + view
L.window(*WIN, mullions=(-.6,), frame=dark)
L.box(((WIN[0] + WIN[1]) / 2, .045, WIN[2] - .015), (WIN[1] - WIN[0] + .08, .15, .03), black, .004, group='shell')

# ---------------------------------------------------------------- bathtub under the window
tx, ty = -.82, .62
prof = [(0, .03), (.60, .03), (.69, .04), (.80, .17), (.89, .36), (.965, .52), (1.0, .575), (1.008, .59), (.995, .598),
        (.962, .596), (.945, .575), (.90, .50), (.80, .27), (.68, .15), (.40, .115), (0, .11)]
L.lathe((tx, ty, 0), prof, ceramic, seg=128, scale=(.90, .42), group='vertex', name='tub')  # yumaloq sirt: atlas choki ko'rinmasligi uchun vertex bake
L.lathe((tx, ty, 0), [(0, 0), (.60, 0), (.62, .035), (0, .035)], dark, seg=72, scale=(.9, .42), group='furn')
L.solid(tx - .92, 0, tx + .92, ty + .44)
# floor-standing brass filler
fx, fy = tx + 1.02, ty + .12
L.lathe((fx, fy, 0), [(0, 0), (.055, 0), (.055, .012), (.022, .025), (0, .025)], brass, group='probe')
L.tube([(fx, fy, .02), (fx, fy, .55), (fx, fy, .86), (fx - .05, fy, .93), (fx - .17, fy, .93), (fx - .22, fy, .87)], .016, brass, group='probe')
L.rod((fx, fy, .66), (fx + .075, fy, .66), .008, brass, group='probe')
L.cylinder((fx + .085, fy, .655), .02, .022, brass, group='probe')
# tray across the tub with a book, soap and candle
bx = tx - .32
L.box((bx, ty, .612), (.19, .80, .022), walnut, .006, group='furn')
L.books((bx - .06, ty - .18, .625), (1, 0), .09, depth=.18, h=(.016, .02), seed=5, lean=False)
L.lathe((bx, ty + .14, .623), [(0, 0), (.036, 0), (.04, .006), (.04, .085), (.035, .09), (.031, .085), (.031, .07), (0, .07)], amber, seg=32, group='probe')
L.cylinder((bx, ty + .14, .63), .028, .055, L.plain('wax', '#efe6d2', rough=.6), group='vertex')
L.sphere((bx, ty + .14, .697), .007, L.emit('flame', '1900K', 25, web=8), seg=10, scale=(1, 1, 2.0), group='probe')
L.point_light((bx, ty + .14, .73), .5, '1900K', radius=.012)

# stool with folded towel and succulent
sx, sy = -1.82, 1.38
L.lathe((sx, sy, .43), [(0, 0), (.165, 0), (.17, .006), (.17, .04), (.164, .046), (0, .046)], walnut, seg=48, group='furn')
for a in range(3):
    an = a * 2.094 + .5
    L.rod((sx + .10 * math.cos(an), sy + .10 * math.sin(an), .44), (sx + .15 * math.cos(an), sy + .15 * math.sin(an), 0), .018, walnut, group='furn')
L.prop('towel-folded', (sx, sy, .476), yaw=12, size=(.29, .24, .085), group='vertex', material=towel)
L.solid(sx - .2, sy - .2, sx + .2, sy + .2)
# bath mat
mat_ob = L.prism(L.roundrect(-.75, 1.42, 1.0, .55, .06), 0, .018, matfab, bevel=.008, group='furn')

# ---------------------------------------------------------------- vanity on the right wall
vy0, vy1, vd = .98, 2.94, .54
vx = X - vd / 2
ym = (vy0 + vy1) / 2
L.box((vx, ym, .835), (vd + .02, vy1 - vy0 + .02, .05), black, .004, group='furn', solid=True)          # counter
L.box((vx + .012, ym, .655), (vd - .025, vy1 - vy0 - .01, .30), walnut, .004, group='furn')              # drawers
for i in range(3):
    y = vy0 + (i + .5) * (vy1 - vy0) / 3
    L.box((X - vd + .006, y, .655), (.022, (vy1 - vy0) / 3 - .012, .275), walnut, .003, group='furn')
    L.box((X - vd - .009, y, .77), (.012, .26, .012), brass, .003, group='probe')
L.box((vx + .03, ym, .30), (vd - .07, vy1 - vy0 - .06, .028), walnut, .004, group='furn')                # open shelf
for y in (vy0 + .06, vy1 - .06):
    L.box((X - .035, y, .40), (.05, .025, .22), dark, .003, group='furn')
L.led((X - .08, vy0 + .05, .497), (X - .08, vy1 - .05, .497), aim=(0, 0, -1), power=3.2, col='2900K')
L.towel_stack((vx + .02, vy0 + .36, .315), (.32, .38, .065), towel, n=2)
for dy, dz in ((0, 0), (.125, 0), (.062, .10)):
    L.towel_roll((vx + .02, vy1 - .52 + dy, .375 + dz), .36, .062, towel, axis='x')
# two vessel basins with tall taps
for y in (ym - .50, ym + .50):
    L.lathe((vx - .01, y, .86), [(0, .0), (.55, .0), (.75, .012), (.93, .06), (1.0, .13), (.985, .138), (.965, .132), (.93, .09), (.80, .035), (.55, .018), (0, .015)],
            ceramic, seg=64, scale=(.19, .24), group='vertex')
    L.cylinder((vx - .01, y, .874), .022, .004, brass, group='probe')
    hx = X - .075
    L.cylinder((hx, y, .86), .024, .014, brass, group='probe')
    L.tube([(hx, y, .87), (hx, y, 1.08), (hx - .025, y, 1.135), (hx - .10, y, 1.14), (hx - .165, y, 1.13), (hx - .18, y, 1.095)], .013, brass, group='probe')
    L.rod((hx, y - .085, .86), (hx, y - .085, .93), .016, brass, group='probe')
    L.rod((hx, y - .085, .92), (hx - .055, y - .085, .935), .006, brass, group='probe')


def bottle(x, y, z, h, r, body=amber):
    L.lathe((x, y, z), [(0, 0), (r * .9, 0), (r, .01), (r, h * .72), (r * .85, h * .80), (r * .34, h * .86), (r * .34, h * .9), (0, h * .9)], body, seg=32, group='probe')
    L.cylinder((x, y, z + h * .9), r * .42, h * .08, dark, group='probe')
    L.rod((x, y, z + h * .98), (x, y, z + h * 1.10), r * .14, dark, group='probe')
    L.rod((x, y, z + h * 1.10), (x - r * 1.25, y, z + h * 1.085), r * .16, dark, group='probe')
    L.box((x - r - .0005, y, z + h * .4), (.001, r * 1.05, h * .3), L.plain('label', '#e9e3d6', rough=.6), 0, group='vertex')


L.box((X - .17, ym + .02, .868), (.17, .36, .014), walnut, .004, group='furn')
for i, (h, r) in enumerate(((.17, .032), (.14, .030), (.12, .027))):
    bottle(X - .17, ym - .09 + i * .10, .875, h, r)
L.prop('succulent', (X - .18, vy1 - .14, .86), group='vertex')
L.lathe((X - .2, vy0 + .13, .86), [(0, 0), (.045, 0), (.05, .02), (.052, .11), (.047, .115), (.044, .11), (.042, .02), (0, .012)], amber, seg=32, group='probe')
for i in range(3):
    a = i * 2.1
    L.rod((X - .2, vy0 + .13, .88), (X - .2 + .035 * math.cos(a), vy0 + .13 + .035 * math.sin(a), 1.02), .0035, walnut, group='vertex')
# mirror with backlight
mz, mh, mw = 1.62, .96, 1.80
L.box((X - .02, ym, mz), (.035, mw - .14, mh - .14), dark, .003, group='furn')
L.box((X - .047, ym, mz), (.018, mw + .02, mh + .02), brass, .004, group='probe')
L.mirror((X - .0575, ym, mz), (-1, 0, 0), mw - .01, mh - .01, tint='#e6e8e8')
for z, aim in ((mz + mh / 2 - .06, (0, 0, 1)), (mz - mh / 2 + .06, (0, 0, -1))):
    L.led((X - .02, ym - mw / 2 + .1, z), (X - .02, ym + mw / 2 - .1, z), aim=aim, power=7, col='2900K', width=.02)
for y, s in ((ym - mw / 2 + .05, -1), (ym + mw / 2 - .05, 1)):
    L.led((X - .02, y, mz - mh / 2 + .1), (X - .02, y, mz + mh / 2 - .1), aim=(0, s, 0), power=7, col='2900K', width=.02)

# ---------------------------------------------------------------- shower (back-left corner)
gx, gy = -.98, 2.28
L.box(((gx - X) / 2, (gy + D) / 2, .006), (gx + X - .02, D - gy - .02, .012), black, 0, group='shell')
L.box((gx, (gy + D) / 2 + .28, 1.08), (.01, D - gy - .56, 2.14), glass, .002, group='probe')
L.box(((gx - X) / 2 - .24, gy, 1.08), (gx + X - .48, .01, 2.14), glass, .002, group='probe')
for a, b in (((gx, gy + .56, 2.155), (gx, D, 2.155)), ((-X, gy, 2.155), (gx - .48, gy, 2.155)), ((gx, gy + .56, .012), (gx, gy + .56, 2.15)), ((gx - .48, gy, .012), (gx - .48, gy, 2.15))):
    L.rod(a, b, .009, brass, group='probe')
L.solid(gx - .04, gy + .56, gx + .04, D)
L.solid(-X, gy - .04, gx - .48, gy + .04)
L.tube([(-X + .01, 3.2, 2.30), (-X + .25, 3.2, 2.30), (-X + .48, 3.2, 2.30)], .012, brass, group='probe')
L.cylinder((-X + .50, 3.2, 2.262), .14, .018, brass, group='probe', seg=48)
L.rod((-X + .50, 3.2, 2.278), (-X + .50, 3.2, 2.30), .016, brass, group='probe')
L.box((-X + .015, 2.72, 1.05), (.02, .24, .09), brass, .012, group='probe')
for y in (2.66, 2.78):
    L.rod((-X + .02, y, 1.05), (-X + .07, y, 1.05), .019, brass, group='probe')
L.rod((-X + .05, 2.45, .95), (-X + .05, 2.45, 1.75), .009, brass, group='probe')
L.tube([(-X + .03, 2.62, .99), (-X + .12, 2.54, .76), (-X + .10, 2.47, 1.0), (-X + .07, 2.45, 1.62)], .0065, brass, group='probe')
L.cylinder((-X + .085, 2.45, 1.63), .025, .11, brass, group='probe', rot=(0, 35, 0))
for i, (h, r) in enumerate(((.17, .032), (.17, .032), (.13, .034))):
    bottle(-X - .045, 2.66 + i * .085, NICHE[2] + .003, h, r)
L.led((-X - .09, NICHE[0] + .03, NICHE[3] - .012), (-X - .09, NICHE[1] - .03, NICHE[3] - .012), aim=(0, 0, -1), power=3, col='3000K')
L.area_light((-1.6, 3.2, H - .02), (0, 0, -1), .35, .35, 30, '4000K')

# ---------------------------------------------------------------- back wall: door, towel rail, art
L.door_leaf((1.02, D), (0, -1), width=.92, height=2.12, mat=L.plain('door_white', '#e8e4dc', rough=.32), handle=brass, hinge='right')
L.door('bedroom', (1.02, D), (0, -1), width=.92, height=2.12)
# towel rail on the right wall, between the vanity and the door wall
ry = 3.38
L.prop('towel-rail', (X - .055, ry, .78), yaw=-90, group='vertex', material={'.*': towel})
rail = L.plain('rail_hold', '#b08a4a', rough=.3, metal=1)
for y in (ry - .34, ry + .34):
    L.box((X - .03, y, 1.405), (.06, .045, .045), rail, .006, group='probe')
L.rod((X - .06, ry - .34, 1.405), (X - .06, ry + .34, 1.405), .012, rail, group='probe')

# ---------------------------------------------------------------- wall-hung toilet (back wall, between shower and door)
wx = -.28                       # centre line
wy = D - .14                    # face of the cistern casing
L.box((wx, D - .07, .575), (.92, .14, 1.15), beige, .003, group='furn')
L.box((wx, D - .075, 1.165), (.94, .155, .03), black, .004, group='furn')


def dshape(w, d, n=40, back=.10):
    """Plan outline: straight sides from the wall, half-ellipse nose. (x, y) with y toward the room = smaller y."""
    pts = [(wx - w / 2, wy)]
    for i in range(n + 1):
        a = math.pi * i / n
        pts.append((wx - math.cos(a) * w / 2, wy - back - math.sin(a) * (d - back)))
    pts.append((wx + w / 2, wy))
    return pts


rings = [(.135, .20, .25), (.15, .25, .33), (.19, .30, .42), (.25, .335, .49), (.31, .355, .525), (.37, .362, .54), (.398, .362, .54), (.405, .35, .528)]
V, F = [], []
for z, w, d in rings:
    V += [(x, y, z) for x, y in dshape(w, d)]
m = len(dshape(.3, .5))
for k in range(len(rings) - 1):
    for i in range(m):
        j = (i + 1) % m
        F.append((k * m + i, k * m + j, (k + 1) * m + j, (k + 1) * m + i))
F.append(tuple(range(m))[::-1])
F.append(tuple(range((len(rings) - 1) * m, len(rings) * m)))
L.mesh(V, F, ceramic, group='vertex', smooth=True, name='wc_bowl', recalc=True, angle=50)
L.prism(dshape(.356, .535), .408, .425, ceramic, bevel=.005, group='probe', name='wc_seat')
L.prism(dshape(.35, .528), .428, .448, ceramic, bevel=.008, group='probe', name='wc_lid')
for x in (wx - .075, wx + .075):
    L.cylinder((x, wy - .025, .455), .011, .016, brass, group='probe')
# flush plate
L.box((wx, wy - .006, .93), (.25, .012, .165), brass, .006, group='probe')
for x in (wx - .055, wx + .055):
    L.cylinder((x, wy - .0135, .93), .036, .004, L.metal('brass_dark', 'brass', .42), group='probe', rot=(90, 0, 0))
# paper holder and brush
px = wx + .34
L.rod((px - .075, wy - .002, .70), (px - .075, wy - .075, .70), .008, brass, group='probe')
L.rod((px - .075, wy - .075, .70), (px + .06, wy - .075, .70), .008, brass, group='probe')
L.cylinder((px, wy - .075, .70), .052, .10, L.plain('paper', '#f6f4ef', rough=.95), group='vertex', rot=(0, 90, 0))
L.lathe((wx - .36, wy - .09, 0), [(0, 0), (.055, 0), (.06, .02), (.052, .30), (.045, .31), (0, .31)], ceramic, seg=40, group='vertex')
L.cylinder((wx - .36, wy - .09, .315), .048, .012, brass, group='probe')
L.rod((wx - .36, wy - .09, .32), (wx - .36, wy - .09, .43), .008, brass, group='probe')
L.solid(wx - .46, D - .72, wx + .46, D)

# plant by the window, pebble tray
L.prop('monstera', (1.68, .42, 0), yaw=-25, group='vertex')
L.solid(1.3, 0, X, .8)

# ---------------------------------------------------------------- light, views, walking
L.fill((.2, 1.9, H - .05), (0, 0, -1), 2.0, 2.0, 40)
L.hotspot('lamp', (X - .03, ym, mz + mh / 2 - .02), (.1, mw, .12))
L.walk(-X + .2, .22, X - .2, D - .2)
L.spot('Hammom', (.95, 3.45, 1.58), (-.62, .9, .88))
L.spot('Vanna', (.55, 2.25, 1.42), (-1.05, .45, .72))
L.spot('Lavabo', (-.55, 2.75, 1.52), (2.2, 1.55, 1.08))
L.spot('Dush', (.75, 1.55, 1.52), (-1.9, 3.25, 1.05))
L.spot('Unitaz', (.62, 2.02, 1.52), (-.26, 3.55, .66))
L.probe((-.15, 1.85, 1.45))
L.finish()
