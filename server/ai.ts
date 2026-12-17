import { GoogleGenAI } from '@google/genai';
import express from 'express';
import type { Express, Request, Response } from 'express';

const FREE_MODEL = 'gemini-4-hydrogen';
const FALLBACK_FREE_MODEL = 'gemini-3.5-flash-lite';

const MAX_PROMPT_LEN = 2500;
const MAX_IDEA_LEN = 500;
const MAX_STYLES = 4;
const MAX_STYLE_LEN = 40;
const MAX_IMAGES = 2;
const MAX_IMAGE_DATA_URL_LEN = 2_600_000;
const MAX_SVG_LEN = 48_000;
const MAX_TEMPLATE_ELEMENTS = 26;

const DATA_URL_IMAGE_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const VALID_CATEGORIES = ['avatar', 'qr-lixi', 'people-counter', 'greeting-card', 'meme'] as const;
type ToolCategory = (typeof VALID_CATEGORIES)[number];

const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '3:4': { width: 1080, height: 1440 },
  '9:16': { width: 1080, height: 1920 },
  '4:3': { width: 1200, height: 900 },
  '16:9': { width: 1600, height: 900 },
};

const VALID_FONTS = new Set([
  'Be Vietnam Pro',
  'Baloo 2',
  'Playfair Display',
  'Lora',
  'Dancing Script',
  'Pacifico',
  'Oswald',
]);

const VALID_ROLES = new Set([
  'generic',
  'title',
  'subtitle',
  'greeting',
  'sender',
  'recipient',
  'qr',
  'people-count',
  'people-count-label',
  'avatar-slot',
  'meme-top',
  'meme-bottom',
  'meme-image',
]);

const STICKER_ASSETS: Array<{ id: string; desc: string }> = [
  { id: 'stk-hoa-mai', desc: 'hoa mai vàng 5 cánh' },
  { id: 'stk-hoa-dao', desc: 'hoa đào hồng' },
  { id: 'stk-den-long', desc: 'đèn lồng đỏ treo' },
  { id: 'stk-bao-lixi', desc: 'bao lì xì đỏ vàng' },
  { id: 'stk-banh-chung', desc: 'bánh chưng xanh' },
  { id: 'stk-dua-hau', desc: 'dưa hấu đỏ' },
  { id: 'stk-thoi-vang', desc: 'thỏi vàng tài lộc' },
  { id: 'stk-dong-xu', desc: 'đồng xu cổ vàng' },
  { id: 'stk-quat-do', desc: 'quạt giấy đỏ truyền thống' },
  { id: 'stk-phao-hoa', desc: 'pháo hoa rực rỡ' },
  { id: 'stk-con-dau-tet', desc: 'ấn triện con dấu Tết đỏ' },
  { id: 'stk-chu-phuc', desc: 'chữ Phúc tròn đỏ vàng' },
  { id: 'stk-chu-loc', desc: 'chữ Lộc tròn đỏ vàng' },
  { id: 'stk-chu-an', desc: 'chữ An tròn đỏ vàng' },
  { id: 'stk-non-la', desc: 'nón lá Việt Nam' },
  { id: 'stk-dau-lan', desc: 'đầu lân múa lân cute' },
];

const DECORATION_ASSETS: Array<{ id: string; desc: string }> = [
  { id: 'dec-canh-mai', desc: 'cành hoa mai vàng góc (tỷ lệ ngang ~1.6:1)' },
  { id: 'dec-canh-dao', desc: 'cành hoa đào hồng góc (tỷ lệ ngang ~1.6:1)' },
  { id: 'dec-may-vang', desc: 'mây vàng uốn lượn (ngang ~2.2:1)' },
  { id: 'dec-may-kem', desc: 'mây kem trắng uốn lượn (ngang ~2.2:1)' },
  { id: 'dec-goc-truyen-thong', desc: 'họa tiết góc khung vuông truyền thống (1:1)' },
  { id: 'dec-khung-tron-vang', desc: 'vòng tròn hoa văn vàng (1:1)' },
  { id: 'dec-khung-bat-giac', desc: 'khung bát giác vàng cổ điển (1:1)' },
  { id: 'dec-duong-ke-vang', desc: 'đường kẻ phân cách vàng (ngang ~10:1)' },
  { id: 'dec-song-nuoc', desc: 'họa tiết sóng thủy ba chân trang (ngang ~5.5:1)' },
  { id: 'dec-ruy-bang-do', desc: 'ruy-băng đỏ chứa tiêu đề (ngang ~4.6:1)' },
  { id: 'dec-vong-hao-quang', desc: 'tia hào quang tròn (1:1, nên opacity 0.25-0.45)' },
  { id: 'dec-day-den', desc: 'dây đèn lồng trang trí mép trên (ngang ~5:1)' },
];

const VALID_STICKER_IDS = new Set(STICKER_ASSETS.map((a) => a.id));
const VALID_DECORATION_IDS = new Set(DECORATION_ASSETS.map((a) => a.id));

const SAMPLE_IMAGES: Record<string, { path: string; desc: string }> = {
  catLixi: {
    path: '/src/assets/images/avatar_cat_lixi_1797492582750.jpg',
    desc: 'mèo cute cầm bao lì xì xin lì xì',
  },
  catAodo: {
    path: '/src/assets/images/avatar_cat_aodo_1797492584790.jpg',
    desc: 'mèo cute mặc áo dài đỏ Tết',
  },
  catSunglasses: {
    path: '/src/assets/images/avatar_cat_sunglasses_1797492585555.jpg',
    desc: 'mèo ngầu đeo kính râm đón Tết',
  },
  goatFireworks: {
    path: '/src/assets/images/avatar_goat_fireworks_1797492585862.jpg',
    desc: 'bé dê cute 2027 cầm pháo hoa',
  },
  goatBanhChung: {
    path: '/src/assets/images/avatar_goat_banhchung_1797492588600.jpg',
    desc: 'bé dê cute 2027 ôm bánh chưng',
  },
  goatSleeping: {
    path: '/src/assets/images/avatar_goat_sleeping_1797492586435.jpg',
    desc: 'bé dê cute 2027 ngủ nướng ngày Tết',
  },
  goatIcon: {
    path: '/src/assets/images/tet2027_goat_icon_1797492059304.jpg',
    desc: 'linh vật bé dê Tết Đinh Mùi 2027 tròn dễ thương',
  },
  goatLixi: {
    path: '/src/assets/images/cute_goat_lixi_1797492061877.jpg',
    desc: 'bé dê cầm bao lì xì chúc Tết',
  },
  goatGreeting: {
    path: '/src/assets/images/cute_goat_greeting_1797492064319.jpg',
    desc: 'bé dê chúc mừng năm mới nền đỏ ấm',
  },
  goatMeme: {
    path: '/src/assets/images/cute_goat_meme_1797492061973.jpg',
    desc: 'bé dê biểu cảm meme hài hước',
  },
  goatFriends: {
    path: '/src/assets/images/cute_goat_friends_1797492062825.jpg',
    desc: 'nhóm bạn dê cute sum vầy',
  },
  portraitWoman: {
    path: '/src/assets/images/tet_portrait_woman_1797489674832.jpg',
    desc: 'ảnh chân dung nữ áo dài Tết mẫu',
  },
  portraitMan: {
    path: '/src/assets/images/tet_portrait_man_1797489676759.jpg',
    desc: 'ảnh chân dung nam áo dài Tết mẫu',
  },
  showcaseSquad: {
    path: '/src/assets/images/tet_showcase_squad_1797489678911.jpg',
    desc: 'nhóm bạn vui vẻ ngày Tết',
  },
};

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
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'id',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-miterlimit',
  'paint-order',
  'opacity',
  'transform',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'clip-path',
  'text-anchor',
  'dominant-baseline',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'dx',
  'dy',
]);

// Lightweight in-memory rate limiter per IP + optional deviceId (24 req / 5 min)
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 24;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(req: Request): boolean {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'local';
  const deviceHeader = req.headers['x-device-id'];
  const device =
    typeof deviceHeader === 'string' && /^anon-[a-z0-9-]{8,64}$/.test(deviceHeader)
      ? deviceHeader
      : '';
  const key = `${ip}:${device}`;

  const existing = rateBuckets.get(key) ?? [];
  const recent = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);

  if (rateBuckets.size > 1000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        rateBuckets.delete(k);
      }
    }
  }
  return true;
}

let cachedKey = '';
let cachedClient: GoogleGenAI | null = null;
let primaryCooldownUntil = 0;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (cachedClient && cachedKey === apiKey) return cachedClient;
  cachedKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 35_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
  return cachedClient;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function asString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseStyles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, MAX_STYLE_LEN))
    .filter(Boolean)
    .slice(0, MAX_STYLES);
}

interface ParsedImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64: string;
}

function parseImages(raw: unknown): { images: ParsedImage[]; error?: string } {
  if (raw === undefined || raw === null) return { images: [] };
  if (!Array.isArray(raw)) return { images: [], error: 'Danh sách ảnh đính kèm không hợp lệ.' };
  const images: ParsedImage[] = [];
  for (const item of raw.slice(0, MAX_IMAGES)) {
    if (typeof item !== 'string' || item.length > MAX_IMAGE_DATA_URL_LEN) {
      return { images: [], error: 'Ảnh đính kèm quá lớn (tối đa khoảng 1.8MB mỗi ảnh).' };
    }
    const match = DATA_URL_IMAGE_RE.exec(item);
    if (!match) {
      return { images: [], error: 'Chỉ hỗ trợ ảnh định dạng PNG, JPEG hoặc WebP.' };
    }
    images.push({
      mimeType: match[1] as ParsedImage['mimeType'],
      base64: match[2],
    });
  }
  return { images };
}

function sanitizeColor(val: unknown, fallback: string, allowTransparent = false): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (allowTransparent && (trimmed === 'transparent' || trimmed === 'none')) return 'transparent';
  if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  return fallback;
}

function normalizeStickerCode(raw: string): string {
  const slug = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (/^[a-z0-9]{2,24}(-[a-z0-9]{1,12})+$/.test(slug) && slug.length >= 4) {
    return slug;
  }
  const base = slug.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'tet';
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${base.length >= 2 ? base : 'tet'}-${digits}`;
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeSvgAttrValue(attr: string, value: string): boolean {
  const lower = value.toLowerCase().replace(/\s+/g, '');
  if (
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    lower.includes('data:') ||
    lower.includes('expression(') ||
    lower.includes('@import') ||
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('//')
  ) {
    return false;
  }
  if (lower.includes('url(')) {
    return /^url\(#([a-zA-Z][a-zA-Z0-9_-]{0,40})\)$/.test(value.trim());
  }
  if (attr === 'id') {
    return /^[a-zA-Z][a-zA-Z0-9_-]{0,40}$/.test(value.trim());
  }
  if (attr === 'font-family') {
    return /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(value.trim());
  }
  if (attr === 'd') {
    return /^[MmZzLlHhVvCcSsQqTtAa0-9.,eE+\-\s]+$/.test(value);
  }
  return value.length <= 4000;
}

/**
 * Strictly sanitizes AI-generated SVG markup to an allowlist of geometric,
 * gradient, clipPath, and text tags with safe presentation attributes only.
 */
function sanitizeSvgMarkup(rawSvg: string): string | null {
  if (typeof rawSvg !== 'string') return null;
  let src = rawSvg.trim();
  const startIdx = src.search(/<svg[\s>]/i);
  const endIdx = src.toLowerCase().lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;
  src = src.slice(startIdx, endIdx + 6);
  if (src.length > MAX_SVG_LEN) return null;

  // Strip comments, XML/DOCTYPE headers, and dangerous paired blocks completely
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  src = src.replace(/<\?[\s\S]*?\?>/g, '');
  src = src.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  src = src.replace(
    /<(script|foreignobject|style|iframe|object|embed|audio|video|image|use|animate|animatemotion|animatetransform|set|filter|fe[a-z0-9]+)[^>]*>[\s\S]*?<\/\1>/gi,
    ''
  );
  src = src.replace(
    /<(script|foreignobject|style|iframe|object|embed|audio|video|image|use|animate|animatemotion|animatetransform|set|filter|fe[a-z0-9]+)[^>]*\/?>/gi,
    ''
  );

  let hasRootSvg = false;
  let shapeCount = 0;

  const cleaned = src.replace(
    /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)(\/?)>/g,
    (_full, closing: string, rawTag: string, rawAttrs: string, selfClose: string) => {
      const tagLower = rawTag.toLowerCase();
      if (!ALLOWED_SVG_TAGS.has(tagLower)) return '';
      const canonicalTag =
        tagLower === 'lineargradient'
          ? 'linearGradient'
          : tagLower === 'radialgradient'
            ? 'radialGradient'
            : tagLower === 'clippath'
              ? 'clipPath'
              : tagLower;

      if (closing) {
        return `</${canonicalTag}>`;
      }

      if (
        tagLower === 'path' ||
        tagLower === 'circle' ||
        tagLower === 'ellipse' ||
        tagLower === 'rect' ||
        tagLower === 'polygon' ||
        tagLower === 'polyline' ||
        tagLower === 'line'
      ) {
        shapeCount += 1;
      }

      const keptAttrs: string[] = [];
      let sawViewBox = false;
      let sawXmlns = false;

      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let match: RegExpExecArray | null;
      while ((match = attrRe.exec(rawAttrs)) !== null) {
        const attrName = match[1];
        const attrLower = attrName.toLowerCase();
        const attrVal = (match[2] ?? match[3] ?? '').trim();
        if (attrLower.startsWith('on') || !ALLOWED_SVG_ATTRS.has(attrLower)) continue;
        if (attrLower === 'xmlns') {
          if (canonicalTag === 'svg') sawXmlns = true;
          continue;
        }
        if (!isSafeSvgAttrValue(attrLower, attrVal)) continue;

        const canonicalAttr =
          attrLower === 'viewbox'
            ? 'viewBox'
            : attrLower === 'gradientunits'
              ? 'gradientUnits'
              : attrLower === 'gradienttransform'
                ? 'gradientTransform'
                : attrLower;

        if (canonicalAttr === 'viewBox') {
          if (!/^-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?$/.test(attrVal)) {
            continue;
          }
          sawViewBox = true;
        }
        if (canonicalTag === 'svg' && (canonicalAttr === 'width' || canonicalAttr === 'height')) {
          continue;
        }
        keptAttrs.push(`${canonicalAttr}="${escapeXmlAttr(attrVal)}"`);
      }

      if (canonicalTag === 'svg') {
        hasRootSvg = true;
        if (!sawXmlns) keptAttrs.unshift('xmlns="http://www.w3.org/2000/svg"');
        else keptAttrs.unshift('xmlns="http://www.w3.org/2000/svg"');
        if (!sawViewBox) keptAttrs.push('viewBox="0 0 512 512"');
        keptAttrs.push('width="512"', 'height="512"');
      }

      const attrStr = keptAttrs.length > 0 ? ` ${keptAttrs.join(' ')}` : '';
      return `<${canonicalTag}${attrStr}${selfClose ? ' /' : ''}>`;
    }
  );

  if (!hasRootSvg || shapeCount < 2) return null;
  if (!cleaned.startsWith('<svg') || !cleaned.endsWith('</svg>')) return null;
  return cleaned;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const record = err as { status?: number; code?: number | string; message?: string } | null;
  const rawStatus = typeof record?.status === 'number' ? record.status : 0;
  const rawMsg = typeof record?.message === 'string' ? record.message : String(err ?? '');
  const upper = rawMsg.toUpperCase();

  if (
    rawStatus === 401 ||
    rawStatus === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: 403,
      message:
        'API key Gemini chưa hợp lệ hoặc chưa đủ quyền. Vui lòng kiểm tra lại GEMINI_API_KEY trong phần Settings > Secrets.',
    };
  }
  if (rawStatus === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      message:
        'Hệ thống AI miễn phí đang chạm giới hạn lượt gọi tạm thời. Bạn vui lòng đợi khoảng 1 phút rồi thử lại nhé.',
    };
  }
  if (rawStatus === 400 || upper.includes('INVALID_ARGUMENT') || upper.includes('SAFETY')) {
    return {
      status: 400,
      message:
        'Yêu cầu không thể xử lý (nội dung có thể chưa phù hợp hoặc ảnh bị lỗi). Hãy điều chỉnh mô tả rồi thử lại.',
    };
  }
  return {
    status: 502,
    message: 'Dịch vụ Gemini AI đang tạm bận. Bạn vui lòng thử lại sau vài giây.',
  };
}

function isTransientError(err: unknown): boolean {
  const record = err as { status?: number; name?: string; message?: string } | null;
  const status = typeof record?.status === 'number' ? record.status : 0;
  const name = typeof record?.name === 'string' ? record.name : '';
  const msg = typeof record?.message === 'string' ? record.message.toUpperCase() : '';
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    name.includes('Timeout') ||
    name.includes('Abort') ||
    msg.includes('TIMED OUT') ||
    msg.includes('TIMEOUT') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('OVERLOADED')
  );
}

async function runJsonInteraction<T>(params: {
  ai: GoogleGenAI;
  systemInstruction: string;
  userText: string;
  images?: ParsedImage[];
  schema: Record<string, unknown>;
  thinkingLevel: 'low' | 'medium';
}): Promise<T> {
  const input: unknown =
    params.images && params.images.length > 0
      ? [
          ...params.images.map((img) => ({
            type: 'image' as const,
            mime_type: img.mimeType,
            data: img.base64,
          })),
          { type: 'text' as const, text: params.userText },
        ]
      : params.userText;

  const now = Date.now();
  const candidates: Array<{ model: string; timeoutMs: number }> =
    now < primaryCooldownUntil
      ? [
          { model: FALLBACK_FREE_MODEL, timeoutMs: 40_000 },
          { model: FREE_MODEL, timeoutMs: 25_000 },
        ]
      : [
          { model: FREE_MODEL, timeoutMs: 18_000 },
          { model: FALLBACK_FREE_MODEL, timeoutMs: 40_000 },
        ];

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const interaction = await params.ai.interactions.create(
        {
          model: candidate.model,
          system_instruction: params.systemInstruction,
          input: input as never,
          generation_config: {
            thinking_level: params.thinkingLevel,
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: params.schema,
          } as never,
          store: false,
        },
        { timeout: candidate.timeoutMs, maxRetries: 0 } as never
      );

      const rawText = (interaction.output_text ?? '').trim();
      if (!rawText) {
        throw new Error('EMPTY_MODEL_OUTPUT');
      }
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (candidate.model === FREE_MODEL) {
        primaryCooldownUntil = 0;
      }
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err)) break;
      if (candidate.model === FREE_MODEL) {
        // Avoid stalling every subsequent request for 18s while the primary model has a brief spike
        primaryCooldownUntil = Date.now() + 90_000;
      }
    }
  }
  throw lastErr;
}

interface RawAiTemplate {
  name?: unknown;
  nameEn?: unknown;
  summary?: unknown;
  backgroundType?: unknown;
  backgroundColor?: unknown;
  gradientAngle?: unknown;
  gradientColors?: unknown;
  elements?: unknown;
}

function sanitizeTemplateOutput(
  raw: RawAiTemplate,
  opts: {
    category: ToolCategory;
    width: number;
    height: number;
    attachedImageCount: number;
  }
) {
  const name = asString(raw.name, 80) || 'Mẫu Tết AI 2027';
  const nameEn = asString(raw.nameEn, 80) || 'AI Tet 2027 Template';
  const summary = asString(raw.summary, 220) || 'Thiết kế được tạo tự động bằng Gemini AI.';

  let background:
    | string
    | { type: 'linear'; angle: number; stops: Array<{ offset: number; color: string }> } = '#D92D32';

  if (raw.backgroundType === 'linear' && Array.isArray(raw.gradientColors)) {
    const colors = raw.gradientColors
      .filter((c): c is string => typeof c === 'string' && HEX_COLOR_RE.test(c.trim()))
      .map((c) => c.trim())
      .slice(0, 3);
    if (colors.length >= 2) {
      background = {
        type: 'linear',
        angle: Math.round(clamp(Number(raw.gradientAngle ?? 160), 0, 360)),
        stops: colors.map((color, idx) => ({
          offset: Number((idx / (colors.length - 1)).toFixed(2)),
          color,
        })),
      };
    } else if (colors.length === 1) {
      background = colors[0];
    }
  } else {
    background = sanitizeColor(raw.backgroundColor, '#D92D32');
  }

  const { width: W, height: H, category, attachedImageCount } = opts;
  const rawElements = Array.isArray(raw.elements) ? raw.elements.slice(0, MAX_TEMPLATE_ELEMENTS) : [];
  const elements: Array<Record<string, unknown>> = [];

  for (let i = 0; i < rawElements.length; i += 1) {
    const item = rawElements[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const elType = typeof item.type === 'string' ? item.type : '';
    const id = `ai-el-${i + 1}`;
    const elName = asString(item.name, 40) || `Lớp ${i + 1}`;
    const roleRaw = typeof item.role === 'string' ? item.role : 'generic';
    const role = VALID_ROLES.has(roleRaw) ? roleRaw : 'generic';
    const x = Math.round(clamp(Number(item.x ?? 0), -W * 0.25, W * 1.1));
    const y = Math.round(clamp(Number(item.y ?? 0), -H * 0.25, H * 1.1));
    const opacity = Number(clamp(Number(item.opacity ?? 1), 0.08, 1).toFixed(2));
    const rotation = Math.round(clamp(Number(item.rotation ?? 0), -180, 180));

    if (elType === 'shape') {
      const shapeKind =
        item.shape === 'circle' || item.shape === 'ellipse' ? item.shape : 'rect';
      const w = Math.round(clamp(Number(item.width ?? 200), 12, W * 1.4));
      const h = Math.round(clamp(Number(item.height ?? 200), 12, H * 1.4));
      const fill = sanitizeColor(item.fill, 'transparent', true);
      const stroke =
        typeof item.stroke === 'string' && HEX_COLOR_RE.test(item.stroke.trim())
          ? item.stroke.trim()
          : undefined;
      const strokeWidth = stroke ? Math.round(clamp(Number(item.strokeWidth ?? 4), 1, 36)) : 0;
      if (fill === 'transparent' && !stroke) continue;
      const out: Record<string, unknown> = {
        id,
        type: 'shape',
        name: elName,
        role,
        shape: shapeKind,
        x,
        y,
        width: shapeKind === 'circle' ? Math.min(w, h) : w,
        height: shapeKind === 'circle' ? Math.min(w, h) : h,
        fill,
        opacity,
      };
      if (stroke) {
        out.stroke = stroke;
        out.strokeWidth = strokeWidth;
      }
      if (shapeKind === 'rect' && typeof item.rx === 'number') {
        out.rx = Math.round(clamp(item.rx, 0, Math.min(w, h) / 2));
      }
      if (item.dashed === true) {
        out.strokeDashArray = [10, 8];
      }
      if (rotation !== 0) out.rotation = rotation;
      elements.push(out);
      continue;
    }

    if (elType === 'sticker' || elType === 'decoration') {
      const assetId = typeof item.assetId === 'string' ? item.assetId.trim() : '';
      const valid = VALID_STICKER_IDS.has(assetId) || VALID_DECORATION_IDS.has(assetId);
      if (!valid) continue;
      const resolvedType = VALID_STICKER_IDS.has(assetId) ? 'sticker' : 'decoration';
      const w = Math.round(clamp(Number(item.width ?? 160), 40, W * 1.15));
      const h = Math.round(clamp(Number(item.height ?? 160), 40, H * 1.15));
      const out: Record<string, unknown> = {
        id,
        type: resolvedType,
        name: elName,
        role: 'generic',
        assetId,
        x,
        y,
        width: w,
        height: h,
        opacity,
      };
      if (rotation !== 0) out.rotation = rotation;
      elements.push(out);
      continue;
    }

    if (elType === 'image') {
      const w = Math.round(clamp(Number(item.width ?? 480), 80, W));
      const h = Math.round(clamp(Number(item.height ?? 480), 80, H));
      const clipShape =
        item.clipShape === 'circle' || item.clipShape === 'rounded' ? item.clipShape : 'none';
      const out: Record<string, unknown> = {
        id,
        type: 'image',
        name: elName,
        role:
          role === 'avatar-slot' || role === 'meme-image'
            ? role
            : category === 'avatar'
              ? 'avatar-slot'
              : category === 'meme'
                ? 'meme-image'
                : 'generic',
        x,
        y,
        width: clipShape === 'circle' ? Math.min(w, h) : w,
        height: clipShape === 'circle' ? Math.min(w, h) : h,
        clipShape,
        opacity,
      };
      if (clipShape === 'rounded') {
        out.rx = Math.round(clamp(Number(item.rx ?? 28), 0, Math.min(w, h) / 2));
      }
      const attachedIdx =
        typeof item.attachedImageIndex === 'number' && Number.isInteger(item.attachedImageIndex)
          ? item.attachedImageIndex
          : -1;
      const sampleKey = typeof item.sampleImageKey === 'string' ? item.sampleImageKey.trim() : '';

      if (attachedIdx >= 0 && attachedIdx < attachedImageCount) {
        // Placeholder token resolved on the client to the user's original data URL
        out.src = `__ATTACHED_IMAGE_${attachedIdx}__`;
      } else if (sampleKey && Object.prototype.hasOwnProperty.call(SAMPLE_IMAGES, sampleKey)) {
        out.src = SAMPLE_IMAGES[sampleKey].path;
      } else {
        out.placeholderLabel =
          asString(item.placeholderLabel, 32) ||
          (category === 'meme' ? 'Thay ảnh meme' : 'Thêm ảnh của bạn');
      }
      elements.push(out);
      continue;
    }

    if (elType === 'qr') {
      const size = Math.round(clamp(Number(item.size ?? item.width ?? 500), 180, Math.min(W, H) * 0.8));
      elements.push({
        id,
        type: 'qr',
        name: elName || 'Mã QR Lì Xì',
        role: 'qr',
        value: 'https://tetcreativestudio.app/lixi',
        x: Math.round(clamp(x, 0, Math.max(0, W - size))),
        y: Math.round(clamp(y, 0, Math.max(0, H - size))),
        size,
        showWhiteBg: true,
        borderColor: sanitizeColor(item.borderColor ?? item.stroke, '#E7B84B'),
        borderWidth: Math.round(clamp(Number(item.borderWidth ?? 8), 0, 24)),
        borderRadius: Math.round(clamp(Number(item.borderRadius ?? 24), 0, 64)),
      });
      continue;
    }

    if (elType === 'text') {
      const text = asString(item.text, 280);
      if (!text) continue;
      const fontFamilyRaw = typeof item.fontFamily === 'string' ? item.fontFamily.trim() : '';
      const fontFamily = VALID_FONTS.has(fontFamilyRaw) ? fontFamilyRaw : 'Be Vietnam Pro';
      const fontSize = Math.round(clamp(Number(item.fontSize ?? 42), 18, 160));
      const w = Math.round(clamp(Number(item.width ?? Math.round(W * 0.8)), 120, W - 24));
      const align =
        item.align === 'left' || item.align === 'right' ? item.align : 'center';
      const fontWeight =
        item.fontWeight === 'normal' || item.fontWeight === 'bold'
          ? item.fontWeight
          : typeof item.fontWeight === 'number'
            ? clamp(Math.round(item.fontWeight / 100) * 100, 400, 800)
            : 'bold';
      const out: Record<string, unknown> = {
        id,
        type: 'text',
        name: elName,
        role,
        text,
        x: Math.round(clamp(x, 12, Math.max(12, W - w))),
        y: Math.round(clamp(y, 8, Math.max(8, H - fontSize))),
        width: w,
        fontSize,
        fontFamily,
        fontWeight,
        fill: sanitizeColor(item.fill, '#FFF9F0'),
        align,
        lineHeight: Number(clamp(Number(item.lineHeight ?? 1.25), 1, 2).toFixed(2)),
        opacity,
      };
      if (typeof item.stroke === 'string' && HEX_COLOR_RE.test(item.stroke.trim())) {
        out.stroke = item.stroke.trim();
        out.strokeWidth = Math.round(clamp(Number(item.strokeWidth ?? 3), 1, 16));
      }
      if (role === 'people-count') {
        const prefix = asString(item.countPrefix, 40);
        const suffix = asString(item.countSuffix, 40) || ' thành viên';
        out.countPrefix = prefix;
        out.countSuffix = suffix;
        if (!/\d/.test(text)) {
          out.text = `${prefix}0${suffix}`;
        }
      }
      if (rotation !== 0) out.rotation = rotation;
      elements.push(out);
    }
  }

  // Ensure every category includes its essential interactive element if the model forgot it
  if (category === 'qr-lixi' && !elements.some((e) => e.type === 'qr')) {
    const size = Math.round(Math.min(W, H) * 0.48);
    elements.push({
      id: 'ai-el-qr-auto',
      type: 'qr',
      name: 'Mã QR Lì Xì',
      role: 'qr',
      value: 'https://tetcreativestudio.app/lixi',
      x: Math.round((W - size) / 2),
      y: Math.round((H - size) / 2),
      size,
      showWhiteBg: true,
      borderColor: '#E7B84B',
      borderWidth: 8,
      borderRadius: 24,
    });
  }

  if (category === 'people-counter' && !elements.some((e) => e.role === 'people-count')) {
    const bw = Math.round(W * 0.72);
    elements.push({
      id: 'ai-el-count-auto',
      type: 'text',
      name: 'Bộ đếm người',
      role: 'people-count',
      text: '0 thành viên có mặt',
      countPrefix: '',
      countSuffix: ' thành viên có mặt',
      x: Math.round((W - bw) / 2),
      y: Math.round(H * 0.84),
      width: bw,
      fontSize: 44,
      fontFamily: 'Be Vietnam Pro',
      fontWeight: 'bold',
      fill: '#E7B84B',
      align: 'center',
    });
  }

  return {
    name,
    nameEn,
    summary,
    category,
    canvasWidth: W,
    canvasHeight: H,
    background,
    elements,
  };
}

const ENHANCE_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short catchy title (max 70 chars) matching the requested language.',
    },
    prompt: {
      type: 'string',
      description:
        'Detailed, vivid design prompt ready for generating a template or sticker (80-220 words).',
    },
  },
  required: ['title', 'prompt'],
};

const TEMPLATE_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short Vietnamese template name (max 60 chars).' },
    nameEn: { type: 'string', description: 'Short English template name (max 60 chars).' },
    summary: { type: 'string', description: 'One short Vietnamese sentence describing the layout & colors.' },
    backgroundType: { type: 'string', enum: ['solid', 'linear'] },
    backgroundColor: { type: 'string', description: 'Hex color like #D92D32.' },
    gradientAngle: { type: 'number', description: 'Angle 0-360.' },
    gradientColors: {
      type: 'array',
      items: { type: 'string' },
      description: '2 or 3 hex colors for linear gradient.',
    },
    elements: {
      type: 'array',
      description: 'Ordered list of layered elements from bottom to top (6 to 16 elements).',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['shape', 'sticker', 'decoration', 'image', 'qr', 'text'] },
          name: { type: 'string', description: 'Short Vietnamese layer name.' },
          role: {
            type: 'string',
            enum: [
              'generic',
              'title',
              'subtitle',
              'greeting',
              'sender',
              'recipient',
              'qr',
              'people-count',
              'avatar-slot',
              'meme-top',
              'meme-bottom',
              'meme-image',
            ],
          },
          x: { type: 'number' },
          y: { type: 'number' },
          width: { type: 'number' },
          height: { type: 'number' },
          size: { type: 'number', description: 'Square size for qr elements.' },
          opacity: { type: 'number' },
          rotation: { type: 'number' },
          shape: { type: 'string', enum: ['rect', 'circle', 'ellipse'] },
          fill: { type: 'string', description: 'Hex color or transparent.' },
          stroke: { type: 'string', description: 'Hex color.' },
          strokeWidth: { type: 'number' },
          rx: { type: 'number', description: 'Corner radius for rect/rounded image.' },
          dashed: { type: 'boolean' },
          assetId: { type: 'string', description: 'Exact ID from the allowed sticker/decoration catalog.' },
          clipShape: { type: 'string', enum: ['circle', 'rounded', 'none'] },
          attachedImageIndex: {
            type: 'integer',
            description: '0 or 1 to embed the user attached image, omit otherwise.',
          },
          sampleImageKey: {
            type: 'string',
            description: 'Optional exact key from the built-in sample image catalog (only if no attached image fits).',
          },
          placeholderLabel: { type: 'string' },
          borderColor: { type: 'string' },
          borderWidth: { type: 'number' },
          borderRadius: { type: 'number' },
          text: { type: 'string' },
          fontFamily: {
            type: 'string',
            enum: [
              'Be Vietnam Pro',
              'Baloo 2',
              'Playfair Display',
              'Lora',
              'Dancing Script',
              'Pacifico',
              'Oswald',
            ],
          },
          fontSize: { type: 'number' },
          fontWeight: { type: 'string', enum: ['normal', 'bold'] },
          align: { type: 'string', enum: ['left', 'center', 'right'] },
          lineHeight: { type: 'number' },
          countPrefix: { type: 'string' },
          countSuffix: { type: 'string' },
        },
        required: ['type', 'x', 'y'],
      },
    },
  },
  required: ['name', 'nameEn', 'summary', 'backgroundType', 'elements'],
};

const STICKER_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short cute Vietnamese sticker name (max 45 chars).' },
    nameEn: { type: 'string', description: 'Short English sticker name (max 45 chars).' },
    suggestedCode: {
      type: 'string',
      description: 'Lowercase hyphenated code like meo-lixi-27 or de-tet-2027 (no accents).',
    },
    summary: {
      type: 'string',
      description: 'One short Vietnamese sentence describing the sticker.',
    },
    svg: {
      type: 'string',
      description:
        'Complete standalone SVG illustration string with xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" and transparent background. Use ONLY geometric/gradient/text SVG tags (g, defs, linearGradient, radialGradient, stop, path, circle, ellipse, rect, polygon, polyline, line, text, tspan, clipPath). No background rectangle covering the whole canvas.',
    },
  },
  required: ['name', 'nameEn', 'suggestedCode', 'summary', 'svg'],
};

export function registerAiRoutes(app: Express): void {
  const router = express.Router();
  router.use(express.json({ limit: '6mb' }));

  // Lightweight status check (never reveals any key material)
  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      configured: Boolean(getAiClient()),
      model: FREE_MODEL,
      tier: 'free',
    });
  });

  // 1. Expand a brief idea (plus optional reference image) into a rich design prompt
  router.post('/enhance-prompt', async (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({
        error: 'Bạn thao tác hơi nhanh. Vui lòng đợi vài phút trước khi tạo tiếp.',
      });
      return;
    }
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy kiểm tra mục Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const kind = body.kind === 'sticker' ? 'sticker' : 'template';
    const category = VALID_CATEGORIES.includes(body.category as ToolCategory)
      ? (body.category as ToolCategory)
      : 'avatar';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && body.aspectRatio in ASPECT_DIMENSIONS
        ? body.aspectRatio
        : '1:1';
    const styles = parseStyles(body.styles);
    const idea = asString(body.idea, MAX_IDEA_LEN);
    const lang = body.lang === 'en' ? 'en' : 'vi';
    const { images, error: imgErr } = parseImages(body.images);
    if (imgErr) {
      res.status(400).json({ error: imgErr });
      return;
    }

    if (!idea && images.length === 0) {
      res.status(400).json({ error: 'Hãy nhập ý tưởng ngắn hoặc đính kèm ảnh trước.' });
      return;
    }

    const systemInstruction =
      'You are a creative director for a Vietnamese Lunar New Year (Tết Đinh Mùi 2027) graphic design studio. ' +
      'Turn the user brief (and any attached reference image) into a crisp, detailed, actionable design prompt ' +
      'specifying color palette, layout/composition, main subject/mascot, festive elements, typography style, and exact Vietnamese copy. ' +
      `Reply in ${lang === 'en' ? 'English' : 'Vietnamese'}. Return valid JSON only.`;

    const userText = [
      `Target: ${kind === 'sticker' ? 'Die-cut cute sticker (transparent background, 1:1)' : `Editable ${category} template (${aspectRatio})`}`,
      styles.length > 0 ? `Preferred styles: ${styles.join(', ')}` : '',
      idea ? `User idea: ${idea}` : 'Use the attached reference image as the core inspiration.',
      images.length > 0 ? `Attached reference images: ${images.length}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const result = await runJsonInteraction<{ title?: string; prompt?: string }>({
        ai,
        systemInstruction,
        userText,
        images,
        schema: ENHANCE_SCHEMA,
        thinkingLevel: 'low',
      });
      res.json({
        title: asString(result.title, 80),
        prompt: asString(result.prompt, MAX_PROMPT_LEN),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Generate a complete editable TetTemplate JSON from prompt (+ optional 1-2 images)
  router.post('/generate-template', async (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({
        error: 'Bạn thao tác hơi nhanh. Vui lòng đợi vài phút trước khi tạo tiếp.',
      });
      return;
    }
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy kiểm tra mục Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const prompt = asString(body.prompt, MAX_PROMPT_LEN);
    if (prompt.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập mô tả prompt (tối thiểu 4 ký tự).' });
      return;
    }
    const category = VALID_CATEGORIES.includes(body.category as ToolCategory)
      ? (body.category as ToolCategory)
      : 'avatar';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && body.aspectRatio in ASPECT_DIMENSIONS
        ? body.aspectRatio
        : category === 'qr-lixi'
          ? '9:16'
          : category === 'people-counter'
            ? '4:5'
            : '1:1';
    const { width, height } = ASPECT_DIMENSIONS[aspectRatio];
    const styles = parseStyles(body.styles);
    const { images, error: imgErr } = parseImages(body.images);
    if (imgErr) {
      res.status(400).json({ error: imgErr });
      return;
    }

    const stickerCatalog = STICKER_ASSETS.map((a) => `- ${a.id}: ${a.desc}`).join('\n');
    const decoCatalog = DECORATION_ASSETS.map((a) => `- ${a.id}: ${a.desc}`).join('\n');
    const sampleCatalog = Object.entries(SAMPLE_IMAGES)
      .map(([k, v]) => `- ${k}: ${v.desc}`)
      .join('\n');

    const systemInstruction = `You are an expert Vietnamese graphic designer creating editable templates for Tet Creative Studio (Tết Đinh Mùi 2027).
Canvas coordinate system: origin (0,0) at top-left, x/y represent the TOP-LEFT corner of EVERY element (including circle, ellipse, text, image, qr, sticker, decoration).
Design rules for crisp, balanced, print-ready layouts:
- Use 7 to 15 well-layered elements (shapes & faint halos first -> borders -> image/qr -> stickers/decorations -> text on top).
- Ensure STRONG color contrast between text and the surface directly behind it (dark text on cream/light surfaces, cream/gold/white text on crimson/emerald/navy surfaces).
- Keep all text strictly inside the canvas with generous side padding (>= 48px) and NEVER overlap two text elements or put text over a QR code.
- Vietnamese diacritics are essential: write natural, cheerful Vietnamese unless the prompt explicitly asks for English.
- Choose fonts suited to the vibe:
  * Cute / chibi / playful: "Baloo 2" for headings, "Be Vietnam Pro" for body.
  * Traditional / elegant: "Playfair Display" or "Dancing Script" for headings, "Lora" or "Be Vietnam Pro" for body.
  * Bold meme / poster: "Oswald" (with thick dark stroke for classic meme text) or "Be Vietnam Pro".
- Respect category requirements:
  * avatar: circular or rounded central photo frame (role "avatar-slot", ~52-62% of min canvas side), decorative ring/border, clean title + subtitle.
  * qr-lixi: include ONE prominent square "qr" element (role "qr", size ~44-56% of width, centered) with title above and greeting/sender below.
  * people-counter: include a large clean light-colored stage rect (~70-85% width, ~50% height) for pasting member stickers, a header title/subtitle, and ONE "people-count" text element with countPrefix and countSuffix (e.g. text "0 thành viên có mặt", countPrefix "", countSuffix " thành viên có mặt").
  * greeting-card: harmonious festive card with title, recipient, greeting body (2-4 short lines), sender, delicate borders and blossoms.
  * meme: punchy top caption (role "meme-top"), prominent "meme-image" (role "meme-image", or expressive notice board if requested), and optional bottom caption (role "meme-bottom").
- Image rules:
  * If the user attached images (count > 0), you SHOULD embed attached image 0 using attachedImageIndex: 0 (and optionally 1) inside the hero image slot, AND harmonize the template palette with the image's colors!
  * If NO image is attached: if the prompt mentions a cute cat, baby goat, friends, or portrait, you may pick a matching sampleImageKey from the built-in catalog; otherwise for avatar leave sampleImageKey empty so the user gets a clean upload placeholder (or pick goatIcon/goatFireworks when cute 2027 mascot is requested).
  * NEVER invent URLs or asset IDs outside the catalogs below.

Allowed sticker assetIds:
${stickerCatalog}

Allowed decoration assetIds:
${decoCatalog}

Allowed sampleImageKeys (optional):
${sampleCatalog}

Return valid JSON only matching the schema.`;

    const userText = [
      `Category: ${category}`,
      `Canvas size: ${width} x ${height} px (aspect ratio ${aspectRatio})`,
      styles.length > 0 ? `Styles: ${styles.join(', ')}` : '',
      `Attached user images count: ${images.length}`,
      `User prompt:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const raw = await runJsonInteraction<RawAiTemplate>({
        ai,
        systemInstruction,
        userText,
        images,
        schema: TEMPLATE_SCHEMA,
        thinkingLevel: 'medium',
      });
      const template = sanitizeTemplateOutput(raw, {
        category,
        width,
        height,
        attachedImageCount: images.length,
      });
      if (template.elements.length === 0) {
        res.status(502).json({
          error: 'AI chưa tạo được bố cục hợp lệ. Bạn hãy mô tả rõ hơn một chút rồi thử lại nhé.',
        });
        return;
      }
      res.json({ template });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Generate a cute transparent vector SVG sticker from prompt (+ optional 1-2 reference images)
  router.post('/generate-sticker', async (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({
        error: 'Bạn thao tác hơi nhanh. Vui lòng đợi vài phút trước khi tạo tiếp.',
      });
      return;
    }
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy kiểm tra mục Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const prompt = asString(body.prompt, MAX_PROMPT_LEN);
    if (prompt.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập mô tả sticker (tối thiểu 3 ký tự).' });
      return;
    }
    const styles = parseStyles(body.styles);
    const { images, error: imgErr } = parseImages(body.images);
    if (imgErr) {
      res.status(400).json({ error: imgErr });
      return;
    }

    const systemInstruction = `You are a master kawaii/chibi vector illustrator designing die-cut stickers for Vietnamese Lunar New Year (Tết Đinh Mùi 2027).
Output a single rich, adorable, polished standalone SVG sticker in the "svg" JSON field:
- Root tag: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">.
- TRANSPARENT background: do NOT draw a full-canvas background rectangle.
- Center the illustration comfortably inside [48..464, 48..464] with ~48px breathing room for a sticker border.
- Wrap the main silhouette in a soft thick cream/white die-cut backing outline (or rounded silhouette shapes behind the art, stroke="#FFFDF8" stroke-width="22" stroke-linejoin="round" stroke-linecap="round") so it pops like a real printed die-cut sticker!
- Make the illustration genuinely charming and detailed (15 to 45 layered vector elements): expressive glossy eyes with white catchlights, rosy cheeks, smooth cubic/quadratic bezier curves, cohesive festive palette (warm crimson #D92D32, lucky gold #F2C14E, cream #FFF8EE, soft blush #FF9AA2, deep espresso outlines #3B231E with stroke-width 5-8), subtle linearGradient/radialGradient shading, and small sparkles/flowers/hearts around the character.
- If the prompt asks for short text/caption on the sticker (like "LÌ XÌ ĐI", "TẾT 2027", "CHỐT ĐƠN"), place it inside a clean ribbon/banner at the bottom using font-family="'Baloo 2', 'Be Vietnam Pro', sans-serif" font-weight="800" with strong contrast and thick stroke outline (paint-order="stroke").
- STRICT SAFETY: Use ONLY <svg>, <g>, <defs>, <linearGradient>, <radialGradient>, <stop>, <path>, <circle>, <ellipse>, <rect>, <polygon>, <polyline>, <line>, <text>, <tspan>, <clipPath>. Never use <script>, <style>, <image>, <use>, <filter>, <foreignObject>, animations, event handlers, or external URLs.
- Return valid JSON only matching the schema.`;

    const userText = [
      styles.length > 0 ? `Styles: ${styles.join(', ')}` : 'Style: Cute chibi vector sticker',
      images.length > 0
        ? `User attached ${images.length} reference image(s). Draw a cute vector sticker inspired by the subject, colors, and expression in the image.`
        : '',
      `Sticker prompt:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const raw = await runJsonInteraction<{
        name?: unknown;
        nameEn?: unknown;
        suggestedCode?: unknown;
        summary?: unknown;
        svg?: unknown;
      }>({
        ai,
        systemInstruction,
        userText,
        images,
        schema: STICKER_SCHEMA,
        thinkingLevel: 'medium',
      });

      const cleanSvg = sanitizeSvgMarkup(typeof raw.svg === 'string' ? raw.svg : '');
      if (!cleanSvg) {
        res.status(502).json({
          error: 'AI chưa tạo được hình sticker hợp lệ. Bạn hãy thử mô tả đơn giản hơn hoặc bấm tạo lại nhé.',
        });
        return;
      }

      const name = asString(raw.name, 60) || 'Sticker Tết AI';
      const nameEn = asString(raw.nameEn, 60) || 'AI Tet Sticker';
      const suggestedCode = normalizeStickerCode(asString(raw.suggestedCode, 40) || name);
      const summary = asString(raw.summary, 200) || 'Sticker vector được tạo bằng Gemini AI.';

      res.json({
        sticker: {
          name,
          nameEn,
          suggestedCode,
          summary,
          svg: cleanSvg,
        },
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use('/api/ai', router);
}
