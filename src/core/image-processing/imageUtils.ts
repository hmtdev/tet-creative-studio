const MAX_UPLOAD_DIMENSION = 2048;

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu hình ảnh.'));
    img.src = src;
  });
}

export async function fileToDataUrl(
  file: File,
  options?: { preserveOriginal?: boolean; maxDimension?: number }
): Promise<{ dataUrl: string; width: number; height: number }> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Định dạng ảnh không hỗ trợ. Vui lòng chọn JPG, PNG hoặc WebP.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lỗi khi đọc tệp từ thiết bị.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  const maxDim = options?.maxDimension ?? MAX_UPLOAD_DIMENSION;

  if (options?.preserveOriginal || (img.naturalWidth <= maxDim && img.naturalHeight <= maxDim)) {
    return {
      dataUrl: rawDataUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  }

  const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight);
  const targetW = Math.round(img.naturalWidth * scale);
  const targetH = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const mime = file.type === 'image/png' ? 'image/png' : 'image/webp';
  return {
    dataUrl: canvas.toDataURL(mime, 0.92),
    width: targetW,
    height: targetH,
  };
}

export async function urlToDataUrl(url: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(url);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
  ctx.drawImage(img, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: img.naturalWidth,
    height: img.naturalHeight,
  };
}

export interface CropMargins {
  left: number;   // 0..45 percent
  right: number;  // 0..45 percent
  top: number;    // 0..45 percent
  bottom: number; // 0..45 percent
}

export async function cropImageDataUrl(
  src: string,
  margins: CropMargins,
  maxDimension = 1280
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(src);
  const sx = Math.round((img.naturalWidth * margins.left) / 100);
  const sy = Math.round((img.naturalHeight * margins.top) / 100);
  const sw = Math.max(16, Math.round(img.naturalWidth * (1 - (margins.left + margins.right) / 100)));
  const sh = Math.max(16, Math.round(img.naturalHeight * (1 - (margins.top + margins.bottom) / 100)));

  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  const dw = Math.max(16, Math.round(sw * scale));
  const dh = Math.max(16, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: dw,
    height: dh,
  };
}

export interface PixelCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Crops an image using exact natural-pixel coordinates and outputs a lossless PNG
 * (downscaling only if larger than maxDimension so QR modules stay crisp).
 */
export async function cropImageRectDataUrl(
  src: string,
  rect: PixelCropRect,
  maxDimension = 1200
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(src);
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;

  const sx = Math.max(0, Math.min(natW - 1, Math.round(rect.x)));
  const sy = Math.max(0, Math.min(natH - 1, Math.round(rect.y)));
  const sw = Math.max(1, Math.min(natW - sx, Math.round(rect.width)));
  const sh = Math.max(1, Math.min(natH - sy, Math.round(rect.height)));

  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dw, dh);
  ctx.imageSmoothingEnabled = scale < 1;
  if (scale < 1) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: dw,
    height: dh,
  };
}

export function trimTransparentBounds(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d');
  if (!ctx) return source;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return source;
  const pad = 4;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  out.getContext('2d')?.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

/**
 * Renders a crisp white sticker contour (via multi-angle silhouette dilation)
 * and optional soft drop shadow around a transparent PNG image.
 */
export async function renderStyledSticker(
  src: string,
  options: { borderWidth: number; borderColor?: string; shadowEnabled: boolean }
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(src);
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = img.naturalWidth;
  baseCanvas.height = img.naturalHeight;
  const bCtx = baseCanvas.getContext('2d');
  if (!bCtx) throw new Error('Canvas 2D unavailable.');
  bCtx.drawImage(img, 0, 0);

  const trimmed = trimTransparentBounds(baseCanvas);
  const border = Math.max(0, Math.round(options.borderWidth));
  const shadowPad = options.shadowEnabled ? 28 : 4;
  const pad = border + shadowPad;

  const out = document.createElement('canvas');
  out.width = trimmed.width + pad * 2;
  out.height = trimmed.height + pad * 2;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  if (border > 0) {
    // Build solid silhouette in borderColor
    const silhouette = document.createElement('canvas');
    silhouette.width = trimmed.width;
    silhouette.height = trimmed.height;
    const sCtx = silhouette.getContext('2d')!;
    sCtx.drawImage(trimmed, 0, 0);
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = options.borderColor ?? '#FFFFFF';
    sCtx.fillRect(0, 0, silhouette.width, silhouette.height);

    // Build dilated outline on temp canvas so drop shadow sits behind the whole outline cleanly
    const outlineCanvas = document.createElement('canvas');
    outlineCanvas.width = out.width;
    outlineCanvas.height = out.height;
    const oCtx = outlineCanvas.getContext('2d')!;
    const steps = Math.max(16, Math.min(40, border * 2));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      oCtx.drawImage(
        silhouette,
        pad + Math.cos(angle) * border,
        pad + Math.sin(angle) * border
      );
    }
    oCtx.drawImage(silhouette, pad, pad);

    if (options.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = 'rgba(37, 24, 18, 0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(outlineCanvas, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(outlineCanvas, 0, 0);
    }
  } else if (options.shadowEnabled) {
    ctx.save();
    ctx.shadowColor = 'rgba(37, 24, 18, 0.28)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(trimmed, pad, pad);
    ctx.restore();
    return {
      dataUrl: out.toDataURL('image/png'),
      width: out.width,
      height: out.height,
    };
  }

  ctx.drawImage(trimmed, pad, pad);
  return {
    dataUrl: out.toDataURL('image/png'),
    width: out.width,
    height: out.height,
  };
}

export function dataUrlToImageData(dataUrl: string): Promise<ImageData> {
  return loadImageElement(dataUrl).then((img) => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  });
}

export function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
