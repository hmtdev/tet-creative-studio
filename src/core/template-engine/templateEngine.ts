import { FabricImage, Gradient, Rect, Circle, Ellipse, Polygon, Textbox, type FabricObject } from 'fabric';
import { getVectorAsset, svgToDataUrl } from '../../data/decorations/tetDecorations';
import type {
  ImageTemplateElement,
  QrMeta,
  QrTemplateElement,
  ShapeTemplateElement,
  StickerTemplateElement,
  TemplateBackground,
  TemplateElement,
  TextTemplateElement,
} from '../../types';
import { createId } from '../../utils/id';
import { loadImageElement } from '../image-processing/imageUtils';
import { generateQrDataUrl } from '../qr-generator/qrService';

export type TaggedFabricObject = FabricObject & {
  customId?: string;
  customName?: string;
  customRole?: string;
  personName?: string;
  isPerson?: boolean;
  isQr?: boolean;
  qrMeta?: QrMeta;
  countPrefix?: string;
  countSuffix?: string;
  isPlaceholder?: boolean;
};

export function tagObject(
  obj: FabricObject,
  meta: Partial<Pick<TaggedFabricObject, 'customId' | 'customName' | 'customRole' | 'personName' | 'isPerson' | 'isQr' | 'qrMeta' | 'countPrefix' | 'countSuffix' | 'isPlaceholder'>>
): TaggedFabricObject {
  const tagged = obj as TaggedFabricObject;
  tagged.customId = meta.customId ?? tagged.customId ?? createId('obj');
  if (meta.customName !== undefined) tagged.customName = meta.customName;
  if (meta.customRole !== undefined) tagged.customRole = meta.customRole;
  if (meta.personName !== undefined) tagged.personName = meta.personName;
  if (meta.isPerson !== undefined) tagged.isPerson = meta.isPerson;
  if (meta.isQr !== undefined) tagged.isQr = meta.isQr;
  if (meta.qrMeta !== undefined) tagged.qrMeta = meta.qrMeta;
  if (meta.countPrefix !== undefined) tagged.countPrefix = meta.countPrefix;
  if (meta.countSuffix !== undefined) tagged.countSuffix = meta.countSuffix;
  if (meta.isPlaceholder !== undefined) tagged.isPlaceholder = meta.isPlaceholder;
  return tagged;
}

export function buildFabricBackground(
  bg: TemplateBackground,
  width: number,
  height: number
): string | Gradient<'linear'> {
  if (typeof bg === 'string') return bg;
  const rad = ((bg.angle - 90) * Math.PI) / 180;
  const cx = 0.5;
  const cy = 0.5;
  const dx = Math.cos(rad) * 0.5;
  const dy = Math.sin(rad) * 0.5;
  return new Gradient({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: {
      x1: (cx - dx) * width,
      y1: (cy - dy) * height,
      x2: (cx + dx) * width,
      y2: (cy + dy) * height,
    },
    colorStops: bg.stops.map((s) => ({ offset: s.offset, color: s.color })),
  });
}

function ensureSvgDimensions(svg: string, w: number, h: number): string {
  const trimmed = svg.trim();
  if (/width="/.test(trimmed.slice(0, 120))) return trimmed;
  return trimmed.replace('<svg ', `<svg width="${Math.max(400, w)}" height="${Math.max(400, h)}" `);
}

export async function renderQrCardDataUrl(meta: QrMeta, renderSize = 1024): Promise<string> {
  const qrSrc =
    meta.mode === 'uploaded' && meta.originalImageSrc
      ? meta.originalImageSrc
      : await generateQrDataUrl({
          value: meta.value || 'https://tetcreativestudio.app',
          size: 760,
          margin: 4,
          fgColor: meta.fgColor || '#111111',
          bgColor: meta.showWhiteBg ? '#FFFFFF' : meta.bgColor || '#FFFFFF',
        });

  const qrImg = await loadImageElement(qrSrc);
  const canvas = document.createElement('canvas');
  canvas.width = renderSize;
  canvas.height = renderSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const border = Math.round((meta.borderWidth ?? 0) * (renderSize / 600));
  const radius = Math.round((meta.borderRadius ?? 24) * (renderSize / 600));
  const outerPad = Math.ceil(border / 2);
  const boxSize = renderSize - outerPad * 2;

  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  if (meta.showWhiteBg) {
    drawRoundedRect(outerPad, outerPad, boxSize, boxSize, radius);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Always preserve quiet zone inside the card and never distort aspect ratio
  const innerMargin = border + Math.round(renderSize * (meta.mode === 'uploaded' ? 0.08 : 0.05));
  const avail = renderSize - innerMargin * 2;
  const scale = Math.min(avail / qrImg.naturalWidth, avail / qrImg.naturalHeight);
  const dw = qrImg.naturalWidth * scale;
  const dh = qrImg.naturalHeight * scale;
  const dx = (renderSize - dw) / 2;
  const dy = (renderSize - dh) / 2;

  ctx.save();
  drawRoundedRect(outerPad, outerPad, boxSize, boxSize, radius);
  ctx.clip();
  ctx.imageSmoothingEnabled = meta.mode === 'uploaded';
  ctx.drawImage(qrImg, dx, dy, dw, dh);
  ctx.restore();

  if (border > 0) {
    drawRoundedRect(outerPad, outerPad, boxSize, boxSize, radius);
    ctx.lineWidth = border;
    ctx.strokeStyle = meta.borderColor || '#E7B84B';
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}

export async function createQrFabricObject(
  meta: QrMeta,
  opts: { id?: string; name?: string; x: number; y: number; size: number }
): Promise<TaggedFabricObject> {
  const cardUrl = await renderQrCardDataUrl(meta);
  const img = await FabricImage.fromURL(cardUrl, { crossOrigin: 'anonymous' });
  const scale = opts.size / (img.width || 1024);
  img.set({
    left: opts.x,
    top: opts.y,
    originX: 'left',
    originY: 'top',
    scaleX: scale,
    scaleY: scale,
  });
  // Disable non-uniform side handles to prevent QR distortion
  img.setControlsVisibility({
    mt: false,
    mb: false,
    ml: false,
    mr: false,
  });
  return tagObject(img, {
    customId: opts.id ?? createId('qr'),
    customName: opts.name ?? 'Mã QR Lì Xì',
    customRole: 'qr',
    isQr: true,
    qrMeta: { ...meta },
  });
}

async function renderCoverImageDataUrl(
  src: string,
  targetW: number,
  targetH: number,
  clipShape: 'circle' | 'rounded' | 'none',
  rx = 24
): Promise<string> {
  const img = await loadImageElement(src);
  const maxSide = 1024;
  const ratio = Math.min(1, maxSide / Math.max(targetW, targetH));
  const w = Math.max(64, Math.round(targetW * ratio));
  const h = Math.max(64, Math.round(targetH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  ctx.save();
  if (clipShape === 'circle') {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (clipShape === 'rounded') {
    const r = Math.min(rx * ratio, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(w, 0, w, h, r);
    ctx.arcTo(w, h, 0, h, r);
    ctx.arcTo(0, h, 0, 0, r);
    ctx.arcTo(0, 0, w, 0, r);
    ctx.closePath();
    ctx.clip();
  }

  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.naturalWidth - sw) / 2;
  // Slightly bias upward so portrait heads stay framed nicely
  const sy = Math.max(0, (img.naturalHeight - sh) * 0.22);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

function buildPlaceholderDataUrl(
  w: number,
  h: number,
  clipShape: 'circle' | 'rounded' | 'none',
  label: string,
  rx = 24
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = Math.round((600 * h) / w);
  const ctx = canvas.getContext('2d')!;
  const cw = canvas.width;
  const ch = canvas.height;

  ctx.save();
  if (clipShape === 'circle') {
    ctx.beginPath();
    ctx.arc(cw / 2, ch / 2, Math.min(cw, ch) / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (clipShape === 'rounded') {
    const r = Math.min(rx, cw / 2, ch / 2);
    ctx.beginPath();
    ctx.roundRect(4, 4, cw - 8, ch - 8, r);
    ctx.clip();
  }

  ctx.fillStyle = '#F3EAE0';
  ctx.fillRect(0, 0, cw, ch);

  // Subtle silhouette icon
  ctx.fillStyle = '#D5C7B6';
  ctx.beginPath();
  ctx.arc(cw / 2, ch * 0.36, Math.min(cw, ch) * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cw / 2, ch * 0.84, Math.min(cw, ch) * 0.3, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = '#7A6E63';
  ctx.font = '600 28px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label || 'Tải ảnh lên', cw / 2, ch * 0.62);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

function buildShapeElement(el: ShapeTemplateElement): FabricObject {
  const common = {
    left: el.x,
    top: el.y,
    originX: 'left' as const,
    originY: 'top' as const,
    fill: el.fill ?? 'transparent',
    stroke: el.stroke,
    strokeWidth: el.strokeWidth ?? 0,
    strokeDashArray: el.strokeDashArray,
    angle: el.rotation ?? 0,
    opacity: el.opacity ?? 1,
    selectable: !el.locked,
  };

  if (el.shape === 'circle') {
    return new Circle({ ...common, radius: Math.min(el.width, el.height) / 2 });
  }
  if (el.shape === 'ellipse') {
    return new Ellipse({ ...common, rx: el.width / 2, ry: el.height / 2 });
  }
  if (el.shape === 'diamond') {
    return new Polygon(
      [
        { x: el.width / 2, y: 0 },
        { x: el.width, y: el.height / 2 },
        { x: el.width / 2, y: el.height },
        { x: 0, y: el.height / 2 },
      ],
      common
    );
  }
  return new Rect({
    ...common,
    width: el.width,
    height: el.height,
    rx: el.rx ?? 0,
    ry: el.rx ?? 0,
  });
}

function buildTextElement(el: TextTemplateElement): FabricObject {
  const tb = new Textbox(el.text, {
    left: el.x,
    top: el.y,
    width: el.width ?? 500,
    originX: 'left',
    originY: 'top',
    fontSize: el.fontSize,
    fontFamily: el.fontFamily ?? 'Be Vietnam Pro',
    fontWeight: el.fontWeight ?? 'normal',
    fontStyle: el.fontStyle ?? 'normal',
    fill: el.fill,
    textAlign: el.align ?? 'left',
    lineHeight: el.lineHeight ?? 1.25,
    charSpacing: el.letterSpacing ?? 0,
    stroke: el.stroke,
    strokeWidth: el.strokeWidth ?? 0,
    paintFirst: 'stroke',
    backgroundColor: el.backgroundColor,
    angle: el.rotation ?? 0,
    opacity: el.opacity ?? 1,
  });
  return tb;
}

async function buildStickerElement(el: StickerTemplateElement): Promise<FabricObject | null> {
  const asset = getVectorAsset(el.assetId);
  if (!asset) return null;
  const url = asset.imageDataUrl
    ? asset.imageDataUrl
    : svgToDataUrl(ensureSvgDimensions(asset.svg, el.width, el.height));
  const img = await FabricImage.fromURL(url, { crossOrigin: 'anonymous' });
  img.set({
    left: el.x,
    top: el.y,
    originX: 'left',
    originY: 'top',
    scaleX: el.width / (img.width || el.width),
    scaleY: el.height / (img.height || el.height),
    angle: el.rotation ?? 0,
    opacity: el.opacity ?? 1,
  });
  return img;
}

async function buildImageElement(el: ImageTemplateElement): Promise<{ obj: FabricObject; isPlaceholder: boolean }> {
  const clip = el.clipShape ?? 'none';
  let dataUrl: string;
  let isPlaceholder = false;

  if (el.src) {
    try {
      dataUrl = await renderCoverImageDataUrl(el.src, el.width, el.height, clip, el.rx);
    } catch {
      dataUrl = buildPlaceholderDataUrl(el.width, el.height, clip, el.placeholderLabel ?? 'Tải ảnh lên', el.rx);
      isPlaceholder = true;
    }
  } else {
    dataUrl = buildPlaceholderDataUrl(el.width, el.height, clip, el.placeholderLabel ?? 'Tải ảnh lên', el.rx);
    isPlaceholder = true;
  }

  const img = await FabricImage.fromURL(dataUrl, { crossOrigin: 'anonymous' });
  img.set({
    left: el.x,
    top: el.y,
    originX: 'left',
    originY: 'top',
    scaleX: el.width / (img.width || el.width),
    scaleY: el.height / (img.height || el.height),
    angle: el.rotation ?? 0,
    opacity: el.opacity ?? 1,
  });
  return { obj: img, isPlaceholder };
}

export async function instantiateTemplateElement(el: TemplateElement): Promise<TaggedFabricObject | null> {
  if (el.type === 'shape') {
    const obj = buildShapeElement(el);
    return tagObject(obj, {
      customId: el.id,
      customName: el.name ?? 'Hình khối',
      customRole: el.role ?? 'generic',
    });
  }
  if (el.type === 'text') {
    const obj = buildTextElement(el);
    return tagObject(obj, {
      customId: el.id,
      customName: el.name ?? 'Văn bản',
      customRole: el.role ?? 'generic',
      countPrefix: el.countPrefix,
      countSuffix: el.countSuffix,
    });
  }
  if (el.type === 'sticker' || el.type === 'decoration') {
    const obj = await buildStickerElement(el);
    if (!obj) return null;
    return tagObject(obj, {
      customId: el.id,
      customName: el.name ?? (el.type === 'sticker' ? 'Sticker' : 'Trang trí'),
      customRole: el.role ?? 'generic',
    });
  }
  if (el.type === 'image') {
    const { obj, isPlaceholder } = await buildImageElement(el);
    return tagObject(obj, {
      customId: el.id,
      customName: el.name ?? 'Hình ảnh',
      customRole: el.role ?? 'generic',
      isPlaceholder,
    });
  }
  if (el.type === 'qr') {
    const qrEl = el as QrTemplateElement;
    return createQrFabricObject(
      {
        mode: 'generated',
        value: qrEl.value,
        showWhiteBg: qrEl.showWhiteBg ?? true,
        borderColor: qrEl.borderColor ?? '#E7B84B',
        borderWidth: qrEl.borderWidth ?? 8,
        borderRadius: qrEl.borderRadius ?? 24,
        fgColor: qrEl.fgColor ?? '#111111',
        bgColor: qrEl.bgColor ?? '#FFFFFF',
      },
      {
        id: qrEl.id,
        name: qrEl.name ?? 'Mã QR Lì Xì',
        x: qrEl.x,
        y: qrEl.y,
        size: qrEl.size,
      }
    );
  }
  return null;
}

export async function createVectorAssetFabricObject(
  assetId: string,
  centerX: number,
  centerY: number
): Promise<TaggedFabricObject | null> {
  const asset = getVectorAsset(assetId);
  if (!asset) return null;
  const url = asset.imageDataUrl
    ? asset.imageDataUrl
    : svgToDataUrl(ensureSvgDimensions(asset.svg, asset.defaultWidth * 2, asset.defaultHeight * 2));
  const img = await FabricImage.fromURL(url, { crossOrigin: 'anonymous' });
  const scaleX = asset.defaultWidth / (img.width || asset.defaultWidth);
  const scaleY = asset.defaultHeight / (img.height || asset.defaultHeight);
  img.set({
    left: centerX - asset.defaultWidth / 2,
    top: centerY - asset.defaultHeight / 2,
    originX: 'left',
    originY: 'top',
    scaleX,
    scaleY,
  });
  return tagObject(img, {
    customId: createId('vec'),
    customName: asset.name,
    customRole: 'generic',
  });
}

export async function createCoverReplacedImage(
  src: string,
  targetW: number,
  targetH: number,
  clipShape: 'circle' | 'rounded' | 'none',
  rx = 24
): Promise<FabricImage> {
  const url = await renderCoverImageDataUrl(src, targetW, targetH, clipShape, rx);
  const img = await FabricImage.fromURL(url, { crossOrigin: 'anonymous' });
  img.set({
    scaleX: targetW / (img.width || targetW),
    scaleY: targetH / (img.height || targetH),
    originX: 'left',
    originY: 'top',
  });
  return img;
}
