// Demo ma'lumotlar: node --import ./promo/fake-time.mjs promo/seed-demo.mjs  (DB_PATH=./data/demo.db)
import { db } from '../src/db.js';
import { nowSec, todayStr, addDays, dayStart } from '../src/time.js';

const now = nowSec(), today = todayStr();
const run = (q, ...a) => db.prepare(q).run(...a);
const U = (id, first, username, extra = {}) => run('INSERT OR REPLACE INTO users(id,first_name,last_name,username,phone,city,lang,lang_set,pro_until,created_at,notify_marketing) VALUES(?,?,?,?,?,?,?,?,?,?,1)', id, first, '', username || '', extra.phone || '', 'Toshkent', extra.lang || 'uz', extra.lang_set ?? 1, extra.pro || 0, now - 86400 * (extra.age || 30));
U(1000, 'Jasur', 'jasur_barber', { phone: '+998 90 123 45 67', pro: now + 86400 * 200, age: 120 });
U(1001, 'Nigora', 'nigora_luna', { age: 100 }); U(1002, 'Dilshod', '', { age: 90 }); U(1003, 'Sardor', '', { age: 80 }); U(1004, 'Zarina', '', { age: 70 }); U(1005, 'Otabek', '', { age: 60 }); U(1006, 'Madina', '', { age: 50 }); U(1007, 'Bekzod', '', { age: 40 });
U(2000, 'Malika', 'malika_u', { phone: '+998 93 555 12 34', age: 25 });
U(2001, 'Yangi', '', { lang_set: 0, age: 0 }); // til tanlash ekrani uchun
const NAMES = ['Aziz', 'Madina', 'Sherzod', 'Laylo', 'Timur', 'Nilufar', 'Rustam', 'Gulnora', 'Javlon', 'Dildora', 'Anvar', 'Feruza', 'Sanjar', 'Kamola', 'Ulugbek', 'Shaxlo', 'Eldor', 'Malohat', 'Farhod', 'Zilola'];
NAMES.forEach((n, i) => U(3000 + i, n, '', { age: 20 + i }));

const bizIns = db.prepare(`INSERT INTO businesses(owner_id,category_id,name,description,address,city,phone,emoji,slot_step,capacity,auto_confirm,min_notice_min,max_days_ahead,cancel_before_min,is_active,promoted_until,rating_sum,rating_count,created_at,lat,lng,verified,promo_title,promo_percent,promo_first_only,loyalty_every,deposit_percent,rebook_days)
  VALUES(?,?,?,?,?,?,?,?,30,?,1,15,30,60,1,?,?,?,?,?,?,?,?,?,?,?,?,28)`);
const B = [
  [1000, 'sartarosh', 'Barber King', "Toshkentdagi eng yaxshi erkaklar sartaroshxonasi. Tajribali ustalar, qulay muhit, kafolatli sifat.", 'Chilonzor, Bunyodkor ko\'chasi 12', '+998 90 123 45 67', '💈', 1, now + 86400 * 5, 623, 127, 41.2757, 69.2034, 1, 'Qishki chegirma', 20, 1, 5, 30],
  [1001, 'guzallik', 'Luna Beauty', "Manikyur, pedikyur, kiprik va qosh xizmatlari. Premium materiallar.", 'Yunusobod, Amir Temur 45', '+998 91 222 33 44', '💅', 2, 0, 413, 86, 41.3640, 69.2870, 1, '', 0, 0, 0, 0],
  [1002, 'stomatolog', 'Dental Plus', "Zamonaviy stomatologiya: davolash, tozalash, oqartirish, implantatsiya.", "Mirzo Ulug'bek, Universitet 8", '+998 93 111 22 33', '🦷', 2, 0, 254, 54, 41.3380, 69.3340, 1, '', 0, 0, 0, 0],
  [1003, 'fitnes', 'FitZone Gym', "Zamonaviy trenajyor zali, guruh mashg'ulotlari va shaxsiy trener.", 'Sergeli, Yangi Sergeli 3', '+998 90 777 88 99', '🏋️', 4, 0, 938, 203, 41.2300, 69.2200, 0, '', 0, 0, 0, 0],
  [1004, 'spa', 'Aroma Spa', "Massaj, hammom va relaks dasturlari. Shahar shovqinidan uzoqda.", 'Shayxontohur, Navoiy 21', '+998 97 444 55 66', '🧖', 3, 0, 201, 41, 41.3200, 69.2400, 1, '', 0, 0, 0, 0],
  [1005, 'avto', 'AutoPro Servis', "Avtomobil diagnostikasi, ta'mirlash va texnik xizmat ko'rsatish.", 'Yakkasaroy, Shota Rustaveli 15', '+998 90 666 77 88', '🔧', 3, 0, 302, 67, 41.2900, 69.2600, 0, '', 0, 0, 0, 0],
  [1006, 'veterinar', 'Vet Care', "Uy hayvonlari uchun klinika: emlash, davolash, grooming.", 'Olmazor, Qorasaroy 7', '+998 99 333 44 55', '🐾', 1, 0, 158, 33, 41.3500, 69.2100, 0, '', 0, 0, 0, 0],
  [1007, 'restoran', 'Gourmet House', "Milliy va yevropa taomlari, oilaviy muhit, oldindan stol band qilish.", 'Mirobod, Taraqqiyot 30', '+998 90 555 00 11', '🍽️', 6, 0, 451, 98, 41.3050, 69.2800, 0, '', 0, 0, 0, 0],
];
const bid = {};
B.forEach((b, i) => {
  const [owner, cat, name, desc, addr, phone, emoji, cap, promoted, rs, rc, lat, lng, ver, ptitle, ppct, pfirst, loyal, dep] = b;
  const r = bizIns.run(owner, cat, name, desc, addr, 'Toshkent', phone, emoji, cap, promoted, rs, rc, now - 86400 * 60, lat, lng, ver, ptitle, ppct, pfirst, loyal, dep);
  bid[name] = Number(r.lastInsertRowid);
  for (let d = 0; d < 7; d++) run("INSERT INTO work_hours(business_id,weekday,is_off,open,close,break_start,break_end) VALUES(?,?,?,?,?,?,?)", bid[name], d, d === 6 ? 1 : 0, cat === 'fitnes' ? '06:00' : '09:00', cat === 'fitnes' ? '23:00' : cat === 'restoran' ? '22:00' : '19:00', cat === 'fitnes' || cat === 'restoran' ? null : '13:00', cat === 'fitnes' || cat === 'restoran' ? null : '14:00');
});
const S = (biz, name, price, dur) => run('INSERT INTO services(business_id,name,price,duration_min) VALUES(?,?,?,?)', bid[biz], name, price, dur);
S('Barber King', 'Soch olish', 60000, 30); S('Barber King', 'Soqol olish', 40000, 20); S('Barber King', 'Bolalar sochi', 45000, 30); S('Barber King', 'Styling', 30000, 20); S('Barber King', 'Soch + soqol (kompleks)', 90000, 50);
S('Luna Beauty', 'Manikyur', 120000, 60); S('Luna Beauty', 'Pedikyur', 150000, 75); S('Luna Beauty', 'Kiprik uzaytirish', 250000, 90); S('Luna Beauty', 'Qosh shakli', 70000, 30);
S('Dental Plus', 'Konsultatsiya', 50000, 30); S('Dental Plus', 'Tish tozalash', 250000, 45); S('Dental Plus', 'Tish oqartirish', 900000, 60);
S('FitZone Gym', 'Bir martalik tashrif', 40000, 60); S('FitZone Gym', 'Shaxsiy trener', 150000, 60); S('FitZone Gym', 'Guruh mashg\'uloti', 60000, 60);
S('Aroma Spa', 'Klassik massaj', 280000, 60); S('Aroma Spa', 'Aromaterapiya', 350000, 90);
S('AutoPro Servis', 'Diagnostika', 120000, 60); S('AutoPro Servis', 'Moy almashtirish', 180000, 45);
S('Vet Care', 'Ko\'rik', 80000, 30); S('Vet Care', 'Emlash', 120000, 20);
S('Gourmet House', 'Stol band qilish (2 kishi)', 0, 90); S('Gourmet House', 'Stol band qilish (4 kishi)', 0, 120);
// ustalar
const ST = (biz, name, role, emoji) => { const r = run('INSERT INTO staff(business_id,name,role,emoji) VALUES(?,?,?,?)', bid[biz], name, role, emoji); const id = Number(r.lastInsertRowid); for (let d = 0; d < 7; d++) run('INSERT INTO staff_hours(staff_id,weekday,is_off,open,close,break_start,break_end) VALUES(?,?,?,?,?,?,?)', id, d, d === 6 ? 1 : 0, '09:00', '19:00', '13:00', '14:00'); return id; };
const stAziz = ST('Barber King', 'Aziz', 'Senior barber', '💇'), stBobur = ST('Barber King', 'Bobur', 'Barber', '✂️'), stKarim = ST('Barber King', 'Karim', 'Stilist', '💈');
ST('Luna Beauty', 'Dilnoza', 'Nail master', '💅'); ST('Luna Beauty', 'Sevara', 'Lash master', '👁');
// abonementlar
run('INSERT INTO packages(business_id,name,visits,price,valid_days) VALUES(?,?,?,?,?)', bid['Barber King'], '5 ta soch olish', 5, 250000, 90);
run('INSERT INTO packages(business_id,name,visits,price,valid_days) VALUES(?,?,?,?,?)', bid['Barber King'], '10 ta soch + soqol', 10, 750000, 180);
run('INSERT INTO packages(business_id,name,visits,price,valid_days) VALUES(?,?,?,?,?)', bid['FitZone Gym'], 'Oylik abonement (12 mashg\'ulot)', 12, 380000, 45);
// tarixiy bronlar (statistika uchun) + sharhlar
const bk = db.prepare("INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,price_orig,start_ts,end_ts,status,created_at,staff_id,staff_name) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
const svcs = db.prepare('SELECT * FROM services WHERE business_id=?').all(bid['Barber King']);
const staffs = [[stAziz, 'Aziz'], [stBobur, 'Bobur'], [stKarim, 'Karim']];
const mod = (n, m) => ((n % m) + m) % m;
const mk = (day, hour, cust, status, svc = svcs[mod(day + hour, 3)], stf = staffs[mod(day + hour, 3)]) => {
  const base = dayStart(addDays(today, day)); const st = base + hour * 3600 + (cust % 2) * 1800;
  return Number(bk.run(bid['Barber King'], svc.id, cust, svc.name, svc.price, svc.price, st, st + svc.duration_min * 60, status, now - 86400 * 40, stf[0], stf[1]).lastInsertRowid);
};
const REV = [['Juda zo\'r! Aziz ustaga rahmat, soch aynan o\'zim xohlagandek bo\'ldi.', 5], ['Toza, tez va qulay. Onlayn bron juda qulay ekan.', 5], ['Har safar shu yerga kelaman. Narxlar adolatli.', 5], ['Bobur usta ajoyib ishlaydi, tavsiya qilaman!', 5], ['Kutmasdan, aniq vaqtida qabul qilishdi.', 5], ['Yaxshi, lekin to\'xtash joyi kam.', 4], ['Soqol olish a\'lo darajada.', 5], ['Bolamning sochini juda chiroyli qirqishdi.', 5]];
let ri = 0;
for (let day = -29; day <= -1; day++) for (const h of [10, 11, 15, 16]) { if (((day + h) % 5) === 0) continue; const id = mk(day, h, 3000 + mod(day * 7 + h, 20), (day + h) % 13 === 0 ? 'no_show' : 'completed'); if (ri < REV.length && day > -12 && h === 11) { run('INSERT INTO reviews(booking_id,business_id,customer_id,rating,comment,reply,created_at) VALUES(?,?,?,?,?,?,?)', id, bid['Barber King'], db.prepare('SELECT customer_id c FROM bookings WHERE id=?').get(id).c, REV[ri][1], REV[ri][0], ri === 1 ? 'Rahmat! Sizni yana kutib qolamiz 🙌' : '', now - 86400 * (-day)); ri++; } }
// Malika (demo mijoz): oldingi 3 ta tashrif, bitta kelgusi bron
for (const d of [-40, -26, -12]) mk(d, 12, 2000, 'completed', svcs[0], staffs[0]);
db.prepare("UPDATE bookings SET customer_id=2000 WHERE 0").run();
// bugun: egasi uchun jadval
mk(0, 9, 3001, 'completed', svcs[0], staffs[0]); mk(0, 10, 3002, 'confirmed', svcs[1], staffs[1]); mk(0, 11, 3003, 'confirmed', svcs[0], staffs[2]); mk(0, 12, 3004, 'pending', svcs[2], staffs[0]); mk(0, 14, 3005, 'confirmed', svcs[0], staffs[1]); mk(0, 15, 3006, 'pending', svcs[1], staffs[2]); mk(0, 16, 3007, 'confirmed', svcs[4], staffs[0]);
// ertaga va undan keyin
for (const [d, h, c] of [[1, 10, 3008], [1, 11, 3009], [1, 15, 3010], [2, 10, 3011], [2, 12, 3012], [3, 11, 3013], [3, 16, 3014]]) mk(d, h, c, 'confirmed');
// Malika: bitta kelgusi bron
{ const base = dayStart(addDays(today, 2)); const st = base + 15 * 3600; bk.run(bid['Barber King'], svcs[0].id, 2000, svcs[0].name, svcs[0].price, svcs[0].price, st, st + 1800, 'confirmed', now - 3600, stBobur, 'Bobur'); }
// to'lovlar va hisob (komissiya demo)
for (let i = 0; i < 9; i++) run('INSERT INTO payments(charge_id,kind,user_id,ref_id,amount,currency,created_at,fee,business_id,refunded) VALUES(?,?,?,?,?,?,?,?,?,0)', 'demo-' + i, i % 3 === 0 ? 'package' : 'deposit', 3000 + i, i, [250000, 30000, 18000, 750000, 27000, 36000, 250000, 24000, 45000][i], 'UZS', now - 86400 * (i * 3 + 1), Math.round([250000, 30000, 18000, 750000, 27000, 36000, 250000, 24000, 45000][i] * 0.03), bid['Barber King']);
run('INSERT INTO payouts(business_id,amount,note,created_at) VALUES(?,?,?,?)', bid['Barber King'], 600000, 'Noyabr', now - 86400 * 9);
run("INSERT INTO reports(reporter_id,target_type,target_id,reason,created_at) VALUES(2000,'business',?,?,?)", bid['Aroma Spa'], 'Telefon raqami noto\'g\'ri ko\'rsatilgan', now - 3600);
run('INSERT INTO favorites(user_id,business_id) VALUES(2000,?)', bid['Luna Beauty']);
// Malika sodiqlik: 3 ta tashrif bor
console.log('seed ok', bid);
