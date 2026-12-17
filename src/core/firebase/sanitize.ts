import { loadImageElement } from '../image-processing/imageUtils';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const STICKER_CODE_PATTERN = /^[a-z0-9]{2,24}(-[a-z0-9]{1,12})+$/;
export const STICKER_CODE_MIN_LEN = 4;
export const STICKER_CODE_MAX_LEN = 40;
export const STICKER_NAME_MAX_LEN = 60;
export const STICKER_IMAGE_MAX_LEN = 450000;
export const AUTHOR_NAME_MAX_LEN = 40;
export const REJECTION_REASON_MAX_LEN = 200;

export const TEMPLATE_NAME_MAX_LEN = 80;
export const TEMPLATE_THUMB_MAX_LEN = 200000;
export const TEMPLATE_MAX_OBJECTS = 120;
export const TEMPLATE_DOC_MAX_BYTES = 780000;

export const AI_REQUEST_ID_PATTERN = /^req-[a-z0-9]{10,24}$/;
export const AI_REQUEST_TITLE_MAX_LEN = 100;
export const AI_REQUEST_PROMPT_MAX_LEN = 2500;
export const AI_REQUEST_NOTE_MAX_LEN = 300;
export const AI_REQUEST_ADMIN_NOTE_MAX_LEN = 300;
export const AI_REQUEST_MAX_IMAGES = 2;
export const AI_REQUEST_IMAGE_MAX_LEN = 230000;
export const AI_REQUEST_MAX_STYLES = 4;
export const AI_REQUEST_STYLE_MAX_LEN = 40;

export const CATALOG_ID_PATTERN = /^[a-zA-Z0-9_\-]{4,64}$/;
export const CATALOG_NAME_MAX_LEN = 60;
export const CATALOG_HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;
export const CATALOG_SVG_MIN_LEN = 20;
export const CATALOG_SVG_MAX_LEN = 60000;
export const CATALOG_SORT_MAX = 10000;


/** Converts Vietnamese text / user input into a lowercase hyphenated slug. */
export function normalizeStickerCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, STICKER_CODE_MAX_LEN);
}

export function isValidStickerCode(code: string): boolean {
  return (
    code.length >= STICKER_CODE_MIN_LEN &&
    code.length <= STICKER_CODE_MAX_LEN &&
    STICKER_CODE_PATTERN.test(code)
  );
}

/** Generates a friendly suggested code like "meo-tet-4821" from a sticker name. */
export function suggestStickerCode(name: string): string {
  const base = normalizeStickerCode(name)
    .replace(/-[0-9]+$/, '')
    .replace(/-/g, '')
    .slice(0, 14);
  const prefix = base.length >= 2 ? base : 'tet';
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${digits}`;
}

/** Generates a safe document ID for a public template matching ^[a-zA-Z0-9_-]{4,64}$. */
export function createTemplateDocId(name: string): string {
  const slug = normalizeStickerCode(name).slice(0, 28) || 'template';
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `tpl-${slug}-${ts}-${rand}`.slice(0, 64);
}

/**
 * Compresses a sticker image into a compact transparent WebP or PNG data URL
 * strictly under STICKER_IMAGE_MAX_LEN.
 */
export async function compressStickerForCloud(
  src: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(src);
  const tries = [
    { maxDim: 480, mime: 'image/webp', quality: 0.86 },
    { maxDim: 400, mime: 'image/webp', quality: 0.8 },
    { maxDim: 340, mime: 'image/webp', quality: 0.72 },
    { maxDim: 280, mime: 'image/webp', quality: 0.65 },
    { maxDim: 320, mime: 'image/png', quality: 1 },
    { maxDim: 240, mime: 'image/png', quality: 1 },
    { maxDim: 192, mime: 'image/png', quality: 1 },
  ];

  for (const attempt of tries) {
    const scale = Math.min(1, attempt.maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const width = Math.max(16, Math.round(img.naturalWidth * scale));
    const height = Math.max(16, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
    // Guard against browsers that silently fall back to PNG when WebP is unsupported
    if (
      (dataUrl.startsWith('data:image/webp;base64,') ||
        dataUrl.startsWith('data:image/png;base64,')) &&
      dataUrl.length <= STICKER_IMAGE_MAX_LEN
    ) {
      return { dataUrl, width, height };
    }
  }

  throw new Error('STICKER_TOO_LARGE');
}

/** Compresses a template thumbnail JPEG/WebP strictly under TEMPLATE_THUMB_MAX_LEN. */
export async function compressThumbnailForCloud(src: string): Promise<string> {
  if (
    src.length <= TEMPLATE_THUMB_MAX_LEN &&
    (src.startsWith('data:image/jpeg;base64,') ||
      src.startsWith('data:image/webp;base64,') ||
      src.startsWith('data:image/png;base64,'))
  ) {
    return src;
  }
  const img = await loadImageElement(src);
  for (const [maxDim, q] of [
    [420, 0.78],
    [320, 0.68],
    [260, 0.58],
  ] as const) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(32, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(32, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= TEMPLATE_THUMB_MAX_LEN) return url;
  }
  throw new Error('THUMBNAIL_TOO_LARGE');
}

async function compressEmbeddedImage(src: string, maxDim: number, quality: number): Promise<string> {
  const img = await loadImageElement(src);
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(16, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp;base64,') && webp.length < src.length) {
    return webp;
  }
  return src;
}

/**
 * Normalizes same-origin asset URLs to root-relative paths (so templates work
 * across dev, preview, and Vercel domains) and compresses heavy embedded images.
 */
async function optimizeFabricImages(
  node: unknown,
  maxDim: number,
  quality: number,
  minBytesToCompress: number
): Promise<unknown> {
  if (Array.isArray(node)) {
    const out: unknown[] = [];
    for (const item of node) {
      out.push(await optimizeFabricImages(item, maxDim, quality, minBytesToCompress));
    }
    return out;
  }
  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (v === undefined) continue;
      if ((k === 'src' || k === 'originalImageSrc') && typeof v === 'string') {
        if (v.startsWith('http://') || v.startsWith('https://')) {
          try {
            const parsed = new URL(v);
            if (
              parsed.origin === window.location.origin &&
              (parsed.pathname.startsWith('/src/assets/') ||
                parsed.pathname.startsWith('/assets/') ||
                parsed.pathname === '/tet2027-icon.svg')
            ) {
              out[k] = parsed.pathname;
              continue;
            }
          } catch {
            // keep original
          }
          out[k] = v;
          continue;
        }
        if (
          v.startsWith('data:image/') &&
          !v.startsWith('data:image/svg+xml') &&
          v.length > minBytesToCompress
        ) {
          out[k] = await compressEmbeddedImage(v, maxDim, quality);
          continue;
        }
        out[k] = v;
        continue;
      }
      out[k] = await optimizeFabricImages(v, maxDim, quality, minBytesToCompress);
    }
    return out;
  }
  return node;
}

/**
 * Encodes nested arrays (e.g. Fabric.js SVG Path commands `[['M', 0, 0]]`) as
 * native Firestore tagged maps (`{ __tuple: true, values: [...] }`) and strips
 * `undefined` / `NaN` / `Infinity` so the document saves natively without JSON.stringify.
 */
export function encodeForFirestore(value: unknown, insideArray = false): unknown {
  if (value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (Array.isArray(value)) {
    const encodedItems = value.map((item) => encodeForFirestore(item, true));
    if (insideArray) {
      return { __tuple: true, values: encodedItems };
    }
    return encodedItems;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = encodeForFirestore(v, false);
    }
    return out;
  }
  return value;
}

/** Restores `{ __tuple: true, values: [...] }` maps back into standard JS arrays. */
export function decodeFromFirestore(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => decodeFromFirestore(item));
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (record.__tuple === true && Array.isArray(record.values) && Object.keys(record).length === 2) {
      return record.values.map((item) => decodeFromFirestore(item));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      out[k] = decodeFromFirestore(v);
    }
    return out;
  }
  return value;
}

/** Prepares a Fabric.js JSON snapshot for Firestore native Map/List storage. */
export async function prepareFabricDocForCloud(
  fabricJson: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const objects = Array.isArray(fabricJson.objects) ? fabricJson.objects : [];
  if (objects.length > TEMPLATE_MAX_OBJECTS) {
    throw new Error('TEMPLATE_TOO_MANY_OBJECTS');
  }

  for (const [maxDim, quality, minBytes] of [
    [600, 0.82, 60000],
    [420, 0.72, 24000],
    [300, 0.62, 10000],
  ] as const) {
    const optimized = (await optimizeFabricImages(
      fabricJson,
      maxDim,
      quality,
      minBytes
    )) as Record<string, unknown>;
    const encoded = encodeForFirestore({
      ...optimized,
      objects: Array.isArray(optimized.objects) ? optimized.objects : [],
    }) as Record<string, unknown>;
    const size = new Blob([JSON.stringify(encoded)]).size;
    if (size <= TEMPLATE_DOC_MAX_BYTES) {
      return encoded;
    }
  }

  throw new Error('TEMPLATE_TOO_LARGE');
}

/** Generates an unguessable request ID matching ^req-[a-z0-9]{10,24}$ (~72 bits entropy). */
export function createAiRequestId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = 'req-';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(14);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }
  while (out.length < 18) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function isValidAiRequestId(id: string): boolean {
  return id.length >= 14 && id.length <= 28 && AI_REQUEST_ID_PATTERN.test(id);
}

/** Compresses a user reference image strictly under AI_REQUEST_IMAGE_MAX_LEN. */
export async function compressReferenceImageForCloud(src: string): Promise<string> {
  if (
    src.length <= AI_REQUEST_IMAGE_MAX_LEN &&
    (src.startsWith('data:image/jpeg;base64,') ||
      src.startsWith('data:image/webp;base64,') ||
      src.startsWith('data:image/png;base64,'))
  ) {
    return src;
  }
  const img = await loadImageElement(src);
  for (const [maxDim, quality] of [
    [760, 0.82],
    [640, 0.74],
    [520, 0.66],
    [400, 0.58],
  ] as const) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(32, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(32, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,') && webp.length <= AI_REQUEST_IMAGE_MAX_LEN) {
      return webp;
    }
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= AI_REQUEST_IMAGE_MAX_LEN) {
      return jpeg;
    }
  }
  throw new Error('REF_IMAGE_TOO_LARGE');
}

/** Builds a copyable instruction template so visitors can ask ChatGPT/AI to write a rich prompt. */
export function buildChatGptMetaPrompt(opts: {
  kind: 'template' | 'sticker';
  categoryLabel?: string;
  aspectRatio?: string;
  styles: string[];
  idea: string;
  vi: boolean;
}): string {
  const ideaText = opts.idea.trim() || (opts.vi ? '(Điền ý tưởng của bạn ở đây)' : '(Your idea here)');
  const styleText =
    opts.styles.length > 0
      ? opts.styles.join(', ')
      : opts.vi
        ? 'dễ thương, tươi sáng, đậm không khí Tết Đinh Mùi 2027'
        : 'cute, bright, festive Tet 2027';

  if (opts.vi) {
    if (opts.kind === 'sticker') {
      return [
        'Hãy viết giúp mình 1 prompt thật chi tiết để tạo STICKER Tết Đinh Mùi 2027 (nền trong suốt, viền trắng gọn gàng) cho ứng dụng thiết kế Tet Creative Studio.',
        '',
        `- Ý tưởng gốc: ${ideaText}`,
        `- Phong cách mong muốn: ${styleText}`,
        '',
        'Hãy trả về theo đúng cấu trúc ngắn gọn sau để mình gửi cho người thiết kế / Admin:',
        '1. Mô tả nhân vật / vật thể chính (biểu cảm, tư thế, trang phục, phụ kiện Tết).',
        '2. Bảng màu chủ đạo & ánh sáng (nét vẽ sắc nét, dễ tách nền).',
        '3. Chữ trên sticker (nếu có, tiếng Việt có dấu rõ ràng).',
        '4. Prompt tiếng Anh (1 đoạn ngắn, tách nền trắng/trong suốt, no background, die-cut sticker style).',
      ].join('\n');
    }
    return [
      `Hãy viết giúp mình 1 prompt thật chi tiết để tạo TEMPLATE thiết kế Tết Đinh Mùi 2027 (loại: ${opts.categoryLabel || 'Thiết kế Tết'}, tỷ lệ: ${opts.aspectRatio || '1:1'}) cho ứng dụng Tet Creative Studio.`,
      '',
      `- Ý tưởng gốc: ${ideaText}`,
      `- Phong cách mong muốn: ${styleText}`,
      '',
      'Hãy trả về theo đúng cấu trúc ngắn gọn sau để mình gửi cho Admin dựng template:',
      '1. Bố cục tổng thể (nền, vị trí khung ảnh người dùng / mã QR, vị trí chữ chính - phụ).',
      '2. Bảng màu & họa tiết trang trí Tết (hoa mai, hoa đào, lì xì, bé dê 2027...).',
      '3. Nội dung chữ gợi ý (tiêu đề, câu chúc, font chữ đề xuất).',
      '4. Prompt tiếng Anh tạo ảnh nền / hình minh họa (1 đoạn rõ ràng, chừa khoảng trống cho chữ).',
    ].join('\n');
  }

  if (opts.kind === 'sticker') {
    return [
      'Write a detailed prompt to design a Tet 2027 die-cut STICKER (clean isolated background, crisp outline) for Tet Creative Studio.',
      '',
      `- Idea: ${ideaText}`,
      `- Style: ${styleText}`,
      '',
      'Return concisely in this structure:',
      '1. Main subject (pose, expression, festive outfit/props).',
      '2. Color palette & line style (easy background removal).',
      '3. Short text on sticker (if any).',
      '4. Ready-to-use image generation prompt (1 paragraph, isolated on plain white background, no clutter).',
    ].join('\n');
  }
  return [
    `Write a detailed prompt to design an editable Tet 2027 TEMPLATE (category: ${opts.categoryLabel || 'Tet design'}, aspect ratio: ${opts.aspectRatio || '1:1'}) for Tet Creative Studio.`,
    '',
    `- Idea: ${ideaText}`,
    `- Style: ${styleText}`,
    '',
    'Return concisely in this structure:',
    '1. Layout & zones (background, photo/QR placeholder, headline & caption areas).',
    '2. Color palette & festive decorations.',
    '3. Suggested copy & typography vibe.',
    '4. Ready-to-use background/illustration prompt (1 paragraph, leave clean breathing room for text).',
  ].join('\n');
}

export function isValidCatalogId(id: string): boolean {
  return CATALOG_ID_PATTERN.test(id);
}

export function normalizeHexColor(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

export function isValidHexColor(hex: string): boolean {
  return CATALOG_HEX_PATTERN.test(hex);
}

export function createCatalogId(prefix: string, name: string): string {
  const slug = normalizeStickerCode(name).slice(0, 28) || 'item';
  const rand = Math.random().toString(36).slice(2, 6);
  const candidate = `${prefix}-${slug}-${rand}`.replace(/-{2,}/g, '-').slice(0, 64);
  return candidate.length >= 4 ? candidate : `${prefix}-${rand}00`;
}

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'path',
  'circle',
  'ellipse',
  'rect',
  'polygon',
  'polyline',
  'line',
  'text',
  'tspan',
  'clippath',
  'mask',
  'title',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'fx',
  'fy',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'stroke-miterlimit',
  'opacity',
  'transform',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'id',
  'clip-path',
  'clip-rule',
  'mask',
  'text-anchor',
  'dominant-baseline',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'paint-order',
  'preserveaspectratio',
  'dx',
  'dy',
]);

const LOCAL_URL_REF = /^url\(#[-a-zA-Z0-9_]+\)$/;

function cleanSvgElement(el: Element): void {
  const attrs = Array.from(el.attributes);
  for (const attr of attrs) {
    const lower = attr.name.toLowerCase();
    const val = attr.value.trim();
    if (lower.startsWith('on') || !ALLOWED_SVG_ATTRS.has(lower)) {
      el.removeAttribute(attr.name);
      continue;
    }
    const lowerVal = val.toLowerCase();
    if (lowerVal.includes('javascript:') || lowerVal.includes('data:') || lowerVal.includes('vbscript:')) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (lowerVal.includes('url(') && !LOCAL_URL_REF.test(val)) {
      el.removeAttribute(attr.name);
    }
  }

  for (let i = el.children.length - 1; i >= 0; i -= 1) {
    const child = el.children[i];
    if (!ALLOWED_SVG_TAGS.has(child.localName.toLowerCase())) {
      child.remove();
    } else {
      cleanSvgElement(child);
    }
  }
}

/**
 * Parses and sanitizes inline SVG markup using strict tag and attribute allowlists.
 * Returns normalized `<svg ...>...</svg>` or `null` when invalid or over size limit.
 */
export function sanitizeSvgMarkup(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > CATALOG_SVG_MAX_LEN * 2) return null;
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return null;
  }

  try {
    const doc = new DOMParser().parseFromString(trimmed, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return null;
    const root = doc.documentElement;
    if (!root || root.localName.toLowerCase() !== 'svg') return null;

    cleanSvgElement(root);
    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    if (!root.getAttribute('viewBox')) {
      const w = parseFloat(root.getAttribute('width') || '200');
      const h = parseFloat(root.getAttribute('height') || '200');
      const safeW = Number.isFinite(w) && w > 0 ? w : 200;
      const safeH = Number.isFinite(h) && h > 0 ? h : 200;
      root.setAttribute('viewBox', `0 0 ${safeW} ${safeH}`);
    }

    const serialized = new XMLSerializer()
      .serializeToString(root)
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim();

    if (
      !serialized.startsWith('<svg') ||
      serialized.length < CATALOG_SVG_MIN_LEN ||
      serialized.length > CATALOG_SVG_MAX_LEN
    ) {
      return null;
    }
    if (/<\s*(script|foreignObject|iframe|object|embed|style)/i.test(serialized)) {
      return null;
    }
    if (/javascript:/i.test(serialized)) {
      return null;
    }
    return serialized;
  } catch {
    return null;
  }
}

