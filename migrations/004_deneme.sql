-- Abonelik durumu: yeni kayıtlar 'deneme' ile başlar (bitişi trial_ends), ödeme gelince paket adı yazılır.
-- Bu özellikten önce açılmış firmalar (pilot) süresiz kalır.
ALTER TABLE companies ADD COLUMN plan TEXT NOT NULL DEFAULT 'deneme';
ALTER TABLE companies ADD COLUMN trial_ends TIMESTAMPTZ;
UPDATE companies SET plan = 'pilot';
