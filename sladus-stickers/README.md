# Sladus — Telegram animatsiyali stikerlar

## Salomlashish stikerlari (`salomlashish/`)
Muloqot uchun: katta animatsiyali yozuv + emoji, pastida Sladus logosi.
`01_assalomu_alaykum.webm`, `02_yaxshimisiz.webm`, `03_rahmat.webm`, ikonka `00_pack_icon_100.webm`.
Generatsiya: `PYTHONPATH=src python3 src/greetings.py`. Shrift: Lilita One (SIL OFL), emoji: Noto Color Emoji.

## Logo animatsiyalari (`stickers/`)

13 ta animatsiyali video-stiker + paket ikonkasi. Barchasi Telegram talablariga mos:
**512×512, VP9 WebM, shaffof fon (alpha), 30 fps, 3.0 s, har biri < 256 KB, ovozsiz.**

| Fayl | Animatsiya |
|---|---|
| `01_pop_in.webm` | Harflar birma-bir "sakrab" paydo bo'ladi va yo'qoladi |
| `02_wave.webm` | To'lqin — harflar ketma-ket ko'tariladi |
| `03_jump.webm` | Har bir harf navbat bilan sakraydi (squash & stretch) |
| `04_shine.webm` | Yaltiroq nur o'tadi + uchqunlar |
| `05_flip.webm` | 3D tanga kabi aylanadi |
| `06_heartbeat.webm` | Yurak urishi, halqalar va yuraklar |
| `07_confetti.webm` | Konfetti portlashi |
| `08_jelly.webm` | Jele kabi tebranish |
| `09_dance.webm` | Harflar raqs tushadi |
| `10_salom.webm` | Logo + "Salom!" |
| `11_rahmat.webm` | Logo + "Rahmat!" |
| `12_zor.webm` | Logo + "Zo'r!" |
| `13_mazali.webm` | Logo + "Mazali!" |
| `00_pack_icon_100.webm` | Paket ikonkasi (100×100, < 32 KB) |

Ko'rish uchun: `preview/preview_all.gif` yoki `preview/preview_all.mp4`.

## Telegramga yuklash
1. Telegramda **@Stickers** botini oching.
2. `/newvideo` yuboring → paket nomini yozing (masalan `Sladus`).
3. `stickers/01_pop_in.webm` faylini **fayl sifatida** yuboring, keyin unga mos emoji (masalan 👋).
4. Qolgan fayllar uchun 3-qadamni takrorlang.
5. `/publish` → ikonka so'ralganda `00_pack_icon_100.webm` ni yuboring.
6. Qisqa nom bering (masalan `SladusAnim`) → havola: `https://t.me/addstickers/SladusAnim`.

## Qayta generatsiya
```bash
pip install pillow numpy scipy   # + ffmpeg (libvpx-vp9)
python3 src/extract.py src/sladus_original.png src/sladus_logo.png
python3 src/sprites.py
PYTHONPATH=src python3 src/stickers.py            # hammasi
PYTHONPATH=src python3 src/stickers.py 02_wave    # bittasi
```
Yangi yozuvli stiker qo'shish: `src/stickers.py` dagi `ALL` ga `caption_sticker('Matn!')` qo'shing.
