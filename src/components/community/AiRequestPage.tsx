import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ClipboardCopy,
  Copy,
  Download,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  RefreshCw,
  Scissors,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import type { AppRoute } from '../../app/routes';
import {
  enhancePromptWithAi,
  generateStickerWithAi,
  generateTemplateWithAi,
  type GeneratedAiStickerResult,
  type GeneratedAiTemplateResult,
} from '../../core/ai/aiService';
import type { AiRequestAspectRatio, AiRequestKind } from '../../core/firebase/aiRequestService';
import {
  AI_REQUEST_MAX_IMAGES,
  AI_REQUEST_MAX_STYLES,
  AI_REQUEST_PROMPT_MAX_LEN,
  buildChatGptMetaPrompt,
} from '../../core/firebase/sanitize';
import { fileToDataUrl, triggerDownload } from '../../core/image-processing/imageUtils';
import { formatShortAnonymousId } from '../../core/storage/anonymousId';
import { TOOL_ORDER } from '../../data/i18n';
import type { SessionSticker, ToolCategory } from '../../types';
import { StickerStudioModal } from '../sticker/StickerStudioModal';
import { TemplateThumbnail } from '../templates/TemplateThumbnail';
import { Button } from '../ui/button';
import { PublishStickerModal, type StickerDraftForPublish } from './PublishStickerModal';

interface AiRequestPageProps {
  onNavigate: (route: AppRoute) => void;
}

const ASPECT_RATIOS: AiRequestAspectRatio[] = ['1:1', '4:5', '3:4', '9:16', '4:3', '16:9'];

const DEFAULT_RATIO_BY_CATEGORY: Record<ToolCategory, AiRequestAspectRatio> = {
  avatar: '1:1',
  'qr-lixi': '9:16',
  'people-counter': '4:5',
  'greeting-card': '4:5',
  meme: '1:1',
};

const STYLE_PRESETS = [
  { vi: 'Cute chibi', en: 'Cute chibi' },
  { vi: 'Đỏ vàng truyền thống', en: 'Traditional red & gold' },
  { vi: 'Meme hài hước', en: 'Funny meme' },
  { vi: 'Tối giản sang trọng', en: 'Minimal & elegant' },
  { vi: 'Pastel dịu mắt', en: 'Soft pastel' },
  { vi: 'Ngọc bích tài lộc', en: 'Jade prosperity' },
  { vi: 'Cổ điển Tết xưa', en: 'Vintage Tet' },
  { vi: 'Bầu trời pháo hoa', en: 'Fireworks night' },
];

const TEMPLATE_EXAMPLES = [
  {
    category: 'avatar' as ToolCategory,
    ratio: '1:1' as AiRequestAspectRatio,
    vi: 'Avatar bé dê cute cầm pháo hoa Tết 2027, nền đỏ ấm, khung tròn viền vàng và cành hoa mai',
    en: 'Cute 2027 baby goat avatar holding fireworks, warm red background, golden round frame, mai blossoms',
  },
  {
    category: 'qr-lixi' as ToolCategory,
    ratio: '9:16' as AiRequestAspectRatio,
    vi: 'Thiệp QR lì xì màu xanh ngọc bích sang trọng, chữ vàng ánh kim, lời chúc hài hước gửi hội bạn thân',
    en: 'Emerald green QR lucky money card with gold typography and a playful greeting for friends',
  },
  {
    category: 'meme' as ToolCategory,
    ratio: '1:1' as AiRequestAspectRatio,
    vi: 'Meme con mèo xin lì xì hài hước, chữ trên "Mùng 1 dịu dàng", chữ dưới "Đưa mã QR đây"',
    en: 'Funny pleading cat Tet meme with bold top and bottom captions about lucky money',
  },
];

const STICKER_EXAMPLES = [
  {
    vi: 'Bé mèo mập cute mặc áo dài đỏ cầm bao lì xì vàng, má hồng, có chữ "LÌ XÌ ĐI"',
    en: 'Chubby cute cat in a red ao dai holding a golden lucky envelope with rosy cheeks',
  },
  {
    vi: 'Bé dê trắng 2027 đội nón lá nhỏ, cười híp mắt, xung quanh có hoa mai vàng và sao nhỏ',
    en: 'Cute white 2027 baby goat wearing a tiny conical hat, smiling with yellow mai blossoms',
  },
  {
    vi: 'Miếng bánh chưng xanh có mắt tròn dễ thương đang cầm pháo hoa, chữ "TẾT 2027"',
    en: 'Adorable kawaii banh chung rice cake with shiny eyes holding a sparkler, text TET 2027',
  },
];

function formatTime(ms: number, vi: boolean): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function AiRequestPage({ onNavigate }: AiRequestPageProps) {
  const { t, lang } = useI18n();
  const {
    anonymousId,
    stickers,
    aiTemplates,
    addSticker,
    removeSticker,
    addAiTemplate,
    removeAiTemplate,
  } = useSessionAssets();
  const { notify } = useToast();
  const vi = lang === 'vi';

  const [tab, setTab] = useState<'create' | 'history'>('create');

  // Form state
  const [kind, setKind] = useState<AiRequestKind>('template');
  const [category, setCategory] = useState<ToolCategory>('avatar');
  const [aspectRatio, setAspectRatio] = useState<AiRequestAspectRatio>('1:1');
  const [selectedStyles, setSelectedStyles] = useState<string[]>(['Cute chibi']);
  const [prompt, setPrompt] = useState('');
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [readingImage, setReadingImage] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMeta, setCopiedMeta] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Latest generated output
  const [templateResult, setTemplateResult] = useState<GeneratedAiTemplateResult | null>(null);
  const [stickerResult, setStickerResult] = useState<GeneratedAiStickerResult | null>(null);
  const [savedStickerIds, setSavedStickerIds] = useState<Set<string>>(() => new Set());

  // Modals for sticker refinement & publishing
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioSrc, setStudioSrc] = useState<string | null>(null);
  const [studioName, setStudioName] = useState('');
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishDraft, setPublishDraft] = useState<StickerDraftForPublish | null>(null);

  const aiStickers = useMemo(
    () => stickers.filter((s) => s.id.startsWith('ai-stk-')),
    [stickers]
  );
  const totalHistory = aiTemplates.length + aiStickers.length;

  const metaPrompt = useMemo(
    () =>
      buildChatGptMetaPrompt({
        kind,
        categoryLabel: t.tools[category].name,
        aspectRatio,
        styles: selectedStyles,
        idea: prompt.slice(0, 360),
        vi,
      }),
    [kind, category, aspectRatio, selectedStyles, prompt, vi, t.tools]
  );

  const handleCategoryChange = (next: ToolCategory) => {
    setCategory(next);
    setAspectRatio(DEFAULT_RATIO_BY_CATEGORY[next]);
  };

  const toggleStyle = (label: string) => {
    setSelectedStyles((prev) => {
      if (prev.includes(label)) return prev.filter((item) => item !== label);
      if (prev.length >= AI_REQUEST_MAX_STYLES) {
        notify(
          vi
            ? `Chọn tối đa ${AI_REQUEST_MAX_STYLES} phong cách.`
            : `Select up to ${AI_REQUEST_MAX_STYLES} styles.`,
          'info'
        );
        return prev;
      }
      return [...prev, label];
    });
  };

  const handleAddFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = AI_REQUEST_MAX_IMAGES - referenceImages.length;
    if (remaining <= 0) {
      notify(
        vi
          ? `Chỉ đính kèm tối đa ${AI_REQUEST_MAX_IMAGES} ảnh.`
          : `You can attach up to ${AI_REQUEST_MAX_IMAGES} images.`,
        'info'
      );
      return;
    }
    setReadingImage(true);
    try {
      const picked = Array.from(files).slice(0, remaining);
      const next: string[] = [];
      for (const file of picked) {
        if (!file.type.startsWith('image/')) continue;
        const res = await fileToDataUrl(file, { maxDimension: 1200 });
        next.push(res.dataUrl);
      }
      if (next.length > 0) {
        setReferenceImages((prev) => [...prev, ...next].slice(0, AI_REQUEST_MAX_IMAGES));
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : vi ? 'Lỗi đọc ảnh.' : 'Failed to read image.',
        'error'
      );
    } finally {
      setReadingImage(false);
    }
  };

  const handleCopyChatGptMeta = async () => {
    try {
      await navigator.clipboard.writeText(metaPrompt);
      setCopiedMeta(true);
      notify(
        vi
          ? 'Đã chép câu lệnh! Dán vào ChatGPT, rồi dán prompt kết quả lại ô bên trên.'
          : 'Copied! Paste into ChatGPT, then paste the returned prompt above.',
        'success'
      );
      window.setTimeout(() => setCopiedMeta(false), 2000);
    } catch {
      notify(vi ? 'Không thể sao chép tự động.' : 'Could not copy automatically.', 'error');
    }
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim() && referenceImages.length === 0) {
      notify(
        vi
          ? 'Hãy nhập ý tưởng ngắn hoặc thêm 1 ảnh trước khi nhờ AI viết prompt.'
          : 'Enter a brief idea or attach an image first.',
        'info'
      );
      return;
    }
    setErrorMsg(null);
    setEnhancing(true);
    try {
      const res = await enhancePromptWithAi({
        kind,
        category,
        aspectRatio,
        styles: selectedStyles,
        idea: prompt.trim(),
        images: referenceImages,
        lang,
      });
      if (res.prompt) {
        setPrompt(res.prompt.slice(0, AI_REQUEST_PROMPT_MAX_LEN));
        notify(
          vi ? 'AI đã mở rộng prompt chi tiết hơn!' : 'Prompt expanded with AI!',
          'success'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : vi
            ? 'Không thể mở rộng prompt lúc này.'
            : 'Could not enhance prompt right now.'
      );
    } finally {
      setEnhancing(false);
    }
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (cleanPrompt.length < 4) {
      setErrorMsg(
        vi
          ? 'Vui lòng nhập mô tả (tối thiểu 4 ký tự) hoặc chọn 1 gợi ý nhanh.'
          : 'Please enter a prompt (at least 4 characters) or pick a quick example.'
      );
      return;
    }

    setErrorMsg(null);
    setGenerating(true);

    try {
      if (kind === 'template') {
        const res = await generateTemplateWithAi({
          prompt: cleanPrompt,
          category,
          aspectRatio,
          styles: selectedStyles,
          images: referenceImages,
        });
        setTemplateResult(res);
        setStickerResult(null);
        await addAiTemplate({
          id: res.template.id,
          prompt: cleanPrompt,
          summary: res.summary,
          template: res.template,
          createdAt: Date.now(),
        });
        notify(vi ? 'AI đã tạo xong template!' : 'Template generated!', 'success');
      } else {
        const res = await generateStickerWithAi({
          prompt: cleanPrompt,
          styles: selectedStyles,
          images: referenceImages,
        });
        setStickerResult(res);
        setTemplateResult(null);
        notify(vi ? 'AI đã tạo xong sticker!' : 'Sticker generated!', 'success');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : vi
            ? 'Không thể tạo bằng AI lúc này. Vui lòng thử lại.'
            : 'AI generation failed. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveGeneratedSticker = async (stk: GeneratedAiStickerResult) => {
    const already = stickers.some((s) => s.id === stk.id) || savedStickerIds.has(stk.id);
    if (already) return;
    const record: SessionSticker = {
      id: stk.id,
      name: stk.name,
      dataUrl: stk.pngDataUrl,
      originalDataUrl: stk.pngDataUrl,
      width: stk.width,
      height: stk.height,
      hasTransparentBg: true,
      borderWidth: 0,
      shadowEnabled: false,
      createdAt: Date.now(),
    };
    await addSticker(record);
    setSavedStickerIds((prev) => new Set(prev).add(stk.id));
    notify(
      vi ? 'Đã lưu sticker vào kho trên máy này!' : 'Saved sticker to your device bank!',
      'success'
    );
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      // ignore
    }
  };

  const openPublishSticker = (name: string, imageSrc: string, suggestedCode?: string) => {
    setPublishDraft({
      name,
      imageSrc,
      hasTransparentBg: true,
      suggestedCode,
    });
    setPublishOpen(true);
  };

  const openStickerStudio = (src: string, name: string) => {
    setStudioSrc(src);
    setStudioName(name);
    setStudioOpen(true);
  };

  const isCurrentStickerSaved = Boolean(
    stickerResult &&
      (savedStickerIds.has(stickerResult.id) || stickers.some((s) => s.id === stickerResult.id))
  );

  return (
    <div className="min-h-[78vh] bg-[#FFFBF4] py-10 text-[#2B211E] lg:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C22B30]">
              <Wand2 className="h-3.5 w-3.5" />
              {vi ? 'Gemini AI miễn phí · Tự động thiết kế' : 'Free Gemini AI · Instant Generator'}
            </p>
            <h1 className="mt-1.5 font-cute text-3xl font-extrabold tracking-tight sm:text-4xl">
              {vi ? 'Tạo Template & Sticker bằng AI' : 'Create Templates & Stickers with AI'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5D55] sm:text-base">
              {vi
                ? 'Nhập ý tưởng hoặc dán prompt viết từ ChatGPT (kèm ảnh nếu có) — AI sẽ tự dựng ngay template chỉnh sửa từng lớp hoặc sticker vector nền trong suốt.'
                : 'Enter an idea or paste a prompt from ChatGPT (with optional images) — AI instantly builds an editable layered template or transparent vector sticker.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#F0DCC7] bg-white p-1">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                tab === 'create'
                  ? 'bg-[#D92D32] text-white'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              {vi ? 'Tạo mới bằng AI' : 'Generate'}
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                tab === 'history'
                  ? 'bg-[#D92D32] text-white'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              {vi ? 'Đã tạo trên máy này' : 'Saved on device'} ({totalHistory})
            </button>
          </div>
        </div>

        {tab === 'create' ? (
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left column: Prompt & Controls */}
            <form
              onSubmit={(e) => void handleGenerate(e)}
              className="flex flex-col gap-4 rounded-[24px] border border-[#F0DCC7] bg-white p-6 lg:col-span-5"
            >
              {/* Kind switch */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi ? 'Bạn muốn AI tạo gì?' : 'What should AI create?'}
                </label>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setKind('template');
                      setErrorMsg(null);
                    }}
                    className={`rounded-lg py-2 transition-colors cursor-pointer ${
                      kind === 'template'
                        ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    {vi ? 'Template thiết kế' : 'Editable template'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setKind('sticker');
                      setErrorMsg(null);
                    }}
                    className={`rounded-lg py-2 transition-colors cursor-pointer ${
                      kind === 'sticker'
                        ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                        : 'text-[#6E5D55] hover:text-[#2B211E]'
                    }`}
                  >
                    Sticker PNG
                  </button>
                </div>
              </div>

              {/* Category + aspect ratio (template only) */}
              {kind === 'template' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Danh mục' : 'Category'}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => handleCategoryChange(e.target.value as ToolCategory)}
                      className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
                    >
                      {TOOL_ORDER.map((cat) => (
                        <option key={cat} value={cat}>
                          {t.tools[cat].short}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Tỷ lệ khung' : 'Aspect ratio'}
                    </label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as AiRequestAspectRatio)}
                      className="flex h-9 w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium tabular-nums text-[#252525] focus:border-[#D92D32] focus:outline-none"
                    >
                      {ASPECT_RATIOS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Style toggles */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#252525]">
                  {vi
                    ? `Phong cách (${selectedStyles.length}/${AI_REQUEST_MAX_STYLES})`
                    : `Styles (${selectedStyles.length}/${AI_REQUEST_MAX_STYLES})`}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((st) => {
                    const label = vi ? st.vi : st.en;
                    const active = selectedStyles.includes(label);
                    return (
                      <button
                        key={st.en}
                        type="button"
                        onClick={() => toggleStyle(label)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#D92D32] bg-[#FFEBE5] text-[#9F1D25]'
                            : 'border-[#EAE0D2] bg-[#FFFBF4] text-[#6E5D55] hover:border-[#D92D32]/50 hover:text-[#2B211E]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prompt input + enhance button */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi ? 'Ý tưởng hoặc prompt từ ChatGPT *' : 'Idea or ChatGPT prompt *'}
                  </label>
                  <button
                    type="button"
                    disabled={enhancing || generating}
                    onClick={() => void handleEnhancePrompt()}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#9F1D25] transition-colors hover:bg-[#FFF2E4] disabled:opacity-50 cursor-pointer"
                  >
                    {enhancing ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Wand2 className="h-3 w-3" />
                    )}
                    {enhancing
                      ? vi
                        ? 'Đang viết...'
                        : 'Writing...'
                      : vi
                        ? 'AI viết chi tiết'
                        : 'Enhance with AI'}
                  </button>
                </div>
                <textarea
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  rows={5}
                  maxLength={AI_REQUEST_PROMPT_MAX_LEN}
                  placeholder={
                    kind === 'sticker'
                      ? vi
                        ? 'Ví dụ: Bé mèo mập mặc áo dài đỏ cầm bao lì xì vàng, cười híp mắt, có chữ "LÌ XÌ ĐI"...'
                        : 'e.g. Chubby cat in red ao dai holding a golden lucky envelope...'
                      : vi
                        ? 'Ví dụ: Khung avatar tròn có bé dê 2027 cầm pháo hoa, cành hoa mai 2 bên, nền đỏ ấm, chữ "Xuân An Khang"...'
                        : 'e.g. Round avatar frame with cute 2027 baby goat, mai blossoms, warm red background...'
                  }
                  className="w-full rounded-xl border border-[#EAE0D2] bg-white p-3 text-sm leading-relaxed text-[#252525] placeholder:text-[#8E847A] focus:border-[#D92D32] focus:outline-none"
                />

                {/* Quick ChatGPT helper row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E5D55]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleCopyChatGptMeta()}
                      className="inline-flex items-center gap-1 font-medium text-[#2B211E] hover:text-[#9F1D25] hover:underline cursor-pointer"
                    >
                      {copiedMeta ? (
                        <Check className="h-3 w-3 text-emerald-700" />
                      ) : (
                        <ClipboardCopy className="h-3 w-3" />
                      )}
                      {copiedMeta
                        ? vi
                          ? 'Đã chép câu lệnh'
                          : 'Copied instruction'
                        : vi
                          ? 'Chép lệnh nhờ ChatGPT viết'
                          : 'Copy ChatGPT helper'}
                    </button>
                    <a
                      href="https://chatgpt.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#9F1D25] hover:underline"
                    >
                      {vi ? 'Mở ChatGPT' : 'Open ChatGPT'}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <span className="tabular-nums text-[#8E847A]">
                    {prompt.length}/{AI_REQUEST_PROMPT_MAX_LEN}
                  </span>
                </div>
              </div>

              {/* Starter examples */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#7A685F]">
                  {vi ? 'Thử nhanh:' : 'Try an example:'}
                </p>
                <div className="flex flex-col gap-1.5">
                  {kind === 'template'
                    ? TEMPLATE_EXAMPLES.map((ex, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setCategory(ex.category);
                            setAspectRatio(ex.ratio);
                            setPrompt(vi ? ex.vi : ex.en);
                            setErrorMsg(null);
                          }}
                          className="truncate rounded-lg border border-[#EFE3D4] bg-[#FFFBF4] px-2.5 py-1.5 text-left text-[11px] text-[#5D4E47] transition-colors hover:border-[#D92D32]/50 hover:text-[#2B211E] cursor-pointer"
                        >
                          {vi ? ex.vi : ex.en}
                        </button>
                      ))
                    : STICKER_EXAMPLES.map((ex, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setPrompt(vi ? ex.vi : ex.en);
                            setErrorMsg(null);
                          }}
                          className="truncate rounded-lg border border-[#EFE3D4] bg-[#FFFBF4] px-2.5 py-1.5 text-left text-[11px] text-[#5D4E47] transition-colors hover:border-[#D92D32]/50 hover:text-[#2B211E] cursor-pointer"
                        >
                          {vi ? ex.vi : ex.en}
                        </button>
                      ))}
                </div>
              </div>

              {/* Optional reference images */}
              <div className="space-y-2 border-t border-[#F2E6D8] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#252525]">
                    {vi
                      ? `Ảnh đi kèm (${referenceImages.length}/${AI_REQUEST_MAX_IMAGES}, tùy chọn)`
                      : `Attached images (${referenceImages.length}/${AI_REQUEST_MAX_IMAGES}, optional)`}
                  </label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleAddFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {referenceImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative h-20 w-20 overflow-hidden rounded-xl border border-[#EAE0D2] bg-[#FFF9F0]"
                    >
                      <img
                        src={src}
                        alt={`Attached ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setReferenceImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={vi ? 'Xóa ảnh' : 'Remove image'}
                        className="absolute right-1 top-1 rounded-md bg-[#252525]/75 p-1 text-white hover:bg-[#D92D32] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {referenceImages.length < AI_REQUEST_MAX_IMAGES && (
                    <button
                      type="button"
                      disabled={readingImage}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleAddFiles(e.dataTransfer.files);
                      }}
                      onClick={() => fileRef.current?.click()}
                      className="flex h-20 w-32 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#D8C7B4] bg-[#FFFBF4] px-2 text-center text-[11px] font-medium text-[#6E5D55] transition-colors hover:border-[#D92D32] hover:text-[#2B211E] cursor-pointer"
                    >
                      {readingImage ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#D92D32]" />
                      ) : (
                        <ImagePlus className="h-4 w-4 text-[#D92D32]" />
                      )}
                      <span>{vi ? 'Thêm ảnh' : 'Add image'}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-[#7A685F]">
                  {kind === 'template'
                    ? vi
                      ? 'Ảnh bạn tải (kể cả ảnh tạo từ ChatGPT) sẽ được AI ghép vào khung và phối màu ăn khớp.'
                      : 'Uploaded images (including ChatGPT art) are placed right into the layout with matching colors.'
                    : vi
                      ? 'AI sẽ vẽ sticker vector cute lấy cảm hứng từ ảnh này, hoặc bạn có thể tách nền trực tiếp trong Sticker Studio.'
                      : 'AI draws a cute vector sticker inspired by this image, or you can cut it out in Sticker Studio.'}
                </p>
                {kind === 'sticker' && referenceImages.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openStickerStudio(
                        referenceImages[0],
                        prompt.trim().slice(0, 36) || 'Sticker Tết'
                      )
                    }
                    className="w-full rounded-xl"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    {vi ? 'Tách nền ảnh đã tải trong Sticker Studio' : 'Cut out photo in Sticker Studio'}
                  </Button>
                )}
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-[#D92D32]/30 bg-[#D92D32]/5 p-3 text-xs leading-relaxed text-[#9F1D25]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={generating || enhancing}
                className="mt-1 w-full rounded-xl"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {generating
                  ? vi
                    ? 'AI đang thiết kế...'
                    : 'Generating with AI...'
                  : kind === 'template'
                    ? vi
                      ? 'Tạo Template bằng AI'
                      : 'Generate Template with AI'
                    : vi
                      ? 'Tạo Sticker bằng AI'
                      : 'Generate Sticker with AI'}
              </Button>
            </form>

            {/* Right column: Live AI Preview Stage */}
            <section className="flex flex-col justify-between rounded-[24px] border border-[#F0DCC7] bg-white p-6 lg:col-span-7">
              {generating ? (
                <div className="flex min-h-[460px] flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-[#FFF9F0] p-8 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-[#D92D32]" />
                  <p className="font-cute text-lg font-bold text-[#2B211E]">
                    {kind === 'template'
                      ? vi
                        ? 'Gemini AI đang dựng bố cục template...'
                        : 'Gemini AI is composing your template...'
                      : vi
                        ? 'Gemini AI đang vẽ sticker vector...'
                        : 'Gemini AI is illustrating your sticker...'}
                  </p>
                  <p className="max-w-sm text-xs leading-relaxed text-[#6E5D55]">
                    {vi
                      ? 'Thường mất khoảng 5–15 giây để phối màu, sắp xếp các lớp và chữ tiếng Việt cân đối.'
                      : 'Usually takes 5–15 seconds to balance palette, layers, and typography.'}
                  </p>
                </div>
              ) : templateResult ? (
                <div className="flex flex-1 flex-col gap-5">
                  <div className="flex min-h-[380px] flex-1 items-center justify-center rounded-2xl border border-[#EFE3D4] bg-[#F6EFE5] p-6">
                    <TemplateThumbnail
                      template={templateResult.template}
                      className="max-h-[460px] max-w-full rounded-xl shadow-[0_12px_32px_rgba(37,24,18,0.16)]"
                    />
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5D55] tabular-nums">
                        <span className="font-semibold text-[#9F1D25]">
                          {t.tools[templateResult.template.category].short}
                        </span>
                        <span>
                          {templateResult.template.canvasWidth} ×{' '}
                          {templateResult.template.canvasHeight} px ·{' '}
                          {templateResult.template.elements.length} {vi ? 'lớp' : 'layers'}
                        </span>
                      </div>
                      <h2 className="mt-1 font-cute text-2xl font-extrabold text-[#2B211E]">
                        {vi ? templateResult.template.name : templateResult.template.nameEn}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#6E5D55]">
                        {templateResult.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 border-t border-[#F2E6D8] pt-4">
                      <Button
                        size="lg"
                        variant="primary"
                        onClick={() =>
                          onNavigate({
                            page: 'editor',
                            tool: templateResult.template.category,
                            templateId: templateResult.template.id,
                          })
                        }
                        className="rounded-xl"
                      >
                        {vi ? 'Mở & chỉnh sửa ngay' : 'Open in editor'}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                      <Button
                        size="lg"
                        variant="outline"
                        disabled={generating}
                        onClick={() => void handleGenerate()}
                        className="rounded-xl"
                      >
                        <RefreshCw className="h-4 w-4" />
                        {vi ? 'Tạo bản khác' : 'Regenerate'}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : stickerResult ? (
                <div className="flex flex-1 flex-col gap-5">
                  <div className="checkerboard-bg flex min-h-[380px] flex-1 items-center justify-center rounded-2xl border border-[#EFE3D4] p-8">
                    <img
                      src={stickerResult.pngDataUrl}
                      alt={stickerResult.name}
                      referrerPolicy="no-referrer"
                      className="max-h-[340px] max-w-full object-contain drop-shadow-[0_10px_18px_rgba(37,24,18,0.16)]"
                    />
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5D55]">
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(stickerResult.suggestedCode)}
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                        >
                          {stickerResult.suggestedCode}
                          {copiedCode === stickerResult.suggestedCode ? (
                            <Check className="h-3 w-3 text-emerald-700" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-70" />
                          )}
                        </button>
                        <span className="tabular-nums">PNG · 512 × 512 px</span>
                      </div>
                      <h2 className="mt-1 font-cute text-2xl font-extrabold text-[#2B211E]">
                        {vi ? stickerResult.name : stickerResult.nameEn}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#6E5D55]">
                        {stickerResult.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#F2E6D8] pt-4">
                      <Button
                        variant={isCurrentStickerSaved ? 'secondary' : 'primary'}
                        onClick={() => void handleSaveGeneratedSticker(stickerResult)}
                        className="rounded-xl"
                      >
                        {isCurrentStickerSaved ? (
                          <BookmarkCheck className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <BookmarkPlus className="h-4 w-4" />
                        )}
                        {isCurrentStickerSaved
                          ? vi
                            ? 'Đã lưu vào kho'
                            : 'Saved to bank'
                          : vi
                            ? 'Lưu vào kho sticker'
                            : 'Save to bank'}
                      </Button>
                      <Button
                        variant="gold"
                        onClick={() =>
                          openStickerStudio(stickerResult.pngDataUrl, stickerResult.name)
                        }
                        className="rounded-xl"
                      >
                        <Scissors className="h-4 w-4" />
                        {vi ? 'Thêm viền / sửa' : 'Edit in Studio'}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          openPublishSticker(
                            stickerResult.name,
                            stickerResult.pngDataUrl,
                            stickerResult.suggestedCode
                          )
                        }
                        className="rounded-xl"
                      >
                        <Globe className="h-4 w-4" />
                        {vi ? 'Gửi công khai' : 'Publish'}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          triggerDownload(
                            stickerResult.pngDataUrl,
                            `${stickerResult.suggestedCode || 'tet-sticker'}.png`
                          )
                        }
                        className="rounded-xl"
                      >
                        <Download className="h-4 w-4" />
                        PNG
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={generating}
                        onClick={() => void handleGenerate()}
                        className="rounded-xl"
                      >
                        <RefreshCw className="h-4 w-4" />
                        {vi ? 'Tạo lại' : 'Retry'}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-[460px] flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6D6C3] bg-[#FFFBF4] p-8 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFEBE5] text-[#D92D32]">
                    <Wand2 className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 font-cute text-xl font-bold text-[#2B211E]">
                    {vi ? 'Kết quả AI sẽ hiện ngay tại đây' : 'Your AI result appears here'}
                  </h2>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-[#6E5D55]">
                    {vi
                      ? 'Ở gói Gemini miễn phí, AI tạo template chỉnh sửa đầy đủ từng lớp (nền, khung, hoa văn Tết, mã QR, chữ tiếng Việt, ghép ảnh bạn tải lên hoặc ảnh linh vật có sẵn) và vẽ sticker vector cute nền trong suốt.'
                      : 'On the free Gemini tier, AI generates fully editable layered templates (backgrounds, frames, Tet decorations, QR, Vietnamese text, plus your uploaded photo or built-in mascots) and cute transparent vector stickers.'}
                  </p>
                  <p className="mt-3 max-w-md text-[11px] leading-relaxed text-[#8E847A]">
                    {vi
                      ? 'Mẹo: Nếu muốn ảnh minh họa 3D hoặc siêu thực, bạn có thể tạo ảnh miễn phí bên ChatGPT rồi đính kèm vào ô bên trái để AI tự đóng khung thành template hoặc tách nền thành sticker.'
                      : 'Tip: For photorealistic or 3D art, generate an image in ChatGPT and attach it on the left so AI wraps it into an editable template or sticker.'}
                  </p>
                  <p className="mt-5 font-mono text-[11px] text-[#8E847A]">
                    {vi ? 'Lưu tự động theo máy:' : 'Device ID:'}{' '}
                    {formatShortAnonymousId(anonymousId)}
                  </p>
                </div>
              )}
            </section>
          </div>
        ) : (
          /* History Tab */
          <div className="mt-8 space-y-10">
            {totalHistory === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white py-16 text-center text-sm text-[#6E5D55]">
                <p>
                  {vi
                    ? 'Thiết bị này chưa lưu template hoặc sticker AI nào.'
                    : 'No AI templates or stickers saved on this device yet.'}
                </p>
                <Button size="sm" onClick={() => setTab('create')}>
                  {vi ? 'Tạo mẫu đầu tiên' : 'Create your first one'}
                </Button>
              </div>
            ) : (
              <>
                {aiTemplates.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-cute text-xl font-bold text-[#2B211E]">
                      {vi ? 'Template AI đã tạo' : 'Generated templates'} ({aiTemplates.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      {aiTemplates.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex flex-col overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white"
                        >
                          <div className="flex aspect-square items-center justify-center bg-[#F6EFE5] p-4">
                            <TemplateThumbnail
                              template={rec.template}
                              className="max-h-full max-w-full rounded-lg shadow-xs"
                            />
                          </div>
                          <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                            <div>
                              <p className="text-[11px] font-medium text-[#6E5D55] tabular-nums">
                                {t.tools[rec.template.category].short} ·{' '}
                                {formatTime(rec.createdAt, vi)}
                              </p>
                              <h3 className="mt-0.5 truncate text-sm font-semibold text-[#2B211E]">
                                {vi ? rec.template.name : rec.template.nameEn}
                              </h3>
                              <p className="mt-1 line-clamp-2 text-xs text-[#6E5D55]">
                                {rec.prompt}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 border-t border-[#F2E6D8] pt-3">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() =>
                                  onNavigate({
                                    page: 'editor',
                                    tool: rec.template.category,
                                    templateId: rec.template.id,
                                  })
                                }
                                className="flex-1 rounded-lg text-xs"
                              >
                                {vi ? 'Mở sửa' : 'Edit'}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setKind('template');
                                  setCategory(rec.template.category);
                                  setPrompt(rec.prompt);
                                  setTemplateResult({
                                    template: rec.template,
                                    summary: rec.summary,
                                  });
                                  setTab('create');
                                }}
                                className="rounded-lg text-xs"
                              >
                                {vi ? 'Dùng lại' : 'Reuse'}
                              </Button>
                              <Button
                                size="iconSm"
                                variant="ghost"
                                onClick={() => void removeAiTemplate(rec.id)}
                                aria-label={vi ? 'Xóa' : 'Delete'}
                                className="text-[#6E5D55] hover:text-[#D92D32]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {aiStickers.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-cute text-xl font-bold text-[#2B211E]">
                      {vi ? 'Sticker AI đã lưu' : 'Saved AI stickers'} ({aiStickers.length})
                    </h2>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                      {aiStickers.map((stk) => (
                        <div
                          key={stk.id}
                          className="flex flex-col overflow-hidden rounded-2xl border border-[#F0DCC7] bg-white"
                        >
                          <div className="checkerboard-bg flex aspect-square items-center justify-center p-4">
                            <img
                              src={stk.dataUrl}
                              alt={stk.name}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <div className="flex flex-col gap-2 p-3">
                            <p className="truncate text-xs font-semibold text-[#2B211E]">
                              {stk.name}
                            </p>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openStickerStudio(stk.dataUrl, stk.name)}
                                className="flex-1 rounded-lg px-2 text-[11px]"
                              >
                                <Scissors className="h-3 w-3" />
                                Studio
                              </Button>
                              <Button
                                size="iconSm"
                                variant="outline"
                                onClick={() => openPublishSticker(stk.name, stk.dataUrl)}
                                title={vi ? 'Gửi công khai' : 'Publish'}
                                aria-label={vi ? 'Gửi công khai' : 'Publish'}
                                className="rounded-lg"
                              >
                                <Globe className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="iconSm"
                                variant="ghost"
                                onClick={() => void removeSticker(stk.id)}
                                aria-label={vi ? 'Xóa' : 'Delete'}
                                className="text-[#6E5D55] hover:text-[#D92D32]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <StickerStudioModal
        open={studioOpen}
        onOpenChange={setStudioOpen}
        initialImageUrl={studioSrc}
        initialName={studioName}
        onInsertSticker={(stk) => {
          void addSticker({ ...stk, id: stk.id.startsWith('ai-stk-') ? stk.id : `ai-stk-${stk.id}` });
          notify(vi ? 'Đã lưu sticker vào kho trên máy này!' : 'Saved sticker to device!', 'success');
        }}
        onPublishSticker={(stk) =>
          openPublishSticker(stk.name, stk.dataUrl, stickerResult?.suggestedCode)
        }
      />

      <PublishStickerModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        sticker={publishDraft}
      />
    </div>
  );
}
