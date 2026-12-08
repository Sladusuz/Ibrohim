# OMNIX AI — veb-sayt va interaktiv demo

**One Upload. Every Marketplace.** · *Bir marta yuklang — barcha savdo kanallarini boshqaring.*

O‘zbekiston bizneslari uchun AI asosidagi omnikanal savdo avtomatlashtirish platformasining
marketing sayti va brauzerda to‘liq ishlaydigan demo-ilovasi (React + TypeScript + Vite).

## Ishga tushirish

```bash
cd omnix-ai
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ — istalgan statik hostingga joylash mumkin
```

## Tarkibi

**Landing sahifa (`#/`)** — muammo, yechim, 5 qadamli jarayon, imkoniyatlar, kanallar
(API / yordamchi / rejalashtirilgan — ochiq ko‘rsatilgan), auditoriya, TAM/SAM/SOM
(tadqiqot talab qilinadi), raqobat taqqoslashi, taklif etilayotgan narxlar ($19 / $49 / $149),
gipotetik MRR ssenariylari, arxitektura, 12 haftalik yo‘l xaritasi, FAQ, pilot arizasi.

**Demo-ilova (`#/app/...`)**

| Bo‘lim | Ishlaydigan funksiyalar |
|---|---|
| Dashboard | KPI, savdo grafigi, kanallar holati, joylashtirish holati, kam qoldiq, faollik jurnali, buyurtma simulyatsiyasi |
| Products | Qidiruv/filtr/saralash, mahsulot kartasi (SKU, EAN-13 tekshiruvi, brend, kategoriya, narx, tannarx, qoldiq, til, tavsif, rasmlar, umumiy va kanalga xos atributlar), Excel (.xlsx)/CSV import (ustunlarni avtomatik moslash, tekshiruv, SKU bo‘yicha yangilash), CSV eksport, ommaviy joylash |
| AI Studio | Marketpleys tavsifi, Instagram, Telegram, SEO — UZ/RU/EN; ohang tanlash; tarjimalar; rasmni 1:1, 3:4, 4:5, 9:16 formatlarga moslash (qadoq kesilmaydi) va fon tozalash |
| Channels | Ulash/uzish, integratsiya darajasi, narx ustamasi, sinxronlash, joylash, tasdiqlash navbati, yordamchi joylash paketi (CSV) |
| Orders | Barcha kanallar buyurtmalari, filtr, holat o‘zgartirish, qo‘lda buyurtma, eksport; sotuv qoldiqni hamma kanalda kamaytiradi, bekor qilish qaytaradi |
| Inventory | Markaziy ombor, kanallar bo‘yicha taqsimlash, avto-taqsimlash, kirim/chiqim, narx sinxronizatsiyasi, kam qoldiq bildirishnomalari |
| Analytics | Daromad, buyurtmalar, o‘rtacha chek, foyda taxmini, zaxira aylanmasi, kanal bo‘yicha daromad, haftalik hajm, top mahsulotlar, CSV hisobot |
| Settings | Kompaniya, til, chegara, ERP webhook, jamoa, rollar (RBAC) va ruxsatlar matritsasi, rolni sinash, JSON zaxira, demoni tiklash |

## Muhim eslatmalar

- Barcha raqamlar **namuna (illustrativ)** ma’lumotlar. Mijozlar, hamkorlar, daromad yoki
  tayyor integratsiyalar haqida da’vo yo‘q.
- Demo hech qanday tashqi platformaga so‘rov yubormaydi; kanal ulanishi va joylash simulyatsiya.
  Kiritilgan kalitlar saqlanmaydi. Ma’lumotlar faqat brauzer `localStorage`ida.
- AI matnlar demo rejimida shablon generator orqali faqat mahsulot kartasidagi maydonlardan tuziladi.
  Ishlab chiqarishda: Django REST Framework + PostgreSQL + Redis/Celery + OpenAI API (backend orqali),
  shifrlangan kalitlar va RBAC.
- Narxlar taklif etilgan, bozor validatsiyasiga bog‘liq. Bozor hajmi tadqiqot talab qiladi.
