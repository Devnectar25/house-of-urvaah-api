-- Add SEO metadata columns to products table
ALTER TABLE products ADD COLUMN IF NOT EXISTS meta_title VARCHAR(255);
ALTER TABLE products ADD COLUMN IF NOT EXISTS meta_description TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_alt VARCHAR(255);
ALTER TABLE products ADD COLUMN IF NOT EXISTS url_slug VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_products_url_slug_lower ON products (LOWER(url_slug));

-- Add SEO metadata columns to categories table (slug already exists)
ALTER TABLE categories ADD COLUMN IF NOT EXISTS meta_title VARCHAR(255);
ALTER TABLE categories ADD COLUMN IF NOT EXISTS meta_description TEXT;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS image_alt VARCHAR(255);

-- Backfill Firoza (product_id = 81) SEO metadata if not already populated
UPDATE products
SET
  meta_title = COALESCE(NULLIF(meta_title, ''), 'Firoza Aqua Gold Embroidered Crop Top Sharara Set | House of Urvaah'),
  meta_description = COALESCE(NULLIF(meta_description, ''), 'Shop the Firoza hand-embroidered crop top sharara set with a bead-tassel dupatta. Lined, padded, with pockets. Sizes S to L or customised.'),
  image_alt = COALESCE(NULLIF(image_alt, ''), 'Aqua blue gold embroidered crop top sharara set with dupatta'),
  url_slug = COALESCE(NULLIF(url_slug, ''), 'firoza-aqua-gold-embroidered-crop-top-sharara-set')
WHERE product_id = 81;
