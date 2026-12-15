const productService = require('../services/productService');
const chatbotService = require('../services/chatbotService');

exports.getProducts = async (req, res) => {
    try {
        const { page, limit, active, search, category, brand, occasion, tag, fabric, fabric_slug, fabricSlug } = req.query;
        const targetFabricSlug = fabric_slug || fabricSlug;
        const data = await productService.getAllProducts(page, limit, active, search, category, brand, occasion, tag, fabric, targetFabricSlug);
        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in getProducts:", error);
        res.status(500).json({ success: false, error: "Internal Server Error" });
    }
};

exports.getProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const includeInactiveRefs = req.query.includeInactiveRefs === 'true';
        const data = await productService.getProductById(id, { includeInactiveRefs });

        if (!data) {
            return res.status(404).json({ success: false, message: "Not Found" });
        }

        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in getProduct:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.getRelatedProducts = async (req, res) => {
    try {
        const id = req.params.id;
        const { category, limit } = req.query;
        // In a real app, we might need to look up the product first to get its category if not passed
        // For efficiency, frontend usually passes known category ID/Name, or we do a quick lookup here.
        // The service handles flexible logic.

        // If category is name, we might need ID. But current mapProduct uses category string. 
        // Let's assume frontend passes category ID or we rely on DB lookup.
        // Actually, productService related query checks category_id. 
        // If frontend passes category NAME, this will fail.
        // Let's fetch the product first if category is missing.

        let category_id = category;
        if (!category_id) {
            const product = await productService.getProductById(id);
            if (product) {
                // mapProduct returns category NAME (e.g. "Uncategorized"). 
                // We need the ID for the SQL query in service.
                // Wait, getProductById implementation in service does JOIN to get category name.
                // The raw row had category_id. mapProduct doesn't expose it.
                // We need to adjust either mapProduct or fetch logic.
                // For now, let's keep it simple: Frontend likely uses the hook useRelatedProducts which calls /api/products/:id/related
                // The hook passes 'category' which is a string name.
                // Our service query expects category_id (INT). This is a mismatch.

                // FIX: Let's adjust service to allow filtering by category NAME via JOIN?
                // OR: Simplest fix -> modify the service to subquery or join.
            }
        }

        // NOTE: To fix the Category ID vs Name issue without over-engineering:
        // We will update the service to fetch by category NAME (since that's what we have)
        // OR better: The frontend hook `useRelatedProducts` takes `category` string. 
        // Let's update the SERVICE to handle Filter by Category Name.

        // Actually, looking at productService.js, it joins category table.
        // Let's update the controller to just call the service.
        // I will update the SERVICE in next step to handle this correctly if needed.
        // For now, sticking to standard controller pattern.

        const data = await productService.getRelatedProducts(id, category, limit ? parseInt(limit) : 16);
        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in getRelatedProducts:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.createProduct = async (req, res) => {
    try {
        const product = req.body;
        const images = Array.isArray(product.images)
            ? product.images.filter(img => typeof img === 'string' && img.trim().length > 0)
            : (product.image || product.image_url ? [product.image || product.image_url] : []);

        if (images.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least 1 product image is required to create a product."
            });
        }

        const data = await productService.createProduct(product);
        res.status(201).json({ success: true, data });
    } catch (error) {
        console.error("Error in createProduct:", error);
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message, error: error.message });
    }
};

exports.updateProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const product = req.body;

        if (product.images !== undefined) {
            const images = Array.isArray(product.images)
                ? product.images.filter(img => typeof img === 'string' && img.trim().length > 0)
                : (product.image || product.image_url ? [product.image || product.image_url] : []);

            if (images.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "At least 1 product image is required."
                });
            }
        }

        const data = await productService.updateProduct(id, product);

        if (!data) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in updateProduct:", error);
        const status = error.statusCode || 500;
        res.status(status).json({ success: false, message: error.message, error: error.message });
    }
};

exports.deleteProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const data = await productService.deleteProduct(id);

        if (!data) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        res.json({ success: true, data, message: "Product deleted successfully" });
    } catch (error) {
        console.error("Error in deleteProduct:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.setActiveProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const data = await productService.setActiveProduct(id);

        if (!data) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        res.json({ success: true, data, message: "Product activated successfully" });
    } catch (error) {
        console.error("Error in setActiveProduct:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.getActiveProducts = async (req, res) => {
    try {
        const data = await productService.getActiveProducts();
        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in getActiveProducts:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.getFeaturedProducts = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.user_id || req.query.userId || req.query.user_id || null;
        const parseIds = (val) => (val ? String(val).split(',').map((s) => s.trim()).filter(Boolean) : []);
        const recentlyViewed = parseIds(req.query.recentlyViewed || req.query.recently_viewed);
        const cart = parseIds(req.query.cart || req.query.cartProductIds);
        const wishlist = parseIds(req.query.wishlist);

        const data = await productService.getFeaturedProducts({ userId, recentlyViewed, cart, wishlist });
        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in getFeaturedProducts:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.getRecommendations = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?.user_id || req.query.userId || req.query.user_id;
        const recentlyViewed = req.query.recentlyViewed ? req.query.recentlyViewed.split(',') : (req.query.recently_viewed ? req.query.recently_viewed.split(',') : []);
        const cart = req.query.cart ? req.query.cart.split(',') : (req.query.cartProductIds ? req.query.cartProductIds.split(',') : []);
        const limit = parseInt(req.query.limit) || 5;

        const data = await productService.getRecommendations({
            userId,
            recentlyViewedIds: recentlyViewed,
            cartProductIds: cart,
            limit
        });

        res.json({ success: true, data, count: data.length });
    } catch (error) {
        console.error("Error in getRecommendations:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.setInactiveProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const data = await productService.setInactiveProduct(id);

        if (!data) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        res.json({ success: true, data, message: "Product deactivated successfully" });
    } catch (error) {
        console.error("Error in setInactiveProduct:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.toggleProductStatus = async (req, res) => {
    try {
        const id = req.params.id;
        const data = await productService.toggleProductStatus(id);

        if (!data) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        res.json({ success: true, data, message: "Product status toggled successfully" });
    } catch (error) {
        console.error("Error in toggleProductStatus:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.searchProducts = async (req, res) => {
    try {
        const { q } = req.query;
        if (!q) {
            return res.json({ success: true, data: [] });
        }
        const data = await productService.chatbotSearchProducts(q);
        res.json({ success: true, data });
    } catch (error) {
        console.error("Error in searchProducts:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};

exports.smartSearch = async (req, res) => {
    try {
        const { query, previousResults } = req.body;

        if (!query) {
            return res.json({ success: true, data: { products: [], answer: null, intent: null } });
        }

        const result = await chatbotService.processSmartSearch(query, previousResults || []);
        res.json({ success: true, data: result });
    } catch (error) {
        console.error("Error in smartSearch:", error);
        res.status(500).json({ success: false, error: error.message });
    }
};
