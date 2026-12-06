-- Arayüz her zaman Almanca. Türkçe yalnız sunucuda bilerek açılır (scripts/turkce-arayuz.js); varsayılan kapalı.
-- Eski users.lang (dil seçiciden kalan tercih) artık kullanılmaz ve hiçbir şeyi açmaz.
ALTER TABLE users ADD COLUMN IF NOT EXISTS ui_tr boolean NOT NULL DEFAULT false;
