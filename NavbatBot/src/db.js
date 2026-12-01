import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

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
CATS.forEach(([id, name, emoji], i) => ins.run(id, name, emoji, i));
