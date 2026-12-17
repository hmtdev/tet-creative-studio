import { AlertCircle, CheckCircle2, Globe, Loader2, RotateCcw, Scissors, Sparkles, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useSessionAssets } from '../../app/providers/SessionAssetsProvider';
import { useToast } from '../../app/providers/ToastProvider';
import {
  removeImageBackground,
  type BackgroundRemovalMethod,
} from '../../core/background-removal';
import {
  cropImageDataUrl,
  fileToDataUrl,
  renderStyledSticker,
  urlToDataUrl,
  type CropMargins,
} from '../../core/image-processing/imageUtils';
import { STUDIO_IMAGES } from '../../data/assets';
import type { SessionSticker } from '../../types';
import { createId } from '../../utils/id';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Slider } from '../ui/slider';

interface StickerStudioModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialImageUrl?: string | null;
  initialName?: string;
  onInsertSticker: (sticker: SessionSticker) => void;
  onPublishSticker?: (sticker: SessionSticker) => void;
}

const DEFAULT_CROP: CropMargins = { left: 0, right: 0, top: 0, bottom: 0 };

export function StickerStudioModal({
  open,
  onOpenChange,
  initialImageUrl,
  initialName,
  onInsertSticker,
  onPublishSticker,
}: StickerStudioModalProps) {
  const { t, lang } = useI18n();
  const { addSticker } = useSessionAssets();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [croppedUrl, setCroppedUrl] = useState<string | null>(null);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [styledPreview, setStyledPreview] = useState<{ dataUrl: string; width: number; height: number } | null>(null);

  const [crop, setCrop] = useState<CropMargins>(DEFAULT_CROP);
  const [method, setMethod] = useState<BackgroundRemovalMethod>('smart-backdrop');
  const [tolerance, setTolerance] = useState(32);
  const [feather, setFeather] = useState(4);
  const [removeEnclosedGaps, setRemoveEnclosedGaps] = useState(true);
  const [borderWidth, setBorderWidth] = useState(14);
  const [shadowEnabled, setShadowEnabled] = useState(true);
  const [stickerName, setStickerName] = useState('');

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const s = t.editor.stickerStudio;

  // Load initial image when modal opens
  useEffect(() => {
    if (!open) return;
    if (initialImageUrl) {
      setOriginalUrl(initialImageUrl);
      setCroppedUrl(initialImageUrl);
      setCutoutUrl(null);
      setCrop(DEFAULT_CROP);
      setErrorMsg(null);
      setStickerName(initialName || 'Sticker Tết');
    }
  }, [open, initialImageUrl, initialName]);

  // Re-crop whenever original image or margins change
  useEffect(() => {
    if (!originalUrl) {
      setCroppedUrl(null);
      return;
    }
    let cancelled = false;
    cropImageDataUrl(originalUrl, crop, 1024)
      .then((res) => {
        if (cancelled) return;
        setCroppedUrl(res.dataUrl);
        // Changing crop invalidates previous cutout so user never sees misaligned result
        setCutoutUrl(null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [originalUrl, crop]);

  // Render styled sticker preview (border + shadow) when cutout or cropped changes
  useEffect(() => {
    const base = cutoutUrl ?? croppedUrl;
    if (!base) {
      setStyledPreview(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      renderStyledSticker(base, {
        borderWidth,
        borderColor: '#FFFFFF',
        shadowEnabled,
      })
        .then((res) => {
          if (!cancelled) setStyledPreview(res);
        })
        .catch(() => {});
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cutoutUrl, croppedUrl, borderWidth, shadowEnabled]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await fileToDataUrl(file, { maxDimension: 1400 });
      setOriginalUrl(res.dataUrl);
      setCutoutUrl(null);
      setCrop(DEFAULT_CROP);
      setErrorMsg(null);
      setStickerName(file.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'Sticker Tết');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc ảnh.');
    }
  };

  const handleLoadSample = async (url: string, name: string) => {
    setErrorMsg(null);
    try {
      const res = await urlToDataUrl(url);
      setOriginalUrl(res.dataUrl);
      setCutoutUrl(null);
      setCrop(DEFAULT_CROP);
      setStickerName(name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải ảnh mẫu.');
    }
  };

  const handleRunRemoval = async (overrideMethod?: BackgroundRemovalMethod) => {
    const target = croppedUrl;
    if (!target) return;
    const activeMethod = overrideMethod ?? method;
    if (overrideMethod) setMethod(overrideMethod);

    setProcessing(true);
    setProgress(8);
    setErrorMsg(null);

    try {
      const res = await removeImageBackground(target, {
        method: activeMethod,
        tolerance,
        feather,
        removeEnclosedGaps,
        onProgress: (pct) => setProgress(pct),
      });
      setCutoutUrl(res.dataUrl);
    } catch (err) {
      // Never fake success or silently replace original
      setCutoutUrl(null);
      setErrorMsg(err instanceof Error ? err.message : 'Tách nền thất bại.');
    } finally {
      setProcessing(false);
    }
  };

  const buildStickerRecord = async (): Promise<SessionSticker | null> => {
    if (!originalUrl || !croppedUrl) return null;
    const base = cutoutUrl ?? croppedUrl;
    const rendered = await renderStyledSticker(base, {
      borderWidth,
      borderColor: '#FFFFFF',
      shadowEnabled,
    });
    return {
      id: createId('stk'),
      name: stickerName.trim() || 'Sticker Tết',
      dataUrl: rendered.dataUrl,
      originalDataUrl: originalUrl,
      width: rendered.width,
      height: rendered.height,
      hasTransparentBg: Boolean(cutoutUrl),
      borderWidth,
      shadowEnabled,
      createdAt: Date.now(),
    };
  };

  const handlePublish = async () => {
    const record = await buildStickerRecord();
    if (!record) return;
    await addSticker(record);
    onPublishSticker?.(record);
  };

  const handleSave = async (insertAfter: boolean) => {
    const record = await buildStickerRecord();
    if (!record) return;
    await addSticker(record);
    notify(s.saveOnly, 'success');
    if (insertAfter) {
      onInsertSticker(record);
      setOriginalUrl(null);
      setCroppedUrl(null);
      setCutoutUrl(null);
      setStyledPreview(null);
      setCrop(DEFAULT_CROP);
      setStickerName('');
      setErrorMsg(null);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{s.title}</DialogTitle>
          <DialogDescription>{s.subtitle}</DialogDescription>
        </DialogHeader>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12 editor-scroll">
          {/* Left: Preview canvas */}
          <div className="flex flex-col gap-3 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <Button size="sm" variant="primary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" />
                {s.uploadBtn}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleLoadSample(STUDIO_IMAGES.portraitWoman, 'Minh Anh')}
              >
                {s.sampleWoman}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleLoadSample(STUDIO_IMAGES.portraitMan, 'Gia Huy')}
              >
                {s.sampleMan}
              </Button>
            </div>

            <div className="checkerboard-bg relative flex min-h-[340px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2] p-4">
              {styledPreview ? (
                <img
                  src={styledPreview.dataUrl}
                  alt={stickerName || 'Sticker preview'}
                  referrerPolicy="no-referrer"
                  className="max-h-[380px] max-w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-center text-[#665E57]">
                  <Scissors className="h-8 w-8 text-[#D92D32]/60" />
                  <p className="text-sm font-medium">{s.uploadBtn}</p>
                </div>
              )}

              {processing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/88 p-6 text-center backdrop-blur-[1px]">
                  <Loader2 className="h-7 w-7 animate-spin text-[#D92D32]" />
                  <p className="text-sm font-semibold text-[#252525]">{s.removing}</p>
                  <div className="h-2 w-56 overflow-hidden rounded-full bg-[#EAE0D2]">
                    <div
                      className="h-full bg-[#D92D32] transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-xs tabular-nums text-[#665E57]">{progress}%</p>
                </div>
              )}
            </div>

            {originalUrl && (
              <div className="flex items-center justify-between text-xs text-[#665E57]">
                <span className="inline-flex items-center gap-1.5">
                  {cutoutUrl ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="font-medium text-emerald-800">{s.transparentReady}</span>
                    </>
                  ) : (
                    <span>{s.notRemovedYet}</span>
                  )}
                </span>
                {cutoutUrl && (
                  <button
                    type="button"
                    onClick={() => setCutoutUrl(null)}
                    className="font-medium text-[#9F1D25] hover:underline cursor-pointer"
                  >
                    {s.keepOriginal}
                  </button>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-[#D92D32]/35 bg-[#D92D32]/5 p-3.5 text-xs text-[#252525]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D92D32]" />
                  <div className="flex-1 space-y-2">
                    <p className="font-semibold text-[#9F1D25]">{s.errorTitle}</p>
                    <p className="leading-relaxed text-[#665E57]">{errorMsg}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => handleRunRemoval()}>
                        {s.retry}
                      </Button>
                      {method !== 'smart-backdrop' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleRunRemoval('smart-backdrop')}
                        >
                          {s.switchToSmart}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <p className="text-xs text-[#665E57]">{s.originalPreserved}</p>
          </div>

          {/* Right: Controls */}
          <div className="flex flex-col gap-5 md:col-span-5">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#252525]">{s.stickerName}</label>
              <Input
                value={stickerName}
                onChange={(e) => setStickerName(e.target.value)}
                placeholder="Minh Anh"
              />
            </div>

            {/* Crop */}
            <div className="space-y-2.5 border-t border-[#EAE0D2] pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-[#252525]">{s.cropTitle}</h4>
                <button
                  type="button"
                  onClick={() => setCrop(DEFAULT_CROP)}
                  className="inline-flex items-center gap-1 text-xs text-[#665E57] hover:text-[#252525] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  {s.cropReset}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {(['top', 'bottom', 'left', 'right'] as const).map((side) => {
                  const labelMap = {
                    top: s.cropTop,
                    bottom: s.cropBottom,
                    left: s.cropLeft,
                    right: s.cropRight,
                  };
                  return (
                    <div key={side} className="space-y-1">
                      <div className="flex justify-between text-xs text-[#665E57]">
                        <span>{labelMap[side]}</span>
                        <span className="tabular-nums">{crop[side]}%</span>
                      </div>
                      <Slider
                        value={[crop[side]]}
                        min={0}
                        max={40}
                        step={1}
                        disabled={!originalUrl || processing}
                        onValueChange={([v]) => setCrop((prev) => ({ ...prev, [side]: v }))}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Background removal mode */}
            <div className="space-y-2.5 border-t border-[#EAE0D2] pt-4">
              <h4 className="text-xs font-semibold text-[#252525]">{s.bgModeTitle}</h4>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setMethod('smart-backdrop')}
                  className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    method === 'smart-backdrop'
                      ? 'border-[#D92D32] bg-[#FFF9F0]'
                      : 'border-[#EAE0D2] bg-white hover:bg-[#FFF9F0]/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#252525]">{s.modeSmart}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#665E57]">{s.modeSmartDesc}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('ai-imgly')}
                  className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    method === 'ai-imgly'
                      ? 'border-[#D92D32] bg-[#FFF9F0]'
                      : 'border-[#EAE0D2] bg-white hover:bg-[#FFF9F0]/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#252525]">{s.modeAi}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#665E57]">{s.modeAiDesc}</p>
                </button>
              </div>

              {method === 'smart-backdrop' && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#665E57]">
                        <span>{s.tolerance}</span>
                        <span className="tabular-nums">{tolerance}</span>
                      </div>
                      <Slider
                        value={[tolerance]}
                        min={8}
                        max={75}
                        step={1}
                        onValueChange={([v]) => setTolerance(v)}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#665E57]">
                        <span>{s.feather}</span>
                        <span className="tabular-nums">{feather}</span>
                      </div>
                      <Slider
                        value={[feather]}
                        min={1}
                        max={10}
                        step={1}
                        onValueChange={([v]) => setFeather(v)}
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeEnclosedGaps}
                      onChange={(e) => setRemoveEnclosedGaps(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#D92D32]"
                    />
                    {t.nav.home === 'Trang chủ'
                      ? 'Xóa cả vùng nền kín (kẽ tay, kẽ tóc)'
                      : 'Also remove enclosed neutral gaps (e.g. arm gap)'}
                  </label>
                </div>
              )}

              <Button
                className="w-full"
                variant="gold"
                disabled={!croppedUrl || processing}
                onClick={() => handleRunRemoval()}
              >
                <Sparkles className="h-4 w-4" />
                {processing ? s.removing : s.runRemoval}
              </Button>
            </div>

            {/* Sticker styling */}
            <div className="space-y-2.5 border-t border-[#EAE0D2] pt-4">
              <h4 className="text-xs font-semibold text-[#252525]">{s.styleTitle}</h4>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#665E57]">
                  <span>{s.borderWidth}</span>
                  <span className="tabular-nums">{borderWidth} px</span>
                </div>
                <Slider
                  value={[borderWidth]}
                  min={0}
                  max={28}
                  step={2}
                  disabled={!originalUrl}
                  onValueChange={([v]) => setBorderWidth(v)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
                <input
                  type="checkbox"
                  checked={shadowEnabled}
                  onChange={(e) => setShadowEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#D92D32]"
                />
                {s.shadow}
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE0D2] bg-[#FFF9F0] px-6 py-3.5">
          {onPublishSticker ? (
            <Button
              variant="secondary"
              disabled={!originalUrl || processing}
              onClick={() => void handlePublish()}
            >
              <Globe className="h-4 w-4 text-[#9F1D25]" />
              {lang === 'vi' ? 'Gửi lên công khai' : 'Submit public'}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={!originalUrl || processing}
              onClick={() => handleSave(false)}
            >
              {s.saveOnly}
            </Button>
            <Button
              variant="primary"
              disabled={!originalUrl || processing}
              onClick={() => handleSave(true)}
            >
              {s.saveAndInsert}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
