"""Sladus full chat pack: Rixos-style minimal phrases, faster bouncy animation, line icons, small logo."""
import math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from engine import (C, NF, render, draw_logo, logo_matrix, seg, ease_out, ease_in, ease_in_out,
                    ease_out_back, elastic, finish, T, S, Rot, about)

FONT = os.path.join(os.path.dirname(__file__), 'fonts', 'PTSerif-Bold-full.ttf')
EMOJI = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
INK = (60, 50, 135)
def blank(): return Image.new('RGBA', (C, C), (0, 0, 0, 0))

def paste_local(dst, src, M):
    """affine paste, but only rasterise the destination bbox (fast)."""
    w, h = src.size
    pts = M @ np.array([[0, w, w, 0], [0, 0, h, h], [1, 1, 1, 1.0]])
    x0, y0 = int(math.floor(pts[0].min())) - 2, int(math.floor(pts[1].min())) - 2
    x1, y1 = int(math.ceil(pts[0].max())) + 2, int(math.ceil(pts[1].max())) + 2
    x0c, y0c, x1c, y1c = max(x0, 0), max(y0, 0), min(x1, dst.width), min(y1, dst.height)
    if x1c <= x0c or y1c <= y0c or abs(np.linalg.det(M[:2, :2])) < 1e-4: return
    inv = np.linalg.inv(np.array([[1, 0, -x0c], [0, 1, -y0c], [0, 0, 1.0]]) @ M)
    tile = src.transform((x1c - x0c, y1c - y0c), Image.AFFINE, data=tuple(inv[:2].ravel()), resample=Image.BICUBIC)
    dst.alpha_composite(tile, (x0c, y0c))

# ---------- line-art icons from emoji ----------
_ICON = {}
def line_icon(ch, size=200, thr=60):
    key = (ch, size)
    if key in _ICON: return _ICON[key]
    f = ImageFont.truetype(EMOJI, 109)
    im = Image.new('RGBA', (170, 160), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((15, 10), ch, font=f, embedded_color=True)
    im = im.crop(im.getbbox())
    sc = size / max(im.size)
    im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.LANCZOS)
    pad = 8
    big = Image.new('RGBA', (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0)); big.alpha_composite(im, (pad, pad))
    a = np.asarray(big).astype(float); al = a[..., 3] / 255
    lum = (a[..., :3] @ [0.3, 0.59, 0.11]) * al + 255 * (1 - al)
    lum = nd.gaussian_filter(lum, 1.0)
    g = np.hypot(nd.sobel(lum, 1), nd.sobel(lum, 0))
    line = np.clip((g - thr) / 160, 0, 1)
    line = nd.grey_dilation(line, size=(3, 3))
    line = nd.gaussian_filter(line, 0.6).clip(0, 1) ** 0.8
    out = np.dstack([np.full_like(line, INK[0]), np.full_like(line, INK[1]), np.full_like(line, INK[2]), line * 255])
    res = Image.fromarray(out.astype(np.uint8), 'RGBA')
    _ICON[key] = res
    return res

# ---------- text as per-letter sprites ----------
class Block:
    """lines: str or (str, rel_size). Auto-fits into max_w x max_h."""
    def __init__(self, lines, max_w=920, max_h=400, base=130):
        lines = [l if isinstance(l, tuple) else (l, 1.0) for l in lines]
        size = base
        while True:
            fs = [ImageFont.truetype(FONT, max(10, int(size * r))) for _, r in lines]
            widths = [f.getlength(t) for f, (t, _) in zip(fs, lines)]
            lhs = [f.size * 1.1 for f in fs]
            if (max(widths) <= max_w and sum(lhs) <= max_h) or size < 40: break
            size -= 4
        self.size = size
        self.h = sum(lhs)
        self.chars = []
        idx = 0; y = 0.0
        for (line, _), f, w, lh in zip(lines, fs, widths, lhs):
            asc, desc = f.getmetrics()
            x = -w / 2
            base_y = y + asc * 0.92
            for k, ch in enumerate(line):
                adv = f.getlength(line[:k + 1]) - f.getlength(line[:k])
                if ch != ' ':
                    sw = max(1, round(f.size * 0.013))     # slightly bolder strokes
                    pad = 6 + sw
                    im = Image.new('RGBA', (int(adv + 2 * pad + f.size * 0.3), asc + desc + 2 * pad), (0, 0, 0, 0))
                    ImageDraw.Draw(im).text((pad, pad), ch, font=f, fill=INK + (255,), stroke_width=sw, stroke_fill=INK + (255,))
                    self.chars.append(dict(im=im, x=x - pad, y=base_y - asc - pad, cx=x + adv / 2, by=base_y, i=idx))
                    idx += 1
                x += adv
            y += lh
        self.n = idx

# ---------- icon motions ----------
def icon_motion(kind, t):
    """returns rot, dx, dy, sx, sy for continuous action (t in loop)."""
    w = 2 * math.pi * t
    if kind == 'wave':   return 18 * math.sin(w * 4), 0, 0, 1, 1
    if kind == 'shake':  return 0, 12 * math.sin(w * 6), 0, 1, 1
    if kind == 'nod':    return 0, 0, -14 * abs(math.sin(w * 3)), 1, 1
    if kind == 'pulse':  s = 1 + 0.09 * max(0, math.sin(w * 4)) ** 2; return 0, 0, 0, s, s
    if kind == 'tilt':   return 12 * math.sin(w * 2), 0, 0, 1, 1
    if kind == 'pray':   s = 1 + 0.06 * math.sin(w * 3); return 0, 0, -8 * math.sin(w * 3), s, s
    if kind == 'jump':   b = abs(math.sin(w * 3)); return 0, 0, -26 * b, 1 + 0.06 * (1 - b), 1 - 0.06 * (1 - b)
    return 0, 0, 0, 1, 1

# ---------- sticker ----------
def best_wrap(lines, max_w=920, max_h=600, base=190):
    """re-wrap plain-text lines into 1-3 lines giving the largest font size."""
    if any(isinstance(l, tuple) for l in lines): return lines
    words = ' '.join(lines).split()
    import itertools
    best, best_sz = lines, -1
    for nl in range(1, min(3, len(words)) + 1):
        for cuts in itertools.combinations(range(1, len(words)), nl - 1):
            idx = (0,) + cuts + (len(words),)
            cand = [' '.join(words[a:b]) for a, b in zip(idx, idx[1:])]
            if any(len(c) <= 2 for c in cand): continue
            sz = Block(cand, max_w, max_h, base).size
            # prefer fewer lines on ties; slight penalty for very unbalanced
            if sz > best_sz + 2: best, best_sz = cand, sz
    return best

def make(lines, icon=None, motion='pulse', base=130, style=None):
    if icon is None: lines = best_wrap(lines, base=base)
    blk = Block(lines, base=base, max_h=330 if icon else 600)
    ic = (color_icon(icon, 230) if style == 'real' else line_icon(icon, 215)) if icon else None
    ic_h = ic.height if ic else 0
    gap = 34
    logo_h = 0.36 * 240
    total = (ic_h + gap if ic else 0) + blk.h + 46 + logo_h
    top = (C - total) / 2
    ic_cy = top + ic_h / 2
    txt_top = top + (ic_h + gap if ic else 0)
    logo_y = txt_top + blk.h + 46 + logo_h / 2
    n = blk.n
    stag = min(0.012, 0.22 / max(n, 1))
    def fn(t, fi):
        out = blank(); icl = blank(); txl = blank()
        # exit (0.9..1.0): letters fly up & fade, staggered
        if ic:
            pin = seg(t, 0.0, 0.16)
            sc_in = elastic(pin, 0.4) if pin < 1 else 1.0
            pout = seg(t, 0.9, 0.98)
            sc = sc_in * (1 - ease_in(pout))
            rot, dx, dy, sx, sy = icon_motion(motion, seg(t, 0.12, 0.9) * 0.78)
            if sc > 0.01:
                M = T(C / 2 + dx, ic_cy + dy + ic_h / 2) @ Rot(rot) @ S(sc * sx, sc * sy) @ T(-ic.width / 2, -ic.height)
                paste_local(icl, ic, M)
        for c in blk.chars:
            k = c['i']
            u = seg(t, 0.03 + k * stag, 0.03 + k * stag + 0.11)
            if u <= 0: continue
            e = ease_out_back(u, 2.2)
            dy = -90 * (1 - e)
            land = seg(t, 0.03 + k * stag + 0.08, 0.03 + k * stag + 0.15)
            sq = 0.12 * math.sin(math.pi * land) if 0 < land < 1 else 0
            # ripple at mid-loop
            r = seg(t, 0.5 + k * 0.006, 0.5 + k * 0.006 + 0.07)
            dy += -16 * math.sin(math.pi * r) if 0 < r < 1 else 0
            v = seg(t, 0.9 + k * stag * 0.4, 0.9 + k * stag * 0.4 + 0.06)
            dy += -60 * ease_in(v)
            alpha = min(1, u * 3) * (1 - v)
            if alpha <= 0.01: continue
            s_y, s_x = 1 - sq, 1 + sq
            M = T(C / 2, txt_top) @ T(0, dy) @ about(c['cx'], c['by'], S(s_x, s_y)) @ T(c['x'], c['y'])
            im = c['im'] if alpha >= 0.999 else _fade(c['im'], alpha)
            paste_local(txl, im, M)
        lp = seg(t, 0.0, 0.12)
        ls = 0.36 * (0.85 + 0.15 * ease_out_back(lp, 3)) if lp < 1 else 0.36
        lgl = blank(); draw_logo(lgl, logo_matrix(scale=ls, cy=logo_y))
        if style is None:
            for l in (icl, txl, lgl): out.alpha_composite(l)
        else:
            import styles
            out.alpha_composite(styles.soft_shadow(icl) if style == 'real' else styles.premium(icl))
            out.alpha_composite(styles.realistic(txl) if style == 'real' else (styles.gold(txl) if style == 'gold' else styles.premium(txl)))
            out.alpha_composite(styles.soft_shadow(lgl))
        return finish(out)
    return fn

_CICON = {}
def color_icon(ch, size=230):
    if (ch, size) in _CICON: return _CICON[(ch, size)]
    f = ImageFont.truetype(EMOJI, 109)
    im = Image.new('RGBA', (170, 160), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((15, 10), ch, font=f, embedded_color=True)
    im = im.crop(im.getbbox())
    sc = size / max(im.size)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    _CICON[(ch, size)] = im
    return im

def _fade(im, a):
    r, g, b, al = im.split(); al = al.point(lambda v: int(v * a)); return Image.merge('RGBA', (r, g, b, al))

def logo_sticker():
    from engine import SPR
    def fn(t, fi):
        out = blank()
        L = []
        for k in range(7):
            u = seg(t, 0.02 + k * 0.03, 0.2 + k * 0.03)
            ripple = seg(t, 0.5 + k * 0.03, 0.62 + k * 0.03)
            v = seg(t, 0.9 + k * 0.01, 0.97 + k * 0.01)
            sc = elastic(u, 0.4) * (1 - ease_in(v))
            dy = -40 * math.sin(math.pi * ripple) if 0 < ripple < 1 else 0
            L.append({'sx': sc, 'sy': sc, 'dy': dy} if sc > 0.01 else {'hide': 1})
        draw_logo(out, logo_matrix(scale=0.95), L)
        import styles
        return finish(styles.soft_shadow(out, op=0.25, blur=14, dy=14))
    return fn

def phone(num):
    f = ImageFont.truetype(FONT, 100)
    w = f.getlength(num)
    def fn(t, fi):
        out = blank(); d = ImageDraw.Draw(out)
        draw_logo(out, logo_matrix(scale=0.3, cy=640))
        shown = int(round(seg(t, 0.02, 0.3) * len(num)))
        a = 1 - ease_in(seg(t, 0.92, 1.0))
        x = (C - w) / 2
        for k, ch in enumerate(num[:shown]):
            cw = f.getlength(num[:k + 1]) - f.getlength(num[:k])
            pop = seg(t, 0.02 + k / len(num) * 0.28, 0.02 + k / len(num) * 0.28 + 0.05)
            dy = -24 * math.sin(math.pi * pop) if pop < 1 else 0
            d.text((x, 450 + dy), ch, font=f, fill=INK + (int(255 * a),), stroke_width=2, stroke_fill=INK + (int(255 * a),))
            x += cw
        import styles
        out = styles.gold(out)
        return finish(out)
    return fn

A = "’"   # typographic apostrophe for o' g'
PH = [
 ('01_assalomu_alaykum', ['Assalomu', 'alaykum'], '👋', 'wave'),
 ('02_va_alaykum_assalom', ['Va alaykum', 'assalom'], '🤝', 'shake'),
 ('03_yaxshimisiz', ['Yaxshimisiz?'], '😊', 'tilt'),
 ('04_sog_salomatmisiz', [f'Sog{A}-salomatmisiz?'], '🙂', 'nod'),
 ('05_rahmat', ['Rahmat'], '🙏', 'pray'),
 ('06_katta_rahmat', ['Katta rahmat!'], '❤', 'pulse'),
 ('07_sizga_ham', ['Sizga ham'], '😊', 'nod'),
 ('08_arzimaydi', ['Arzimaydi'], '✊', 'nod'),
 ('09_insha_alloh', ['Insha Alloh'], '🤲', 'pray'),
 ('10_ma_sha_alloh', ['Ma sha Alloh'], None, None),
 ('11_alhamdulillah', ['Alhamdulillah'], '🤲', 'pray'),
 ('12_barakalloh', ['Barakalloh'], None, None),
 ('13_alloh_rozi_bolsin', ['Alloh rozi', f'bo{A}lsin'], '🤲', 'pray'),
 ('14_juma_muborak', ['Juma muborak', f'bo{A}lsin'], '🕌', 'pulse'),
 ('15_bayramingiz_muborak', ['Bayramingiz', f'muborak bo{A}lsin!'], '🌙', 'tilt'),
 ('16_xayrlarga_vasila', ['Xayrlarga vasila', 'qilsin'], None, None),
 ('17_duolaringizda', ['Duolaringizda', 'bizni ham', 'eslab turing'], '🤲', 'pray'),
 ('18_omin', ['Omin!'], None, None),
 ('19_allohumma_omin', ['Allohumma', 'omin'], '🤲', 'pray'),
 ('20_nasib_qilsa', ['Nasib qilsa,', 'Insha Alloh'], '☝', 'nod'),
 ('21_alloh_xayrli_qilsin', ['Alloh xayrli', 'qilsin'], '🤲', 'pray'),
 ('22_alloh_kifoya_qilsin', ['Alloh kifoya', 'qilsin'], '☝', 'nod'),
 ('23_qabul_qilsin', ['Alloh dargohida', 'qabul qilsin!'], None, None),
 ('24_subhanalloh', ['Subhanalloh'], None, None),
 ('25_astagfirulloh', [f'Astag{A}firulloh'], None, None),
 ('26_inna_lillahi', ['Inna lillahi', 'va inna ilayhi', f'roji{A}un'], None, None),
 ('27_xavotirga_orin_yoq', ['Xavotirga', f'o{A}rin yo{A}q'], '👌', 'jump'),
 ('28_gap_yoq_zor', [f'Gap yo{A}q,', f'zo{A}r!'], '👍', 'jump'),
 ('29_xop_boladi', [f'Xo{A}p bo{A}ladi'], '👌', 'nod'),
 ('30_albatta', ['Albatta'], '☝', 'nod'),
 ('31_maqul', [f'Ma{A}qul'], '🤝', 'shake'),
 ('32_roziman', ['Roziman'], '👍', 'jump'),
 ('33_labbay', ['Labbay'], '👂', 'tilt'),
 ('34_tushunmadim', ['Tushunmadim'], '❓', 'tilt'),
 ('35_bilmadim_hayronman', ['Bilmadim,', 'hayronman'], '😕', 'nod'),
 ('36_jaa_galati', [f'Jaa, g{A}alati-ku'], '🤔', 'tilt'),
 ('37_afsuski_iloji_yoq', ['Afsuski,', f'iloji yo{A}q'], '😔', 'nod'),
 ('38_uzr_lekin', ['Uzr, lekin...'], '😅', 'tilt'),
 ('39_menga_uzrli', ['Menga uzrli'], '✋', 'shake'),
 ('40_majlisdaman', ['Majlisdaman'], '🔇', 'pulse'),
 ('41_kechirasiz', ['Kechirasiz'], '🙏', 'pray'),
 ('42_xayr', ['Xayr,', f'ko{A}rishguncha!'], '👋', 'wave'),
]
PH += [
 ('45_salom', ['Salom!'], '👋', 'wave'),
 ('46_yaxshi', ['Yaxshi!'], '👍', 'jump'),
 ('47_tushunarli', ['Tushunarli!'], '✅', 'pulse'),
 ('48_kelishdik', ['Kelishdik!'], '🤝', 'shake'),
 ('49_marhamat', ['Marhamat!'], '😊', 'nod'),
 ('50_bir_daqiqa', ['Bir daqiqa...'], '⏰', 'tilt'),
 ('51_buyurtma_qabul', ['Buyurtma', 'qabul qilindi!'], '✅', 'pulse'),
 ('52_buyurtma_yolga_chiqdi', ['Buyurtma', f'yo{A}lga chiqdi!'], '🚚', 'shake'),
 ('53_yoldamiz', [f'Yo{A}ldamiz!'], '🚚', 'shake'),
 ('54_ortildi', ['Ortildi!'], '📦', 'jump'),
 ('55_yetkazildi', ['Yetkazildi!'], '📦', 'jump'),
 ('56_topshirildi', ['Topshirildi!'], '📦', 'nod'),
 ('57_oldim', ['Oldim!'], '✅', 'pulse'),
 ('58_berdim', ['Berdim!'], '✅', 'pulse'),
 ('59_narxlarini_yuboring', ['Narxlarini', 'yuboring!'], '📄', 'tilt'),
 ('60_xayrli_kun', ['Xayrli kun!'], '☀', 'tilt'),
 ('61_salomat_boling', ['Salomat', f'bo{A}ling!'], '❤', 'pulse'),
 ('62_xop_rahmat', [f'Xo{A}p, rahmat!'], '❤', 'pulse'),
]
CYR = {
 '01_assalomu_alaykum': ['Ассалому', 'алайкум', ('ва раҳматуллоҳи', 0.62), ('ва баракотуҳ', 0.62)],
 '02_va_alaykum_assalom': ['Ва алайкум', 'ассалом', ('ва раҳматуллоҳи', 0.62), ('ва баракотуҳ', 0.62)],
 '03_yaxshimisiz': ['Яхшимисиз?'],
 '04_sog_salomatmisiz': [('Соғ-', 1.0), ('саломатмисиз?', 1.0)],
 '05_rahmat': ['Раҳмат'],
 '06_katta_rahmat': ['Катта раҳмат!'],
 '07_sizga_ham': ['Сизга ҳам'],
 '08_arzimaydi': ['Арзимайди'],
 '09_insha_alloh': ['Инша Аллоҳ'],
 '10_ma_sha_alloh': ['Ма ша Аллоҳ'],
 '11_alhamdulillah': ['Алҳамдулиллаҳ'],
 '12_barakalloh': ['Баракаллоҳ'],
 '13_alloh_rozi_bolsin': ['Аллоҳ рози', 'бўлсин'],
 '14_juma_muborak': ['Жума муборак', 'бўлсин'],
 '15_bayramingiz_muborak': ['Байрамингиз', 'муборак бўлсин!'],
 '16_xayrlarga_vasila': ['Хайрларга васила', 'қилсин'],
 '17_duolaringizda': ['Дуоларингизда', 'бизни ҳам', 'эслаб туринг'],
 '18_omin': ['Омийн!'],
 '19_allohumma_omin': ['Аллоҳумма', 'омийн'],
 '20_nasib_qilsa': ['Насиб қилса,', 'Инша Аллоҳ'],
 '21_alloh_xayrli_qilsin': ['Аллоҳ хайрли', 'қилсин'],
 '22_alloh_kifoya_qilsin': ['Аллоҳ кифоя', 'қилсин'],
 '23_qabul_qilsin': ['Аллоҳ даргоҳида', 'қабул қилсин!'],
 '24_subhanalloh': ['Субҳаналлоҳ'],
 '25_astagfirulloh': ['Астағфируллоҳ'],
 '26_inna_lillahi': ['Инна лиллаҳи', 'ва инна илайҳи', 'рожиъун'],
 '27_xavotirga_orin_yoq': ['Хавотирга', 'ўрин йўқ'],
 '28_gap_yoq_zor': ['Гап йўқ,', 'зўр!'],
 '29_xop_boladi': ['Хўп бўлади'],
 '30_albatta': ['Албатта'],
 '31_maqul': ['Маъқул'],
 '32_roziman': ['Розиман'],
 '33_labbay': ['Лаббай'],
 '34_tushunmadim': ['Тушунмадим'],
 '35_bilmadim_hayronman': ['Билмадим,', 'ҳайронман'],
 '36_jaa_galati': ['Жаа, ғалати-ку'],
 '37_afsuski_iloji_yoq': ['Афсуски,', 'иложи йўқ'],
 '38_uzr_lekin': ['Узр, лекин...'],
 '39_menga_uzrli': ['Менга узрли'],
 '40_majlisdaman': ['Мажлисдаман'],
 '41_kechirasiz': ['Кечирасиз'],
 '42_xayr': ['Хайр,', 'кўришгунча!'],
 '45_salom': ['Салом!'],
 '46_yaxshi': ['Яхши!'],
 '47_tushunarli': ['Тушунарли!'],
 '48_kelishdik': ['Келишдик!'],
 '49_marhamat': ['Марҳамат!'],
 '50_bir_daqiqa': ['Бир дақиқа...'],
 '51_buyurtma_qabul': ['Буюртма', 'қабул қилинди!'],
 '52_buyurtma_yolga_chiqdi': ['Буюртма', 'йўлга чиқди!'],
 '53_yoldamiz': ['Йўлдамиз!'],
 '54_ortildi': ['Ортилди!'],
 '55_yetkazildi': ['Етказилди!'],
 '56_topshirildi': ['Топширилди!'],
 '57_oldim': ['Олдим!'],
 '58_berdim': ['Бердим!'],
 '59_narxlarini_yuboring': ['Нархларини', 'юборинг!'],
 '60_xayrli_kun': ['Хайрли кун!'],
 '61_salomat_boling': ['Саломат', 'бўлинг!'],
 '62_xop_rahmat': ['Хўп, раҳмат!'],
}
assert set(CYR) == {k for k, *_ in PH}, set(k for k, *_ in PH) ^ set(CYR)
ALL = {k: make(CYR[k], None, None, base=190, style='gold') for k, l, ic, mo in PH}
ALL['43_telefon'] = phone('+998 99 880 99 90')
ALL['44_sladus_logo'] = logo_sticker()
ALL['63_telefon_2'] = phone('+998 33 880 88 80')
EMOJI_OF = {k: (ic or '✨') for k, l, ic, mo in PH}
EMOJI_OF.update({'63_telefon_2': '📞', '60_xayrli_kun': '☀️', '61_salomat_boling': '❤️', '62_xop_rahmat': '❤️', '43_telefon': '📞', '44_sladus_logo': '⭐', '10_ma_sha_alloh': '✨', '12_barakalloh': '🤲',
                 '16_xayrlarga_vasila': '🤲', '18_omin': '🤲', '23_qabul_qilsin': '🤲', '24_subhanalloh': '✨',
                 '25_astagfirulloh': '🤲', '26_inna_lillahi': '🖤', '06_katta_rahmat': '❤️', '22_alloh_kifoya_qilsin': '☝️',
                 '20_nasib_qilsa': '☝️', '30_albatta': '☝️', '39_menga_uzrli': '✋'})

if __name__ == '__main__':
    if sys.argv[1:2] == ['preview']:
        names = sys.argv[2:] or list(ALL)
        t = float(os.environ.get('PT', 0.6))
        cols = 6; rows = (len(names) + cols - 1) // cols
        sh = Image.new('RGBA', (220 * cols, 220 * rows), (255, 255, 255, 255))
        for k, n in enumerate(names):
            sh.alpha_composite(ALL[n](t, 0).resize((220, 220), Image.LANCZOS), ((k % cols) * 220, (k // cols) * 220))
        sh.save('build/packpreview.png')
    else:
        for n in (sys.argv[1:] or ALL):
            render(n, ALL[n], outdir='pack')
