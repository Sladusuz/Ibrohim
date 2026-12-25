# Samo Hotel — interaktiv 3D mehmonxona

Three.js'da tungi shahar, qavat tanlash va ichida yurish mumkin bo'lgan mehmonxona xonasi.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tayyor sayt: dist/
```

## Boshqaruv
- **Shahar:** sudrab aylantirish, g'ildirak bilan zoom, minoradagi qavatni bosish — xonaga kirish.
- **Xona:** `W A S D` yurish, `Shift` tezroq, sudrab qarash, `T` TV, `P` parda, `L` chiroq, `Esc` chiqish. Telefonda joystik ishlaydi.

## O'zgartirish
- Nom va yozuvlar: `src/config.js` → `BRAND` (logotip, minora yozuvi va TV ekrani birga o'zgaradi).
- Kamera ko'rinishlari: `src/main.js` → `VIEWS`, `SPOTS`.
- Xona rang va materiallari: `src/room.js` → `D`.

## Xona yorug'ligi
Xona Blender'da modellangan, yorug'ligi Cycles'da oldindan hisoblangan. Mebel joyi yoki chiroqlar o'zgarsa, qayta hisoblash kerak
(Python 3.13, `pip install bpy pillow scipy oidn tbb`):

```bash
python tools/build_room.py /tmp/bake 32
python tools/pack_lightmaps.py /tmp/bake public/room
python tools/fix_bevels.py /tmp/bake/room.glb public/room/room.glb
python tools/make_textures.py public/tex
```
