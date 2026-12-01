# timeline.json dan: SRT subtitrlar + ElevenLabs hujjati + audio aralashtirish skripti
import json, os, re
from narration import N
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/out'
tl = json.load(open(f'{OUT}/timeline.json'))
tc = lambda s: f"{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(round((s % 1) * 1000)):03d}"
mm = lambda s: f"{int(s // 60)}:{int(s % 60):02d}"
words = lambda t: len(re.findall(r"\S+", t))
RATE = {'uz': 2.2, 'ru': 2.6, 'en': 2.7}  # so'z/soniya (taxminiy)

for lg in ('uz', 'ru', 'en'):
    n = 0; srt = []
    for t in tl:
        text = N[t['id']][lg]; sents = re.split(r'(?<=[.!?…])\s+', text)
        total = sum(words(s) for s in sents); a = t['start'] + 0.5; span = max(1.0, t['dur'] - 1.0); cur = a
        for s in sents:
            d = span * words(s) / total; n += 1
            srt.append(f"{n}\n{tc(cur)} --> {tc(cur + d - .05)}\n{s}\n"); cur += d
    open(f'{OUT}/subtitles-{lg}.srt', 'w').write('\n'.join(srt))

def table(lg):
    rows = ["| № | Vaqt | Sahna | So'z | Ovoz ~ | Sahna uzunligi |", "|---|---|---|---|---|---|"]
    for i, t in enumerate(tl):
        w = words(N[t['id']][lg]); est = w / RATE[lg]
        flag = '' if est <= t['dur'] - 0.8 else ' ⚠️ uzun'
        rows.append(f"| {i} | {mm(t['start'])}–{mm(t['start'] + t['dur'])} | {t['step']} | {w} | {est:.0f}s{flag} | {t['dur']:.0f}s |")
    return '\n'.join(rows)

def script(lg):
    return '\n\n'.join(f"**[{mm(t['start'])}] {i:02d} · {t['step']}** — `{t['id']}`\n\n{N[t['id']][lg]}" for i, t in enumerate(tl))

md = f"""# Navbat reklama videosi — ovoz berish (ElevenLabs)

Video: **{mm(sum(t['dur'] for t in tl))}** daqiqa, 1080×1920 (vertikal 9:16), {len(tl)} ta sahna. Ovozsiz tayyorlangan — quyidagi matnlar sahnalar vaqtiga moslab yozilgan.

## 1. Ovoz (Voice Design) uchun prompt
ElevenLabs → *Voice Design* → quyidagini kiriting (inglizcha prompt eng yaxshi ishlaydi):

**Erkak ovozi (tavsiya):**
```
A warm, confident adult male voice in his early 30s, a native Uzbek speaker with a clean, neutral Tashkent accent. Friendly, upbeat and trustworthy, like the narrator of a premium tech-startup commercial. Medium-low pitch, smooth and clear diction, natural smile in the voice, moderate-fast pace with short confident pauses. Studio-quality, close-mic, no background noise, no echo.
```
**Ayol ovozi (muqobil):**
```
A bright, warm and elegant adult female voice in her late 20s, a native Uzbek speaker with a clean Tashkent accent. Friendly, modern and professional, like the voice of a premium mobile-app commercial. Medium pitch, crisp diction, gentle smile in the voice, lively but relaxed pace with natural short pauses. Studio-quality, close-mic, no noise.
```
Preview matni sifatida 1-sahna matnidan foydalaning, keyin ovozni saqlang.

## 2. Model va sozlamalar
| Sozlama | Qiymat |
|---|---|
| Model | **Eleven v3** (o'zbek tilini qo'llaydi). Agar tarifingizda o'zbek tili chiqmasa — pastdagi **rus** matnidan foydalaning (Multilingual v2 / Flash v2.5) |
| Language | Uzbek (yoki Auto detect) |
| Stability | **40–50%** (jonli, ifodali; juda yuqori bo'lsa robotga o'xshaydi) |
| Similarity / Clarity | **75%** |
| Style exaggeration | **20–30%** |
| Speaker boost | Yoqilgan |
| Speed | **1.0** (ovoz sahnadan uzun chiqsa 1.05–1.1 gacha oshiring) |
| Format | MP3 44.1kHz 128kbps yoki PCM/WAV |

## 3. Talaffuz va uslub bo'yicha maslahatlar
- Brend: **Navbat** → «nav-BAT» (urg'u oxirgi bo'g'inda). **@navbatm_bot** → matnda «navbatm bot» deb yozish ham mumkin; agar noto'g'ri o'qilsa: «navbat-em bot».
- «Telegram», «Pro», «Stars» so'zlari lotinda qoladi — o'qilishi yaxshi.
- Eleven v3 da ohang uchun teglar ishlatish mumkin: `[warmly]`, `[excited]`, `[calm]`, `[pause]`. Masalan 1-sahna boshiga `[warmly]`, oxirgi sahnaga `[excited]` qo'shing.
- Har bir sahnani **alohida** generatsiya qiling va fayllarni `s00_intro.mp3`, `s01_bot.mp3` … tarzida nomlang — keyin `mix_voice.py` ularni avtomatik vaqtiga qo'yadi.
- Ovoz sahnadan uzun chiqsa: tezlikni oshiring yoki matnni qisqartiring; qisqa chiqsa — hech narsa qilmang (sahna oxirida jimlik qoladi).

## 4. Sahnalar jadvali (O'zbek)
{table('uz')}

## 5. To'liq matn (O'zbek) — asosiy
{script('uz')}

## 6. Rus tilidagi variant
{table('ru')}

{script('ru')}

## 7. Ingliz tilidagi variant
{table('en')}

{script('en')}

## 8. Fon musiqasi uchun prompt (ElevenLabs Music, ixtiyoriy)
```
Modern, uplifting corporate technology background music for a mobile app promo video. About 108 BPM, soft warm synth pads, light plucky arpeggios, gentle electronic percussion and a subtle bass. Positive, confident and clean, builds slightly in the middle and resolves at the end. Instrumental only, no vocals, mixes well under a voiceover, 4 minutes 20 seconds.
```
Musiqani voice-overdan **−18…−22 dB** pastroq qo'ying (`mix_voice.py --music` buni avtomatik qiladi).

## 9. Videoga ovozni qo'shish
```bash
# 15 ta mp3 (s00_intro.mp3 … s14_outro.mp3) bitta papkada bo'lsa:
python3 promo/mix_voice.py voice/ out/navbat-promo.mp4 out/navbat-promo-uz.mp4  [--music music.mp3]
```
Subtitrlar: `subtitles-uz.srt`, `subtitles-ru.srt`, `subtitles-en.srt` (Instagram/YouTube/TikTok ga yuklashda «Upload captions» orqali).
"""
open(f'{OUT}/ELEVENLABS-OVOZ.md', 'w').write(md)
print('docs ok')
