-- Gün arşivi, iki katman.
-- 1) day_detail: günün raporu ve durak listeleri (müşteri adı, posta kodu, şehir içerir) -> ARSIV_DETAY_GUN (varsayılan 90) gün sonra silinir.
-- 2) day_tours / day_customers: adres içermeyen özet rakamlar (analiz ekranı için) -> ARSIV_OZET_GUN (varsayılan 730) gün sonra silinir.
CREATE TABLE day_detail (
  company_id  INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  day         DATE NOT NULL,
  data        JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (company_id, day)
);
CREATE TABLE day_tours (
  company_id  INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  day         DATE NOT NULL,
  no          INTEGER NOT NULL,
  depot       TEXT NOT NULL DEFAULT '',
  tour        TEXT NOT NULL DEFAULT '',
  plate       TEXT NOT NULL DEFAULT '',
  cap         REAL NOT NULL DEFAULT 0,
  stops       INTEGER NOT NULL DEFAULT 0,
  kg          REAL NOT NULL DEFAULT 0,
  km          REAL NOT NULL DEFAULT 0,
  hours       REAL NOT NULL DEFAULT 0,
  cost        REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, day, no)
);
CREATE TABLE day_customers (
  company_id  INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  day         DATE NOT NULL,
  cust        TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  depot       TEXT NOT NULL DEFAULT '',
  tour        TEXT NOT NULL DEFAULT '',
  kg          REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, day, cust)
);
CREATE INDEX day_detail_day ON day_detail (day);
CREATE INDEX day_tours_day ON day_tours (day);
CREATE INDEX day_customers_day ON day_customers (day);
