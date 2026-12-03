-- Kayıtta AGB onayı ve "Unternehmer" beyanı: ne zaman ve hangi sürüm kabul edildi (ispat için)
ALTER TABLE users ADD COLUMN agb_accepted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN agb_version TEXT;
