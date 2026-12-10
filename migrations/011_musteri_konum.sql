-- Müşteri konum düzeltmeleri (kullanıcı 10.12.2026): firma genelinde, müşteri başına kalıcı.
-- Anahtar: müşteri numarası varsa "c|<no>", yoksa "n|<ad>|<posta kodu>" (depo anahtarda yok).
-- orig_*: düzeltme yapıldığında ERP'den gelen adres; ERP adresi sonradan değişirse düzeltme uygulanmaz.
CREATE TABLE IF NOT EXISTS customer_locations (
  company_id   INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  cust_key     TEXT NOT NULL,
  name         TEXT NOT NULL DEFAULT '',
  orig_street  TEXT NOT NULL DEFAULT '',
  orig_pk      TEXT NOT NULL DEFAULT '',
  orig_city    TEXT NOT NULL DEFAULT '',
  street       TEXT NOT NULL DEFAULT '',
  pk           TEXT NOT NULL DEFAULT '',
  city         TEXT NOT NULL DEFAULT '',
  cc           TEXT NOT NULL DEFAULT '',
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  src          TEXT NOT NULL DEFAULT 'adresse',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (company_id, cust_key)
);
