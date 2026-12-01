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
db.prepare("INSERT INTO businesses(id,owner_id,category_id,name,min_notice_min,created_at) VALUES(1,1,'sartarosh','B',0,?)").run(nowSec());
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
  assert.equal(priceFor(biz(), svc, 9).price, 50000);
  db.prepare('UPDATE users SET pro_until=? WHERE id=1').run(nowSec() + 1000);
  assert.equal(priceFor(biz(), svc, 9).price, 40000);
  db.prepare("UPDATE bookings SET status='completed' WHERE customer_id=9").run();
  for (let i = 0; i < 2; i++) db.prepare("INSERT INTO bookings(business_id,service_id,customer_id,service_name,price,start_ts,end_ts,status,created_at) VALUES(1,1,9,'x',0,1,2,'completed',1)").run();
  assert.equal(priceFor(biz(), svc, 9).price, 0); // 3-tashrif bepul
});

test('rus tili lug\'ati: bot xabarlari tarjima qilinadi', async () => {
  const { translate } = await import('../src/i18n.js');
  assert.match(translate('🔔 <b>Yangi bron</b>\n🏢 X'), /Новая запись/);
  assert.equal(translate('Bron'), 'Запись');
});
