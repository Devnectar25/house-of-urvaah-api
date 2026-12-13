-- 021: Add dynamic Top / Bottom / Set piece variants & per-piece inventory support
-- Safe additive migration: existing products & orders remain unaffected.

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS piece_variants JSONB DEFAULT NULL;

ALTER TABLE public.order_items
    ADD COLUMN IF NOT EXISTS piece_option VARCHAR(20) DEFAULT NULL;

ALTER TABLE public.cart
    ADD COLUMN IF NOT EXISTS piece_option VARCHAR(20) NOT NULL DEFAULT '';

-- Update cart unique constraint to distinguish Top / Bottom / Set for the same product & size
ALTER TABLE public.cart
    DROP CONSTRAINT IF EXISTS cart_user_id_product_id_size_key;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.cart'::regclass
          AND conname = 'cart_user_id_product_id_size_piece_key'
    ) THEN
        ALTER TABLE public.cart
            ADD CONSTRAINT cart_user_id_product_id_size_piece_key
            UNIQUE (user_id, product_id, size, piece_option);
    END IF;
END $$;
