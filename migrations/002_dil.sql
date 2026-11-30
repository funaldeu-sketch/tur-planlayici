-- Arayüz dili (kullanıcı başına): 'tr' ya da 'de'; NULL ise tarayıcı dili / çerez kullanılır
ALTER TABLE users ADD COLUMN IF NOT EXISTS lang text CHECK (lang IN ('tr','de'));
