# Ikki sessiya orasida vazifa bo'linishi
Avval HANDOFF.md ni o'qing. Qoida: faqat o'z fayllaringizni o'zgartiring.

## A - ikkinchi akkaunt: O'YIN (darhol boshlaydi)
- Egalik: `hotel-3d/src/game/**`, `hotel-3d/src/main.js`, `src/room.js`, `index.html`, `src/style.css`, `public/models/char-*`.
- Boshlash: `wip/game/` ichidagi src, index.html, public fayllarini `hotel-3d/` ustiga ko'chiring, so'ng `src/game/README.md` bo'yicha davom eting.
- O'z branchingizda ishlang, har tayyor bosqichni push qiling. `src/exterior/**` va `src/city.js` ga tegmang.

## B - birinchi sessiya: HAQIQIY TOSHKENT + saytga chiqarish
- Egalik: `hotel-3d/src/exterior/**`, `src/city.js`, `src/facade.js`, `tools/city/**`, `public/city/**`, xonalar.
- Oxirida A branchini fetch qilib birlashtiradi, sinaydi va 3D-Dom (`main`) ga chiqaradi.
- 3D-Dom ga faqat B push qiladi (Vercel kunlik limiti bor).
