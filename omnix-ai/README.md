# Impro AI

**One Upload. Every Marketplace.** · *Bir marta yuklang — barcha savdo kanallarini boshqaring.*

O‘zbekiston bizneslari uchun AI asosidagi omnikanal savdo platformasi: markaziy mahsulot katalogi,
AI kontent, kanallarga joylash, ombor, buyurtmalar va tahlil.

**Jonli sayt:** https://omnix-ai.uchrashuvlar-mini-app.workers.dev · Telegram: [@improai_bot](https://t.me/improai_bot)

| Manzil | Nima |
|---|---|
| `#/` | Marketing sayti (ariza formasi serverga saqlanadi) |
| `#/signup`, `#/login` | Haqiqiy hisob: ma’lumotlar Cloudflare D1’da |
| `#/app/...` | Ish maydoni (bulutda saqlanadi, jamoa bilan) |
| `#/demo/...` | Ro‘yxatdan o‘tmasdan demo (brauzerda, namuna ma’lumotlar) |

## Nima haqiqiy ishlaydi

| Funksiya | Holat |
|---|---|
| Ro‘yxatdan o‘tish / kirish | PBKDF2 parol, HttpOnly cookie sessiya, urinishlar cheklovi |
| Katalog, import (Excel/CSV), ombor, buyurtmalar, tahlil | Bulutda saqlanadi, bir vaqtda tahrirlashda versiya nazorati |
| AI Studio | Cloudflare Workers AI (Llama 3.3 70B, zaxira: 3.1 8B); xatoda shablon generator |
| Rasmlar | D1’ga yuklanadi, ochiq URL orqali beriladi (Instagram uchun kerak) |
| Telegram | Bot API: kanalga rasm + matn joylanadi, post ostida “🛒 Buyurtma berish” tugmasi |
| Telegram do‘kon boti | Har bir ish maydonining o‘z boti (webhook + secret token): katalog, savat, telefon, manzil → buyurtma panelga tushadi, admin chatga xabar |
| Veb-sayt | `product.upsert` JSON webhook, `x-impro-signature: sha256=<HMAC>` (eski `x-omnix-signature` ham yuboriladi) imzo bilan |
| Facebook sahifa | Graph API: `/photos` yoki `/feed` (Page access token kerak) |
| Instagram Business | Graph API: `/media` → `/media_publish` (rasm majburiy) |
| Wildberries | Seller API: token tekshiruvi, kartochka yaratish (`content/v2/cards/upload`, `subjectID` kerak), rasm, narx, qoldiq (`chrtId`), buyurtmalar importi |
| Yandex Market | Partner API (`Api-Key`): kampaniya aniqlanadi, `offer-mappings/update`, narx (v3), qoldiq (v4), buyurtmalar statistikasi |
| Uzum Market | Seller Open API: do‘kon tekshiruvi, shtrix-kod bo‘yicha narx va FBS qoldiq sinxronlash, moliya buyurtmalari importi. **Kartochka yaratish Open API’da yo‘q** — yangi mahsulot seller kabinetida bir marta yaratiladi |
| OLX | Partner API v2 (OAuth, `Version: 2.0`): e’lon yaratish/yangilash (`external_id` = SKU); yangi xaridor xabarlari (threads) buyurtma sifatida olinadi. Client ID/Secret — developer.olx.uz’da ilova ro‘yxatdan o‘tkazilgach |
| Buyurtmalar oqimi | Bot, OLX va marketpleys buyurtmalari server `inbox` jadvaliga tushadi; cron har 15 daqiqada marketpleys/OLX’ni tekshiradi; admin panel 20 soniyada yangilarini oladi |
| Ko‘p foydalanuvchi | Har bir ro‘yxatdan o‘tgan foydalanuvchi o‘z ish maydoni, kanallari va kalitlariga ega; ma’lumotlar ish maydonlari orasida ajratilgan |
| Jamoa (RBAC) | Egasi / Admin / Menejer / Kontent / Ko‘ruvchi; e-pochta orqali taklif |
| ERP webhook | Test hodisasi haqiqiy POST yuboradi |
| Platforma boti (@improai_bot) | Menyu tugmasi butun saytni **Telegram Mini App** sifatida ochadi (initData orqali avtomatik kirish). Bot menyusi: 📊 hisobot (bugun/7/30/90 kun), 🧾 buyurtmalar (kelganlarni qabul qilish, holat o‘zgartirish, bekor qilishda qoldiq qaytadi), 📦 mahsulotlar (qidiruv, narx, qoldiq, rasm, o‘chirish), ➕ yangi mahsulot (rasm bilan), ⚠️ kam qolganlar, ✨ AI kontent, 📢 kanallar va Telegram kanalga joylash, ⚙️ sozlamalar. Yangi buyurtmalar haqida darhol xabar. Rollar hisobga olinadi |

Marketpleys integratsiyalari rasmiy OpenAPI spetsifikatsiyalari asosida yozilgan va soxta token bilan
haqiqiy API’larga tekshirilgan (401/403 to‘g‘ri qaytadi). Haqiqiy sotuvchi hisobi bilan sinov hali
o‘tkazilmagan — birinchi ulanishda natijani tekshiring.

Demo rasmlari: Unsplash (bepul litsenziya). Kanal belgilari — rasmiy logotip emas, brend rangidagi belgi.

Kanal kalitlari serverda AES-GCM bilan shifrlanadi va brauzerga qaytarilmaydi.
Tashqi manzillarga so‘rovlar faqat ochiq HTTPS manzillarga ruxsat etiladi (SSRF himoyasi).

## Arxitektura

- **Frontend:** React 18 + TypeScript + Vite, hash-routing, o‘z dizayn tizimi, SVG grafiklar.
- **Backend:** bitta Cloudflare Worker (`worker/index.ts`) — API + SPA fayllari (build paytida
  `scripts-embed.mjs` orqali workerga joylanadi).
- **Ma’lumotlar:** Cloudflare D1 (`worker/schema.sql`), AI: Workers AI binding.

## Ishga tushirish

```bash
cd omnix-ai
npm install
npm run dev                      # faqat frontend (demo rejim): http://localhost:5173
npm run build                    # tsc + vite build + workerga joylash
npx wrangler dev                 # API bilan lokal (D1 lokal nusxa)
```

### Cloudflare’ga joylash

```bash
npx wrangler d1 create omnix-ai-db            # chiqqan database_id ni wrangler.toml ga yozing
npm run db:init                               # jadvallarni yaratish
openssl rand -base64 32 | npx wrangler secret put ENC_KEY   # kalitlarni shifrlash kaliti
npm run deploy
```

### Telegram bot (Mini App + menyu)

```bash
npx wrangler secret put TG_BOT_TOKEN          # @BotFather bergan token
npm run deploy
(cd hook-proxy && npx wrangler deploy)         # webhook proksi (pastda)
```

Telegram serverlari `omnix-ai.uchrashuvlar-mini-app.workers.dev` nomini DNS orqali topa olmaydi
(“Failed to resolve host”), shuning uchun webhooklar `impro-bot.uchrashuvlar-mini-app.workers.dev`
(`hook-proxy/`) orqali keladi: u faqat `/api/hook/*` so‘rovlarini service binding bilan asosiy
workerga uzatadi. `wrangler.toml` dagi `HOOK_ORIGIN` — webhook manzili, `PUBLIC_ORIGIN` — Mini App va
rasm havolalari uchun asosiy sayt manzili.

So‘ng `#/admin` panelga kiring va brauzer konsolida bir marta:
`fetch("/api/admin/bot/setup", {method: "POST", headers: {"content-type": "application/json"}}).then(r => r.json()).then(console.log)`
— webhook, buyruqlar, Mini App menyu tugmasi va bot tavsifi o‘rnatiladi. Jadvallar (`tg_links`, `tg_link_codes`) avtomatik yaratiladi.
Foydalanuvchi Mini App’da hisobiga kirsa, Telegram hisobi avtomatik ulanadi; yoki saytda **Sozlamalar → Telegram bot → Botga ulash**.

`ENC_KEY` ni o‘zgartirsangiz, saqlangan kanal kalitlari o‘qilmay qoladi — kanallarni qayta ulash kerak bo‘ladi.

## Halollik qoidalari

Sayt va demo hech qanday mijoz, daromad, hamkorlik yoki bozor statistikasini o‘ylab topmaydi:
TAM/SAM/SOM — “bozor tadqiqoti talab qilinadi”, narxlar — taklif etilayotgan, MRR — gipotetik ssenariy,
demo buyurtmalari — namuna (illustrativ) deb belgilangan.
