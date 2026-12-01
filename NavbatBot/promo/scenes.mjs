// Reklama videosi ssenariylari. Ishga tushirish: node promo/scenes.mjs [sahna-id ...]
import { scene, sleep, APP } from './lib.mjs';
import path from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const CHAT = 'file://' + path.join(HERE, 'mock-chat.html');
const CARD = (c) => 'file://' + path.join(HERE, 'card.html') + '?c=' + c;
const pad = async (S, ms) => { const r = ms - S.now(); if (r > 0) await sleep(r); };
const NAMES = { 2000: 'Malika', 1000: 'Jasur' };
const asUser = (id) => `${APP}/?dev=${id}&name=${NAMES[id] || 'Demo'}`;

export const SCENES = {
  /* ---------- 0. KIRISH ---------- */
  s00_intro: [{ step: 'Navbat', url: CARD('intro'), w: 1080, h: 1920, scale: 1, ready: null, clockIso: null, noCursor: true,
    narr: "Navbat — Telegram ichida ishlaydigan onlayn bron platformasi. Mijoz bir necha soniyada navbat oladi, biznes esa jadvalini avtomatik boshqaradi." },
    async (S) => { await pad(S, 10500); }],

  /* ---------- 1. BOT ---------- */
  s01_bot: [{ step: '01 · Bot va til tanlash', url: CHAT, ready: null, clockIso: null,
    narr: "Hammasi botdan boshlanadi. Start bosasiz, tilni tanlaysiz — o'zbek, rus yoki ingliz — va ilova bitta tugma bilan ochiladi. Menyu esa doim pastda turadi." },
    async (S) => {
      S.cap("Botga /start yozing");
      await sleep(900);
      await S.eval(() => chat.say('out', '/start')); await sleep(900);
      await S.eval(() => chat.typing()); await sleep(1100);
      await S.eval(() => { chat.untype(); window.__m1 = chat.say('in', '🌐 <b>Tilni tanlang · Выберите язык · Choose your language</b>', [['uz', "🇺🇿 O'zbekcha"], ['ru', '🇷🇺 Русский'], ['en', '🇬🇧 English']]); });
      S.cap('Tilni tanlang: UZ · RU · EN'); await sleep(1300);
      await S.tap('[data-b=uz]', { after: 500 });
      await S.eval(() => { chat.hit('[data-b=uz]'); chat.drop(window.__m1); });
      await sleep(500); await S.eval(() => chat.say('in', "✅ Til: O'zbekcha")); await sleep(500);
      await S.eval(() => chat.typing()); await sleep(900);
      S.cap('Ilova bitta tugma bilan ochiladi');
      await S.eval(() => { chat.untype(); chat.say('in', "👋 Salom, <b>Malika</b>!<br><br><b>Navbat</b> — barcha xizmatlarga onlayn bron qiling: sartaroshxona, klinika, avto servis va boshqalar.<br><br>📅 Vaqtni tanlang · ⭐ Baholang · 🏢 O'z biznesingizni qo'shing", [['open', '🚀 Navbat ilovasini ochish']]); });
      await sleep(1800); await S.eval(() => chat.say('in', '👇 Ilova menyusi pastda doim turadi')); await S.eval(() => chat.kb());
      S.cap("Menyu tugmasi doim pastda"); await sleep(1200);
      await S.tap('[data-b=open]', { after: 600 }); await pad(S, 13500);
    }],

  /* ---------- 2. QIDIRUV ---------- */
  s02_search: [{ step: '02 · Aqlli qidiruv', url: asUser(2000),
    narr: "Qidiruv barcha tillarda ishlaydi. Kirillda yozasizmi, lotinda yozasizmi, hatto imlo xatosi bilan yozsangiz ham, kerakli biznes darhol topiladi." },
    async (S) => {
      S.cap('Bosh sahifa'); await sleep(1500);
      await S.tap('input[data-sug]', { after: 400 });
      S.cap('Kirillda yozing: «парикм…»'); await S.type('input[data-sug]', 'парикм'); await S.page.waitForSelector('.sugbox'); await sleep(2200);
      await S.eval(() => { const i = document.querySelector('input[data-sug]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
      await sleep(600); S.cap('Lotinda, imlo xatosi bilan: «barbr»');
      await S.type('input[data-sug]', 'barbr'); await S.page.waitForSelector('.sugbox'); await sleep(2200);
      await S.eval(() => { const i = document.querySelector('input[data-sug]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
      await sleep(500); S.cap("Inglizcha: «haircut»");
      await S.type('input[data-sug]', 'haircut'); await S.page.waitForSelector('.sugbox'); await sleep(1800);
      await S.tap('.sugbox [data-a=biz]', { after: 700 }); await S.eval(() => history.length);
      await pad(S, 15500);
    }],

  /* ---------- 3. KASHF ETISH ---------- */
  s03_discover: [{ step: '03 · Kategoriya va reyting', url: asUser(2000),
    narr: "O'n yettita kategoriya va haqiqiy fotosuratlar. Reytingi yuqori va reklama berilgan bizneslar tepada chiqadi, har bir kartada esa eng yaqin bo'sh vaqt ko'rinib turadi." },
    async (S) => {
      S.cap('17 ta kategoriya, haqiqiy fotosuratlar'); await sleep(1200);
      await S.scrollTo('#cats', 1500, 90); await sleep(900);
      await S.tap('[data-a=allcats]', { after: 900 }); await S.scroll(await S.eval(() => scrollY + 420), 1400); await sleep(700);
      S.cap('Reklamadagi bizneslar tepada'); await S.scrollTo('.car', 1500, 120); await sleep(1600);
      S.cap('Reyting va eng yaqin bo‘sh vaqt'); await S.scrollTo('.blist', 1500, 100); await sleep(900);
      await S.scroll(await S.eval(() => scrollY + 560), 2200); await sleep(1200);
      await S.eval(() => { S.stack = []; push('list', { sort: 'rating' }); }); await sleep(1500);
      S.cap('Filtrlar: ochiq, reyting, narx, yaqin'); await S.tap('.chips .chip:nth-child(1)', { after: 1100 }); await S.tap('.chips .chip:nth-child(2)', { after: 1100 });
      await S.tap('.chips .chip:nth-child(6)', { after: 1200 }); await pad(S, 17500);
    }],

  /* ---------- 4. BIZNES SAHIFASI ---------- */
  s04_business: [{ step: '04 · Biznes sahifasi', url: asUser(2000),
    narr: "Biznes sahifasida hamma narsa bor: reyting, ustalar, xizmat narxlari, aksiya va sodiqlik dasturi, abonementlar hamda mijozlarning haqiqiy sharhlari." },
    async (S) => {
      await S.eval(() => { push('biz', { id: 1 }); }); await sleep(1800);
      S.cap('Reyting, ochiq/yopiq holati va tezkor tugmalar'); await sleep(1500);
      await S.scroll(430, 1700); S.cap('Eng yaqin bo‘sh vaqt, aksiya va sodiqlik'); await sleep(1500);
      await S.scrollTo('.stf', 1500, 200); S.cap('Ustalar va ularning reytingi'); await sleep(1700);
      await S.scrollTo('.svc', 1400, 160); S.cap('Xizmatlar va narxlar (chegirma bilan)'); await sleep(1700);
      await S.scroll(await S.eval(() => scrollY + 520), 1600); S.cap('Abonementlar va sovg‘a sertifikati'); await sleep(1700);
      await S.scroll(0, 1500); await sleep(500);
      await S.tap('.tabs2 button:nth-child(2)', { after: 900 }); S.cap('Haqiqiy mijozlar sharhlari'); await S.scroll(300, 1400); await sleep(1700);
      await S.tap('.tabs2 button:nth-child(3)', { after: 900 }); await pad(S, 20500);
    }],

  /* ---------- 5. BRON ---------- */
  s05_booking: [{ step: '05 · Bron qilish', url: asUser(2000),
    narr: "Bron qilish juda oson. Bir nechta xizmatni tanlang, ustani belgilang, sana va vaqtni bosing — tayyor. Band vaqtlar o'chiq turadi, shuning uchun ikki marta bron qilib bo'lmaydi." },
    async (S) => {
      await S.eval(() => { push('biz', { id: 1 }); }); await sleep(1500);
      await S.scrollTo('.svc', 1300, 160); await sleep(800);
      S.cap('Xizmatni tanlang'); await S.tap('.item.svc button.btn', { after: 1300 });
      S.cap('Bir nechta xizmatni birga oling'); await S.tap('[data-a=toggleSvc]', { after: 1000 });
      S.cap('Ustani tanlang'); await S.tap('#staffChips .chip:nth-child(3)', { after: 900 });
      S.cap('Sana va bo‘sh vaqt'); await S.tap('.day:nth-child(3)', { after: 1200 });
      await S.tap('.slot:not([disabled]) >> nth=3', { after: 900 });
      S.cap('Tasdiqlang'); await S.tap('#confirmBtn', { after: 600 });
      await S.page.waitForSelector('.check'); S.cap('Bron tasdiqlandi!'); await sleep(2800);
      await S.tap('[data-a=goBookings]', { after: 900 }); await pad(S, 22500);
    }],

  /* ---------- 6. BRONLARIM ---------- */
  s06_bookings: [{ step: '06 · Bronlarim', url: asUser(2000),
    narr: "Bronlarim bo'limida bronlar chipta ko'rinishida. Vaqtni ko'chirish, kalendarga qo'shish yoki bekor qilish — bir tugma." },
    async (S) => {
      await S.tap('#tabs button[data-id=bookings]', { after: 1300 }); S.cap('Chipta ko‘rinishidagi bronlar'); await sleep(1500);
      S.cap('Ko‘chirish, kalendar, bekor qilish'); await S.tap('[data-a=resch]', { after: 1500 });
      await S.tap('.day:nth-child(4)', { after: 1000 }); await S.eval(() => closeSheet()); await sleep(800);
      await S.tap('[data-a=bkTab][data-k=past]', { after: 1000 }); S.cap('Tarix va qayta bron'); await sleep(1500); await pad(S, 14500);
    }],

  /* ---------- 7. BOT XABARLARI ---------- */
  s07_notify: [{ step: '07 · Bot eslatmalari', url: CHAT, ready: null, clockIso: null,
    narr: "Bot bronni 1 soat oldin eslatadi. Xizmatdan keyin esa «bordingizmi?» deb so'raydi va baho oladi — shuning uchun reyting faqat haqiqiy mijozlardan keladi. Biznesga yangi bronlar haqida darhol xabar boradi." },
    async (S) => {
      S.cap('1 soat oldin eslatma'); await sleep(700);
      await S.eval(() => chat.say('in', '⏰ <b>Eslatma:</b> 1 soat ichida broningiz bor<br>🏢 Barber King<br>📍 Chilonzor, Bunyodkor ko\'chasi 12<br>🕒 02.12.2026 15:00', [['b', '📅 Bronlarim']])); await sleep(2400);
      S.cap('«Bordingizmi?» — haqiqiy baho faqat mijozdan'); await S.eval(() => chat.typing()); await sleep(900);
      await S.eval(() => { chat.untype(); window.__a = chat.say('in', '❓ <b>Barber King</b>ga bordingizmi?<br>✂️ Soch olish · 02.12.2026 15:00', [['y', '✅ Ha, bordim'], ['n', "❌ Yo'q"]]); }); await sleep(1300);
      await S.tap('[data-b=y]', { after: 500 }); await S.eval(() => { chat.hit('[data-b=y]'); chat.drop(window.__a); });
      await sleep(600); await S.eval(() => { window.__r = chat.say('in', '⭐ <b>Barber King</b> xizmatini baholang<br>✂️ Soch olish', [['1', '1⭐'], ['2', '2⭐'], ['3', '3⭐'], ['4', '4⭐'], ['5', '5⭐']]); });
      await sleep(1200); await S.tap('[data-b="5"]', { after: 500 }); await S.eval(() => { chat.drop(window.__r); chat.say('in', '🙏 Rahmat! Bahoyingiz: ⭐⭐⭐⭐⭐<br>Izoh qoldirmoqchimisiz?', [['c', '💬 Izoh yozish']]); }); await sleep(1500);
      S.cap('Band vaqt bo‘shasa — darhol xabar'); await S.eval(() => chat.say('in', "🔔 <b>Bo'sh vaqt chiqdi!</b><br>🏢 Barber King<br>📅 03.12.2026<br>Tezroq band qiling 👇", [['w', '📅 Bron qilish']])); await sleep(2200);
      S.cap('Biznesga yangi bron haqida xabar'); await S.eval(() => chat.say('in', "🔔 <b>Yangi bron</b><br>🏢 Barber King<br>✂️ Soch olish + Soqol<br>👤 Usta: Bobur<br>🕒 02.12.2026 15:00<br>👥 Malika (@malika_u)<br>📞 +998 93 555 12 34", [['o', '📋 Ochish']])); await sleep(2200); await pad(S, 21500);
    }],

  /* ---------- 8. BAHO ---------- */
  s08_review: [{ step: '08 · Baho va sharh', url: asUser(2000),
    narr: "Baho va izohga rasm ham qo'shish mumkin. Biznes egasi esa sharhga javob yozadi." },
    async (S) => {
      await S.tap('#tabs button[data-id=bookings]', { after: 1200 }); await S.tap('[data-a=bkTab][data-k=past]', { after: 1100 });
      S.cap('Tashrifdan keyin baholang'); await S.tap('[data-a=review]', { after: 1100 });
      for (const n of [1, 2, 3, 4, 5]) { await S.tap(`.stars button[data-n="${n}"]`, { travel: 380, after: 280 }); }
      await sleep(500); await S.tap('#comment', { after: 300 }); S.cap('Izoh va rasm qo‘shing');
      await S.type('#comment', "Juda zo'r xizmat, tavsiya qilaman!", 55); await sleep(500);
      await S.tap('[data-a=sendReview]', { after: 900 }); await pad(S, 11500);
    }],

  /* ---------- 9. PROFIL ---------- */
  s09_profile: [{ step: '09 · Profil, til va mavzu', url: asUser(2000),
    narr: "Ilova uch tilda ishlaydi va Telegram mavzusiga moslashadi — qorong'u rejim ham bor. Do'stlaringizni taklif qilsangiz bonus kunlar olasiz. Abonement, sovg'a sertifikati va yordam bo'limi ham shu yerda." },
    async (S) => {
      await S.tap('#tabs button[data-id=profile]', { after: 1100 }); S.cap('Uch tilda: UZ · RU · EN'); await S.scroll(280, 1200); await sleep(500);
      await S.tap('[data-a=lang][data-l=ru]', { after: 1800 }); await S.tap('[data-a=lang][data-l=en]', { after: 1800 }); await S.tap('[data-a=lang][data-l=uz]', { after: 1500 });
      S.cap('Do‘st taklif qiling — bonus kunlar oling'); await S.scrollTo('[data-a=shareRef]', 1400, 420); await sleep(1600);
      S.cap('Abonement va yordam bo‘limi'); await S.tap('[data-a=myPkgs]', { after: 1500 }); await S.tap('.back', { after: 900 });
      await S.tap('[data-a=help]', { after: 1200 }); await S.tap('details summary >> nth=0', { after: 1200 }); await S.tap('.back', { after: 800 });
      S.cap('Qorong‘u rejim'); await S.eval(() => { document.documentElement.dataset.theme = 'dark'; }); await sleep(1200);
      await S.tap('#tabs button[data-id=home]', { after: 1200 }); await S.scroll(300, 1200); await sleep(900); await pad(S, 21500);
    }],

  /* ---------- 10. BIZNES REJIMI ---------- */
  s10_owner: [{ step: '10 · Biznes egasi paneli', url: asUser(1000),
    narr: "Biznes egasi uchun alohida rejim. Bugungi bronlarni bir bosishda tasdiqlaysiz, kelganini yoki kelmaganini belgilaysiz. Statistikada daromad, mashhur xizmatlar va kelmaganlar soni ko'rinadi." },
    async (S) => {
      await S.tap('#tabs button[data-id=profile]', { after: 1100 }); S.cap('Profil → Biznes rejimi'); await S.tap('[data-a=mode][data-m=owner]', { after: 1800 });
      S.cap('Bugungi bronlar'); await sleep(1500); await S.tap('[data-a=ostatus][data-s=confirmed]', { after: 1300 });
      S.cap('Keldi / Kelmadi — bir bosishda'); await S.scroll(420, 1500); await sleep(900);
      await S.tap('[data-a=ostatus][data-s=completed] >> nth=0', { after: 1200, force: true }).catch(() => {}); await S.scroll(0, 1000);
      await S.tap('#tabs button[data-id=o_stats]', { after: 1500 }); S.cap('Statistika: daromad, mashhur xizmatlar'); await sleep(2500); await S.scroll(520, 1800); await sleep(1500); await pad(S, 22500);
    }],

  /* ---------- 11. BIZNESNI BOSHQARISH ---------- */
  s11_manage: [{ step: '11 · Biznesni boshqarish', url: asUser(1000),
    narr: "Xizmatlar, ustalar va ularning alohida jadvali, rasmlar, abonementlar, aksiya, sodiqlik dasturi, depozit va dam olish kunlari — hammasini o'zingiz boshqarasiz." },
    async (S) => {
      await S.eval(() => { S.mode = 'owner'; S.tab = 'o_biz'; show('o_biz'); }); await sleep(1500);
      await S.tap('[data-a=editBiz]', { after: 1500 }); S.cap('Xizmatlar'); await sleep(1500);
      const open = async (n, text) => { S.cap(text); await S.tap(`details:nth-of-type(${n}) summary`, { after: 1100 }); };
      await open(2, 'Ustalar va ularning jadvali'); await S.tap('[data-a=staffHours]', { after: 1500 }); await S.eval(() => closeSheet()); await sleep(600);
      await open(3, 'Rasmlar galereyasi'); await open(4, 'Abonementlar va sovg‘a sertifikatlari');
      await S.scrollTo('details:nth-of-type(7)', 1400, 140);
      await open(8, 'Aksiya, sodiqlik, depozit (Pro)'); await S.scroll(await S.eval(() => scrollY + 700), 2000); await sleep(1500); await pad(S, 24500);
    }],

  /* ---------- 12. REKLAMA / PRO / HISOB ---------- */
  s12_ads: [{ step: '12 · Reklama, Pro va hisob', url: asUser(1000),
    narr: "Reklama sotib olsangiz, biznesingiz ro'yxat tepasida chiqadi. Pro obuna ko'proq imkoniyat beradi. To'lovlar hisobi va komissiya esa to'liq shaffof." },
    async (S) => {
      await S.eval(() => { S.mode = 'owner'; S.tab = 'o_biz'; show('o_biz'); }); await sleep(1500);
      S.cap('Telegram Stars bilan reklama'); await S.tap('[data-a=editBiz]', { after: 1300 });
      await S.eval(() => { document.querySelectorAll('details').forEach((d, i) => { d.open = i === 8; }); }); await S.scrollTo('details:nth-of-type(9)', 1500, 120); await sleep(2200);
      await S.tap('.back', { after: 1000 }); S.cap('Pro obuna'); await S.tap('[data-a=proSheet]', { after: 1800 }); await S.eval(() => closeSheet()); await sleep(600);
      S.cap('To‘lovlar va komissiya hisobi'); await S.tap('[data-a=ledger]', { after: 2000 }); await S.scroll(400, 1600); await sleep(1500); await pad(S, 18500);
    }],

  /* ---------- 13. ADMIN PANEL ---------- */
  s13_admin: [{ step: '13 · Admin panel', url: `${APP}/panel.html`, clockIso: null, ready: '#p',
    narr: "Admin panelda foydalanuvchilar, bronlar, aylanma va shikoyatlar grafiklari bor. Hammasi xavfsiz — Telegram imzosi, cheklovlar va kunlik zaxira nusxa bilan himoyalangan." },
    async (S) => {
      S.cap('Parol bilan himoyalangan panel'); await sleep(1200); await S.tap('input[name=password]', { after: 300 }); await S.type('input[name=password]', 'demo123', 90); await S.tap('.btn', { after: 1500 });
      await S.page.waitForSelector('.kpi'); S.cap('Foydalanuvchilar, bronlar, aylanma'); await sleep(2500); await S.scroll(560, 1800); S.cap('Grafiklar va top bizneslar'); await sleep(2000); await S.scroll(1250, 2000); await sleep(1200); await pad(S, 14000);
    }],

  /* ---------- 14. CHIQISH ---------- */
  s14_outro: [{ step: 'Navbat', url: CARD('outro'), w: 1080, h: 1920, scale: 1, ready: null, clockIso: null, noCursor: true,
    narr: "Navbat — mijoz uchun qulaylik, biznes uchun o'sish. Hoziroq Telegramda @navbatm_bot ni oching." },
    async (S) => { await pad(S, 11500); }],
};

const only = process.argv.slice(2);
for (const [id, [opts, fn]] of Object.entries(SCENES)) {
  if (only.length && !only.includes(id)) continue;
  try { await scene(id, opts, fn); } catch (e) { console.error('✘', id, e.message.split('\n')[0]); }
}
