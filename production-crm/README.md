# 🏭 Ishlab chiqarish CRM — Telegram Mini App

«СКЛАД СЫРЬЯ» (xomashyo ombori) qog'oz/Excel hisobotini to'liq avtomatlashtiruvchi tizim.
Telegram bot ichida ishlaydi, har bir o'zgarishni yozib boradi va darhol xabar beradi.

**Bot:** [@bisraro_bot](https://t.me/bisraro_bot)
**Ilova:** https://ishlab-chiqarish-crm.uchrashuvlar-mini-app.workers.dev (faqat Telegram ichida ochiladi)

## Imkoniyatlar

| Bo'lim | Nima qiladi |
|---|---|
| 🏠 **Asosiy** | Ombor qiymati (so'm / $), bugungi kirim-chiqim, ishlab chiqarish, kam qolganlar, qarzlar, 14 kunlik grafik, so'nggi o'zgarishlar |
| 📦 **Ombor** | Xomashyo va tayyor mahsulot: qoldiq, narx (so'm yoki $), minimal qoldiq; **kirim, chiqim, qaytish, inventarizatsiya**; ko'p qatorli tezkor kirim/chiqim; har bir mahsulot harakatlari tarixi |
| 🏭 **Ishlab chiqarish** | Retsept (1 kg/dona uchun xomashyo sarfi). Ishlab chiqarish kiritilganda xomashyo **avtomatik yechiladi**, mahsulot omborga kiradi; tannarx va mavjud xomashyodan maksimal miqdor hisoblanadi |
| 🧾 **Savdo** | Mijozlar, ta'minotchilar, buyurtmalar (Yangi → Jarayonda → Tayyor → Jo'natildi). Jo'natilganda mahsulot ombordan avtomatik yechiladi; to'lovlar va **qarzdorlik** |
| 📊 **Hisobot** | PDF shablonidagi jadval: *ОСТАТОК НА НАЧ. ДНЯ · ЦЕНА · ПРИХОД · РАСХОД · ВОЗВРАТ · ОСТАТОК НА КОНЕЦ · СУММА* — istalgan kun yoki davr uchun. **Excel (.xlsx)** fayl Telegramga yuboriladi. Harakatlar jurnali |
| ✨ **AI yordamchi** | Savollarga ombor ma'lumotlari asosida javob beradi; oddiy tilda yozilgan buyruqni (“bugun 200 kg un keldi, narxi 6500”) amalga aylantirib, **tasdiqlash tugmasini** chiqaradi. Mini app ichida ham, bot chatida ham ishlaydi |
| 🔔 **Tarix va jonli rejim** | Har bir o'zgarish kim, qachon, nima qilgani bilan saqlanadi. Ilova har 5 soniyada yangilanadi; boshqa xodim o'zgartirsa — darhol bildirishnoma. Telegramga ham xabar keladi |
| 👥 **Rollar** | Egasi, Administrator, Menejer, Omborchi, Kuzatuvchi. Yangi xodim /start bosadi → admin tugma bilan tasdiqlaydi |
| 🔎 **Kunlik tahlil va nazorat** | Kecha va 7 kunlik o'rtacha bilan solishtirish; noaniqliklarni avtomatik topadi: minus qoldiq, inventarizatsiya kamomadi/ortiqchasi, ikki marta ayirish (retsept + qo'lda), retseptsiz ishlab chiqarish, g'ayrioddiy katta miqdor, o'tgan sanaga yozish, yuborilgan hisobotdan keyin eski ma'lumotni o'zgartirish, narxsiz mahsulot, necha kunga yetishi |
| ⏰ **Avtomatik** | Har kuni 18:00 da kunlik hisobot (matn + Excel) adminlarga; 08:00 da kam qolgan xomashyo eslatmasi; minimumdan tushganda darhol ogohlantirish |

### Bot buyruqlari
`/start` — ilovani ochish · `/qoldiq` — ombor · `/hisobot` — bugungi hisobot + Excel · `/kam` — kam qolganlar · `/tozalash` — AI tarixini tozalash.
Boshqa har qanday matn — AI yordamchiga yuboriladi.

## Arxitektura

- **Cloudflare Workers** — API, Telegram webhook, cron (`src/`)
- **Cloudflare D1** (SQLite) — barcha ma'lumotlar (`schema.sql`)
- **Workers AI** (Llama 3.3 70B) — AI yordamchi. `ANTHROPIC_API_KEY` sirri qo'shilsa, Claude ishlatiladi (o'zbek tilida sifatliroq)
- **Mini App** — sof HTML/CSS/JS (`public/`), Telegram mavzusiga (yorug'/qorong'i) moslashadi
- Xavfsizlik: har bir so'rov Telegram `initData` imzosi (HMAC) bilan tekshiriladi; webhook maxfiy token bilan himoyalangan; hech narsa butunlay o'chirilmaydi (soft-delete + tarix)

```
src/index.js     API marshrutlari, cron
src/bot.js       bot buyruqlari, xodim tasdiqlash, AI chat
src/stock.js     qoldiq, hisobot, ishlab chiqarish, buyurtma logikasi
src/ai.js        AI yordamchi
src/xlsx.js      Excel generator (kutubxonasiz)
src/telegram.js  Telegram API, audit va bildirishnomalar
public/          Mini App interfeysi
```

## O'rnatish / yangilash

```bash
npm install
export CLOUDFLARE_ACCOUNT_ID=...   # va CLOUDFLARE_API_TOKEN
npx wrangler d1 execute crm-db --remote --file=schema.sql   # faqat birinchi marta
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler secret put ANTHROPIC_API_KEY   # ixtiyoriy
npx wrangler deploy
```

Webhook: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<APP_URL>/tg&secret_token=<WEBHOOK_SECRET>`

> Bot tokeni repozitoriyada saqlanmaydi — faqat Cloudflare secret sifatida.
