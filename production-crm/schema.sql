-- Ishlab chiqarish CRM — D1 (SQLite) sxemasi

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER UNIQUE NOT NULL,
  name TEXT,
  username TEXT,
  role TEXT NOT NULL DEFAULT 'viewer',      -- owner | admin | manager | worker | viewer
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | active | blocked
  notify TEXT NOT NULL DEFAULT 'all',       -- all | important | off
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Xomashyo (raw) va tayyor mahsulot (product)
CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                        -- raw | product
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',           -- kg | sht | l | m | qop
  price REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'UZS',      -- UZS | USD
  min_stock REAL NOT NULL DEFAULT 0,
  category TEXT,
  sku TEXT,
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Har bir harakat: kirim / chiqim / qaytish / tuzatish / ishlab chiqarish / sotuv
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES materials(id),
  type TEXT NOT NULL,         -- opening | in | out | return | adjust | prod_in | prod_out | sale
  qty REAL NOT NULL,          -- har doim musbat (adjust'da ham modul)
  delta REAL NOT NULL,        -- qoldiqqa ta'siri (+/-)
  price REAL,
  currency TEXT,
  date TEXT NOT NULL,         -- YYYY-MM-DD (Toshkent vaqti)
  partner_id INTEGER,
  production_id INTEGER,
  order_id INTEGER,
  note TEXT,
  user_id INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mov_mat_date ON movements(material_id, date);
CREATE INDEX IF NOT EXISTS idx_mov_date ON movements(date);

-- Retsept (BOM): 1 birlik mahsulot uchun xomashyo sarfi
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES materials(id),
  material_id INTEGER NOT NULL REFERENCES materials(id),
  qty REAL NOT NULL,
  UNIQUE(product_id, material_id)
);

CREATE TABLE IF NOT EXISTS productions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES materials(id),
  qty REAL NOT NULL,
  date TEXT NOT NULL,
  shift TEXT,
  note TEXT,
  user_id INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Mijozlar va yetkazib beruvchilar
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL DEFAULT 'client',      -- client | supplier
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER REFERENCES partners(id),
  date TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'new',       -- new | in_progress | ready | shipped | cancelled
  currency TEXT NOT NULL DEFAULT 'UZS',
  total REAL NOT NULL DEFAULT 0,
  note TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES materials(id),
  qty REAL NOT NULL,
  price REAL NOT NULL DEFAULT 0
);

-- To'lovlar: in = mijozdan olingan, out = yetkazib beruvchiga berilgan
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER REFERENCES partners(id),
  order_id INTEGER,
  direction TEXT NOT NULL DEFAULT 'in',
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'UZS',
  method TEXT DEFAULT 'naqd',               -- naqd | karta | bank
  date TEXT NOT NULL,
  note TEXT,
  user_id INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Har bir o'zgarish tarixi
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,       -- create | update | delete | system
  entity TEXT NOT NULL,
  entity_id INTEGER,
  summary TEXT NOT NULL,
  data TEXT,
  important INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_id ON audit_log(id);

CREATE TABLE IF NOT EXISTS ai_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings(key, value) VALUES
  ('usd_rate', '12000'),
  ('company', 'Ishlab chiqarish'),
  ('daily_report', '1');

-- Bot orqali AI taklif qilgan, tasdiqlanishi kutilayotgan amallar
CREATE TABLE IF NOT EXISTS pending_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  data TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Har kungi yuborilgan hisobotdagi yakuniy qoldiqlar (keyin eski ma'lumot o'zgartirilganini aniqlash uchun)
CREATE TABLE IF NOT EXISTS daily_snapshots (
  date TEXT NOT NULL,
  material_id INTEGER NOT NULL,
  qty REAL NOT NULL,
  value REAL,
  PRIMARY KEY (date, material_id)
);
