/**
 * Generates a strictly clean ASCII URL slug:
 * - If name contains ONLY English ASCII characters (a-z, 0-9, spaces, punctuation):
 *   Convert to standard lowercase kebab-case (e.g. "Royal Oud Attar" -> "royal-oud-attar").
 * - If name contains ANY non-English / Bengali character:
 *   Derive slug strictly from SKU (e.g. "HM-104928" -> "hm-104928", "0012" -> "sku-0012"),
 *   or generate a unique 12-digit numeric ID (e.g. "849201539281") if no SKU is provided.
 * - Enforces /^[a-z0-9]+(?:-[a-z0-9]+)*$/ with zero non-ASCII / Bengali characters.
 */
export function generateSlug(name: string, skuOrPrefix = 'product'): string {
  const trimmedName = (name || '').trim();
  const hasNonAscii = /[^\x00-\x7F]|[\u0980-\u09FF]/.test(trimmedName);

  if (!hasNonAscii && trimmedName.length > 0) {
    const clean = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (clean.length >= 2) {
      return clean;
    }
  }

  // If name has non-ASCII (e.g. Bengali), or English slug was too short:
  // Check if skuOrPrefix provides an English SKU
  if (skuOrPrefix && typeof skuOrPrefix === 'string') {
    const cleanSku = skuOrPrefix
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');

    // If cleanSku is not a generic placeholder prefix
    if (cleanSku && !['product', 'combo', 'category', 'item'].includes(cleanSku)) {
      // If SKU consists only of digits (e.g., "0012"), prefix with "sku-" for clean URL readability
      if (/^[0-9]+$/.test(cleanSku)) {
        return `sku-${cleanSku}`;
      }
      return cleanSku;
    }
  }

  // Fallback: Generate a unique 12-digit numeric ID
  // e.g. Timestamp (last 8 digits) + 4-digit random number
  const timestampPart = Date.now().toString().slice(-8);
  const randomPart = Math.floor(1000 + Math.random() * 9000).toString();
  const numericId = `${timestampPart}${randomPart}`;

  if (skuOrPrefix && ['category'].includes(skuOrPrefix.toLowerCase())) {
    return `cat-${numericId}`;
  }
  if (skuOrPrefix && ['combo'].includes(skuOrPrefix.toLowerCase())) {
    return `combo-${numericId}`;
  }
  return `sku-${numericId}`;
}

export function ensureUniqueSlug(slug: string, existingSlugs: string[]): string {
  let candidate = slug;
  let counter = 1;
  while (existingSlugs.includes(candidate)) {
    counter += 1;
    candidate = `${slug}-${counter}`;
  }
  return candidate;
}
