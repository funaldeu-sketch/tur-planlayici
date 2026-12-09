-- Eski varsayılan profil başlığı (Türkçe ürün adı) kaldırılır; sekmede yalnız "Tourenfix" görünür.
UPDATE companies SET profile = jsonb_set(profile, '{title}', '""'::jsonb) WHERE profile->>'title' = 'Tur Planlayıcı';
