-- 020: Create product_references join table for Reference Products ("Complete the Look")
-- Links existing products using product_id without duplicating product data.
-- Cascade deletes keep relationships clean when either product is removed.

CREATE TABLE IF NOT EXISTS public.product_references (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES public.products(product_id) ON DELETE CASCADE,
    reference_product_id INTEGER NOT NULL REFERENCES public.products(product_id) ON DELETE CASCADE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_product_references_no_self CHECK (product_id <> reference_product_id),
    CONSTRAINT uq_product_references_pair UNIQUE (product_id, reference_product_id)
);

CREATE INDEX IF NOT EXISTS idx_product_references_product_id
    ON public.product_references (product_id, display_order);

CREATE INDEX IF NOT EXISTS idx_product_references_ref_id
    ON public.product_references (reference_product_id);

-- Ensure products_product_id_seq is synced above existing seeded product_id values
SELECT setval(
    pg_get_serial_sequence('public.products', 'product_id'),
    COALESCE((SELECT MAX(product_id) FROM public.products), 1)
);
