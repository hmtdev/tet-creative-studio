import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { dataUrlToImageData } from '../image-processing/imageUtils';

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

export async function validateQrDataUrl(dataUrl: string): Promise<QrValidationResult> {
  try {
    const imageData = await dataUrlToImageData(dataUrl);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (decoded && decoded.data) {
      return { valid: true, data: decoded.data };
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
