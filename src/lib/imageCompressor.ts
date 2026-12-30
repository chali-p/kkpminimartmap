export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

export interface CompressImageOptions {
  /** Max output width in pixels (height scales proportionally). Default: 800 */
  maxWidth?: number;
  /** Starting quality (0-1). Default: 0.75 */
  quality?: number;
  /** Soft upper size budget in bytes. Default: 150 KB */
  maxBytes?: number;
}

let cachedWebpSupport: boolean | null = null;

export function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    const url = testCanvas.toDataURL('image/webp', 0.75);
    cachedWebpSupport = url.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Len * 3) / 4);
}

function loadImageElementFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'));
    img.src = src;
  });
}

/**
 * Automatically resizes (maxWidth <= 800px, preserving aspect ratio) and compresses
 * any uploaded/captured product image using HTML5 Canvas to WebP (or JPEG fallback)
 * at quality 0.75 targeting <= 150 KB.
 */
export async function compressImageFile(
  file: File | Blob,
  options: CompressImageOptions = {}
): Promise<CompressedImageResult> {
  const maxWidth = options.maxWidth ?? 800;
  const initialQuality = options.quality ?? 0.75;
  const maxBytes = options.maxBytes ?? 150 * 1024;
  const mimeType: 'image/webp' | 'image/jpeg' = supportsWebpEncoding()
    ? 'image/webp'
    : 'image/jpeg';

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElementFromSource(objectUrl);
    const naturalW = img.naturalWidth || img.width || 1;
    const naturalH = img.naturalHeight || img.height || 1;

    let targetW = naturalW > maxWidth ? maxWidth : naturalW;
    let targetH = Math.max(1, Math.round((naturalH * targetW) / naturalW));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับ HTML5 Canvas สำหรับบีบอัดรูปภาพ');
    }

    const renderAndEncode = (w: number, h: number, q: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      // Fill light background when falling back to JPEG so transparent PNGs never turn black
      if (mimeType === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL(mimeType, q);
    };

    let quality = initialQuality;
    let dataUrl = renderAndEncode(targetW, targetH, quality);
    let compressedBytes = estimateDataUrlBytes(dataUrl);

    // Step down quality smoothly if image still exceeds 150 KB target
    const qualitySteps = [0.68, 0.6, 0.52];
    for (const nextQ of qualitySteps) {
      if (compressedBytes <= maxBytes) break;
      if (nextQ >= quality) continue;
      quality = nextQ;
      dataUrl = renderAndEncode(targetW, targetH, quality);
      compressedBytes = estimateDataUrlBytes(dataUrl);
    }

    // Final safety downscale (e.g., ultra-detailed photo) to guarantee <= ~150 KB
    if (compressedBytes > maxBytes && targetW > 560) {
      const ratio = Math.max(0.65, Math.sqrt(maxBytes / compressedBytes));
      targetW = Math.max(400, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round((naturalH * targetW) / naturalW));
      dataUrl = renderAndEncode(targetW, targetH, Math.min(quality, 0.68));
      compressedBytes = estimateDataUrlBytes(dataUrl);
    }

    return {
      dataUrl,
      mimeType,
      width: targetW,
      height: targetH,
      originalBytes: file.size || 0,
      compressedBytes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatKbLabel(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb.toLocaleString('th-TH')} KB`;
}
