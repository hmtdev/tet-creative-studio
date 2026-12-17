import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { loadImageElement, type PixelCropRect } from '../image-processing/imageUtils';

export interface QrGenerateOptions {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  margin?: number;
}

export async function generateQrDataUrl(options: QrGenerateOptions): Promise<string> {
  const content = options.value.trim();
  if (!content) {
    throw new Error('Vui lòng nhập nội dung hoặc đường dẫn để tạo mã QR.');
  }

  return QRCode.toDataURL(content, {
    width: options.size ?? 640,
    margin: options.margin ?? 4, // Standard quiet zone (4 modules)
    errorCorrectionLevel: 'H',
    color: {
      dark: options.fgColor ?? '#111111',
      light: options.bgColor ?? '#FFFFFF',
    },
  });
}

export interface QrValidationResult {
  valid: boolean;
  data?: string;
}

export async function validateQrDataUrl(
  dataUrl: string,
  options?: { addQuietZone?: boolean }
): Promise<QrValidationResult> {
  try {
    const img = await loadImageElement(dataUrl);
    const full: PixelCropRect = { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight };
    const raw = decodeImageRegionAtScale(img, full, Math.max(img.naturalWidth, img.naturalHeight), 0);
    if (raw?.decoded.data) {
      return { valid: true, data: raw.decoded.data };
    }
    if (options?.addQuietZone) {
      const padded = decodeImageRegionAtScale(img, full, 1024, 24);
      if (padded?.decoded.data) {
        return { valid: true, data: padded.decoded.data };
      }
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

export interface QrRegionResult {
  found: boolean;
  data?: string;
  rect?: PixelCropRect;
}

function decodeImageRegionAtScale(
  img: HTMLImageElement,
  region: PixelCropRect,
  maxDim: number,
  whitePadPx = 0
) {
  const sw = Math.max(1, Math.round(region.width));
  const sh = Math.max(1, Math.round(region.height));
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw + whitePadPx * 2;
  canvas.height = dh + whitePadPx * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, region.x, region.y, sw, sh, whitePadPx, whitePadPx, dw, dh);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return decoded ? { decoded, scale, whitePadPx } : null;
}

/**
 * Detects a QR code inside a loaded image (e.g., a phone screenshot) and returns
 * a square natural-pixel crop rectangle with a clean ~14% quiet-zone margin.
 */
export function detectQrRegionFromImage(img: HTMLImageElement): QrRegionResult {
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  if (natW < 16 || natH < 16) return { found: false };

  const full: PixelCropRect = { x: 0, y: 0, width: natW, height: natH };
  const attempts = Math.max(natW, natH) > 1100 ? [1100, 2000] : [Math.max(natW, natH)];

  for (const maxDim of attempts) {
    const hit = decodeImageRegionAtScale(img, full, maxDim, 0);
    if (!hit) continue;
    const { topLeftCorner: tl, topRightCorner: tr, bottomRightCorner: br, bottomLeftCorner: bl } =
      hit.decoded.location;
    const minX = Math.min(tl.x, tr.x, br.x, bl.x) / hit.scale;
    const maxX = Math.max(tl.x, tr.x, br.x, bl.x) / hit.scale;
    const minY = Math.min(tl.y, tr.y, br.y, bl.y) / hit.scale;
    const maxY = Math.max(tl.y, tr.y, br.y, bl.y) / hit.scale;
    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw < 16 || bh < 16) continue;

    const pad = Math.max(12, Math.round(Math.max(bw, bh) * 0.14));
    const side = Math.min(Math.max(bw, bh) + pad * 2, natW, natH);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const x = Math.round(Math.max(0, Math.min(natW - side, cx - side / 2)));
    const y = Math.round(Math.max(0, Math.min(natH - side, cy - side / 2)));

    return {
      found: true,
      data: hit.decoded.data,
      rect: { x, y, width: Math.round(side), height: Math.round(side) },
    };
  }

  return { found: false };
}

export async function detectQrRegion(dataUrl: string): Promise<QrRegionResult> {
  try {
    const img = await loadImageElement(dataUrl);
    return detectQrRegionFromImage(img);
  } catch {
    return { found: false };
  }
}

/**
 * Validates whether a specific natural-pixel rectangle of an already-loaded image
 * contains a readable QR code (adds a small virtual white margin for tight crops).
 */
export function validateQrInImageRect(
  img: HTMLImageElement,
  rect: PixelCropRect
): QrValidationResult {
  try {
    if (rect.width < 16 || rect.height < 16) return { valid: false };
    const hit = decodeImageRegionAtScale(img, rect, 720, 24);
    if (hit?.decoded.data) {
      return { valid: true, data: hit.decoded.data };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

export function formatQrInput(
  type: 'url' | 'facebook' | 'zalo' | 'payment' | 'text',
  raw: string
): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (type === 'facebook' && !/^https?:\/\//i.test(trimmed)) {
    return `https://facebook.com/${trimmed.replace(/^@/, '')}`;
  }
  if (type === 'zalo' && !/^https?:\/\//i.test(trimmed)) {
    return `https://zalo.me/${trimmed.replace(/\s+/g, '')}`;
  }
  if ((type === 'url' || type === 'payment') && !/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed) && trimmed.includes('.')) {
    return `https://${trimmed}`;
  }
  return trimmed;
}
