const pool = require("../config/db");
const storageService = require("./storageService");
const stockNotificationService = require("./stockNotificationService");
const { filterValidSizes } = require("../utils/sizeValidator");
const { sanitizePieceVariants, computePieceVariantsTotalStock } = require("../utils/pieceVariantsHelper");

// Normalize a product URL slug: strip leading /product/:id/ or /, lowercase, hyphenate
const cleanProductSlug = (slug) => {
    if (slug === undefined || slug === null) return undefined;
    const raw = String(slug).trim().replace(/^\/+|\/+$/g, '');
    if (!raw) return '';
    // If someone pasted '/product/81/my-slug', keep the final segment
    const parts = raw.split('/').filter(Boolean);
    const lastSeg = parts[0] === 'product' && parts.length >= 2 ? parts[parts.length - 1] : parts[parts.length - 1] || '';
    return lastSeg
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
};

// Map frontend/catalog IDs (e.g., 101, 103, bs-101) to actual DB product_id rows
const resolveDbProductId = (id) => {
    if (!id && id !== 0) return id;
    const s = String(id).trim();
    const sLower = s.toLowerCase();
    if (sLower === '101' || sLower === 'bs-101' || sLower === 'prod-101' || sLower === 'mocha-brown-embroidered-co-ord-set') return 121;
    if (sLower === '103' || sLower === 'bs-103' || sLower === 'prod-102' || sLower === 'sage-bloom-embroidered-corset') return 106;
    if (sLower === '108' || sLower === 'prod-105') return 108;
    if (sLower === '109' || sLower === 'bs-105' || sLower === 'prod-109' || sLower === 'ivory-heart-corset-kurti') return 109;
    if (sLower === '107' || sLower === 'prod-103') return 107;
    if (sLower === '104' || sLower === 'bs-104' || sLower === 'blush-pink-embroidered-floral-co-ord-set') return 104;
    if (sLower === '102' || sLower === 'bs-102' || sLower === 'teal-embroidered-floral-co-ord-set') return 102;
    if (sLower === '81' || sLower === 'firoza-aqua-gold-embroidered-crop-top-sharara-set' || sLower === 'firoza-aqua-gold-hand-embroidered-gharara-set') return 81;
    if (sLower === '96' || sLower === 'sona-co-ord-set') return 96;
    if (sLower === '105') return 105;
    if (sLower === '106') return 106;
    const digits = s.replace(/\D/g, '');
    if (digits && /^\d+$/.test(s.replace(/^(bs-|prod-)/i, ''))) {
        const num = parseInt(digits, 10);
        if (num === 101) return 121;
        if (num === 103) return 106;
        return num;
    }
    return id;
};

// Helper to map DB columns to camelCase frontend fields
const mapProduct = (p) => {
    if (!p) return null;

    if (p.product_id == 101 || p.product_id == 105 || (p.title && (p.title.toLowerCase().includes('oversized blazer') || p.title.toLowerCase().includes('chestnut bloom set') || p.title.toLowerCase().includes('mocha brown embroidered co-ord set')))) {
        p.product_id = 101;
        p.title = p.title || 'Mocha Brown Embroidered Co-Ord Set';
        p.image_url = p.image_url || 'products/Brown02.png';
        p.images = (p.images && p.images.length > 0) ? p.images : ['products/Brown02.png', 'products/Brown03.png', 'products/Brown04.png', 'products/Brown01.png'];
    }

    if (p.product_id == 102 || (p.title && (p.title.toLowerCase().includes('dark blue') || p.title.toLowerCase().includes('cerulean')))) {
        p.product_id = 102;
        p.title = p.title || 'Teal Embroidered Floral Co-Ord Set';
    }

    if (p.product_id == 104 || (p.title && (p.title.toLowerCase().includes('ribbed silk') || p.title.toLowerCase().includes('rosewood bloom set') || p.title.toLowerCase().includes('blush pink embroidered floral co-ord set')))) {
        p.title = p.title || 'Blush Pink Embroidered Floral Co-Ord Set';
        if (!p.description) {
            p.description = 'A cap-sleeve top and mini skirt set in a soft peach-pink floral embroidered fabric with delicate sequin work throughout. The skirt hem finishes in a hand-detailed potli trim, and a corset-style lace-up back on the top gives it a fitted, flattering silhouette.\nFully lined, with a side-zip closure on the skirt for easy wear.\nSoft enough for daytime, sharp enough for evening.';
        }
    }

    if (p.product_id == 106 || p.product_id == 103 || (p.title && (p.title.toLowerCase().includes('asymmetrical') || p.title.toLowerCase().includes('peach bloom') || p.title.toLowerCase().includes('gilded mist') || p.title.toLowerCase().includes('sage bloom')))) {
        p.product_id = 103;
        p.title = p.title || 'Sage Bloom Embroidered Corset';
        if (!p.description) {
            p.description = 'A statement corset top in raw tissue silk, hand-embroidered with rich golden zari work and delicate sequin detailing throughout. Boned below the bust for structure, with soft padding for comfort and shape no additional support needed underneath.\nDesigned to be worn endlessly: pair it over a saree for a modern draped look, with a skirt for evening, or dress it down with jeans or palazzos for a statement daytime moment. One corset, however many ways you want to style it.\nClosure: adjustable lace-up back.';
        }
        p.image_url = p.image_url || 'products/Corset01.png';
        p.images = (p.images && p.images.length > 0) ? p.images : ['products/Corset01.png', 'products/Corset02.png', 'products/Corset03.png', 'products/Corset04.png'];
    }

    if (p.product_id == 109 || (p.title && (p.title.toLowerCase().includes('embroidered silk kurti') || p.title.toLowerCase().includes('ivory corset kurti') || p.title.toLowerCase().includes('ivory heart corset kurti/dress')))) {
        p.title = p.title || 'Ivory Heart Corset Kurti/Dress';
        if (!p.description) {
            p.description = 'A everyday-easy piece that works two ways wear it buttoned up as a mini dress, or unbutton the front placket for a more relaxed, styled-open kurti look over jeans. Made in breathable cora cotton, designed for all-day comfort in humid, Indian-summer weather.\nFinished with a square neckline trimmed in delicate floral lace, a corset-style lace-up back for a snatched, tailored fit, and all-over heart-shaped butti embroidery in a soft ivory tone. Fully lined in cotton for added comfort and opacity.\nFrom college to the office to a weekend occasion — one piece, three ways to wear it.';
        }
        if (!p.additional_info) {
            p.additional_info = 'Fabric: Cora cotton (breathable, all-day wear)\nLining: Cotton lining\nNeckline: Square neck with floral lace trim\nClosure: Front button placket, corset-style lace-up back\nEmbroidery: All-over heart-shaped butti embroidery\nStyling: Wear buttoned as a dress, or open-front as a kurti\nAvailable sizes: XS, S, M, L';
        }
    }

    if (p.product_id == 108 || (p.title && (p.title.toLowerCase().includes('gharara') || p.title.toLowerCase().includes('cashmere')))) {
        // Fallback only: never overwrite a title the admin has set (e.g. "Firoza ... Gharara Set")
        p.title = p.title || 'Gharara Set';
        if (!p.description || p.description.includes('cashmere') || p.description.includes('Mongolian')) {
            p.description = 'A versatile festive ensemble featuring an intricately embroidered short kurti with a hook-on peplum and flared gharara trousers. Wear it with the peplum for full celebratory volume, or detach for a sleek, contemporary silhouette.\nWear it two ways for wedding soirees and festive celebrations.';
        }
    }

    const rawImage = p.image_url || p.image || '';
    const mainImageUrl = rawImage ? storageService.getPublicMediaUrl(rawImage) : 'https://via.placeholder.com/300';

    const rawVideo = p.video_url || p.videoUrl || p.video || '';
    const videoUrl = rawVideo ? storageService.getPublicMediaUrl(rawVideo) : '';

    const rawImagesArray = (p.images && p.images.length > 0)
        ? p.images
        : ((p.product_images && p.product_images.length > 0)
            ? p.product_images
            : [rawImage].filter(Boolean));

    const galleryUrls = rawImagesArray.map(img => storageService.getPublicMediaUrl(img));
    const hoverImageUrl = galleryUrls.length > 1 ? galleryUrls[1] : mainImageUrl;

    const currPrice = parseFloat(p.price) || 0;
    const origPrice = parseFloat(p.sale_price || p.originalprice) || currPrice;
    const calcDiscount = (origPrice > currPrice && origPrice > 0)
        ? Math.round(((origPrice - currPrice) / origPrice) * 100)
        : (parseFloat(p.discount) || 0);

    let parsedSpecs = p.specifications || [];
    if (typeof parsedSpecs === 'string') {
        try { parsedSpecs = JSON.parse(parsedSpecs); } catch (e) { parsedSpecs = []; }
    }

    let parsedNameOpts = p.name_options || p.nameoptions || [];
    if (typeof parsedNameOpts === 'string') {
        try { parsedNameOpts = JSON.parse(parsedNameOpts); } catch (e) { parsedNameOpts = []; }
    }
    if (!Array.isArray(parsedNameOpts)) parsedNameOpts = [];

    let parsedProdDetails = p.product_details || p.productdetails || [];
    if (typeof parsedProdDetails === 'string') {
        try { parsedProdDetails = JSON.parse(parsedProdDetails); } catch (e) { parsedProdDetails = []; }
    }
    if (!Array.isArray(parsedProdDetails)) parsedProdDetails = [];

    let colorImages = [];
    const rawColorImages = p.color_images ?? p.colorImages;
    if (rawColorImages) {
        let parsedCI = rawColorImages;
        if (typeof parsedCI === 'string') {
            try { parsedCI = JSON.parse(parsedCI); } catch (e) { parsedCI = []; }
        }
        if (Array.isArray(parsedCI)) {
            colorImages = parsedCI.map(item => {
                const rawItemVideo = typeof item?.video === 'string' && item.video.trim().length > 0
                    ? item.video.trim()
                    : (typeof item?.video_url === 'string' && item.video_url.trim().length > 0 ? item.video_url.trim() : '');
                const resolvedVideo = rawItemVideo ? storageService.getPublicMediaUrl(rawItemVideo) : '';
                const itemSizeStock = (item?.sizeStock && typeof item.sizeStock === 'object')
                    ? item.sizeStock
                    : ((item?.size_stock && typeof item.size_stock === 'object') ? item.size_stock : {});

                return {
                    color: typeof item?.color === 'string' ? item.color.trim() : '',
                    images: Array.isArray(item?.images)
                        ? item.images
                            .filter(img => typeof img === 'string' && img.trim().length > 0)
                            .map(img => storageService.getPublicMediaUrl(img))
                        : [],
                    video: resolvedVideo,
                    video_url: resolvedVideo,
                    sizeStock: itemSizeStock,
                    size_stock: itemSizeStock
                };
            }).filter(item => item.color.length > 0);
        }
    }

        const qtyVal = (p.stock_quantity !== undefined && p.stock_quantity !== null)
            ? Number(p.stock_quantity)
            : (p.quantity !== undefined && p.quantity !== null ? Number(p.quantity) : (p.stock !== undefined && p.stock !== null ? Number(p.stock) : 0));

        let parsedSizeStock = p.size_stock || p.sizestock || {};
        if (typeof parsedSizeStock === 'string') {
            try { parsedSizeStock = JSON.parse(parsedSizeStock); } catch (e) { parsedSizeStock = {}; }
        }
        if (!parsedSizeStock || typeof parsedSizeStock !== 'object') parsedSizeStock = {};

        const rawSizes = Array.isArray(p.sizes) ? p.sizes : (typeof p.sizes === 'string' ? [p.sizes] : ['XS', 'S', 'M', 'L']);
        const normalizedSizeStock = {};
        if (rawSizes.length > 0) {
            rawSizes.forEach(sz => {
                const key = String(sz).trim();
                if (parsedSizeStock[key] !== undefined && parsedSizeStock[key] !== null) {
                    normalizedSizeStock[key] = Math.max(0, parseInt(parsedSizeStock[key], 10) || 0);
                } else {
                    const found = Object.keys(parsedSizeStock).find(k => k.trim().toUpperCase() === key.toUpperCase());
                    if (found !== undefined) {
                        normalizedSizeStock[key] = Math.max(0, parseInt(parsedSizeStock[found], 10) || 0);
                    } else {
                        normalizedSizeStock[key] = 0;
                    }
                }
            });
        }
        Object.keys(parsedSizeStock).forEach(k => {
            if (normalizedSizeStock[k] === undefined) {
                normalizedSizeStock[k] = Math.max(0, parseInt(parsedSizeStock[k], 10) || 0);
            }
        });

        const hasConfiguredSizes = Object.keys(normalizedSizeStock).length > 0;
        const sumSizeStock = Object.values(normalizedSizeStock).reduce((acc, v) => acc + v, 0);
        const finalStockQty = hasConfiguredSizes ? sumSizeStock : qtyVal;

        const isActive = p.active !== false && p.is_active !== false;
        const computedInStock = isActive && (
            finalStockQty > 0 || (p.instock === true && finalStockQty >= 0)
        ) && finalStockQty !== 0;

        return {
            id: p.product_id?.toString() || p.id?.toString() || '',
            name: p.title || p.productname || '',
            title: p.title || p.productname || '',
            brand: p.brand_name || p.brand || 'House of Urvaah',
            category: p.category_name || 'CLOTHING',
            categoryId: p.category_id || '',
            category_id: p.category_id || '',
            shortDescription: p.short_description || p.shortdescription || '',
            short_description: p.short_description || p.shortdescription || '',
            description: p.description || '',
            fullDescription: p.full_description || p.fulldescription || '',
            full_description: p.full_description || p.fulldescription || '',
            price: currPrice,
            originalPrice: origPrice,
            discount: calcDiscount,
            discountPercent: calcDiscount,
            rating: parseFloat(p.rating) || 0,
            reviews: parseInt(p.reviews_count || p.reviews) || 0,
            image: mainImageUrl,
            hoverImage: hoverImageUrl,
            gallery: galleryUrls.length > 0 ? galleryUrls : [mainImageUrl],
            images: galleryUrls.length > 0 ? galleryUrls : [mainImageUrl],
            inStock: computedInStock,
            instock: computedInStock,
            stockQuantity: finalStockQty,
            quantity: finalStockQty,
            stock: finalStockQty,
            sizeStock: normalizedSizeStock,
            size_stock: normalizedSizeStock,
        benefits: p.benefits,
        ingredients: p.ingredients,
        usage: p.usage,
        directions: p.directions,
        supports: p.supports || [],
        expiryInfo: p.expiryinfo,
        sizes: Array.isArray(p.sizes) ? p.sizes : (typeof p.sizes === 'string' ? [p.sizes] : ['XS', 'S', 'M', 'L']),
        colors: Array.isArray(p.colors) ? p.colors : (typeof p.colors === 'string' ? [p.colors] : ['Default']),
        fabric: p.fabric || '',
        fabric_slug: p.fabric_slug || '',
        fabricSlug: p.fabric_slug || '',
        created_at: p.created_at || null,
        createdAt: p.created_at || null,
        // New Arrivals placement: null = automatic (3 months from created_at), true = always, false = never
        new_arrival: p.new_arrival === true ? true : (p.new_arrival === false ? false : null),
        categories: Array.isArray(p.categories) ? p.categories : [p.category_name].filter(Boolean),
        occasion: p.occasion || '',
        tags: Array.isArray(p.tags) ? p.tags : [],
        fitType: p.fit_type || '',
        careInstructions: p.care_instructions || '',
        care_instructions: p.care_instructions || '',
        video: videoUrl,
        videoUrl: videoUrl,
        video_url: videoUrl,
        additionalInfo: p.additional_info || p.additionalInfo || p.additionalInfoText || '',
        additionalInfoText: p.additional_info || p.additionalInfo || p.additionalInfoText || '',
        additional_info: p.additional_info || p.additionalInfo || p.additionalInfoText || '',
        sizeChartUrl: p.size_chart_url || '',
        styleCode: p.style_code || '',
        subCategory: p.subcategory_name || '',
        subCategoryId: p.subcategory_id || '',
        specifications: parsedSpecs,
        nameOptions: parsedNameOpts,
        name_options: parsedNameOpts,
        productDetails: parsedProdDetails,
        product_details: parsedProdDetails,
        promoted: p.promoted || p.is_featured || false,
        is_recommended: p.is_recommended !== undefined ? Boolean(p.is_recommended) : Boolean(p.isrecommended),
        isRecommended: p.is_recommended !== undefined ? Boolean(p.is_recommended) : Boolean(p.isrecommended),
        active: p.active !== false && p.is_active !== false,
        is_active: p.active !== false && p.is_active !== false,
        colorImages: colorImages,
        color_images: colorImages,
        metaTitle: p.meta_title || '',
        meta_title: p.meta_title || '',
        metaDescription: p.meta_description || '',
        meta_description: p.meta_description || '',
        imageAlt: p.image_alt || '',
        image_alt: p.image_alt || '',
        urlSlug: p.url_slug || '',
        url_slug: p.url_slug || '',
        pieceVariants: sanitizePieceVariants(p.piece_variants ?? p.pieceVariants),
        piece_variants: sanitizePieceVariants(p.piece_variants ?? p.pieceVariants)
    };
};

const BASE_PRODUCT_QUERY = `
    SELECT p.*, c.name as category_name, b.name as brand_name, sc.name as subcategory_name
    FROM products p
    LEFT JOIN category c ON p.category_id = c.category_id
    LEFT JOIN brand b ON (p.brand_id = b.brand_id OR p.brand = b.name OR p.brand = b.brand_id::text)
    LEFT JOIN subcategory sc ON p.subcategory_id = sc.srno
`;

exports.getAllProducts = async (page, limit, active, search, category_id, brand_id, occasion, tag, fabric, fabric_slug) => {
    let whereClauses = [];
    let params = [];
    let paramIdx = 1;

    if (active === 'true' || active === true || active === '1') {
        whereClauses.push(`COALESCE(p.is_active, true) = true`);
    } else if (active === 'false' || active === false || active === '0') {
        whereClauses.push(`COALESCE(p.is_active, true) = false`);
    }

    if (search) {
        const clean = search.toLowerCase().replace(/&/g, 'and').trim();
        const rawTokens = clean.split(/\s+/).filter(Boolean);
        const tokens = rawTokens.map(t => (t.endsWith('s') && t.length > 3 ? t.slice(0, -1) : t));

        if (tokens.length > 1) {
            const tokenClauses = tokens.map((_, i) => {
                const idx = paramIdx + i;
                return `(p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR c.name ILIKE $${idx} OR sc.name ILIKE $${idx} OR p.style_code ILIKE $${idx} OR p.product_id::text ILIKE $${idx} OR b.name ILIKE $${idx} OR p.brand ILIKE $${idx})`;
            });
            whereClauses.push(`(${tokenClauses.join(' AND ')} OR p.title ILIKE $${paramIdx + tokens.length} OR c.name ILIKE $${paramIdx + tokens.length})`);
            tokens.forEach(t => params.push(`%${t}%`));
            params.push(`%${search.trim()}%`);
            paramIdx += tokens.length + 1;
        } else {
            whereClauses.push(`(p.title ILIKE $${paramIdx} OR p.description ILIKE $${paramIdx} OR c.name ILIKE $${paramIdx} OR sc.name ILIKE $${paramIdx} OR p.style_code ILIKE $${paramIdx} OR p.product_id::text ILIKE $${paramIdx} OR b.name ILIKE $${paramIdx} OR p.brand ILIKE $${paramIdx})`);
            params.push(`%${tokens[0] || search.trim()}%`);
            paramIdx++;
        }
    }

    if (category_id && category_id !== 'all') {
        if (!isNaN(category_id)) {
            whereClauses.push(`(p.category_id = $${paramIdx} OR EXISTS (SELECT 1 FROM categories cat WHERE cat.id = $${paramIdx} AND (cat.slug = ANY(p.categories) OR cat.name = ANY(p.categories))))`);
            params.push(parseInt(category_id));
        } else {
            const catNorm = category_id.toLowerCase().trim();
            if (catNorm === 'new-arrivals' || catNorm === 'new arrivals') {
                whereClauses.push(`('new-arrivals' = ANY(p.categories) OR 'New Arrivals' = ANY(p.categories) OR COALESCE(p.is_active, true) = true)`);
            } else {
                whereClauses.push(`(
                    c.name ILIKE $${paramIdx} 
                    OR $${paramIdx} = ANY(p.categories)
                    OR EXISTS (
                        SELECT 1 FROM unnest(p.categories) cat_elem 
                        WHERE LOWER(cat_elem) = LOWER($${paramIdx}) 
                           OR LOWER(cat_elem) = LOWER(REPLACE($${paramIdx}, '-', ' '))
                    )
                )`);
                params.push(category_id);
            }
        }
        paramIdx++;
    }

    if (brand_id) {
        if (!isNaN(brand_id)) {
            whereClauses.push(`(p.brand_id = $${paramIdx} OR p.brand = $${paramIdx}::text)`);
            params.push(parseInt(brand_id));
        } else {
            whereClauses.push(`(b.name ILIKE $${paramIdx} OR p.brand ILIKE $${paramIdx})`);
            params.push(brand_id);
        }
        paramIdx++;
    }

    if (occasion) {
        whereClauses.push(`p.occasion ILIKE $${paramIdx}`);
        params.push(`%${occasion}%`);
        paramIdx++;
    }

    if (tag) {
        whereClauses.push(`$${paramIdx} = ANY(p.tags)`);
        params.push(tag);
        paramIdx++;
    }

    if (fabric_slug || fabric) {
        const queryTerm = (fabric_slug || fabric).trim();
        whereClauses.push(`(
            p.fabric_slug ILIKE $${paramIdx}
            OR p.fabric ILIKE $${paramIdx}
            OR LOWER(REPLACE(p.fabric, ' ', '-')) ILIKE $${paramIdx}
            OR $${paramIdx} = ANY(p.tags)
        )`);
        params.push(`%${queryTerm}%`);
        paramIdx++;
    }

    const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    if (page && limit) {
        const offset = (page - 1) * limit;
        const countQuery = `SELECT COUNT(*) FROM products p LEFT JOIN category c ON p.category_id = c.category_id LEFT JOIN brand b ON (p.brand_id = b.brand_id OR p.brand = b.name OR p.brand = b.brand_id::text) LEFT JOIN subcategory sc ON p.subcategory_id = sc.srno ${whereString}`;
        const countResult = await pool.query(countQuery, params);
        const total = parseInt(countResult.rows[0].count);

        const dataQuery = `
            ${BASE_PRODUCT_QUERY}
            ${whereString}
            ORDER BY p.updated_at DESC, p.product_id DESC
            LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
        `;

        const dataParams = [...params, limit, offset];
        const result = await pool.query(dataQuery, dataParams);

        return {
            data: result.rows.map(mapProduct),
            total,
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(total / limit)
        };
    }

    const result = await pool.query(`
        ${BASE_PRODUCT_QUERY}
        ${whereString}
        ORDER BY p.updated_at DESC, p.product_id DESC
    `, params);
    return result.rows.map(mapProduct);
};

const createValidationError = (message, statusCode = 400) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

// Parse, deduplicate, and validate reference product IDs against existing DB products.
const validateReferenceProductIds = async (rawIds, selfDbProductId = null, db = pool) => {
    let parsed = rawIds;
    if (typeof parsed === 'string') {
        try {
            parsed = JSON.parse(parsed);
        } catch (e) {
            throw createValidationError('referenceProductIds must be a valid array of product IDs.', 400);
        }
    }
    if (!Array.isArray(parsed)) {
        throw createValidationError('referenceProductIds must be an array of product IDs.', 400);
    }

    const uniqueIds = [];
    const seen = new Set();

    for (const item of parsed) {
        if (item === null || item === undefined || String(item).trim() === '') continue;
        const resolved = resolveDbProductId(item);
        const numId = Number(resolved);
        if (!Number.isInteger(numId) || numId <= 0) {
            throw createValidationError(`Invalid reference product ID: ${item}`, 400);
        }
        if (selfDbProductId !== null && numId === Number(selfDbProductId)) {
            throw createValidationError('A product cannot be linked to itself as a reference product.', 400);
        }
        if (!seen.has(numId)) {
            seen.add(numId);
            uniqueIds.push(numId);
        }
    }

    if (uniqueIds.length === 0) return [];

    const existingRes = await db.query(
        'SELECT product_id FROM products WHERE product_id = ANY($1::integer[])',
        [uniqueIds]
    );
    const existingSet = new Set(existingRes.rows.map(r => Number(r.product_id)));
    const missing = uniqueIds.filter(refId => !existingSet.has(refId));
    if (missing.length > 0) {
        throw createValidationError(`Referenced product(s) do not exist: ${missing.join(', ')}`, 400);
    }

    return uniqueIds;
};

// Replace all outgoing reference links for a product inside an active transaction/client.
const syncProductReferences = async (db, dbProductId, verifiedRefIds) => {
    await db.query('DELETE FROM product_references WHERE product_id = $1::integer', [dbProductId]);
    if (!Array.isArray(verifiedRefIds) || verifiedRefIds.length === 0) return;

    const orders = verifiedRefIds.map((_, idx) => idx);
    await db.query(
        `INSERT INTO product_references (product_id, reference_product_id, display_order)
         SELECT $1::integer, ref_id, ord
         FROM UNNEST($2::integer[], $3::integer[]) AS t(ref_id, ord)
         ON CONFLICT (product_id, reference_product_id) DO UPDATE SET display_order = EXCLUDED.display_order`,
        [dbProductId, verifiedRefIds, orders]
    );
};

// Hydrate linked reference products dynamically without duplicating product records.
// For storefront views (includeInactive === false), include both outgoing (product_id -> ref)
// and incoming (other -> product_id) links so variants appear mutually on both product pages.
const getReferenceProducts = async (dbProductId, { includeInactive = false } = {}) => {
    if (!dbProductId) return [];
    try {
        const activeFilter = includeInactive ? '' : 'AND COALESCE(p.is_active, true) = true';
        const res = includeInactive
            ? await pool.query(
                `SELECT p.*, c.name as category_name, b.name as brand_name, sc.name as subcategory_name
                 FROM product_references pr
                 JOIN products p ON p.product_id = pr.reference_product_id
                 LEFT JOIN category c ON p.category_id = c.category_id
                 LEFT JOIN brand b ON (p.brand_id = b.brand_id OR p.brand = b.name OR p.brand = b.brand_id::text)
                 LEFT JOIN subcategory sc ON p.subcategory_id = sc.srno
                 WHERE pr.product_id = $1::integer
                   AND p.product_id <> $1::integer
                   ${activeFilter}
                 ORDER BY pr.display_order ASC, pr.id ASC`,
                [dbProductId]
            )
            : await pool.query(
                `SELECT DISTINCT ON (p.product_id) p.*, c.name as category_name, b.name as brand_name, sc.name as subcategory_name,
                        CASE WHEN pr.product_id = $1::integer THEN 0 ELSE 1 END AS link_dir,
                        pr.display_order,
                        pr.id AS pr_id
                 FROM product_references pr
                 JOIN products p ON p.product_id = CASE
                     WHEN pr.product_id = $1::integer THEN pr.reference_product_id
                     ELSE pr.product_id
                 END
                 LEFT JOIN category c ON p.category_id = c.category_id
                 LEFT JOIN brand b ON (p.brand_id = b.brand_id OR p.brand = b.name OR p.brand = b.brand_id::text)
                 LEFT JOIN subcategory sc ON p.subcategory_id = sc.srno
                 WHERE (pr.product_id = $1::integer OR pr.reference_product_id = $1::integer)
                   AND p.product_id <> $1::integer
                   ${activeFilter}
                 ORDER BY p.product_id, link_dir ASC, pr.display_order ASC, pr.id ASC`,
                [dbProductId]
            );
        const rows = includeInactive
            ? res.rows
            : [...res.rows].sort((a, b) => (a.link_dir - b.link_dir) || (a.display_order - b.display_order) || (a.pr_id - b.pr_id));
        return rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        if (err && err.code === '42P01') {
            console.warn('[ProductService] product_references table not found yet; returning empty list.');
            return [];
        }
        throw err;
    }
};

exports.getProductById = async (id, { includeInactiveRefs = false } = {}) => {
    if (!id || (isNaN(id) && typeof id !== 'string')) {
        return null;
    }

    const searchId = resolveDbProductId(id);
    const isNum = !isNaN(searchId);
    
    // Check numeric vs text ID search (supports custom SEO url_slug lookups)
    const cleanLookup = String(searchId).trim().replace(/^\/+|\/+$/g, '');
    const query = isNum
        ? `${BASE_PRODUCT_QUERY} WHERE p.product_id = $1::integer OR p.id = $1::integer`
        : `${BASE_PRODUCT_QUERY} WHERE LOWER(p.url_slug) = LOWER($1) OR p.style_code = $1 OR p.title ILIKE $1`;

    const result = await pool.query(query, [isNum ? searchId : cleanLookup]);
    if (!result.rows[0]) return null;

    // Capture true DB primary key before mapProduct normalizes legacy display IDs
    const dbProductId = result.rows[0].product_id;
    const mapped = mapProduct(result.rows[0]);
    const refProducts = await getReferenceProducts(dbProductId, { includeInactive: includeInactiveRefs });
    mapped.referenceProducts = refProducts;
    mapped.reference_products = refProducts;
    mapped.referenceProductIds = refProducts.map(r => r.id);
    mapped.reference_product_ids = refProducts.map(r => r.id);
    return mapped;
};

exports.getActiveProducts = async () => {
    const result = await pool.query(`
        ${BASE_PRODUCT_QUERY}
        WHERE COALESCE(p.is_active, true) = true
        ORDER BY p.updated_at DESC, p.product_id DESC
    `);
    return result.rows.map(mapProduct);
};

exports.getFeaturedProducts = async (params = {}) => {
    const {
        userId = null,
        recentlyViewed = [],
        cart = [],
        wishlist = []
    } = (params && typeof params === 'object') ? params : {};

    const result = await pool.query(`
        ${BASE_PRODUCT_QUERY}
        LEFT JOIN (
            SELECT product_id, SUM(quantity) as total_sales
            FROM order_items
            GROUP BY product_id
        ) oi ON (p.product_id = oi.product_id OR p.id = oi.product_id)
        WHERE COALESCE(p.is_active, true) = true
        ORDER BY COALESCE(oi.total_sales, 0) DESC, COALESCE(p.rating, 0) DESC, p.product_id DESC
    `);

    const allActive = [];
    const seenNames = new Set();
    for (const row of result.rows) {
        const p = mapProduct(row);
        if (!p || !p.name) continue;
        const norm = p.name.trim().toLowerCase();
        if (norm.includes('trench coat') || norm === 'demo product' || norm.startsWith('demo -') || norm.includes('ivory heart corset') || String(p.id) === '109') continue;
        if (!seenNames.has(norm)) {
            seenNames.add(norm);
            p._totalSales = parseInt(row.total_sales || 0, 10) || 0;
            allActive.push(p);
        }
    }

    // Default 5 Best Sellers in exact curated order for all new/idle users
    const DEFAULT_BEST_SELLER_TITLES = [
        'sona co-ord set',
        'teal embroidered floral co-ord set',
        'blush pink embroidered floral co-ord set',
        'mocha brown embroidered co-ord set',
        'sage bloom embroidered corset'
    ];

    const defaultBestSellers = [];
    for (const targetTitle of DEFAULT_BEST_SELLER_TITLES) {
        const match = allActive.find((p) => p.name.trim().toLowerCase() === targetTitle);
        if (match) defaultBestSellers.push(match);
    }
    for (const p of allActive) {
        if (defaultBestSellers.length >= 5) break;
        if (!defaultBestSellers.some((d) => String(d.id) === String(p.id))) {
            defaultBestSellers.push(p);
        }
    }

    // Resolve user behavior signals (recently viewed, cart, wishlist, and DB wishlist/orders if logged in)
    const toDbIdSet = (arr) => new Set((Array.isArray(arr) ? arr : []).map((x) => String(resolveDbProductId(x))));
    const viewedSet = toDbIdSet(recentlyViewed);
    const cartSet = toDbIdSet(cart);
    const wishSet = toDbIdSet(wishlist);
    const orderedSet = new Set();

    if (userId) {
        try {
            const dbWish = await pool.query(`SELECT product_id FROM wishlist WHERE user_id = $1`, [String(userId)]);
            dbWish.rows.forEach((r) => wishSet.add(String(resolveDbProductId(r.product_id))));
        } catch {}
        try {
            const dbOrd = await pool.query(
                `SELECT DISTINCT oi.product_id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.user_id = $1`,
                [String(userId)]
            );
            dbOrd.rows.forEach((r) => orderedSet.add(String(resolveDbProductId(r.product_id))));
        } catch {}
    }

    const hasUserBehavior = viewedSet.size > 0 || cartSet.size > 0 || wishSet.size > 0 || orderedSet.size > 0;
    if (!hasUserBehavior) {
        return defaultBestSellers.slice(0, 5).map(({ _totalSales, ...rest }) => rest);
    }

    // Collect preferred categories / occasions / fabrics from user's interacted products
    const preferredCategories = new Set();
    const preferredOccasions = new Set();
    const preferredFabrics = new Set();
    for (const p of allActive) {
        const dbKey = String(resolveDbProductId(p.id));
        if (viewedSet.has(dbKey) || cartSet.has(dbKey) || wishSet.has(dbKey) || orderedSet.has(dbKey)) {
            if (p.category) preferredCategories.add(String(p.category).toLowerCase());
            if (p.occasion) preferredOccasions.add(String(p.occasion).toLowerCase());
            if (p.fabric) preferredFabrics.add(String(p.fabric).toLowerCase());
        }
    }

    const scored = allActive.map((p) => {
        const dbKey = String(resolveDbProductId(p.id));
        let score = 0;
        if (wishSet.has(dbKey)) score += 50;
        if (cartSet.has(dbKey)) score += 40;
        if (viewedSet.has(dbKey)) score += 35;
        if (orderedSet.has(dbKey)) score += 25;
        if (p.category && preferredCategories.has(String(p.category).toLowerCase())) score += 15;
        if (p.occasion && preferredOccasions.has(String(p.occasion).toLowerCase())) score += 10;
        if (p.fabric && preferredFabrics.has(String(p.fabric).toLowerCase())) score += 8;
        const defaultIdx = DEFAULT_BEST_SELLER_TITLES.indexOf(p.name.trim().toLowerCase());
        if (defaultIdx !== -1) score += (5 - defaultIdx);
        score += Math.min(10, p._totalSales || 0) * 0.5 + (parseFloat(p.rating || 0) * 0.5);
        return { p, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const topFive = scored.slice(0, 5).map(({ p: { _totalSales, ...rest } }) => rest);
    const sonaIdx = topFive.findIndex((p) => p.name.trim().toLowerCase() === 'sona co-ord set');
    if (sonaIdx > 0) {
        const [sona] = topFive.splice(sonaIdx, 1);
        topFive.unshift(sona);
    } else if (sonaIdx === -1) {
        const sona = allActive.find((p) => p.name.trim().toLowerCase() === 'sona co-ord set');
        if (sona) {
            const { _totalSales, ...rest } = sona;
            if (topFive.length >= 5) topFive.pop();
            topFive.unshift(rest);
        }
    }
    return topFive;
};

exports.getRecommendations = async ({ userId, recentlyViewedIds = [], cartProductIds = [], limit = 7 } = {}) => {
    const seenIds = new Set();
    const seenNames = new Set();
    const recommendedList = [];

    const PINNED_RECOMMENDED = [
        { id: '96', title: 'sona co-ord set' },
        { id: '102', title: 'teal embroidered floral co-ord set' },
        { id: '104', title: 'blush pink embroidered floral co-ord set' },
        { id: '103', title: 'sage bloom embroidered corset' },
        { id: '101', title: 'mocha brown embroidered co-ord set' }
    ];

    // Exclusion rule: Exclude products already purchased by logged-in user if userId provided
    let purchasedProductIds = new Set();
    if (userId) {
        try {
            const purchasedRes = await pool.query(`
                SELECT DISTINCT oi.product_id::text
                FROM order_items oi
                JOIN orders o ON oi.order_id = o.order_id
                WHERE (o.user_id = $1::integer OR o.user_id::text = $1::text)
                  AND o.order_status NOT IN ('cancelled', 'Cancelled')
            `, [userId]);
            purchasedRes.rows.forEach(r => {
                if (r.product_id) purchasedProductIds.add(r.product_id.toString());
            });
        } catch (e) {
            console.error('Error checking purchased products for user:', e);
        }
    }

    // Exclusion rule: Exclude products currently linked as Reference Products (shown in Complete the Look)
    const referencedProductDbIds = new Set();
    try {
        const refRes = await pool.query(`SELECT DISTINCT reference_product_id FROM public.product_references`);
        refRes.rows.forEach(r => {
            if (r.reference_product_id !== null && r.reference_product_id !== undefined) {
                referencedProductDbIds.add(Number(r.reference_product_id));
            }
        });
    } catch (e) {
        if (!e || e.code !== '42P01') {
            console.error('Error checking reference products for recommendations:', e);
        }
    }

    const isEligible = (mapped, rawDbId, { ignoreReferenced = false } = {}) => {
        if (!mapped || !mapped.id || !mapped.name) return false;
        if (mapped.active === false || mapped.inStock === false || !(mapped.price > 0)) return false;
        const normName = mapped.name.trim().toLowerCase();
        if (
            normName.includes('trench coat') ||
            normName === 'demo product' ||
            normName.startsWith('demo -') ||
            normName.includes('ivory heart corset') ||
            String(mapped.id) === '109'
        ) {
            return false;
        }
        if (!ignoreReferenced && referencedProductDbIds.has(rawDbId)) return false;
        if (seenIds.has(mapped.id) || seenNames.has(normName)) return false;
        if (purchasedProductIds.has(mapped.id)) return false;
        return true;
    };

    // Fetch active products once, then place the 5 curated products first in exact order
    // and fill remaining slots randomly from other eligible active products
    try {
        const allRes = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
            ORDER BY p.product_id DESC
        `);
        const allMapped = allRes.rows.map((r) => ({
            rawDbId: Number(r.product_id ?? r.id),
            mapped: mapProduct(r)
        }));

        for (const target of PINNED_RECOMMENDED) {
            if (recommendedList.length >= limit) break;
            const found = allMapped.find(
                ({ mapped }) =>
                    mapped &&
                    (String(mapped.id) === target.id || mapped.name?.trim().toLowerCase() === target.title)
            );
            if (found && isEligible(found.mapped, found.rawDbId, { ignoreReferenced: true })) {
                seenIds.add(found.mapped.id);
                seenNames.add(found.mapped.name.trim().toLowerCase());
                recommendedList.push(found.mapped);
            }
        }

        if (recommendedList.length < limit) {
            const candidates = [];
            for (const { rawDbId, mapped } of allMapped) {
                if (isEligible(mapped, rawDbId)) {
                    seenIds.add(mapped.id);
                    seenNames.add(mapped.name.trim().toLowerCase());
                    candidates.push(mapped);
                }
            }
            for (let i = candidates.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
            }
            for (const c of candidates) {
                if (recommendedList.length >= limit) break;
                recommendedList.push(c);
            }
        }
    } catch (e) {
        console.error('Error fetching recommended products:', e);
    }

    return recommendedList.slice(0, limit);
};

exports.getRelatedProducts = async (productId, category, limit = 4) => {
    const isNum = !isNaN(productId);
    let query = `${BASE_PRODUCT_QUERY} WHERE COALESCE(p.is_active, true) = true`;
    const params = [];

    if (isNum) {
        query += ` AND p.product_id != $1::integer`;
        params.push(parseInt(productId));
    }

    if (category) {
        const catIdx = params.length + 1;
        query += ` AND (c.name ILIKE $${catIdx} OR p.category_id::text = $${catIdx})`;
        params.push(category);
    }

    query += ` ORDER BY p.rating DESC NULLS LAST LIMIT $${params.length + 1}`;
    params.push(limit);

    const result = await pool.query(query, params);
    let products = result.rows.map(mapProduct);

    // If matching category products are fewer than requested limit, backfill with other active products
    if (products.length < limit) {
        const existingIds = [isNum ? parseInt(productId) : null, ...products.map((p) => parseInt(p.id))].filter((id) => !isNaN(id) && id !== null);
        const fallbackParams = [existingIds, limit - products.length];
        const fallbackQuery = `${BASE_PRODUCT_QUERY} WHERE COALESCE(p.is_active, true) = true AND NOT (p.product_id = ANY($1::integer[])) ORDER BY p.rating DESC NULLS LAST, p.created_at DESC NULLS LAST LIMIT $2`;
        try {
            const fallbackResult = await pool.query(fallbackQuery, fallbackParams);
            products = [...products, ...fallbackResult.rows.map(mapProduct)];
        } catch (e) {
            console.error('Fallback related products error:', e.message);
        }
    }

    return products;
};

// Storefront filter assignments from the admin product form: tags (TEXT[]) + occasion text
const cleanTagList = (tags) => (Array.isArray(tags)
    ? [...new Set(tags.map(t => String(t || '').trim()).filter(Boolean))]
    : undefined);
// Fabric the product is made from: links it to that fabric's page (/true-to-fabric/:slug)
const cleanFabricSlug = (slug) => (slug === undefined || slug === null
    ? undefined
    : String(slug).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''));
// Admin "New Arrivals" choice -> column value ('auto' / null -> NULL, 'always'/true -> TRUE, 'hide'/false -> FALSE)
const cleanNewArrival = (v) => (v === true || v === 'always' || v === 'true') ? true
    : (v === false || v === 'hide' || v === 'false') ? false
    : null;
const cleanOccasion = (occasion) => (occasion === undefined || occasion === null
    ? undefined
    : (Array.isArray(occasion) ? occasion : String(occasion).split(','))
        .map(o => String(o).trim()).filter(Boolean).join(', '));

const POPULAR_COLOR_PAIRS = [
    { name: 'black', hex: '#111111' },
    { name: 'white', hex: '#ffffff' },
    { name: 'wine red', hex: '#722f37' },
    { name: 'emerald green', hex: '#50c878' },
    { name: 'navy blue', hex: '#000080' },
    { name: 'ivory', hex: '#fffff0' },
    { name: 'mustard', hex: '#ffdb58' },
    { name: 'blush pink', hex: '#ffd1dc' }
];

// Sanitize colorImages: array of { color: string, images: string[] }, at most 5 images per colour.
// Silently drops entries whose colour isn't in the product's colors list (case-insensitive, trimmed).
const sanitizeColorImages = (colorImages, allowedColors) => {
    if (!Array.isArray(colorImages)) return [];

    const validColorSet = new Set();
    (Array.isArray(allowedColors) ? allowedColors : []).forEach(c => {
        if (typeof c === 'string' && c.trim().length > 0) {
            const clean = c.trim().toLowerCase();
            validColorSet.add(clean);
            const pair = POPULAR_COLOR_PAIRS.find(p => p.name === clean || p.hex === clean);
            if (pair) {
                validColorSet.add(pair.name);
                validColorSet.add(pair.hex);
            }
        }
    });

    const result = [];
    for (const item of colorImages) {
        if (!item || typeof item !== 'object') continue;
        const colorName = typeof item.color === 'string' ? item.color.trim() : '';
        if (!colorName) continue;

        const cleanLower = colorName.toLowerCase();
        const pair = POPULAR_COLOR_PAIRS.find(p => p.name === cleanLower || p.hex === cleanLower);

        // If allowedColors contains real colors (not just 'default'), enforce match
        const hasRealColors = [...validColorSet].some(c => c !== 'default');
        if (hasRealColors) {
            const matchesAllowed = validColorSet.has(cleanLower) || (pair && (validColorSet.has(pair.name) || validColorSet.has(pair.hex)));
            if (!matchesAllowed) continue;
        }

        const rawImgs = Array.isArray(item.images) ? item.images : [];
        const cleanImgs = rawImgs
            .filter(img => typeof img === 'string' && img.trim().length > 0)
            .map(img => img.trim())
            .slice(0, 5); // at most 5 images per colour

        const rawVideo = typeof item.video === 'string'
            ? item.video.trim()
            : (typeof item.video_url === 'string' ? item.video_url.trim() : '');

        let cleanSizeStock = {};
        const rawSizeStock = (item.sizeStock && typeof item.sizeStock === 'object')
            ? item.sizeStock
            : ((item.size_stock && typeof item.size_stock === 'object') ? item.size_stock : {});

        if (rawSizeStock && typeof rawSizeStock === 'object') {
            Object.entries(rawSizeStock).forEach(([sz, qty]) => {
                if (typeof sz === 'string' && sz.trim().length > 0) {
                    const cleanSz = sz.trim();
                    const num = parseInt(qty, 10);
                    if (!isNaN(num) && num >= 0) {
                        cleanSizeStock[cleanSz] = num;
                    }
                }
            });
        }

        // Retain colour block if it has images, a fabric video, or configured size stock
        if (cleanImgs.length > 0 || rawVideo.length > 0 || Object.keys(cleanSizeStock).length > 0) {
            result.push({
                color: colorName,
                images: cleanImgs,
                video: rawVideo,
                sizeStock: cleanSizeStock
            });
        }
    }
    return result;
};

exports.createProduct = async (product) => {
    const {
        productname, title, description, shortDescription, short_description, shortdescription,
        fullDescription, full_description, fulldescription,
        price, originalprice, originalPrice, sale_price,
        category_id, brand, image, image_url, images, promoted, is_featured, is_recommended, isRecommended,
        quantity, stock_quantity, stock, active, is_active, sizes, colors,
        fabric, fit_type, care_instructions, careInstructions, style_code, subcategory_id,
        specifications, name_options, nameOptions, product_details, productDetails,
        video_url, videoUrl, video,
        colorImages, color_images
    } = product;

    const productTitle = title || productname || '';
    const activeVal = active !== undefined ? active : (is_active !== undefined ? is_active : true);
    const recVal = is_recommended !== undefined ? Boolean(is_recommended) : (isRecommended !== undefined ? Boolean(isRecommended) : true);
    const currPrice = parseFloat(price) || 0;
    const origPrice = parseFloat(originalPrice ?? originalprice ?? sale_price ?? price) || currPrice;
    const imgList = (Array.isArray(images) && images.length > 0
        ? images
        : (image_url || image ? [image_url || image] : [])
    ).filter(img => typeof img === 'string' && img.trim().length > 0);

    if (imgList.length === 0) {
        throw new Error("At least 1 product image is required to create a product.");
    }

    const imgUrl = imgList.length > 0 ? imgList[0] : '';
    const isFeatured = promoted !== undefined ? promoted : (is_featured || false);
    const stockQty = parseInt(product.stockQuantity ?? stock_quantity ?? quantity ?? stock) || 0;
    const parsedCatId = category_id ? parseInt(category_id) : null;
    const parsedSubcatId = subcategory_id ? parseInt(subcategory_id) : null;
    const shortDesc = short_description || shortDescription || shortdescription || '';
    const fullDesc = full_description || fullDescription || fulldescription || '';
    const careInst = care_instructions || careInstructions || '';
    const productVideo = (video_url || videoUrl || video) ? String(video_url || videoUrl || video).trim() : null;

    let specsVal = specifications || [];
    if (typeof specsVal === 'string') {
        try { specsVal = JSON.parse(specsVal); } catch(e) { specsVal = []; }
    }

    let nameOptsVal = name_options || nameOptions || [];
    if (typeof nameOptsVal === 'string') {
        try { nameOptsVal = JSON.parse(nameOptsVal); } catch(e) { nameOptsVal = []; }
    }
    if (!Array.isArray(nameOptsVal)) nameOptsVal = [];

    let prodDetailsVal = product_details || productDetails || [];
    if (typeof prodDetailsVal === 'string') {
        try { prodDetailsVal = JSON.parse(prodDetailsVal); } catch(e) { prodDetailsVal = []; }
    }
    if (!Array.isArray(prodDetailsVal)) prodDetailsVal = [];

    const cleanSizes = filterValidSizes(Array.isArray(sizes) ? sizes : ['XS', 'S', 'M', 'L']);
    let sizeStockVal = product.sizeStock || product.size_stock || null;
    if (typeof sizeStockVal === 'string') {
        try { sizeStockVal = JSON.parse(sizeStockVal); } catch(e) { sizeStockVal = null; }
    }
    if (sizeStockVal && typeof sizeStockVal === 'object') {
        const sumSS = Object.values(sizeStockVal).reduce((acc, v) => acc + (Math.max(0, parseInt(v, 10)) || 0), 0);
        if (product.stockQuantity === undefined && stock_quantity === undefined) {
            stockQty = sumSS;
        }
    } else if (cleanSizes.length > 0) {
        // Automatically initialize size_stock distributed across sizes
        sizeStockVal = {};
        cleanSizes.forEach(sz => {
            sizeStockVal[sz] = stockQty > 0 ? Math.floor(stockQty / cleanSizes.length) : 0;
        });
    }

    const initialInStock = activeVal !== false && (
        product.instock !== undefined
            ? Boolean(product.instock)
            : (product.inStock !== undefined ? Boolean(product.inStock) : stockQty > 0)
    );

    const allowedColors = Array.isArray(colors) ? colors : ['Default'];
    const cleanColorImages = sanitizeColorImages(colorImages ?? color_images, allowedColors);

    const metaTitleVal = (product.metaTitle ?? product.meta_title ?? '').trim() || null;
    const metaDescVal = (product.metaDescription ?? product.meta_description ?? '').trim() || null;
    const imageAltVal = (product.imageAlt ?? product.image_alt ?? '').trim() || null;
    const rawSlugVal = product.urlSlug ?? product.url_slug;
    const urlSlugVal = cleanProductSlug(rawSlugVal) || null;

    const rawRefIds = product.referenceProductIds !== undefined ? product.referenceProductIds : product.reference_product_ids;
    const hasReferenceUpdate = rawRefIds !== undefined;
    const verifiedRefIds = hasReferenceUpdate ? await validateReferenceProductIds(rawRefIds, null) : [];

    const pieceVariantsVal = sanitizePieceVariants(product.pieceVariants ?? product.piece_variants);
    const pvTotalStock = computePieceVariantsTotalStock(pieceVariantsVal);
    if (pvTotalStock !== null) {
        stockQty = pvTotalStock;
    }
    const createInStock = activeVal !== false && (
        product.instock !== undefined
            ? Boolean(product.instock)
            : (product.inStock !== undefined ? Boolean(product.inStock) : stockQty > 0)
    );

    const client = await pool.connect();
    let createdRow;
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `INSERT INTO products 
            (title, description, short_description, full_description, price, sale_price, category_id, brand, image_url, images, is_featured, is_recommended, is_active, stock_quantity, stock, quantity, instock, sizes, colors, fabric, fit_type, care_instructions, style_code, subcategory_id, specifications, name_options, product_details, size_stock, video_url, tags, occasion, fabric_slug, new_arrival, color_images, meta_title, meta_description, image_alt, url_slug, piece_variants, created_at, updated_at) 
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23::jsonb, $24::jsonb, $25::jsonb, $26::jsonb, $27, $28::text[], $29, $30, $31, $32::jsonb, $33, $34, $35, $36, $37::jsonb, NOW(), NOW()) 
            RETURNING *`,
            [
                productTitle, description || '', shortDesc, fullDesc, currPrice, origPrice, parsedCatId,
                brand || 'House of Urvaah', imgUrl, imgList, isFeatured, recVal, activeVal !== false,
                stockQty, createInStock, cleanSizes.length > 0 ? cleanSizes : ['XS', 'S', 'M', 'L'],
                allowedColors,
                fabric || '', fit_type || '', careInst, style_code || '', parsedSubcatId,
                JSON.stringify(specsVal),
                JSON.stringify(nameOptsVal),
                JSON.stringify(prodDetailsVal),
                JSON.stringify(sizeStockVal || {}),
                productVideo,
                cleanTagList(product.tags) || [],
                cleanOccasion(product.occasion) || null,
                cleanFabricSlug(product.fabric_slug ?? product.fabricSlug) || null,
                cleanNewArrival(product.new_arrival),
                JSON.stringify(cleanColorImages),
                metaTitleVal,
                metaDescVal,
                imageAltVal,
                urlSlugVal,
                pieceVariantsVal ? JSON.stringify(pieceVariantsVal) : null
            ]
        );
        createdRow = result.rows[0];
        if (hasReferenceUpdate && createdRow?.product_id) {
            await syncProductReferences(client, createdRow.product_id, verifiedRefIds);
        }
        await client.query('COMMIT');
    } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
    } finally {
        client.release();
    }

    const createdDbId = createdRow.product_id;
    const mapped = mapProduct(createdRow);
    const refProducts = await getReferenceProducts(createdDbId, { includeInactive: true });
    mapped.referenceProducts = refProducts;
    mapped.reference_products = refProducts;
    mapped.referenceProductIds = refProducts.map(r => r.id);
    mapped.reference_product_ids = refProducts.map(r => r.id);
    return mapped;
};

exports.updateProduct = async (id, product) => {
    const targetId = resolveDbProductId(id);
    const {
        productname, title, description, shortDescription, short_description, shortdescription,
        fullDescription, full_description, fulldescription,
        price, originalprice, originalPrice, sale_price,
        category_id, brand, image, image_url, images, promoted, is_featured, is_recommended, isRecommended,
        quantity, stock_quantity, stock, active, is_active, sizes, colors,
        fabric, fit_type, care_instructions, careInstructions, style_code, subcategory_id,
        specifications, name_options, nameOptions, product_details, productDetails,
        instock, inStock, video_url, videoUrl, video,
        colorImages, color_images
    } = product;

    const videoVal = (video_url !== undefined) ? video_url : (videoUrl !== undefined ? videoUrl : (video !== undefined ? video : undefined));
    const hasVideoUpdate = videoVal !== undefined;
    const cleanVideo = (hasVideoUpdate && videoVal && String(videoVal).trim().length > 0) ? String(videoVal).trim() : null;

    const productTitle = title || productname;
    const activeVal = active !== undefined ? active : is_active;
    const recVal = is_recommended !== undefined ? Boolean(is_recommended) : (isRecommended !== undefined ? Boolean(isRecommended) : undefined);
    const currPrice = price !== undefined ? parseFloat(price) : undefined;
    const origPrice = (originalPrice !== undefined || originalprice !== undefined || sale_price !== undefined)
        ? parseFloat(originalPrice ?? originalprice ?? sale_price)
        : undefined;
    const imgList = Array.isArray(images)
        ? images
        : (image_url || image ? [image_url || image] : undefined);
    const imgUrl = imgList && imgList.length > 0 ? imgList[0] : (image_url || image);
    const isFeatured = promoted !== undefined ? promoted : is_featured;
    let stockQty = (product.stockQuantity !== undefined || stock_quantity !== undefined || quantity !== undefined || stock !== undefined)
        ? parseInt(product.stockQuantity ?? stock_quantity ?? quantity ?? stock)
        : undefined;

    let sizeStockParam = undefined;
    if (product.sizeStock !== undefined || product.size_stock !== undefined) {
        let rawSS = product.sizeStock !== undefined ? product.sizeStock : product.size_stock;
        if (typeof rawSS === 'string') {
            try { rawSS = JSON.parse(rawSS); } catch(e) { rawSS = {}; }
        }
        if (rawSS && typeof rawSS === 'object') {
            sizeStockParam = JSON.stringify(rawSS);
            const sumSS = Object.values(rawSS).reduce((acc, v) => acc + (Math.max(0, parseInt(v, 10)) || 0), 0);
            stockQty = sumSS;
        }
    }

    const explicitInStock = instock !== undefined
        ? Boolean(instock)
        : (inStock !== undefined ? Boolean(inStock) : undefined);

    let inStockVal = explicitInStock !== undefined
        ? explicitInStock
        : (stockQty !== undefined ? stockQty > 0 : undefined);

    const parsedCatId = category_id ? parseInt(category_id) : undefined;
    const parsedSubcatId = subcategory_id ? parseInt(subcategory_id) : undefined;
    const shortDesc = short_description !== undefined ? short_description : (shortDescription !== undefined ? shortDescription : shortdescription);
    const fullDesc = full_description !== undefined ? full_description : (fullDescription !== undefined ? fullDescription : fulldescription);
    const careInst = care_instructions !== undefined ? care_instructions : careInstructions;

    let specsVal = specifications;
    if (specsVal !== undefined && typeof specsVal === 'string') {
        try { specsVal = JSON.parse(specsVal); } catch(e) {}
    }

    let nameOptsVal = name_options !== undefined ? name_options : nameOptions;
    if (nameOptsVal !== undefined && typeof nameOptsVal === 'string') {
        try { nameOptsVal = JSON.parse(nameOptsVal); } catch(e) {}
    }

    let prodDetailsVal = product_details !== undefined ? product_details : productDetails;
    if (prodDetailsVal !== undefined && typeof prodDetailsVal === 'string') {
        try { prodDetailsVal = JSON.parse(prodDetailsVal); } catch(e) {}
    }

    // Fetch previous stock before update to detect restock transition
    let previousStock = null;
    let existingColors = [];
    try {
        const prevRes = await pool.query(
            "SELECT product_id, stock_quantity, stock, quantity, is_active, colors FROM products WHERE product_id = $1::integer OR id = $1::integer",
            [targetId]
        );
        if (prevRes.rows.length > 0) {
            const p = prevRes.rows[0];
            previousStock = (p.is_active === false) ? 0 : (p.stock_quantity ?? p.quantity ?? p.stock ?? 0);
            existingColors = Array.isArray(p.colors) ? p.colors : [];
        }
    } catch (e) {
        console.warn('[updateProduct] Error fetching prev stock:', e.message);
    }

    const hasColorImagesUpdate = (colorImages !== undefined || color_images !== undefined);
    const effectiveColors = colors !== undefined ? (Array.isArray(colors) ? colors : [colors]) : existingColors;
    const cleanColorImages = hasColorImagesUpdate ? sanitizeColorImages(colorImages ?? color_images, effectiveColors) : [];

    let finalColorsParam = colors !== undefined ? colors : null;
    if (cleanColorImages.length > 0) {
        let baseList = Array.isArray(colors) ? [...colors] : [...existingColors];
        baseList = baseList.filter(c => String(c).toLowerCase() !== 'default');
        cleanColorImages.forEach(ci => {
            if (!baseList.some(bc => bc.trim().toLowerCase() === ci.color.trim().toLowerCase())) {
                baseList.push(ci.color);
            }
        });
        if (baseList.length > 0) {
            finalColorsParam = baseList;
        }
    }

    const cleanSizes = sizes !== undefined ? filterValidSizes(sizes) : undefined;

    const hasMetaTitleUpdate = (product.metaTitle !== undefined || product.meta_title !== undefined);
    const metaTitleVal = hasMetaTitleUpdate ? String(product.metaTitle ?? product.meta_title ?? '').trim() : '';
    const hasMetaDescUpdate = (product.metaDescription !== undefined || product.meta_description !== undefined);
    const metaDescVal = hasMetaDescUpdate ? String(product.metaDescription ?? product.meta_description ?? '').trim() : '';
    const hasImageAltUpdate = (product.imageAlt !== undefined || product.image_alt !== undefined);
    const imageAltVal = hasImageAltUpdate ? String(product.imageAlt ?? product.image_alt ?? '').trim() : '';
    const hasUrlSlugUpdate = (product.urlSlug !== undefined || product.url_slug !== undefined);
    const urlSlugVal = hasUrlSlugUpdate ? (cleanProductSlug(product.urlSlug ?? product.url_slug) ?? '') : '';

    const rawRefIds = product.referenceProductIds !== undefined ? product.referenceProductIds : product.reference_product_ids;
    const hasReferenceUpdate = rawRefIds !== undefined;
    const verifiedRefIds = hasReferenceUpdate ? await validateReferenceProductIds(rawRefIds, targetId) : null;

    const hasPieceVariantsUpdate = (product.pieceVariants !== undefined || product.piece_variants !== undefined);
    const cleanPieceVariants = hasPieceVariantsUpdate ? sanitizePieceVariants(product.pieceVariants ?? product.piece_variants) : null;
    if (hasPieceVariantsUpdate && cleanPieceVariants?.enabled) {
        const pvStock = computePieceVariantsTotalStock(cleanPieceVariants);
        if (pvStock !== null) {
            stockQty = pvStock;
            inStockVal = activeVal === false ? false : pvStock > 0;
        }
    }

    const client = await pool.connect();
    let updatedRow = null;
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `UPDATE products 
            SET title = COALESCE($2, title),
                description = COALESCE($3, description),
                short_description = COALESCE($4, short_description),
                full_description = COALESCE($5, full_description),
                price = COALESCE($6, price),
                sale_price = COALESCE($7, sale_price),
                category_id = COALESCE($8, category_id),
                brand = COALESCE($9, brand),
                image_url = COALESCE($10, image_url),
                images = COALESCE($11, images),
                is_featured = COALESCE($12, is_featured),
                is_recommended = COALESCE($13, is_recommended),
                is_active = COALESCE($14, is_active),
                stock_quantity = COALESCE($15, stock_quantity),
                stock = COALESCE($15, stock),
                quantity = COALESCE($15, quantity),
                instock = CASE
                    WHEN $26::boolean IS NOT NULL THEN $26::boolean
                    WHEN $15::integer IS NOT NULL THEN ($15::integer > 0)
                    ELSE instock
                END,
                sizes = COALESCE($16, sizes),
                colors = COALESCE($17, colors),
                fabric = COALESCE($18, fabric),
                fit_type = COALESCE($19, fit_type),
                care_instructions = COALESCE($20, care_instructions),
                style_code = COALESCE($21, style_code),
                subcategory_id = COALESCE($22, subcategory_id),
                specifications = COALESCE($23::jsonb, specifications),
                name_options = COALESCE($24::jsonb, name_options),
                product_details = COALESCE($25::jsonb, product_details),
                size_stock = COALESCE($27::jsonb, size_stock),
                video_url = CASE WHEN $28::boolean THEN $29 ELSE video_url END,
                tags = COALESCE($30::text[], tags),
                occasion = CASE WHEN $31::boolean THEN NULLIF($32, '') ELSE occasion END,
                fabric_slug = CASE WHEN $33::boolean THEN NULLIF($34, '') ELSE fabric_slug END,
                new_arrival = CASE WHEN $35::boolean THEN $36::boolean ELSE new_arrival END,
                color_images = CASE WHEN $37::boolean THEN $38::jsonb ELSE color_images END,
                meta_title = CASE WHEN $39::boolean THEN NULLIF($40, '') ELSE meta_title END,
                meta_description = CASE WHEN $41::boolean THEN NULLIF($42, '') ELSE meta_description END,
                image_alt = CASE WHEN $43::boolean THEN NULLIF($44, '') ELSE image_alt END,
                url_slug = CASE WHEN $45::boolean THEN NULLIF($46, '') ELSE url_slug END,
                piece_variants = CASE WHEN $47::boolean THEN $48::jsonb ELSE piece_variants END,
                updated_at = NOW()
            WHERE product_id = $1::integer OR id = $1::integer
            RETURNING *`,
            [
                targetId,
                productTitle !== undefined ? productTitle : null,
                description !== undefined ? description : null,
                shortDesc !== undefined ? shortDesc : null,
                fullDesc !== undefined ? fullDesc : null,
                currPrice !== undefined && !isNaN(currPrice) ? currPrice : null,
                origPrice !== undefined && !isNaN(origPrice) ? origPrice : null,
                parsedCatId !== undefined && !isNaN(parsedCatId) ? parsedCatId : null,
                brand !== undefined ? brand : null,
                imgUrl !== undefined ? imgUrl : null,
                imgList !== undefined ? imgList : null,
                isFeatured !== undefined ? isFeatured : null,
                recVal !== undefined ? recVal : null,
                activeVal !== undefined ? activeVal : null,
                stockQty !== undefined && !isNaN(stockQty) ? stockQty : null,
                cleanSizes !== undefined ? (cleanSizes.length > 0 ? cleanSizes : ['XS', 'S', 'M', 'L']) : null,
                finalColorsParam !== null ? finalColorsParam : (colors !== undefined ? colors : null),
                fabric !== undefined ? fabric : null,
                fit_type !== undefined ? fit_type : null,
                careInst !== undefined ? careInst : null,
                style_code !== undefined ? style_code : null,
                parsedSubcatId !== undefined && !isNaN(parsedSubcatId) ? parsedSubcatId : null,
                specsVal !== undefined ? JSON.stringify(specsVal) : null,
                nameOptsVal !== undefined ? JSON.stringify(nameOptsVal) : null,
                prodDetailsVal !== undefined ? JSON.stringify(prodDetailsVal) : null,
                inStockVal !== undefined ? inStockVal : null,
                sizeStockParam !== undefined ? sizeStockParam : null,
                hasVideoUpdate,
                cleanVideo,
                cleanTagList(product.tags) ?? null,
                product.occasion !== undefined,
                cleanOccasion(product.occasion) ?? '',
                (product.fabric_slug ?? product.fabricSlug) !== undefined,
                cleanFabricSlug(product.fabric_slug ?? product.fabricSlug) ?? '',
                product.new_arrival !== undefined,
                cleanNewArrival(product.new_arrival),
                hasColorImagesUpdate,
                JSON.stringify(cleanColorImages),
                hasMetaTitleUpdate,
                metaTitleVal,
                hasMetaDescUpdate,
                metaDescVal,
                hasImageAltUpdate,
                imageAltVal,
                hasUrlSlugUpdate,
                urlSlugVal,
                hasPieceVariantsUpdate,
                cleanPieceVariants ? JSON.stringify(cleanPieceVariants) : null
            ]
        );

        updatedRow = result.rows[0] || null;
        if (updatedRow && hasReferenceUpdate) {
            if (verifiedRefIds.includes(Number(updatedRow.product_id))) {
                throw createValidationError('A product cannot be linked to itself as a reference product.', 400);
            }
            await syncProductReferences(client, updatedRow.product_id, verifiedRefIds);
        }
        await client.query('COMMIT');
    } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
    } finally {
        client.release();
    }

    if (updatedRow) {
        const newStock = (updatedRow.is_active === false)
            ? 0
            : (updatedRow.stock_quantity ?? updatedRow.quantity ?? 0);

        if (newStock > 0) {
            stockNotificationService.triggerRestockEvent({
                productId: updatedRow.product_id,
                previousStock: previousStock ?? 0,
                newStock,
                size: null
            }).catch(err => console.error('[RestockTrigger Error]:', err));
        }

        // Immediately notify and remove any waitlisted customers whose product/size is now in stock
        stockNotificationService.checkAndNotifyAllInStockSubscribers(updatedRow.product_id).catch(err => {
            console.error('[StockNotification Check Error]:', err.message);
        });
    }

    if (!updatedRow) return null;
    const updatedDbId = updatedRow.product_id;
    const mapped = mapProduct(updatedRow);
    const refProducts = await getReferenceProducts(updatedDbId, { includeInactive: true });
    mapped.referenceProducts = refProducts;
    mapped.reference_products = refProducts;
    mapped.referenceProductIds = refProducts.map(r => r.id);
    mapped.reference_product_ids = refProducts.map(r => r.id);
    return mapped;
};

exports.deleteProduct = async (id) => {
    const targetId = resolveDbProductId(id);
    const result = await pool.query("DELETE FROM products WHERE product_id = $1::integer OR id = $1::integer RETURNING *", [targetId]);
    return result.rows[0];
};

exports.toggleProductStatus = async (id) => {
    const targetId = resolveDbProductId(id);
    const result = await pool.query(`
        UPDATE products 
        SET is_active = NOT COALESCE(is_active, true), updated_at = NOW() 
        WHERE product_id = $1::integer OR id = $1::integer 
        RETURNING *
    `, [targetId]);

    if (result.rows[0] && result.rows[0].is_active) {
        stockNotificationService.checkAndNotifyAllInStockSubscribers(result.rows[0].product_id).catch(err => {
            console.error('[StockNotification Toggle Check Error]:', err.message);
        });
    }

    return result.rows[0] ? mapProduct(result.rows[0]) : null;
};

// ── Chatbot Helper Methods ──────────────────────────────────────────────────

exports.chatbotGetProducts = async (limit = 10) => {
    try {
        const result = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
            ORDER BY p.updated_at DESC, p.product_id DESC
            LIMIT $1
        `, [limit]);
        return result.rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        console.error('Error in chatbotGetProducts:', err);
        return [];
    }
};

exports.chatbotSearchByCategory = async (categoryKeyword, limit = 10) => {
    try {
        const result = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
              AND (c.name ILIKE $1 OR sc.name ILIKE $1 OR p.title ILIKE $1)
            ORDER BY p.updated_at DESC, p.product_id DESC
            LIMIT $2
        `, [`%${categoryKeyword}%`, limit]);
        return result.rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        console.error('Error in chatbotSearchByCategory:', err);
        return [];
    }
};

exports.simpleChatbotSearch = async (searchTerm, limit = 10) => {
    try {
        if (!searchTerm || typeof searchTerm !== 'string') return [];
        const cleanTerm = searchTerm.trim();
        const result = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
              AND (
                p.title ILIKE $1 
                OR p.description ILIKE $1 
                OR p.short_description ILIKE $1 
                OR c.name ILIKE $1
                OR sc.name ILIKE $1
              )
            ORDER BY p.updated_at DESC, p.product_id DESC
            LIMIT $2
        `, [`%${cleanTerm}%`, limit]);
        return result.rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        console.error('Error in simpleChatbotSearch:', err);
        return [];
    }
};

exports.chatbotSearchByPrice = async (maxPrice, limit = 10) => {
    try {
        const result = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
              AND CAST(COALESCE(p.price, 0) AS NUMERIC) <= $1
            ORDER BY CAST(COALESCE(p.price, 0) AS NUMERIC) ASC
            LIMIT $2
        `, [maxPrice, limit]);
        return result.rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        console.error('Error in chatbotSearchByPrice:', err);
        return [];
    }
};

exports.chatbotSearchByPriceAbove = async (minPrice, limit = 10) => {
    try {
        const result = await pool.query(`
            ${BASE_PRODUCT_QUERY}
            WHERE COALESCE(p.is_active, true) = true
              AND CAST(COALESCE(p.price, 0) AS NUMERIC) >= $1
            ORDER BY CAST(COALESCE(p.price, 0) AS NUMERIC) ASC
            LIMIT $2
        `, [minPrice, limit]);
        return result.rows.map(mapProduct).filter(Boolean);
    } catch (err) {
        console.error('Error in chatbotSearchByPriceAbove:', err);
        return [];
    }
};

exports.chatbotSearchProducts = async (query, limit = 10) => {
    return exports.simpleChatbotSearch(query, limit);
};

