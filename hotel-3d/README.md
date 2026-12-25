# Ibrohim Hotel — interaktiv 3D mehmonxona

Three.js'da tungi shahar, qavat tanlash va ichida yurish mumkin bo'lgan mehmonxona xonalari.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tayyor sayt: dist/
```

## Boshqaruv
- **Shahar:** sudrab aylantirish, g'ildirak bilan zoom, minoradagi qavatni bosish — xonaga kirish.
- **Xona:** `W A S D` yurish, `Shift` tezroq, sudrab qarash, `T` TV, `P` parda, `L` chiroq, `Esc` chiqish. Telefonda joystik ishlaydi.
- **Xonalar orasida:** yuqoridagi tablar, yoki eshikni bosish / eshikka yurib borish. Tab ostidagi tugmalar — xona ichidagi ko'rinishlar.
- **Mualliflar:** ishlatilgan 3D modellar va materiallar ro'yxati (CC BY litsenziyasi talab qiladi).

## Telefon
- Sensorli qurilmada sayt o'zi yengil rejimga o'tadi: teksturalar 512 px, yorug'lik xaritalari 1024 px, xona faqat kirilganda yuklanadi.
- Baribir yopilib qolsa yoki qora ekran chiqsa: manzilga `?lite=1` qo'shing (eng yengil rejim). `?debug=1` xato ma'lumotini ekranda ko'rsatadi.

## Joylash
Oddiy statik sayt: `npm run build`, keyin `dist/` istalgan hostingga qo'yiladi (Vercel: framework "Vite").

"Ibrohim" — sayt egasi tanlagan nom, haqiqiy mehmonxona brendi emas.

## O'zgartirish
- Nom va yozuvlar: `src/config.js` → `BRAND` (logotip, minora yozuvi va TV ekrani birga o'zgaradi).
- Shahar kamera ko'rinishlari: `src/main.js` → `VIEWS`.
- Xona (jihoz, material, chiroq, ko'rinish nuqtalari): `tools/rooms/<id>.py`, keyin qayta bake.

## Tuzilishi
| Yo'l | Vazifasi |
|---|---|
| `src/room.js` | xona dvigateli: `public/rooms/<id>/room.json` + `room.glb` ni o'qiydi |
| `src/rooms/pipeline.js` | render zanjiri (bloom, tone mapping) |
| `tools/rooms/lib.py` | Blender kutubxonasi: bitta xona = bitta python fayl |
| `tools/rooms/<id>.py`, `tools/models/<id>.json` | xona sahnasi va uning tayyor modellari |
| `tools/preview/` | bitta xonani headless brauzerda suratga olish |
| `public/rooms/<id>/` | bake natijasi |

## Xona yorug'ligi
Xonalar Blender'da quriladi, yorug'ligi Cycles'da oldindan hisoblanadi (lampalar, tungi osmon va TV — uchta alohida qatlam).
Mebel joyi yoki chiroqlar o'zgarsa, qayta hisoblash kerak (Python 3.13, `pip install bpy pillow scipy oidn tbb`):

```bash
python tools/rooms/bath.py /tmp/bake 8 --preview      # tez ko'rib chiqish
python tools/rooms/bath.py /tmp/bake 16               # yakuniy bake (16+ = to'liq o'lcham) → public/rooms/bath/
node tools/preview/shot.mjs bath /tmp/shots           # brauzerdagi ko'rinishi
```

To'liq qo'llanma: [`tools/rooms/README.md`](tools/rooms/README.md).
