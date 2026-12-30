-- Biltronix Automobile — Cloudflare D1 (SQLite) Schema
-- Apply locally:  npx wrangler d1 execute biltronix-db --local --file=./d1/schema.sql
-- Apply remotely: npx wrangler d1 execute biltronix-db --remote --file=./d1/schema.sql

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_code TEXT NOT NULL,
  customer TEXT NOT NULL,
  service TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  vehicle TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL,
  item TEXT NOT NULL,
  customer TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'Website',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  primary_image_url TEXT NOT NULL DEFAULT '',
  feature_image_url TEXT NOT NULL DEFAULT '',
  other_image_urls TEXT NOT NULL DEFAULT '[]',
  sold_out INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'car-parts',
  stock INTEGER NOT NULL DEFAULT 0,
  sold INTEGER NOT NULL DEFAULT 0,
  unit_price INTEGER NOT NULL DEFAULT 0,
  offer_price INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '',
  mileage TEXT NOT NULL DEFAULT '',
  make TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  year INTEGER NOT NULL DEFAULT 0,
  compatible_years TEXT NOT NULL DEFAULT '',
  part_number TEXT NOT NULL DEFAULT '',
  engine_spec TEXT NOT NULL DEFAULT '',
  warranty TEXT NOT NULL DEFAULT '',
  condition TEXT NOT NULL DEFAULT '',
  transmission TEXT NOT NULL DEFAULT '',
  fuel_type TEXT NOT NULL DEFAULT '',
  vin TEXT NOT NULL DEFAULT '',
  vin_specs TEXT DEFAULT NULL,
  scan_report_r2_key TEXT NOT NULL DEFAULT '',
  scan_report_data_url TEXT NOT NULL DEFAULT '',
  scan_report_file_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS car_tips (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 999,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_highlights (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  cta_label TEXT NOT NULL DEFAULT 'Browse Store',
  cta_href TEXT NOT NULL DEFAULT '/sales',
  sort_order INTEGER NOT NULL DEFAULT 999,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inspector_accounts (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  company_address TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT NOT NULL DEFAULT '',
  company_logo_data_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inspection_reports (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  inspector_name TEXT NOT NULL DEFAULT '',
  vehicle_make TEXT NOT NULL DEFAULT '',
  vehicle_model TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  vehicle_label TEXT NOT NULL DEFAULT '',
  vehicle_reg_no TEXT NOT NULL DEFAULT '',
  vin TEXT NOT NULL DEFAULT '',
  mileage TEXT NOT NULL DEFAULT '',
  transmission TEXT NOT NULL DEFAULT '',
  fuel_type TEXT NOT NULL DEFAULT '',
  inspected_at TEXT NOT NULL,
  checklist TEXT NOT NULL DEFAULT '[]',
  images TEXT NOT NULL DEFAULT '[]',
  overall_verdict TEXT NOT NULL DEFAULT 'Pending',
  recommendation TEXT NOT NULL DEFAULT '',
  vin_specs TEXT DEFAULT NULL,
  vin_match_status TEXT NOT NULL DEFAULT 'Not Checked',
  vin_discrepancy_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT NOT NULL DEFAULT '',
  replaced_by_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_otps (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_items_category ON stock_items(category, name);
CREATE INDEX IF NOT EXISTS idx_car_tips_order ON car_tips(sort_order, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_highlights_order ON store_highlights(sort_order, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inspector_accounts_email ON inspector_accounts(email);
CREATE INDEX IF NOT EXISTS idx_inspection_reports_account ON inspection_reports(account_id, inspected_at DESC);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_subject ON refresh_tokens(role, subject_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email ON password_reset_otps(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);

-- Default store highlights
INSERT OR IGNORE INTO store_highlights (id, title, summary, category, cta_label, cta_href, sort_order, created_at, updated_at) VALUES
  ('highlight-vehicles', 'Vehicles', 'Inspected sedans, SUVs, and premium options ready for immediate delivery.', 'Vehicles', 'Browse Vehicles', '/sales#products', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('highlight-car-parts', 'Car Parts', 'OEM-grade parts including brake kits, filters, batteries, and service components.', 'Car Parts', 'Browse Parts', '/sales#products', 2, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('highlight-accessories', 'Accessories', 'Dash cams, seat covers, phone mounts, and practical interior upgrades.', 'Accessories', 'Browse Accessories', '/sales#products', 3, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
