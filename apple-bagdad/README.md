# APPLE BAGDAD — Telegram do'kon boti

Telegram Mini App do'koni + admin panel + bot (Cloudflare Worker, D1, KV).

- `worker/index.js` — server: API, bot webhook, kanal sinxronlash, haftalik hisobot
- `public/` — do'kon (`index.html`) va admin panel (`admin.html`)
- `public/js/calc.js` — muddatli to'lov hisobi (server va frontend birgalikda ishlatadi)
- `public/js/parse.js` — kanal post matnini mahsulotga aylantirish

## Muddatli to'lov
Qolgan summa = narx − boshlang'ich to'lov. Unga muddat ustamasi qo'shiladi
(standart: 3 oy 15%, 6 oy 25%, 9 oy 30%, 12 oy 38%) va oylarga teng bo'linadi.
Foizlar admin paneldan o'zgartiriladi.

## Kanal sinxronlash
- Bot kanalga admin qilinsa: yangi/tahrirlangan postlar darhol keladi.
- Har 10 daqiqada `t.me/s/<kanal>` o'qiladi: narx o'zgarishi, "SOTILDI" yozuvi, o'chirilgan postlar.

## Deploy
`npx wrangler deploy` (maxfiy kalitlar: `BOT_TOKEN`, `ADMIN_PASSWORD`).
