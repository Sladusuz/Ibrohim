import { config } from './config.js';
import { IS_CF } from './runtime.js';
import { makeDriver } from '#db-driver';

let drv = null;
const need = () => { if (!drv) throw new Error('DB hali ishga tushirilmagan'); return drv; };
/** Barcha modullar shu `db` orqali ishlaydi (drayver Node yoki Cloudflare bo'lishi mumkin). */
export const db = {
  prepare: (sql) => ({ get: (...a) => need().get(sql, a), all: (...a) => need().all(sql, a), run: (...a) => need().run(sql, a) }),
  exec: (sql) => need().exec(sql),
};
export const tx = (fn) => need().tx(fn);
export function initDb(driver) { drv = driver; migrate(); }

function migrate() {
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY,
  first_name TEXT, last_name TEXT, username TEXT,
  phone TEXT, city TEXT,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS categories(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS businesses(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '', emoji TEXT NOT NULL DEFAULT '',
  slot_step INTEGER NOT NULL DEFAULT 30,
  capacity INTEGER NOT NULL DEFAULT 1,
  auto_confirm INTEGER NOT NULL DEFAULT 1,
  min_notice_min INTEGER NOT NULL DEFAULT 30,
  max_days_ahead INTEGER NOT NULL DEFAULT 30,
  cancel_before_min INTEGER NOT NULL DEFAULT 60,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  promoted_until INTEGER NOT NULL DEFAULT 0,
  rating_sum INTEGER NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_biz_cat ON businesses(category_id, is_active, is_blocked);
CREATE INDEX IF NOT EXISTS idx_biz_owner ON businesses(owner_id);
CREATE TABLE IF NOT EXISTS work_hours(
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL,
  is_off INTEGER NOT NULL DEFAULT 0,
  open TEXT NOT NULL DEFAULT '09:00', close TEXT NOT NULL DEFAULT '18:00',
  break_start TEXT, break_end TEXT,
  PRIMARY KEY(business_id, weekday)
);
CREATE TABLE IF NOT EXISTS services(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0,
  duration_min INTEGER NOT NULL DEFAULT 30,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_serv_biz ON services(business_id);
CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  service_id INTEGER NOT NULL REFERENCES services(id),
  customer_id INTEGER NOT NULL REFERENCES users(id),
  service_name TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0,
  start_ts INTEGER NOT NULL, end_ts INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending|confirmed|completed|no_show|cancelled|expired
  note TEXT NOT NULL DEFAULT '',
  reminded INTEGER NOT NULL DEFAULT 0,
  ask_sent INTEGER NOT NULL DEFAULT 0,
  cancelled_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_book_biz ON bookings(business_id, start_ts);
CREATE INDEX IF NOT EXISTS idx_book_cust ON bookings(customer_id, start_ts);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  customer_id INTEGER NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL, comment TEXT NOT NULL DEFAULT '', reply TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rev_biz ON reviews(business_id, created_at);
CREATE TABLE IF NOT EXISTS favorites(
  user_id INTEGER NOT NULL, business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  PRIMARY KEY(user_id, business_id)
);
CREATE TABLE IF NOT EXISTS closed_dates(
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  date TEXT NOT NULL, PRIMARY KEY(business_id, date)
);
CREATE TABLE IF NOT EXISTS promotions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  days INTEGER NOT NULL, stars INTEGER NOT NULL,
  charge_id TEXT UNIQUE, source TEXT NOT NULL DEFAULT 'stars',
  created_at INTEGER NOT NULL
);
`);

function addCol(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
// users
addCol('users', 'lang', "TEXT NOT NULL DEFAULT 'uz'");
addCol('users', 'lang_set', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'pro_until', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'referred_by', 'INTEGER');
addCol('users', 'bonus_days', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'ref_rewarded', 'INTEGER NOT NULL DEFAULT 0');
// categories
addCol('categories', 'name_ru', "TEXT NOT NULL DEFAULT ''");
// businesses
for (const [c, d] of [['lat', 'REAL'], ['lng', 'REAL'], ['verified', 'INTEGER NOT NULL DEFAULT 0'], ['verify_requested', 'INTEGER NOT NULL DEFAULT 0'],
  ['promo_title', "TEXT NOT NULL DEFAULT ''"], ['promo_percent', 'INTEGER NOT NULL DEFAULT 0'], ['promo_until', 'INTEGER NOT NULL DEFAULT 0'], ['promo_first_only', 'INTEGER NOT NULL DEFAULT 0'],
  ['loyalty_every', 'INTEGER NOT NULL DEFAULT 0'], ['deposit_percent', 'INTEGER NOT NULL DEFAULT 0']]) addCol('businesses', c, d);
// bookings
for (const [c, d] of [['staff_id', 'INTEGER'], ['staff_name', "TEXT NOT NULL DEFAULT ''"], ['price_orig', 'INTEGER NOT NULL DEFAULT 0'], ['deposit', 'INTEGER NOT NULL DEFAULT 0'], ['expires_at', 'INTEGER NOT NULL DEFAULT 0'], ['pay_note', "TEXT NOT NULL DEFAULT ''"]]) addCol('bookings', c, d);
addCol('reviews', 'is_hidden', 'INTEGER NOT NULL DEFAULT 0');
addCol('businesses', 'sub_until', 'INTEGER NOT NULL DEFAULT 0');
addCol('businesses', 'sub_free', 'INTEGER NOT NULL DEFAULT 0');
addCol('businesses', 'sub_notified', 'INTEGER NOT NULL DEFAULT 99');
addCol('businesses', 'sub_request', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'trial_used', 'INTEGER NOT NULL DEFAULT 0');
db.exec(`
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins(user_id INTEGER PRIMARY KEY, added_at INTEGER NOT NULL, via TEXT NOT NULL DEFAULT 'bot');
CREATE TABLE IF NOT EXISTS admin_attempts(user_id INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sub_payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL, owner_id INTEGER NOT NULL,
  method TEXT NOT NULL, -- trial | telegram | manual | admin
  days INTEGER NOT NULL, amount INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
  charge_id TEXT UNIQUE, paid_until INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subpay_biz ON sub_payments(business_id);
`);
addCol('reviews', 'photo', "TEXT NOT NULL DEFAULT ''");
addCol('categories', 'name_en', "TEXT NOT NULL DEFAULT ''");
addCol('businesses', 'rebook_days', 'INTEGER NOT NULL DEFAULT 28');
addCol('bookings', 'rebook_sent', 'INTEGER NOT NULL DEFAULT 0');
addCol('bookings', 'package_cp_id', 'INTEGER');
addCol('bookings', 'service_ids', "TEXT NOT NULL DEFAULT ''");
addCol('users', 'last_rebook_ts', 'INTEGER NOT NULL DEFAULT 0');
addCol('users', 'notify_marketing', 'INTEGER NOT NULL DEFAULT 1');
db.exec(`
CREATE TABLE IF NOT EXISTS packages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL, visits INTEGER NOT NULL, price INTEGER NOT NULL, valid_days INTEGER NOT NULL DEFAULT 90,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS customer_packages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  package_id INTEGER NOT NULL REFERENCES packages(id),
  business_id INTEGER NOT NULL REFERENCES businesses(id),
  customer_id INTEGER NOT NULL, buyer_id INTEGER NOT NULL,
  name TEXT NOT NULL, remaining INTEGER NOT NULL, visits INTEGER NOT NULL, price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | active
  expires_at INTEGER NOT NULL DEFAULT 0, valid_days INTEGER NOT NULL DEFAULT 90,
  gift INTEGER NOT NULL DEFAULT 0, code TEXT, redeemed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cp_code ON customer_packages(code) WHERE code IS NOT NULL;
CREATE TABLE IF NOT EXISTS payouts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS staff(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', emoji TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_staff_biz ON staff(business_id);
CREATE TABLE IF NOT EXISTS staff_hours(
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL, is_off INTEGER NOT NULL DEFAULT 0,
  open TEXT NOT NULL DEFAULT '09:00', close TEXT NOT NULL DEFAULT '18:00',
  break_start TEXT, break_end TEXT, PRIMARY KEY(staff_id, weekday)
);
CREATE TABLE IF NOT EXISTS photos(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  file TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photos_biz ON photos(business_id, sort);
CREATE TABLE IF NOT EXISTS waitlist(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL, date TEXT NOT NULL, created_at INTEGER NOT NULL,
  UNIQUE(business_id, customer_id, date)
);
CREATE TABLE IF NOT EXISTS files(
  name TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL, target_type TEXT NOT NULL, target_id INTEGER NOT NULL,
  reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL,
  UNIQUE(reporter_id, target_type, target_id)
);
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT, charge_id TEXT UNIQUE, kind TEXT NOT NULL,
  user_id INTEGER NOT NULL, ref_id INTEGER, amount INTEGER NOT NULL, currency TEXT NOT NULL, created_at INTEGER NOT NULL
);
`);

addCol('payments', 'fee', 'INTEGER NOT NULL DEFAULT 0');
addCol('payments', 'business_id', 'INTEGER');
addCol('payments', 'refunded', 'INTEGER NOT NULL DEFAULT 0');

{ // mavjud bizneslarga bepul davr (obuna tizimi joriy qilinganda)
  const rows = db.prepare('SELECT id,owner_id FROM businesses WHERE sub_until=0 AND sub_free=0 AND created_at IS NOT NULL AND id IN (SELECT id FROM businesses WHERE sub_until=0) AND NOT EXISTS (SELECT 1 FROM sub_payments p WHERE p.business_id=businesses.id)').all();
  const nowTs = Math.floor(Date.now() / 1000), until = nowTs + (Number(config.trialDays) || 30) * 86400;
  for (const r of rows) {
    db.prepare('UPDATE businesses SET sub_until=? WHERE id=?').run(until, r.id);
    db.prepare("INSERT INTO sub_payments(business_id,owner_id,method,days,amount,note,paid_until,created_at) VALUES(?,?,'trial',?,0,'Mavjud biznes: bepul davr',?,?)").run(r.id, r.owner_id, config.trialDays, until, nowTs);
    db.prepare('UPDATE users SET trial_used=1 WHERE id=?').run(r.owner_id);
  }
}

const CATS = [
  ['sartarosh', 'Sartaroshxona', '💈'], ['guzallik', "Go'zallik saloni", '💅'],
  ['spa', 'Spa va massaj', '🧖'], ['klinika', 'Klinika / Shifokor', '🩺'],
  ['stomatolog', 'Stomatologiya', '🦷'], ['veterinar', 'Veterinariya', '🐾'],
  ['avto', 'Avto servis', '🔧'], ['avtoyuvish', 'Avto yuvish', '🚿'],
  ['fitnes', 'Fitnes / Sport', '🏋️'], ['talim', "Ta'lim / Kurslar", '🎓'],
  ['yurist', 'Yurist / Notarius', '⚖️'], ['restoran', 'Restoran / Kafe', '🍽️'],
  ['foto', 'Foto / Video studiya', '📸'], ['tikuv', 'Atelye / Tikuvchilik', '🧵'],
  ['psixolog', 'Psixolog / Maslahat', '🧠'], ['xizmat', 'Maishiy xizmat', '🛠️'],
  ['boshqa', 'Boshqa', '✨'],
];
const ins = db.prepare('INSERT INTO categories(id,name,emoji,sort) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, emoji=excluded.emoji, sort=excluded.sort');
const RU = { sartarosh: 'Барбершоп', guzallik: 'Салон красоты', spa: 'СПА и массаж', klinika: 'Клиника / Врач', stomatolog: 'Стоматология', veterinar: 'Ветеринария', avto: 'Автосервис', avtoyuvish: 'Автомойка', fitnes: 'Фитнес / Спорт', talim: 'Образование / Курсы', yurist: 'Юрист / Нотариус', restoran: 'Ресторан / Кафе', foto: 'Фото / Видео студия', tikuv: 'Ателье', psixolog: 'Психолог / Консультация', xizmat: 'Бытовые услуги', boshqa: 'Другое' };
CATS.forEach(([id, name, emoji], i) => ins.run(id, name, emoji, i));
const EN = { sartarosh: 'Barbershop', guzallik: 'Beauty salon', spa: 'Spa & massage', klinika: 'Clinic / Doctor', stomatolog: 'Dentistry', veterinar: 'Veterinary', avto: 'Car service', avtoyuvish: 'Car wash', fitnes: 'Fitness / Sports', talim: 'Education / Courses', yurist: 'Lawyer / Notary', restoran: 'Restaurant / Cafe', foto: 'Photo / Video studio', tikuv: 'Tailor / Atelier', psixolog: 'Psychologist / Counseling', xizmat: 'Home services', boshqa: 'Other' };
for (const [id, n] of Object.entries(EN)) db.prepare('UPDATE categories SET name_en=? WHERE id=?').run(n, id);
for (const [id, n] of Object.entries(RU)) db.prepare('UPDATE categories SET name_ru=? WHERE id=?').run(n, id);

}
if (!IS_CF) initDb(makeDriver());
