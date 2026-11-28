'use client';

/**
 * imageUtils.ts
 *
 * Client-side image pre-processing for mobile-compatible product uploads.
 *
 * Pipeline (runs entirely in the browser — no original file is modified):
 *   1. Detect HEIC/HEIF from raw bytes and convert to JPEG via heic2any.
 *   2. Compress + resize via browser-image-compression so the file is well
 *      within the backend's configurable limit (currently 15 MB, but we
 *      target ≤ 10 MB after compression so there is headroom).
 *   3. Return a plain File object with the correct MIME type and a
 *      normalised .jpg / .png / .webp extension.
 *
 * Max output target: 10 MB (browser-image-compression will only compress
 * if the input exceeds this target, so small optimised images are untouched).
 * Max output dimension: 2000 px on the longest side (preserves aspect ratio).
 */

// ── Types only – actual modules loaded lazily so they don't increase the
//    initial bundle for pages that don't use image upload. ─────────────────

type BrowserImageCompression = typeof import('browser-image-compression');
type Heic2Any = (typeof import('heic2any'))['default'];

let _compressor: BrowserImageCompression | null = null;
let _heic2any: Heic2Any | null = null;

async function getCompressor(): Promise<BrowserImageCompression> {
  if (!_compressor) {
    const mod = await import('browser-image-compression');
    _compressor = mod.default as unknown as BrowserImageCompression;
  }
  return _compressor;
}

async function getHeic2Any(): Promise<Heic2Any> {
  if (!_heic2any) {
    const mod = await import('heic2any');
    _heic2any = mod.default as Heic2Any;
  }
  return _heic2any;
}

/** Read the first 12 bytes of a File without consuming the stream. */
async function readMagicBytes(file: File, n = 12): Promise<Uint8Array> {
  const slice = file.slice(0, n);
  const ab = await slice.arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Returns true when magic bytes indicate HEIC/HEIF container format.
 * HEIF containers always start with a 4-byte size field followed by
 * the 'ftyp' box and then a brand such as 'heic', 'heis', 'hevc',
 * 'mif1', 'msf1', 'hevx', 'heim', 'heix', 'hevm'.
 */
function isHeicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // bytes[4..7] must be 'ftyp'
  const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (ftyp !== 'ftyp') return false;
  const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
  return (
    brand.startsWith('heic') ||
    brand.startsWith('heis') ||
    brand.startsWith('hevc') ||
    brand.startsWith('hevx') ||
    brand.startsWith('heim') ||
    brand.startsWith('heix') ||
    brand.startsWith('hevm') ||
    brand.startsWith('mif1') ||
    brand.startsWith('msf1')
  );
}

/** Returns true if the MIME type is any HEIC/HEIF variant. */
function isHeicMime(mime: string): boolean {
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence'
  );
}

/**
 * Convert a HEIC/HEIF File to a JPEG File using heic2any.
 * Throws a human-readable Error if conversion fails.
 */
async function convertHeicToJpeg(file: File): Promise<File> {
  const heic2any = await getHeic2Any();
  let result: Blob | Blob[];
  try {
    result = await (heic2any as unknown as (opts: object) => Promise<Blob | Blob[]>)({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.9,
    });
  } catch {
    throw new Error(
      'Could not convert HEIC/HEIF image. Please convert it to JPEG or PNG manually before uploading.',
    );
  }
  const blob = Array.isArray(result) ? result[0] : result;
  const basename = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${basename}.jpg`, { type: 'image/jpeg' });
}

/**
 * Compress and optionally resize a JPEG/PNG/WebP File using
 * browser-image-compression.
 *
 * Rules:
 * - Target: ≤ 10 MB output (the backend accepts up to 15 MB; we leave headroom).
 * - Max dimension: 2000 px on the longest side.
 * - Quality: 0.85 — good for ecommerce galleries; transparent for PNG is
 *   handled internally by browser-image-compression.
 * - If the file is already within limits, compression is essentially a no-op.
 */
async function compressImage(file: File): Promise<File> {
  const compressor = await getCompressor();
  const TARGET_MB = 10;
  const MAX_PX = 2000;

  const compressed = await (compressor as unknown as (f: File, opts: object) => Promise<File>)(file, {
    maxSizeMB: TARGET_MB,
    maxWidthOrHeight: MAX_PX,
    useWebWorker: true,
    initialQuality: 0.85,
    // Preserve EXIF orientation so images look correct on mobile
    exifOrientation: undefined, // let browser-image-compression handle it
  });

  // browser-image-compression returns a Blob; wrap it back as a File
  return new File([compressed], file.name, { type: compressed.type || file.type });
}

/**
 * Pre-process a File before uploading:
 *   • HEIC/HEIF → JPEG conversion
 *   • Large image compression / resizing
 *   • Validation of accepted MIME types
 *
 * Returns a processed File ready to be appended to FormData.
 * Throws a human-readable Error that can be shown directly to the admin.
 */
export async function prepareImageForUpload(raw: File): Promise<File> {
  const ACCEPTED_POST_CONVERT = ['image/jpeg', 'image/png', 'image/webp'];

  // ── 1. Detect HEIC by bytes (Safari sometimes reports image/jpeg for .heic) ──
  const magic = await readMagicBytes(raw);
  const heic = isHeicBytes(magic) || isHeicMime(raw.type);

  let file = raw;

  if (heic) {
    file = await convertHeicToJpeg(raw);
  }

  // ── 2. Reject genuinely unsupported formats after HEIC conversion attempt ──
  if (!ACCEPTED_POST_CONVERT.includes(file.type)) {
    throw new Error(
      `Unsupported image format: ${file.type || 'unknown'}. Please use JPEG, PNG, WebP, or HEIC.`,
    );
  }

  // ── 3. Compress / resize ──────────────────────────────────────────────────
  file = await compressImage(file);

  return file;
}

/**
 * Convenience wrapper: pre-process a FileList, returning one processed File
 * per input, plus an array of per-file errors for formats that could not be
 * handled.
 */
export async function prepareFilesForUpload(
  fileList: FileList,
): Promise<{ files: File[]; errors: string[] }> {
  const files: File[] = [];
  const errors: string[] = [];

  for (const raw of Array.from(fileList)) {
    try {
      files.push(await prepareImageForUpload(raw));
    } catch (err) {
      errors.push(
        `"${raw.name}": ${err instanceof Error ? err.message : 'Failed to process image'}`,
      );
    }
  }

  return { files, errors };
}

export interface ImageQualityResult {
  width: number;
  height: number;
  lowRes: boolean;
  aspectRatio: number;
  error?: string;
}

/**
 * Validates that an image loads, reads its natural pixel dimensions,
 * and checks whether it meets the minimum resolution threshold.
 */
export function checkImageQuality(src: string, minDimension = 400): Promise<ImageQualityResult> {
  return new Promise((resolve) => {
    if (!src) {
      resolve({ width: 0, height: 0, lowRes: true, aspectRatio: 1, error: 'Empty image source' });
      return;
    }
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      const lowRes = width < minDimension || height < minDimension;
      const aspectRatio = height > 0 ? Number((width / height).toFixed(2)) : 1;
      resolve({ width, height, lowRes, aspectRatio });
    };
    img.onerror = () => {
      resolve({ width: 0, height: 0, lowRes: true, aspectRatio: 1, error: 'Failed to load image' });
    };
    img.src = src;
  });
}

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
  width: number;
  height: number;
}

/**
 * Strictly validates a square image file (Product, Combo, Category):
 * - File size <= 15MB
 * - Natural pixel aspect ratio strictly 1:1 (within 2px tolerance or 2% variance)
 * - Minimum dimension threshold (default: 400px)
 */
export async function validateSquareImage(
  file: File,
  options?: { minDimension?: number; label?: string }
): Promise<ImageValidationResult> {
  if (file.size > 15 * 1024 * 1024) {
    return {
      valid: false,
      error: 'File size exceeds 15MB. Please upload an image smaller than 15MB.',
      width: 0,
      height: 0,
    };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      URL.revokeObjectURL(objectUrl);

      if (width === 0 || height === 0) {
        resolve({
          valid: false,
          error: 'Could not read image dimensions. Please try another image.',
          width: 0,
          height: 0,
        });
        return;
      }

      // Check 1:1 Square (within 2px tolerance or 2% ratio variance)
      const isSquare = Math.abs(width - height) <= 2 || Math.abs(width / height - 1.0) <= 0.02;
      const label = options?.label || '800 × 800 px';

      if (!isSquare) {
        resolve({
          valid: false,
          error: `Please upload a 1:1 square image (e.g., ${label}). Current dimensions: ${width} × ${height} px.`,
          width,
          height,
        });
        return;
      }

      const minDimension = options?.minDimension ?? 400;
      if (width < minDimension || height < minDimension) {
        resolve({
          valid: false,
          error: `Image resolution is too low (${width} × ${height} px). Minimum resolution is ${minDimension} × ${minDimension} px (recommended ${label}).`,
          width,
          height,
        });
        return;
      }

      resolve({ valid: true, width, height });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        valid: false,
        error: 'Failed to inspect image file. Please ensure it is a valid image.',
        width: 0,
        height: 0,
      });
    };

    img.src = objectUrl;
  });
}

/**
 * Strictly validates Hero Slider / Promo Banner image files:
 * - File size <= 15MB
 * - Main Slider: ~21:9 ratio (1400 × 600 px, ~2.333 ratio, ±5% tolerance)
 * - Right Promo Banners: ~2:1 ratio (600 × 290 px, ~2.069 ratio, ±5% tolerance)
 */
export async function validateHeroImage(
  file: File,
  slot: 'main' | 'top_right' | 'bottom_right' = 'main'
): Promise<ImageValidationResult> {
  if (file.size > 15 * 1024 * 1024) {
    return {
      valid: false,
      error: 'File size exceeds 15MB. Please upload an image smaller than 15MB.',
      width: 0,
      height: 0,
    };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      URL.revokeObjectURL(objectUrl);

      if (width === 0 || height === 0) {
        resolve({
          valid: false,
          error: 'Could not read banner dimensions. Please try another image.',
          width: 0,
          height: 0,
        });
        return;
      }

      const ratio = width / height;

      if (slot === 'main') {
        // 1400 / 600 = 2.333 (~21:9). Accept 2.15 to 2.52
        if (ratio < 2.15 || ratio > 2.52) {
          resolve({
            valid: false,
            error: `Invalid aspect ratio (${width} × ${height} px). Main Hero Slider requires a ~21:9 banner (e.g., 1400 × 600 px).`,
            width,
            height,
          });
          return;
        }
        if (width < 900 || height < 380) {
          resolve({
            valid: false,
            error: `Banner resolution is too low (${width} × ${height} px). Recommended dimensions: 1400 × 600 px.`,
            width,
            height,
          });
          return;
        }
      } else {
        // top_right or bottom_right: 600 / 290 = 2.069 (~2:1). Accept 1.90 to 2.25
        if (ratio < 1.90 || ratio > 2.25) {
          resolve({
            valid: false,
            error: `Invalid aspect ratio (${width} × ${height} px). Right-side promo banners require a ~2:1 banner (e.g., 600 × 290 px).`,
            width,
            height,
          });
          return;
        }
        if (width < 450 || height < 200) {
          resolve({
            valid: false,
            error: `Banner resolution is too low (${width} × ${height} px). Recommended dimensions: 600 × 290 px.`,
            width,
            height,
          });
          return;
        }
      }

      resolve({ valid: true, width, height });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        valid: false,
        error: 'Failed to inspect banner image file. Please ensure it is a valid image.',
        width: 0,
        height: 0,
      });
    };

    img.src = objectUrl;
  });
}



