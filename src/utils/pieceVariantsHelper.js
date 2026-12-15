const VALID_PIECE_KEYS = ['top', 'bottom', 'set'];

const normalizePieceOption = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  const clean = raw.trim().toLowerCase();
  return VALID_PIECE_KEYS.includes(clean) ? clean : '';
};

const formatPieceLabel = (raw) => {
  const key = normalizePieceOption(raw);
  if (!key) return '';
  return key.charAt(0).toUpperCase() + key.slice(1);
};

const sanitizePieceVariants = (raw) => {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const enabled = Boolean(parsed.enabled);
  const rawOptions = parsed.options && typeof parsed.options === 'object' ? parsed.options : {};
  const options = {};

  for (const key of VALID_PIECE_KEYS) {
    const src = rawOptions[key] && typeof rawOptions[key] === 'object' ? rawOptions[key] : {};
    const optEnabled = Boolean(src.enabled);
    const priceNum = parseFloat(src.price);
    const origNum = parseFloat(src.originalPrice ?? src.original_price);

    const rawSizes = Array.isArray(src.sizes) ? src.sizes : ['XS', 'S', 'M', 'L'];
    const sizes = [];
    rawSizes.forEach((s) => {
      const clean = String(s || '').trim().toUpperCase();
      if (clean && !sizes.includes(clean)) sizes.push(clean);
    });

    const rawStock = src.sizeStock && typeof src.sizeStock === 'object'
      ? src.sizeStock
      : (src.size_stock && typeof src.size_stock === 'object' ? src.size_stock : {});
    const sizeStock = {};
    const allSizeKeys = new Set([...sizes, ...Object.keys(rawStock).map((k) => String(k).trim().toUpperCase()).filter(Boolean)]);
    allSizeKeys.forEach((sz) => {
      const matchedKey = Object.keys(rawStock).find((k) => k.trim().toUpperCase() === sz);
      const val = matchedKey !== undefined ? parseInt(rawStock[matchedKey], 10) : 0;
      sizeStock[sz] = Number.isFinite(val) && val > 0 ? val : 0;
    });

    options[key] = {
      enabled: optEnabled,
      price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
      originalPrice: Number.isFinite(origNum) && origNum > 0 ? origNum : null,
      sizes: sizes.length > 0 ? sizes : ['XS', 'S', 'M', 'L'],
      sizeStock
    };
  }

  return { enabled, options };
};

const computePieceVariantsTotalStock = (pv) => {
  const clean = sanitizePieceVariants(pv);
  if (!clean || !clean.enabled) return null;
  let total = 0;
  for (const key of VALID_PIECE_KEYS) {
    const opt = clean.options[key];
    if (!opt || !opt.enabled) continue;
    Object.values(opt.sizeStock || {}).forEach((q) => {
      total += Math.max(0, parseInt(q, 10) || 0);
    });
  }
  return total;
};

const resolvePieceVariantForProduct = (prodRow, requestedOption, requestedSize) => {
  const pv = sanitizePieceVariants(prodRow?.piece_variants ?? prodRow?.pieceVariants);
  if (!pv || !pv.enabled) return null;

  const enabledKeys = VALID_PIECE_KEYS.filter((k) => pv.options[k]?.enabled);
  if (enabledKeys.length === 0) return null;

  let chosenKey = normalizePieceOption(requestedOption);
  if (!chosenKey || !pv.options[chosenKey]?.enabled) {
    chosenKey = enabledKeys.includes('set') ? 'set' : enabledKeys[0];
  }

  const opt = pv.options[chosenKey];
  const cleanSize = String(requestedSize || '').trim().toUpperCase();
  const sizeStock = opt.sizeStock || {};
  const matchedKey = cleanSize
    ? Object.keys(sizeStock).find((k) => k.trim().toUpperCase() === cleanSize)
    : undefined;
  const availableForSize = matchedKey !== undefined ? Math.max(0, parseInt(sizeStock[matchedKey], 10) || 0) : 0;
  const overallOptionStock = Object.values(sizeStock).reduce((acc, v) => acc + Math.max(0, parseInt(v, 10) || 0), 0);

  const fallbackPrice = parseFloat(prodRow?.price || 0) || 0;
  const price = opt.price > 0 ? opt.price : fallbackPrice;
  const originalPrice = opt.originalPrice || parseFloat(prodRow?.sale_price || prodRow?.originalPrice || 0) || null;

  return {
    pieceVariants: pv,
    pieceOption: chosenKey,
    pieceLabel: formatPieceLabel(chosenKey),
    price,
    originalPrice,
    sizeStock,
    matchedSizeKey: matchedKey || cleanSize,
    availableForSize,
    overallOptionStock
  };
};

module.exports = {
  VALID_PIECE_KEYS,
  normalizePieceOption,
  formatPieceLabel,
  sanitizePieceVariants,
  computePieceVariantsTotalStock,
  resolvePieceVariantForProduct
};
