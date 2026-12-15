-- 022: Add optional more_info_url to ui_trending_gram for custom More Info product redirect URL
ALTER TABLE ui_trending_gram ADD COLUMN IF NOT EXISTS more_info_url TEXT;
