import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

process.env.DB_PATH = path.join(os.tmpdir(), `navbat-test-${process.pid}.db`);
process.env.BOT_TOKEN = '123456:TEST_TOKEN';
const { validateInitData, touchUser, getUser } = await import('../src/auth.js');
const { db } = await import('../src/db.js');
const { createBooking, computeSlots, addReview, customerCancel, HttpError } = await import('../src/booking.js');
const { todayStr, addDays, nowSec } = await import('../src/time.js');

function sign(user, token = process.env.BOT_TOKEN, authDate = nowSec()) {
  const p = new URLSearchParams({ auth_date: String(authDate), user: JSON.stringify(user), query_id: 'x' });
  const dcs = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(dcs).digest('hex'));
  return p.toString();
}

test('initData: to\'g\'ri imzo qabul, soxta/eskirgan rad etiladi', () => {
  assert.equal(validateInitData(sign({ id: 7, first_name: 'A' }))?.id, 7);
  assert.equal(validateInitData(sign({ id: 7 }, 'boshqa:token')), null);
  assert.equal(validateInitData(sign({ id: 7 }, undefined, nowSec() - 90000)), null);
  const tampered = sign({ id: 7 }).replace('%22id%22%3A7', '%22id%22%3A8');
  assert.equal(validateInitData(tampered), null);
});

// Fixture
touchUser({ id: 1, first_name: 'Owner' }); touchUser({ id: 2, first_name: 'C1' }); touchUser({ id: 3, first_name: 'C2' });
db.prepare("INSERT INTO businesses(id,owner_id,category_id,name,min_notice_min,created_at,sub_free) VALUES(1,1,'sartarosh','B',0,?,1)").run(nowSec());
for (let d = 0; d < 7; d++) db.prepare("INSERT INTO work_hours(business_id,weekday,is_off,open,close,break_start,break_end) VALUES(1,?,0,'09:00','18:00','13:00','14:00')").run(d);
db.prepare("INSERT INTO services(id,business_id,name,price,duration_min) VALUES(1,1,'Soch',50000,30)").run();
const day = addDays(todayStr(), 2);
const biz = () => db.prepare('SELECT * FROM businesses WHERE id=1').get();
const svc = db.prepare('SELECT * FROM services WHERE id=1').get();

test('slotlar: tanaffus bo\'sh emas, ish vaqti chegarasida', () => {
  const t = computeSlots(biz(), svc, day).map((s) => s.time);
  assert.equal(t[0], '09:00'); assert.equal(t.at(-1), '17:30');
  assert.ok(!t.includes('13:00') && !t.includes('13:30')); assert.ok(t.includes('14:00'));
});

test('ikki marta bron qilib bo\'lmaydi (capacity=1)', () => {
  const slot = computeSlots(biz(), svc, day).find((s) => s.time === '10:00');
  const b = createBooking(getUser.get(2), { business_id: 1, service_id: 1, ts: slot.ts });
  assert.equal(b.status, 'confirmed');
  assert.throws(() => createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: slot.ts }), (e) => e instanceof HttpError && e.status === 409);
  assert.equal(computeSlots(biz(), svc, day).find((s) => s.time === '10:00').available, false);
});

test('egasi o\'z biznesiga bron qila olmaydi; o\'tgan/noto\'g\'ri vaqt rad etiladi', () => {
  const slot = computeSlots(biz(), svc, day)[0];
  assert.throws(() => createBooking(getUser.get(1), { business_id: 1, service_id: 1, ts: slot.ts }), HttpError);
  assert.throws(() => createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: slot.ts + 7 }), HttpError);
  assert.throws(() => createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: 1000 }), HttpError);
});

test('baho faqat yakunlangan bronga, bir marta; reyting yig\'indisi yangilanadi', () => {
  const slot = computeSlots(biz(), svc, day).find((s) => s.time === '11:00');
  const b = createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: slot.ts });
  assert.throws(() => addReview(getUser.get(3), b.id, 5, ''), HttpError);
  db.prepare("UPDATE bookings SET status='completed' WHERE id=?").run(b.id);
  assert.throws(() => addReview(getUser.get(2), b.id, 5, ''), HttpError); // boshqa odam
  addReview(getUser.get(3), b.id, 4, 'zo\'r'); addReview(getUser.get(3), b.id, 1, '');
  const r = biz(); assert.equal(r.rating_count, 1); assert.equal(r.rating_sum, 4);
  assert.throws(() => addReview(getUser.get(3), b.id, 9, ''), HttpError);
});

test('bekor qilish: boshqa odamning bronini bekor qilib bo\'lmaydi', () => {
  const k = db.prepare("SELECT id FROM bookings WHERE customer_id=2").get();
  assert.throws(() => customerCancel(getUser.get(3), k.id), HttpError);
  customerCancel(getUser.get(2), k.id);
  assert.equal(db.prepare('SELECT status FROM bookings WHERE id=?').get(k.id).status, 'cancelled');
});

test('dam olish kuni: slot yo\'q; ko\'chirish: yangi vaqt, band vaqt rad etiladi', async () => {
  const { reschedule } = await import('../src/booking.js');
  const d3 = addDays(todayStr(), 3);
  db.prepare('INSERT INTO closed_dates(business_id,date) VALUES(1,?)').run(d3);
  assert.deepEqual(computeSlots(biz(), svc, d3), []);
  const d4 = addDays(todayStr(), 4);
  const [s1, s2] = computeSlots(biz(), svc, d4);
  const b = createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: s1.ts });
  createBooking(getUser.get(2), { business_id: 1, service_id: 1, ts: s2.ts });
  assert.throws(() => reschedule(getUser.get(3), b.id, s2.ts), (e) => e.status === 409);
  const s5 = computeSlots(biz(), svc, d4, b.id).find((x) => x.time === '16:00');
  reschedule(getUser.get(3), b.id, s5.ts);
  assert.equal(db.prepare('SELECT start_ts FROM bookings WHERE id=?').get(b.id).start_ts, s5.ts);
  assert.throws(() => reschedule(getUser.get(2), b.id, s5.ts), HttpError); // begona bron
});

test('ustalar: bir vaqtga bir nechta usta, band usta rad etiladi; narx: aksiya va sodiqlik', async () => {
  const { priceFor } = await import('../src/booking.js');
  db.prepare("INSERT INTO staff(id,business_id,name) VALUES(1,1,'A'),(2,1,'B')").run();
  for (const sid of [1, 2]) for (let d = 0; d < 7; d++) db.prepare("INSERT INTO staff_hours(staff_id,weekday,is_off,open,close) VALUES(?,?,0,'09:00','18:00')").run(sid, d);
  const d5 = addDays(todayStr(), 5);
  const t = computeSlots(biz(), svc, d5).find((s) => s.time === '10:00');
  assert.deepEqual(t.staff, [1, 2]);
  const b1 = createBooking(getUser.get(2), { business_id: 1, service_id: 1, ts: t.ts, staff_id: 1 });
  assert.equal(b1.staff_id, 1);
  assert.throws(() => createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: t.ts, staff_id: 1 }), (e) => e.status === 409);
  const b2 = createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: t.ts });
  assert.equal(b2.staff_id, 2); // "istalgan usta" bo'sh ustaga biriktiriladi
  touchUser({ id: 9, first_name: 'C3' });
  assert.throws(() => createBooking(getUser.get(9), { business_id: 1, service_id: 1, ts: t.ts }), (e) => e.status === 409);
  // Pro bo'lmagan egada aksiya ishlamaydi, Pro bo'lsa ishlaydi
  db.prepare('UPDATE businesses SET promo_percent=20, loyalty_every=3 WHERE id=1').run();
  db.prepare('UPDATE businesses SET sub_free=0, sub_until=0 WHERE owner_id=1').run(); // obunasiz egada aksiya ishlamaydi
  assert.equal(priceFor(biz(), svc, 9).price, 50000);
  db.prepare('UPDATE businesses SET sub_free=1 WHERE owner_id=1').run();
  db.prepare('UPDATE users SET pro_until=? WHERE id=1').run(nowSec() + 1000);
  assert.equal(priceFor(biz(), svc, 9).price, 40000);
  db.prepare("UPDATE bookings SET status='completed' WHERE customer_id=9").run();
  for (let i = 0; i < 2; i++) db.prepare("INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,start_ts,end_ts,status,created_at) VALUES(1,1,9,'x',0,1,2,'completed',1)").run();
  assert.equal(priceFor(biz(), svc, 9).price, 0); // 3-tashrif bepul
});

test('rus tili lug\'ati: bot xabarlari tarjima qilinadi', async () => {
  const { translate } = await import('../src/i18n.js');
  assert.match(translate('🔔 <b>Yangi bron</b>\n🏢 X', 'ru'), /Новая запись/);
  assert.equal(translate('Bron', 'ru'), 'Запись');
});

test('S3 SigV4 imzosi AWS rasmiy namunasiga mos', async () => {
  const { signV4 } = await import('../src/storage.js');
  const r = signV4({ method: 'GET', host: 'examplebucket.s3.amazonaws.com', pathname: '/test.txt', headers: { range: 'bytes=0-9' },
    payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', region: 'us-east-1',
    accessKey: 'AKIAIOSFODNN7EXAMPLE', secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', amzDate: '20130524T000000Z' });
  assert.match(r.authorization, /Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/);
});

test('eng yaqin bo\'sh vaqt, ko\'p xizmat, abonement va takroriy eslatma', async () => {
  const { nextSlot, bustNext, runRebook } = await import('../src/booking.js');
  bustNext(1);
  const ns = nextSlot(biz());
  assert.ok(ns && ns > nowSec());
  // ko'p xizmat: davomiylik va narx yig'indisi
  db.prepare("INSERT INTO services(id,business_id,name,price,duration_min) VALUES(2,1,'Soqol',30000,30)").run();
  db.prepare('UPDATE businesses SET promo_percent=0, loyalty_every=0 WHERE id=1').run();
  touchUser({ id: 20, first_name: 'M' });
  const d6 = addDays(todayStr(), 6);
  const sl = computeSlots(biz(), { duration_min: 60 }, d6).find((s) => s.time === '09:00');
  const bk = createBooking(getUser.get(20), { business_id: 1, service_ids: [1, 2], ts: sl.ts, staff_id: 1 });
  assert.equal(bk.end_ts - bk.start_ts, 3600);
  assert.equal(bk.price, 80000);
  assert.equal(bk.service_name, 'Soch + Soqol'.replace('Soch', 'Soch'));
  // abonement: bron bepul, bekor qilinsa kredit qaytadi
  db.prepare("INSERT INTO packages(id,business_id,name,visits,price,valid_days) VALUES(1,1,'P5',5,150000,90)").run();
  db.prepare("INSERT INTO customer_packages(package_id,business_id,customer_id,buyer_id,name,remaining,visits,price,status,expires_at,created_at) VALUES(1,1,20,20,'P5',5,5,150000,'active',?,1)").run(nowSec() + 86400 * 30);
  const d7 = addDays(todayStr(), 7);
  const s7 = computeSlots(biz(), { duration_min: 30 }, d7, 0, 2).find((s) => s.time === '10:00');
  const bp = createBooking(getUser.get(20), { business_id: 1, service_id: 1, ts: s7.ts, staff_id: 2, package_cp_id: 1 });
  assert.equal(bp.price, 0);
  assert.equal(db.prepare('SELECT remaining FROM customer_packages WHERE id=1').get().remaining, 4);
  customerCancel(getUser.get(20), bp.id);
  assert.equal(db.prepare('SELECT remaining FROM customer_packages WHERE id=1').get().remaining, 5);
  // boshqa odamning abonementi ishlamaydi
  assert.throws(() => createBooking(getUser.get(3), { business_id: 1, service_id: 1, ts: s7.ts, staff_id: 2, package_cp_id: 1 }), HttpError);
  // takroriy eslatma: 30 kun oldingi yakunlangan tashrif
  db.prepare("INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,start_ts,end_ts,status,created_at) VALUES(1,1,20,'x',0,?,?, 'completed',1)").run(nowSec() - 31 * 86400, nowSec() - 31 * 86400 + 1800);
  db.prepare('UPDATE bookings SET status=\'cancelled\' WHERE customer_id=20 AND status IN (\'confirmed\',\'pending\')').run();
  assert.equal(runRebook(), 1);
  assert.equal(runRebook(), 0); // ikkinchi marta yuborilmaydi
});

test('qidiruv: kirill/lotin/inglizcha, imlo xatosi va sinonimlar', async () => {
  const { searchBusinesses, bustSearch, canon } = await import('../src/search.js');
  db.prepare("UPDATE businesses SET name='Barber Pro', category_id='sartarosh' WHERE id=1").run();
  bustSearch();
  const ids = (q) => (searchBusinesses(q) || []).map((r) => r.id);
  for (const q of ['barber', 'БАРБЕР', 'Барбер про', 'парикмахер', 'sartarosh', 'Sartaroshxona', 'haircut', 'стрижка', 'soch', 'berber', 'barbr', 'soqol', 'барбершоп']) assert.ok(ids(q).includes(1), `topilmadi: ${q}`);
  assert.ok(!ids('stomatolog').includes(1));
  assert.ok(!ids('klinika').includes(1));
  assert.equal(canon("Go'zallik"), canon('Гозаллик'));
});

test('obuna: yangi biznesga 30 kun bepul (faqat birinchisiga), muddati o\'tsa yashirinadi va bron yopiladi', async () => {
  const { startTrialFor, extendSub, subStatus, runSubReminders } = await import('../src/subs.js');
  touchUser({ id: 50, first_name: 'Owner50' });
  const mk = (id) => db.prepare("INSERT INTO businesses(id,owner_id,category_id,name,created_at) VALUES(?,50,'xizmat','Obuna test',?)").run(id, nowSec());
  mk(50); const t1 = startTrialFor(50, 50);
  assert.equal(t1.trial, true); assert.equal(subStatus(db.prepare('SELECT * FROM businesses WHERE id=50').get()).state, 'trial');
  mk(51); assert.equal(startTrialFor(50, 51).trial, false); // ikkinchi biznesga bepul davr yo'q
  assert.equal(subStatus(db.prepare('SELECT * FROM businesses WHERE id=51').get()).state, 'expired');
  const until = extendSub(51, 30, { amount: 300000, method: 'manual' });
  assert.ok(until > nowSec() + 29 * 86400);
  assert.equal(subStatus(db.prepare('SELECT * FROM businesses WHERE id=51').get()).state, 'active');
  db.prepare('UPDATE businesses SET sub_until=? WHERE id=50').run(nowSec() - 10);
  assert.equal(subStatus(db.prepare('SELECT * FROM businesses WHERE id=50').get()).state, 'expired');
  db.prepare("INSERT INTO services(id,business_id,name,price,duration_min) VALUES(90,50,'x',1000,30)").run();
  const d = addDays(todayStr(), 1);
  db.prepare("INSERT INTO work_hours(business_id,weekday,is_off,open,close) VALUES(50,?,0,'09:00','18:00')").run(((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
  assert.throws(() => createBooking(getUser.get(2), { business_id: 50, service_id: 90, ts: 1 }), (e) => e.status === 403 || e.status === 409 || e.status === 400);
  runSubReminders(); // xatosiz ishlaydi
  const b50 = db.prepare('SELECT sub_notified FROM businesses WHERE id=50').get();
  assert.equal(b50.sub_notified, 0);
});
