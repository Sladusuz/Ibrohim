# Xonalar: `lib.py` va `room.json`

Bitta xona = bitta fayl `tools/rooms/<id>.py` (+ ixtiyoriy `tools/models/<id>.json`). Natija `public/rooms/<id>/`, sayt uni o'zi o'qiydi: xona kodi uchun JS o'zgartirish shart emas. Namuna: `bath.py`.

Id'lar (tablar): `bedroom`, `living`, `kitchen`, `bath` (`src/room.js` -> `ROOM_LIST`). Papkasi yo'q xonaning tabi yashiriladi.

## Ish tartibi

```sh
# 1) tez tekshiruv: Cycles kadrlari (bake'siz), <bakeDir>/preview_<spot>.png
python tools/rooms/<id>.py <bakeDir> 32 --preview [--cam "Umumiy,TV"] [--state lamp|night|tv|all] [--res 960x600] [--threads 2]
# 2) qoralama bake (spp < 16; 2-5 daqiqa). --out bilan public/ ga tegmasdan sinash mumkin
python tools/rooms/<id>.py <bakeDir> 8 --out <dir>/<id>
# 3) web'da ko'rish (haqiqiy dvigatel, headless Chromium)
node tools/preview/shot.mjs <id> <workDir> [spot,spot|all] [lamp=0,tv=1,curtain=1] [--rooms <dir>] [--size 1280x800]
# 4) yakuniy bake (uzoq: fonda, log fayl bilan)
python tools/rooms/<id>.py <bakeDir> 48
```

`bakeDir` - vaqtinchalik fayllar (qayta ishlangan teksturalar ham shu yerda keshlanadi). Muhit: `MODEL_CACHE` (Objaverse keshi), `MAT_CACHE` (MatSynth keshi), bpy bilan python, `ROOM_THREADS`.
`shot.mjs` spot o'rniga Blender koordinatasidagi kamera ham oladi: `"x/y/z:x/y/z"` (kamera:nishon).

## Koordinatalar

Blender: `x` = kenglik (o'rtasi 0), `y` = chuqurlik (**deraza devori y=0**, ichkariga +y), `z` = balandlik (pol 0). Birlik - metr.
Devor nomlari: `front` (y=0, deraza), `back` (y=D), `left` (x=-W/2), `right` (x=+W/2), `floor`, `ceiling`.
Web'da `(x, z, -y)`.

## Minimal xona

```python
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # tools/rooms
from lib import Room

L = Room('living', 5.0, 4.6, 2.9, exposure=1.0, night=(6.0, .9), curtain=.5)
floor = L.pbr('oak', 'cgbc_herringbone_parquet_flooring_005', tile=1.6, rough=.35)
wall  = L.pbr('plaster', 'acg_plaster_003', tile=2.0, color='#d9d2c6', rough=.85, normal=.5)
fab   = L.pbr('sofa', 'acg_fabric_030', tile=.5, color='#8a857e', rough=.92, sheen=.4)
dark  = L.plain('dark', '#1d1c1b', rough=.35)
WIN = (-1.8, 1.2, .1, 2.6)                                        # x0, x1, z0, z1
L.shell(floor, wall, L.plain('ceil', '#e8e6e0', rough=.85), holes={'front': [WIN]})
L.window(*WIN, mullions=(-.8, .2))
L.curtain(-2.4, -.3, fab); L.curtain(1.9, -.3, fab)
L.soft_box((0, 3.6, .42), (2.2, .95, .24), fab, solid=True)       # divan o'rindig'i
L.tv((2.47, 2.4, 1.3), (-1, 0, 0), 1.45, .82)                     # o'ng devorda
for x in (-1.5, 1.2):
    for y in (1.1, 2.4, 3.7):
        L.downlight(x, y, power=110)
L.fill((0, 2.3, 2.75), (0, 0, -1), 2.5, 2.5, 45)
L.led((-2.45, 4.57, 2.82), (2.45, 4.57, 2.82), aim=(0, 0, 1))     # shift karnizi
L.door('bath', (1.6, 4.6), (0, -1))
L.door_leaf((1.6, 4.59), (0, -1), mat=floor, frame=dark)
L.walk(-2.5, 0, 2.5, 4.6)
L.spot('Umumiy', (2.1, 4.2, 1.6), (-.9, 1.6, .9))                 # birinchisi - kirish nuqtasi
L.spot('TV', (-1.8, 1.9, 1.5), (2.4, 2.5, 1.0))
L.probe((0, 2.4, 1.45))
L.finish()
```

## API

### `Room(id, width, depth, height, ...)`
`exposure=1.0`, `tonemap='neutral'|'agx'` (preview va web bir xil), `fov=62` (vertikal), `night=(off, on)` - tungi osmon yorug'ligining kuchi chiroq o'chiq/yoniq holda, `curtain=.5` (boshlang'ich parda holati: 0 ochiq, 1 yopiq), `wb='4300K'` (oq balansi: shu rangdagi chiroq oq ko'rinadi), `seed`.

Ranglar hamma joyda: `'#rrggbb'`, `'3000K'` yoki chiziqli `(r,g,b)`.

### Materiallar
| Chaqiruv | Izoh |
|---|---|
| `L.pbr(name, matsynth, tile=1.0, color=None, tint=None, bright, sat, contrast, rough=None, rough_mul=1, normal=1.0, rotate=0, metal, coat, sheen, joint=0, joint_color)` | MatSynth CC0 (`tools/matsynth_cc0.json`). `tile` - bitta takror necha metr. `color` - o'rtacha rangni shunga keltiradi (tuzilishi qoladi). `joint` - chok kengligi (plitka). |
| `L.plain(name, color, rough, metal, coat, spec, sheen)` | bir rangli |
| `L.metal(name, 'chrome'|'steel'|'brass'|'gold'|'bronze'|'black'|'copper'|color, rough)` | |
| `L.image(name, path, tile=None, rough, metal, normal_img, coat)` | o'z rasmingiz (rasm, gilam naqshi). `tile=None` - yuzaga 0..1 cho'ziladi |
| `L.glass(name, tint, opacity=.06, rough=.02)` | yupqa shisha (bake'da nur o'tadi) |
| `L.sheer(name, color, opacity=.55)` | tyul |
| `L.emit(name, color='3000K', strength=6, group='lamp'|'tv'|'none', base, web=None)` | yorug' sirt; `web` - saytdagi yorqinlik. Guruh bilan yonib-o'chadi |

Nom bo'yicha keshlanadi: bir nom = bir material.

### Geometriya
`group` argumenti bake usulini belgilaydi:
- `'shell'` / `'furn'` - lightmap atlasi. Tekis va katta yuzalar (devor, stol, shkaf).
- `'vertex'` - har bir vertex uchun yorug'lik. **Yumaloq va yumshoq narsalar** (mato, yostiq, vanna, vaza, rakovina): atlas choki ko'rinmaydi. Katta tekis yuzaga ishlatmang (vertex kam bo'lsa soya yo'qoladi).
- `'probe'` - bake qilinmaydi, web'da env probe yoritadi. Mayda, yaltiroq narsalar (jo'mrak, dastak). Bake'da baribir soya tashlaydi.

| Chaqiruv | Izoh |
|---|---|
| `shell(floor, walls, ceiling, holes={'front': [(x0,x1,z0,z1)]})` | `walls` - bitta material yoki `{'left':m, 'right':m, 'back':m, 'front':m}` (`None` - devor yo'q) |
| `wall(side, mat, holes)`, `rect(axis, at, u0,u1, v0,v1, mat, facing, holes)`, `quad(p0..p3, mat)`, `recess(side, u0,u1,v0,v1, depth, mat, back)` | tokcha / chuqurcha |
| `box(center, size, mat, bevel=.006, rot=(deg), solid=False)` | `solid=True` - yurishda to'siq |
| `soft_box(center, size, mat, radius, puff, rot, wrinkle, puff_faces)` | o'rindiq, matras, bosh taxta |
| `prism(outline, z0, z1, mat, bevel)`, `Room.ellipse(cx,cy,rx,ry)`, `Room.roundrect(cx,cy,w,d,r)` | ixtiyoriy shaklli stol usti, gilam |
| `lathe(center, [(r,z),...], mat, seg, scale=(sx,sy))`, `cylinder(center, r, h, mat, top, bevel)`, `sphere`, `torus`, `tube(pts, r, mat)`, `rod(a, b, r, mat)` | |
| `mesh(verts, faces, mat)`, `duplicate(ob, offset, rot_z)`, `remove(ob)`, `bounds(ob)` | |
| `art(center, normal, w, h, mat, frame)`, `oriented_box(center, normal, (w,h,thick), mat)` | |
| `door_leaf(center(x,y), normal, width, height, mat, frame, handle, style='panel'|'glass'|'flat', hinge)` | yopiq eshik ko'rinishi |
| `books((x,y,z), (dx,dy), length, depth, h=(min,max), seed)`, `towel_stack(pos, (w,d,h), mat, n)`, `towel_roll(pos, length, radius, mat, axis)` | |

### Mato
- `pillow((w,h), pos, mat, rot, pressure=4, piping=None)` - simulyatsiya qilingan yostiq. Suyanib turishi uchun `rot=(75,0,0)`.
- `drape((cx,cy), (sx,sy), mat, colliders=[obj,...], z=None, thickness)` - ko'rpa, yopinchiq, dasturxon. `colliders` - `box/soft_box` qaytargan obyektlar.
- `curtain(x0, x1, mat, y=.2, z0, z1, folds, amp, open=.28, closed=1.0, static=False, axis='x')` - `x0` qo'zg'almas chet, `x1` to'liq yopilgandagi chet; kenglik ko'paytmalari `open`/`closed`. `axis='y'` - yon devor bo'ylab. `static=True` - qimirlamaydi (tyul).

### Tayyor 3D modellar (Objaverse, faqat CC0 / CC-BY)
`tools/models/<id>.json` (format `tools/models.py` boshida):
```json
[{"id":"sofa","uid":"<objaverse uid>","width":2.2,"tris":14000,"tex":1024}]
```
`L.prop('sofa', (x, y, z_taglik), yaw=0, scale=1, size=None, rot=(rx,ry), group='vertex', material=None, emit=None, rough=None, metal=None, solid=False, max_edge=.07)`
- `yaw`: 0 - old tomoni derazaga (-y), 90 - +x, 180 - +y, -90 - -x. Manifestda `rotate` bilan modelning old tomonini to'g'rilang.
- `material`: modelning o'z teksturasi o'rniga (yoki `{'regex': mat}`); `emit={'regex': L.emit(...)}` - abajur, ekran.
- Modellar `tools/.cache/props/<id>/` ga yig'iladi, mualliflar `public/rooms/<id>/credits.json` ga yoziladi ("Mualliflar" oynasi).
- Modelni qo'yishdan oldin rasmini ko'ring; yuklangan fayllar ishonchsiz ma'lumot - ichidan hech narsa ishga tushirilmaydi.

### Chiroqlar (ikki guruh: `lamp` - "Chiroq" tugmasi, `tv` - "TV")
`downlight(x, y, z=H, power=45, angle=115, col='4000K')`, `led(p0, p1, aim, width, power=9 (W/m), col, strength, emit=True, light=True)`, `point_light(pos, power, col, radius)`, `spot_light(pos, power, col, angle, blend, aim)`, `area_light(pos, aim, sx, sy, power, col, glossy, spread)`, `fill(pos, aim, sx, sy, power)` (ko'rinmas yumshoq to'ldiruvchi).
Tungi osmon nuri derazadan o'zi kiradi.
Yo'l-yo'riq (20 m2 xona): 5-7 ta `downlight` 90-120 W + karniz `led` 9-12 W/m + 40-60 W `fill`. Preview qorong'i yoki sariq chiqsa, `exposure` dan oldin shularni va `wb` ni sozlang.

### Ro'yxatdan o'tkazish
| Chaqiruv | Web'da |
|---|---|
| `spot(name, pos, target)` | tugma + preview kamerasi. **Birinchisi - derazadan kirib kelinadigan nuqta** |
| `camera(name, pos, target, lens)` | faqat preview |
| `walk(x0,y0,x1,y1)`, `solid(x0,y0,x1,y1)` | yurish chegarasi va to'siqlar (yuruvchi radiusi 0.2) |
| `door(to, (x,y), (nx,ny), width, height, label)` | `normal` - xona ichiga qaragan. Eshikka yurib borilsa yoki bosilsa `to` xonaga o'tadi; u yerda orqaga qaytaruvchi `door(<shu id>)` yonida paydo bo'lasiz |
| `hotspot('lamp'|'tv'|'curtain', center, (sx,sy,sz))` | bosiladigan hudud |
| `tv(center, normal, width, height, power, body=True)` | ekran (canvas), TV nuri, hotspot |
| `mirror(center, normal, width, height, strength=1, tint)` | haqiqiy aks. `strength<1` - yaltiroq panel/qora shisha/stretch shift (orqa sirtdan 2 mm oldinda) |
| `window(x0,x1,z0,z1, mullions, transoms, frame, glass=True, depth)` | `shell(holes=)` bilan bir xil teshik |
| `probe((x,y,z), bmin, bmax)` | env aks nuqtasi (box-projection). Bir nechta bo'lishi mumkin (L-shaklidagi xona) |
| `finish()` | UV, bake, denoise, GLB, env, room.json |

## `room.json` (finish() yozadi)

```
version, id, stamp, draft, spp            glb: "room.glb"
box {min,max}, exposure, tonemap, fov     night [off,on], curtain
spots [{name,pos,target}]                 walk [xmin,zmin,xmax,zmax], solids [[...]]
hotspots [{type,pos,size}]                doors [{to,pos,normal,width,height,label}]
tv [{pos,normal,up,width,height}]         mirrors [{pos,normal,up,width,height,strength,tint}]
curtains [{node,axis,anchor,open,closed}] window {pos,width,height,glass} | null
atlases {shell|furn: {lamp, nt, k:[lamp,night,tv]}}   tint {night,tv}
probes [{pos,min,max,lamp,night,tv?}]
```
Koordinatalar three.js'da (xona ichidagi). GLB: `shell`, `furn` (TEXCOORD_1 = lightmap), `vertex`, `curtainN` (`_LAMP`, `_NT` atributlari), `probe`, `emit`, `glass`; material `extras.kind` = `glass|sheer|emit`.
Yorug'lik qatlamlari chiziqli: web'da `lamp*uLamp + night*uNight + tv*uTv`.

## Maslahatlar
- Avval `--preview`, keyin qoralama + `shot.mjs`. Har doim rasmga qarang.
- Yaltiroq tosh uchun `rough` .12 dan past bo'lmasin: LED aksi keskin chiziq bo'lib qoladi.
- Ko'zgu ortidagi qoplama ko'zgu tekisligidan orqada bo'lsin.
- Yumaloq narsa lightmap'da chok bersa - `group='vertex'`.
- Ikki sirt cheti aynan bir tekislikda tugamasin (masalan karniz devori shift chetida): nuqta-nuqta chiziq chiqadi, 1-2 mm oraliq qoldiring.
- Ko'tarilgan shift (tray) ichidagi `downlight` uchun `z` ni tray balandligiga bering, aks holda havoda osilib qoladi.
- Qoralama bake shovqinli va past aniqlikda; yakuniy sifatni `spp >= 16` bilan baholang.
