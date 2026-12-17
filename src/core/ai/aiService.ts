import type { TemplateElement, TetTemplate, ToolCategory } from '../../types';
import { createId } from '../../utils/id';
import type { AiRequestAspectRatio, AiRequestKind } from '../firebase/aiRequestService';
import { loadImageElement } from '../image-processing/imageUtils';
import { getOrCreateAnonymousId } from '../storage/anonymousId';

async function prepareImageForAi(src: string): Promise<string> {
  const img = await loadImageElement(src);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const w = Math.max(32, Math.round(img.naturalWidth * scale));
  const h = Math.max(32, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.84);
}

async function postAiJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': getOrCreateAnonymousId(),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Không thể kết nối tới máy chủ AI. Vui lòng kiểm tra mạng và thử lại.');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // non-JSON response (e.g. proxy timeout or missing backend)
  }

  if (!response.ok) {
    const serverMsg = typeof data.error === 'string' && data.error.trim() ? data.error.trim() : '';
    if (serverMsg) throw new Error(serverMsg);
    if (response.status === 404) {
      throw new Error('Chưa có máy chủ API AI cho môi trường này.');
    }
    throw new Error(`Yêu cầu AI thất bại (mã ${response.status}). Vui lòng thử lại.`);
  }

  return data as T;
}

export async function enhancePromptWithAi(params: {
  kind: AiRequestKind;
  category: ToolCategory;
  aspectRatio: AiRequestAspectRatio;
  styles: string[];
  idea: string;
  images?: string[];
  lang: 'vi' | 'en';
}): Promise<{ title: string; prompt: string }> {
  const preparedImages = params.images?.length
    ? await Promise.all(params.images.slice(0, 2).map(prepareImageForAi))
    : [];

  return postAiJson<{ title: string; prompt: string }>('/api/ai/enhance-prompt', {
    kind: params.kind,
    category: params.category,
    aspectRatio: params.aspectRatio,
    styles: params.styles,
    idea: params.idea,
    images: preparedImages,
    lang: params.lang,
  });
}

export interface GeneratedAiTemplateResult {
  template: TetTemplate;
  summary: string;
}

export async function generateTemplateWithAi(params: {
  prompt: string;
  category: ToolCategory;
  aspectRatio: AiRequestAspectRatio;
  styles: string[];
  images?: string[];
}): Promise<GeneratedAiTemplateResult> {
  const originalImages = (params.images ?? []).slice(0, 2);
  const preparedImages = originalImages.length
    ? await Promise.all(originalImages.map(prepareImageForAi))
    : [];

  const res = await postAiJson<{
    template: Omit<TetTemplate, 'id'> & { summary?: string };
  }>('/api/ai/generate-template', {
    prompt: params.prompt,
    category: params.category,
    aspectRatio: params.aspectRatio,
    styles: params.styles,
    images: preparedImages,
  });

  const rawTpl = res.template;
  if (!rawTpl || !Array.isArray(rawTpl.elements)) {
    throw new Error('Dữ liệu template trả về không hợp lệ.');
  }

  // Resolve attached image placeholder tokens back to the user's crisp local data URLs
  const resolvedElements: TemplateElement[] = rawTpl.elements.map((el) => {
    if (el.type === 'image' && typeof el.src === 'string') {
      const match = /^__ATTACHED_IMAGE_(\d)__$/.exec(el.src);
      if (match) {
        const idx = Number(match[1]);
        const localSrc = originalImages[idx];
        return localSrc ? { ...el, src: localSrc } : { ...el, src: undefined };
      }
    }
    return el;
  });

  const template: TetTemplate = {
    id: createId('ai-tpl'),
    name: rawTpl.name || 'Mẫu Tết AI 2027',
    nameEn: rawTpl.nameEn || 'AI Tet 2027 Template',
    category: rawTpl.category || params.category,
    canvasWidth: rawTpl.canvasWidth || 1080,
    canvasHeight: rawTpl.canvasHeight || 1080,
    background: rawTpl.background || '#D92D32',
    elements: resolvedElements,
  };

  return {
    template,
    summary: rawTpl.summary || 'Mẫu thiết kế được tạo tự động bằng Gemini AI.',
  };
}

function validateAndRasterizeSvgToPng(svgMarkup: string, size = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
      const root = doc.documentElement;
      if (
        !root ||
        root.nodeName.toLowerCase() !== 'svg' ||
        doc.getElementsByTagName('parsererror').length > 0
      ) {
        reject(new Error('Hình vector AI trả về không hợp lệ.'));
        return;
      }
      // Extra client-side safety guard: ensure no script or foreignObject survived
      if (
        root.querySelector('script, foreignObject, iframe, object, embed, image, use') !== null
      ) {
        reject(new Error('Hình vector AI chứa thành phần không được phép.'));
        return;
      }
      const serialized = new XMLSerializer().serializeToString(root);
      const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);

      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Trình duyệt không hỗ trợ Canvas 2D.'));
            return;
          }
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          reject(new Error('Không thể xuất ảnh PNG từ sticker AI.'));
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(blobUrl);
        reject(new Error('Không thể hiển thị sticker AI vừa tạo.'));
      };
      img.src = blobUrl;
    } catch {
      reject(new Error('Không thể xử lý hình sticker AI.'));
    }
  });
}

export interface GeneratedAiStickerResult {
  id: string;
  name: string;
  nameEn: string;
  suggestedCode: string;
  summary: string;
  pngDataUrl: string;
  width: number;
  height: number;
}

export async function generateStickerWithAi(params: {
  prompt: string;
  styles: string[];
  images?: string[];
}): Promise<GeneratedAiStickerResult> {
  const preparedImages = params.images?.length
    ? await Promise.all(params.images.slice(0, 2).map(prepareImageForAi))
    : [];

  const res = await postAiJson<{
    sticker: {
      name: string;
      nameEn: string;
      suggestedCode: string;
      summary: string;
      svg: string;
    };
  }>('/api/ai/generate-sticker', {
    prompt: params.prompt,
    styles: params.styles,
    images: preparedImages,
  });

  if (!res.sticker?.svg) {
    throw new Error('AI chưa trả về hình sticker. Hãy thử lại.');
  }

  // Wait briefly for web fonts so any sticker caption text renders crisply if present
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 400)),
    ]);
  }

  const pngDataUrl = await validateAndRasterizeSvgToPng(res.sticker.svg, 512);
  return {
    id: createId('ai-stk'),
    name: res.sticker.name || 'Sticker Tết AI',
    nameEn: res.sticker.nameEn || 'AI Tet Sticker',
    suggestedCode: res.sticker.suggestedCode || 'tet-2027',
    summary: res.sticker.summary || 'Sticker vector được tạo bằng Gemini AI.',
    pngDataUrl,
    width: 512,
    height: 512,
  };
}
