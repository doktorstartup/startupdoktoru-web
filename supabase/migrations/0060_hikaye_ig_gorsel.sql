-- Söz hikâyesinin Instagram'a özel görseli (2026-12-01 deneyi): doluysa Instagram hikâyesi bunu kullanır
-- (koyu zemin düz yazı, scripts/hikaye/duz.mjs); LinkedIn ve TikTok her zaman gorsel_yol'u (çizimli, yazı üstte) kullanır.
-- Boşsa Instagram da çizimli sürümü atar. scripts/hikaye/kuyruga-al.mjs günleri dönüşümlü doldurur.
alter table public.ds_hikaye_kuyruk add column if not exists ig_gorsel_yol text;
