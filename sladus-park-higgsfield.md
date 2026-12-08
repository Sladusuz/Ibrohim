# SLADUS PARK — Higgsfield AI uchun tayyor promptlar (30 soniya, 9:16)

## ISHLASH TARTIBI (o'qib chiqing)

Higgsfield'da 30 soniyalik videoni bitta promptdan chiqarib bo'lmaydi: bitta klip odatda 5–10 soniya bo'ladi.
To'g'ri yo'l: **6 ta klip × 5 soniya = 30 soniya**, keyin ularni montajda birlashtirish.

**1-bosqich — Kadr rasmlari (Image).** Har bir klip uchun avval boshlang'ich kadr rasmi yaratiladi.
- Higgsfield **Image** bo'limiga kiring. Mahsulotni aniq ko'chiradigan modelni tanlang (Nano Banana, Seedream yoki Soul).
- **Mahsulot rasmingizni reference sifatida yuklang** (har safar).
- O'lcham: **9:16**. Quyidagi "KADR RASMI" promptini qo'ying.
- 4 ta variant chiqaring va eng to'g'risini tanlang: logo buzilmagan, sharik oq, o'ramda 2 ta sharik.

**2-bosqich — Video (Image-to-Video).** Tanlangan rasmdan klip yaratiladi.
- Higgsfield **Video** bo'limida tanlangan rasmni **start frame** qiling.
- Model: Kling (2.5 / 3), Veo 3.1 yoki Seedance. Mahsulot yaqin planlari uchun Kling ishonchliroq.
- Davomiylik: **5 s**, nisbat: **9:16**. "VIDEO" promptini qo'ying.
- Negative prompt maydoni bo'lsa, pastdagi NEGATIVE matnini qo'ying.
- Veo kabi ovoz chiqaradigan model tanlansa, promptda "no dialogue, no voice" turibdi. Eng xavfsiz yo'l esa videoni ovozsiz chiqarib, musiqani montajda qo'shish.

**3-bosqich — Montaj (CapCut / Premiere).**
- 6 ta klipni ketma-ket qo'ying, o'tishlarga 6–8 kadrli yumshoq "dissolve" qo'shing.
- Orkestr ertak musiqasini qo'shing (vokalsiz). Ovoz effektlari: o'ram shitirlashi, qarsillash, sehrli yaltirash.
- 4K kerak bo'lsa, Higgsfield **Upscale** yoki Topaz bilan kattalashtiring, eksport: 24 fps.

**Qoida:** ko'plab variant chiqaring va faqat mahsulot 100% to'g'ri chiqqanini oling. Har kadrda 2 ta sharik, oq qobiq va o'zgarmagan logo bo'lishi shart.

---

## QAHRAMONLAR VA MAHSULOT TA'RIFI
Bu matn promptlarning ichiga allaqachon kiritilgan, alohida qo'yish shart emas.

- **Penguin:** chubby baby penguin, glossy black back, white belly, big blue eyes, orange beak and feet
- **Lamb:** fluffy white curly-wool lamb, pink inner ears, big blue eyes, holding a small red heart
- **Kitten:** white kitten with a pink bow on its head, big blue eyes, pink paw pads
- **Ball:** round, smooth satin WHITE glaze outside; inside a brown crunchy porous crisp core
- **Wrapper:** transparent flow-pack with crimped ends, printed cartoon animal and orange ribbon, contains exactly two balls

---

## KLIP 1 — Sehrli park (0:00–0:05)

**KADR RASMI (image prompt):**
```
Vertical 9:16 cinematic still, premium 3D animated feature-film style. A magical fantasy candy park seen from above through soft pink-gold clouds: rolling green hills, lollipop-shaped trees, glittering pastel flowers, a winding path leading to a grand arched gate made of flowers and orange-red ribbons. At the gate stand three adorable characters matching the reference wrapper art: a chubby baby penguin with glossy black back, white belly, big blue eyes and orange beak; a fluffy white curly-wool lamb with big blue eyes holding a small red heart; a white kitten with a pink bow and big blue eyes. Golden hour light, soft volumetric haze, warm joyful mood, highly detailed, no text.
```

**VIDEO:**
```
Smooth cinematic drone descent through soft clouds toward the magical candy park, then the flower-and-ribbon gate glows and opens. The baby penguin, the fluffy lamb and the white kitten run happily through the gate toward the camera, camera dollies backward in front of them. Gentle wind moves flowers and grass, sparkles float in the air. Premium 3D animation, consistent characters, smooth motion, golden hour. No dialogue, no voice, no text.
```
Kamera (agar preset bor bo'lsa): **FPV Drone / Crane Down → Dolly Out**

---

## KLIP 2 — Topilma (0:05–0:10)

**KADR RASMI:**
```
Vertical 9:16 cinematic still, premium 3D animated style. In a magical candy park, the baby penguin, the fluffy white lamb holding a red heart and the white kitten with a pink bow stand side by side, seen from behind over their shoulders, looking at a glowing clearing between colorful candy trees. On a mossy pedestal in god-rays of warm golden light stands the exact SLADUS PARK cardboard box from the reference image: sky-blue top, green meadow sides, red and white "Sladus PARK" logo, animal illustrations. Floating dust sparkles, magical atmosphere, highly detailed, packaging reproduced exactly.
```

**VIDEO:**
```
The three animal characters walk slowly toward the glowing light, stop, turn to look at each other with wide surprised eyes, then step closer to the SLADUS PARK box shining in golden god-rays. Their faces show amazement and excitement through expressions and body language only, paws raised to cheeks. Slow push-in camera. The box stays perfectly unchanged, logo sharp and readable. Premium 3D animation. No dialogue, no voice, no lip movement, no added text.
```
Kamera: **Dolly In (slow)**

---

## KLIP 3 — O'ram ochiladi, 2 ta sharik (0:10–0:15)

**KADR RASMI:**
```
Vertical 9:16 photorealistic macro product shot. A single transparent SLADUS PARK individual wrapper with crimped ends and the cute lamb print with orange ribbon, exactly as in the reference, lying on a glossy green leaf, one end freshly torn open. Exactly two round candy balls with smooth satin white glaze are rolling out side by side, both fully visible. Soft warm studio rim light, magical bokeh sparkles in background, shallow depth of field, premium food photography. Exactly two balls, no other candies.
```

**VIDEO:**
```
Macro slow motion: the transparent wrapper opens and exactly two smooth white glazed balls roll out gently side by side and stop on the leaf. The camera slowly orbits as one ball rotates toward the lens, a soft highlight glides across its satin white surface. Only two balls in the entire shot, they keep their round shape and white color. Photorealistic premium food commercial, shallow depth of field. No text.
```
Kamera: **Macro / Orbit (slow)**

---

## KLIP 4 — Ichidagi sehr (qarsildoq yadro) (0:15–0:20)

**KADR RASMI:**
```
Vertical 9:16 photorealistic extreme macro. One round candy ball cut exactly in half on a glossy surface: a thin smooth white glaze shell surrounding a brown crunchy porous crisp core with visible airy texture, a few tiny crumbs around. Next to it one whole white glazed ball. Exactly two pieces of product: one whole ball and one halved ball. Warm studio lighting, magical golden sparkles in soft bokeh background, ultra-detailed texture, premium confectionery advertising.
```

**VIDEO:**
```
Extreme macro slow motion: the white glazed ball splits cleanly into two halves, revealing the brown crunchy porous crisp core, tiny crumbs fall softly. Slow focus pull across the crunchy texture, warm golden sparkles drift in the background. The exterior stays white, the core stays brown. Photorealistic premium food commercial. No text.
```
Kamera: **Macro Push-In / Rack Focus**

---

## KLIP 5 — Baxt (0:20–0:25)

**KADR RASMI:**
```
Vertical 9:16 cinematic still, premium 3D animated style. In the magical candy park, the baby penguin, the fluffy white lamb and the white kitten with a pink bow are each holding one round white glazed candy ball, eyes closed in blissful happy smiles after tasting it. Behind them flowers bloom and colorful sparkles in red, cream and green fill the air. Golden hour, joyful mood, consistent character design, highly detailed, no text.
```

**VIDEO:**
```
The three characters take a bite of the white candy balls, their eyes widen with delight, then they celebrate: the penguin does a joyful spin on one foot, the lamb claps its front hooves, the kitten bounces in happy hops. The magical park lights up, flowers bloom and red, cream and green sparkles rain down. Camera slowly orbits around them. Premium 3D animation, consistent characters, smooth motion. Mouths only smile and chew, no talking, no dialogue, no text.
```
Kamera: **360 Orbit / Arc**

---

## KLIP 6 — Final packshot (0:25–0:30)

**KADR RASMI:**
```
Vertical 9:16 premium studio product packshot. The exact SLADUS PARK cardboard box from the reference stands in the center, front-facing, logo sharp and readable, packaging colors and illustrations unchanged. Around it, individual transparent wrappers with penguin, lamb, kitten and dalmatian prints are fanned elegantly. In the foreground on a glossy surface exactly two candy balls: one whole white glazed ball and one cut in half showing the brown crunchy crisp core. Behind the box the cute 3D baby penguin, fluffy lamb and white kitten peek out smiling and waving. Seamless warm cream background with soft red gradient, professional softbox lighting, realistic reflections, premium food photography, clean composition, no extra text.
```

**VIDEO:**
```
Very slow subtle push-in toward the SLADUS PARK box. The three characters behind the box smile and wave gently, a soft sparkle glints across the logo. The product, packaging, logo and the two candy balls stay completely still and unchanged. The final second holds a steady frame. Premium studio commercial lighting. No dialogue, no voice, no added text.
```
Kamera: **Static / Slow Dolly In**
Maslahat: oxirgi 2 soniyani montajda "freeze frame" qilib uzaytiring.

---

## NEGATIVE PROMPT (har bir klipga)
```
dialogue, talking, speech, voiceover, lip sync, singing, subtitles, captions, extra text, watermark, altered logo, misspelled logo, redesigned packaging, wrong box colors, brown balls, dark chocolate exterior, more than two balls, three balls, extra candies, deformed balls, melting, inconsistent characters, extra limbs, distorted faces, creepy, morphing, warping, flicker, jitter, blurry, low quality, 2D flat
```

---

## TEKSHIRUV RO'YXATI
- [ ] Logo, quti va o'ramlar asl rasm bilan bir xil
- [ ] O'ramda aniq 2 ta sharik bor, tashqi qobiq oq
- [ ] Kesilgan sharik ichi jigarrang va qarsildoq
- [ ] Qahramonlar barcha kliplarda bir xil ko'rinishda
- [ ] Gapirish, so'z va qo'shimcha matn yo'q
- [ ] Jami 30 soniya, 9:16, oxirgi kadr kamida 2–3 soniya turadi
