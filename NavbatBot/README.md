# 📅 Navbat — Telegram Mini App (bron / navbat platformasi)

Biznes egalari xizmat, narx va ish vaqtini kiritadi — mijozlar kategoriya bo'yicha topib, bo'sh vaqtga bron qiladi.
Bot + Mini App + API bitta Node.js serverda ishlaydi (SQLite, tashqi servis shart emas).

## Imkoniyatlar
**Dizayn (v3):** premium «aurora» uslub — Inter shrifti, harakatlanuvchi fon, shisha kartalar, suzuvchi tab bar (siljuvchi indikator), bosqichma-bosqich paydo bo'lish animatsiyasi, parallax muqova, sanash animatsiyasi, konfeti, ripple, sheet'ni surib yopish, qorong'u/yorug' rejim.

**Mijoz:** 17 kategoriya · «hozir ochiq» va 4+ reyting filtri · bronni boshqa vaqtga **ko'chirish** · Google Kalendarga qo'shish · qidiruv · saralash (reyting / sharhlar / yangi) · xizmat → sana → bo'sh vaqt → bron · sevimlilar · bronni bekor qilish · ulashish havolasi · eslatma (1 soat oldin) · bordimi/yo'qmi so'rovi · 1–5 baho + izoh.

**Biznes egasi** (Profil → «Biznes rejimiga o'tish»; ilova har doim mijoz ko'rinishida ochiladi): bir nechta biznes · xizmatlar (narx, davomiylik) · haftalik ish vaqti + tanaffus · bayram/dam olish kunlarini yopish · ish joylari soni (parallel xizmat) · avtomatik/qo'lda tasdiqlash · bronlarni tasdiqlash / keldi / kelmadi / bekor · sharhlarga javob · statistika (daromad, kelmaganlar, mashhur xizmatlar) · yangi bron haqida Telegram xabari · **reklama** (Telegram Stars bilan, ro'yxat tepasiga).

**Reyting:** Bayes o'rtachasi `(yig'indi + 3.5·5)/(ovozlar + 5)` — baho yuqori **va** ovozlar ko'p bo'lsa yuqoriga chiqadi; 1 ta "5 yulduz" 100 ta "4.8" dan oshib ketmaydi. Reklama sotib olganlar har doim birinchi, «Reklama» belgisi bilan.

**Admin** (`ADMIN_IDS`): statistika, biznes/foydalanuvchini bloklash, qo'lda reklama berish.

## v2.0 yangiliklari
| Imkoniyat | Qisqacha |
|---|---|
| 👤 **Ustalar** | Har bir ustaning o'z jadvali va reytingi; mijoz ustani yoki «istalgan usta»ni tanlaydi |
| 📷 **Rasmlar** | Muqova va galereya; rasm brauzerda kichraytiriladi (EXIF/GPS o'chadi), serverda format tekshiriladi |
| 🇷🇺 **Rus tili** | Interfeys, kategoriyalar va bot xabarlari; Telegram tilidan avtomatik, Profilda almashtiriladi |
| 🎁 **Referral** | `ref_<id>` havola: taklif qilingan biznes xizmat qo'shsa, taklif qilgan +7 kun reklama oladi |
| 🔥 **Aksiya / sodiqlik** | «−20%», «faqat birinchi tashrif», «har 5-tashrif bepul» (Pro) |
| 📍 **Yaqin atrofda** | Biznes joylashuvi, masofa (km) va «Yaqin» saralash |
| 🔔 **Kutish ro'yxati** | Band kunda «bo'sh joy chiqsa xabar bering» — bekor qilinsa bot yozadi |
| 💳 **Depozit** | Bron uchun avans (Click/Payme, Telegram Payments) — `PAYMENT_PROVIDER_TOKEN` kerak; 10 daqiqa joy ushlab turiladi |
| 👑 **Pro obuna** | Telegram Stars: ko'p biznes/usta/rasm + aksiya, sodiqlik, depozit |
| 🚩 **Shikoyat** | Biznes va sharhlarga; admin ko'rib chiqadi, sharhni yashiradi (reyting qayta hisoblanadi) |
| ✅ **Tasdiqlash** | Egasi so'raydi, admin «✓» belgisini beradi |
| 🗄 **Zaxira va monitoring** | Kunlik SQLite zaxira (7 ta), server xatolari adminga Telegramda keladi, `/api/health` |

**Bepul va Pro:** bepul — 1 biznes, 2 usta, 4 rasm. Pro — 10 biznes, 30 usta, 20 rasm, aksiya, sodiqlik, depozit. Limitlar `src/config.js` da.

**Eslatma:** rasmlar serverning `data/uploads` papkasida saqlanadi — doimiy diskka ulang (yoki keyinroq S3/R2 ga o'tkazing). Depozit qaytarish to'lov provayderi (Click/Payme) kabineti orqali qo'lda amalga oshiriladi.

## ☁️ Cloudflare Workers'ga joylash (serversiz)
Butun ilova (API + bot webhook + Mini App + SQLite baza + rasmlar) bitta **Worker + Durable Object (SQLite)** ichida ishlaydi — alohida server, domen sertifikati yoki baza kerak emas.

```bash
cd NavbatBot && npm install
export CLOUDFLARE_API_TOKEN=...  CLOUDFLARE_ACCOUNT_ID=...
npm run cf:deploy                                  # i18n + statik fayllar + wrangler deploy
echo -n "BOT_TOKEN" | npx wrangler secret put BOT_TOKEN
echo -n "parol"     | npx wrangler secret put ADMIN_PANEL_PASSWORD
echo -n "parol"     | npx wrangler secret put ADMIN_BOT_PASSWORD   # botda: /admin parol
# Telegram webhook va menyu tugmasini o'rnatish (bir marta):
curl -X POST https://<worker>.workers.dev/tg-setup/<maxfiy-kalit>   # kalit = sha256("wh:"+BOT_TOKEN) ning dastlabki 32 belgisi
```
- `wrangler.toml` → `WEBAPP_URL`, `ADMIN_IDS` (vergul bilan) va boshqa oddiy sozlamalar `[vars]` da.
- Har daqiqalik ishlar (eslatma, «bordingizmi?», takroriy eslatma) Durable Object **alarm**i orqali bajariladi.
- Rasmlar Durable Object bazasida saqlanadi (≤1.5 MB, brauzer o'zi kichraytiradi). Ko'proq hajm uchun R2/S3 ni yoqib `S3_*` sozlamalarini bering.
- Baza nusxasi: Cloudflare Durable Object **PITR** (30 kun gacha orqaga qaytarish) beradi.
- Lokal sinov: `.dev.vars` yarating (`BOT_TOKEN=`, `DEV_AUTH=1`) va `npm run cf:dev`.
- Oddiy server (VPS/Docker) uchun avvalgidek `npm start` yoki `Dockerfile`.

## 💳 Obuna modeli va admin panel
- **Mijozlar uchun Navbat butunlay bepul.** Faqat biznes egalari to'laydi.
- Egasining **birinchi biznesiga 30 kun bepul** davr beriladi; keyin **oyiga 300 000 so'm**. Narx va bepul davr admin paneldan o'zgartiriladi (Sozlamalar).
- Obuna tugasa biznes mijozlarga ko'rinmaydi va yangi bron qabul qilmaydi; to'lovdan keyin qayta faollashadi. 7 / 3 / 1 kun qolganda va tugaganda egasiga bot xabar yuboradi.
- To'lov: Telegram Payments (`PAYMENT_PROVIDER_TOKEN`, Click/Payme) ulangan bo'lsa — ilova ichida; ulanmagan bo'lsa — egasi «To'lov qildim» bosadi, admin panelda «To'lov qabul qilindi (+30 kun)» bilan tasdiqlaydi. To'lov ko'rsatmasi (karta raqami va h.k.) Sozlamalarda yoziladi.
- **Admin panel** (`/panel` — telefon va kompyuterga moslashgan; botda `/admin <ADMIN_BOT_PASSWORD>` yuborilsa admin huquqi beriladi va panel Telegram ichida ochiladi, yoki `ADMIN_PANEL_PASSWORD` bilan brauzerdan kiriladi): umumiy ko'rsatkichlar va grafiklar, obuna statistikasi (MRR, tushum), bizneslar (qidiruv, filtr, obunani uzaytirish/bepul qilish/tugatish, bloklash, tasdiqlash, reklama, egasiga xabar), foydalanuvchilar, bronlar, to'lovlar, shikoyatlar, sozlamalar va CSV eksport.

## Xavfsizlik
- Telegram `initData` HMAC-SHA256 bilan tekshiriladi (soxta/eskirgan so'rovlar rad etiladi), `auth_date` ≤ 24 soat.
- Barcha SQL parametrli; kirish ma'lumotlari validatsiya qilinadi; chiqishda HTML escape qilinadi (XSS yo'q); qat'iy CSP (helmet).
- Egalik tekshiruvi (IDOR yo'q): faqat o'z biznesi va bronlari. Rate-limit (IP va foydalanuvchi bo'yicha).
- Ikki marta bron (race condition) `BEGIN IMMEDIATE` tranzaksiya bilan oldi olingan; kelmaydigan mijozlar (90 kunda 3 marta) cheklanadi.
- Stars to'lovi: `pre_checkout` + summa/tarif/egasi tekshiruvi + takroriy `charge_id` himoyasi.
- `DEV_AUTH` faqat lokal sinov uchun va `NODE_ENV=production` da o'chadi.

## Ishga tushirish
Talab: **Node.js ≥ 22.13** (ichki `node:sqlite` ishlatiladi).

```bash
cd NavbatBot
npm install
cp .env.example .env      # BOT_TOKEN, WEBAPP_URL, ADMIN_IDS ni to'ldiring
npm start
```

Mini App **HTTPS** manzilda bo'lishi shart. Variantlar:
- **Sinov:** `cloudflared tunnel --url http://localhost:3000` → chiqqan `https://….trycloudflare.com` ni `WEBAPP_URL` ga yozing.
- **Doimiy:** VPS / Railway / Render / Fly.io (`npm start`), domen + HTTPS (Caddy yoki platforma o'zi). `data/` papkasini doimiy diskda saqlang (bazа shu yerda).

`WEBAPP_URL` berilgach bot o'zi menyu tugmasini («📅 Navbat») o'rnatadi. BotFather'da qo'shimcha: `/mybots → Bot Settings → Menu Button` shart emas.
To'g'ridan-to'g'ri havola uchun `/newapp` orqali Mini App yarating: `t.me/<bot>/<app>?startapp=biz_12` shu biznesni ochadi.

Adminlik uchun Telegram ID ni @userinfobot dan bilib, `ADMIN_IDS` ga yozing, botda `/admin`.

## Tuzilma
```
src/server.js   Express + helmet + static
src/api.js      REST API (mijoz / egasi / admin)
src/booking.js  slotlar, bron, baho, eslatma-scheduler
src/bot.js      Telegram bot (long polling), callback, to'lovlar
src/db.js       SQLite sxema va kategoriyalar
public/         Mini App (vanilla JS, build kerak emas)
test/           node --test
```

## Keyingi qadamlar (g'oyalar)
Xodimlar (usta) bo'yicha jadval · logotip/galereya yuklash · lokatsiya bo'yicha «yaqin atrofda» · kupon/aksiya · rus/ingliz tillari · to'lovli oldindan bron (Click/Payme).
