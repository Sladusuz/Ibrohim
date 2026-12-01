# Videoning fon, telefon ramkasi, soya va progress chiziqlarini yaratadi (PIL)
from PIL import Image, ImageDraw, ImageFilter
import os
OUT = os.path.join(os.path.dirname(__file__), 'out', 'assets'); os.makedirs(OUT, exist_ok=True)
W, H = 1080, 1920
PW, PH, PX, PY, R = 720, 1558, 180, 235, 66   # telefon ekrani

# 1) Fon: qora-ko'k gradient + aurora dog'lari
bg = Image.new('RGB', (W // 4, H // 4), (7, 8, 15)); d = ImageDraw.Draw(bg)
for (cx, cy, r, c) in [(60, 40, 190, (110, 78, 255)), (230, 190, 170, (47, 140, 255)), (40, 430, 200, (20, 207, 192)), (250, 440, 140, (255, 95, 162))]:
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=c)
bg = bg.filter(ImageFilter.GaussianBlur(46)).resize((W, H), Image.LANCZOS)
dark = Image.new('RGB', (W, H), (7, 8, 15)); bg = Image.blend(dark, bg, 0.62); bg.save(f'{OUT}/bg.png')

# 2) Yumaloq burchakli niqob (ekran)
m = Image.new('L', (PW * 2, PH * 2), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, PW * 2 - 1, PH * 2 - 1), R * 2, fill=255)
m.resize((PW, PH), Image.LANCZOS).save(f'{OUT}/mask.png')

# 3) Soya
sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((PX - 14, PY + 26, PX + PW + 14, PY + PH + 46), R + 26, fill=(0, 0, 0, 190))
sh.filter(ImageFilter.GaussianBlur(34)).save(f'{OUT}/shadow.png')

# 4) Ramka (bezel) + dinamik orol
ring = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0)); g = ImageDraw.Draw(ring)
b = 17  # ramka qalinligi
g.rounded_rectangle(((PX - b) * 2, (PY - b) * 2, (PX + PW + b) * 2, (PY + PH + b) * 2), (R + b) * 2, fill=(14, 15, 22, 255))
g.rounded_rectangle(((PX - b) * 2 + 4, (PY - b) * 2 + 4, (PX + PW + b) * 2 - 4, (PY + PH + b) * 2 - 4), (R + b) * 2 - 4, outline=(78, 82, 110, 255), width=4)
g.rounded_rectangle((PX * 2, PY * 2, (PX + PW) * 2, (PY + PH) * 2), R * 2, fill=(0, 0, 0, 0))
# ekran ichi shaffof bo'lishi uchun: ramka-ichki teshikni qayta ochish
hole = Image.new('L', ring.size, 0); ImageDraw.Draw(hole).rounded_rectangle((PX * 2, PY * 2, (PX + PW) * 2, (PY + PH) * 2), R * 2, fill=255)
alpha = ring.getchannel('A'); alpha = Image.composite(Image.new('L', ring.size, 0), alpha, hole); ring.putalpha(alpha)
g = ImageDraw.Draw(ring); iw, ih = 150, 40
g.rounded_rectangle(((PX + PW // 2 - iw // 2) * 2, (PY + 16) * 2, (PX + PW // 2 + iw // 2) * 2, (PY + 16 + ih) * 2), ih, fill=(5, 5, 8, 255))
ring.resize((W, H), Image.LANCZOS).save(f'{OUT}/ring.png')

# 5) Progress chizig'i
bar = Image.new('RGBA', (W, 8), (0, 0, 0, 0)); bd = ImageDraw.Draw(bar)
for x in range(W):
    t = x / W; bd.line((x, 0, x, 8), fill=(int(122 + (20 - 122) * t), int(92 + (207 - 92) * t), int(255 + (192 - 255) * t), 255))
bar.save(f'{OUT}/bar.png')
print('assets ok')
