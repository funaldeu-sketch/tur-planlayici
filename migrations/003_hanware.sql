-- Hanware Business API bağlantısı (firma başına). Şifre AES-256-GCM ile şifreli (VERI_ANAHTARI), düz metin tutulmaz.
CREATE TABLE IF NOT EXISTS hanware_config (
  company_id  INTEGER PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  base_url    TEXT NOT NULL,
  username    TEXT NOT NULL,
  secret_enc  TEXT NOT NULL,
  belegart    TEXT NOT NULL DEFAULT 'lieferscheine',
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
