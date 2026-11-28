/**
 * imageUrl.ts
 *
 * Universal image URL resolver and fallback utility.
 * Guarantees that uploaded images, relative storage paths, and catalog images
 * resolve to valid, reachable URLs on both localhost and production domains.
 */

export const PLACEHOLDER_PRODUCT_IMAGE =
  'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22600%22%20height%3D%22600%22%20viewBox%3D%220%200%20600%20600%22%3E%3Crect%20width%3D%22600%22%20height%3D%22600%22%20rx%3D%2216%22%20fill%3D%22%23f8fafc%22%2F%3E%3Crect%20x%3D%2240%22%20y%3D%2240%22%20width%3D%22520%22%20height%3D%22520%22%20rx%3D%2212%22%20fill%3D%22%23f1f5f9%22%20stroke%3D%22%23e2e8f0%22%20stroke-width%3D%222%22%20stroke-dasharray%3D%228%208%22%2F%3E%3Cg%20transform%3D%22translate(240%2C%20230)%22%20fill%3D%22%2394a3b8%22%3E%3Ccircle%20cx%3D%2260%22%20cy%3D%2245%22%20r%3D%2228%22%20fill%3D%22%23cbd5e1%22%2F%3E%3Cpath%20d%3D%22M10%20110%20L45%2070%20L75%20100%20L95%2080%20L115%20110%20Z%22%20fill%3D%22%2394a3b8%22%2F%3E%3Crect%20x%3D%220%22%20y%3D%220%22%20width%3D%22120%22%20height%3D%22120%22%20rx%3D%228%22%20fill%3D%22none%22%20stroke%3D%22%2394a3b8%22%20stroke-width%3D%224%22%2F%3E%3C%2Fg%3E%3Ctext%20x%3D%2250%25%22%20y%3D%22390%22%20text-anchor%3D%22middle%22%20fill%3D%22%2364748b%22%20font-family%3D%22sans-serif%22%20font-size%3D%2216%22%20font-weight%3D%22600%22%3EProduct%20Image%3C%2Ftext%3E%3C%2Fsvg%3E';

export function resolveImageUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  let trimmed = url.trim().replace(/\\/g, '/');
  if (!trimmed) return '';

  // 1. Data URLs and Blob URLs are self-contained
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  // 2. Relative URLs (/storage/..., /uploads/..., uploads/...)
  if (trimmed.startsWith('/storage/') || trimmed.startsWith('/uploads/')) {
    trimmed = `${apiBase}${trimmed}`;
  } else if (trimmed.startsWith('storage/') || trimmed.startsWith('uploads/')) {
    trimmed = `${apiBase}/${trimmed}`;
  } else if (trimmed.startsWith('http://localhost:5000') || trimmed.startsWith('http://127.0.0.1:5000')) {
    // 3. Stored with localhost:5000, but client is running on production API
    if (apiBase && !apiBase.includes('localhost:5000') && !apiBase.includes('127.0.0.1:5000')) {
      // In production, swap out the developer's localhost with the actual production API base
      trimmed = trimmed.replace(/^http:\/\/(localhost|127\.0\.0\.1):5000/, apiBase);
    }
  } else if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    // 4. Stored with a relative path without leading slash
    trimmed = `${apiBase}/${trimmed.replace(/^\/+/, '')}`;
  }

  // 5. Cloudinary optimization: auto format and quality
  if (trimmed.includes('res.cloudinary.com') && trimmed.includes('/upload/')) {
    if (!trimmed.includes('f_auto') && !trimmed.includes('q_auto')) {
      trimmed = trimmed.replace('/upload/', '/upload/f_auto,q_auto/');
    }
  }

  return trimmed;
}

