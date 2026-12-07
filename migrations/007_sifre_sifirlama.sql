-- "Passwort vergessen": tek kullanımlık, 1 saat geçerli sıfırlama bağlantıları (yalnız özet saklanır)
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets(user_id);
