import { ArrowLeftRight, Check, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import type { ResizeMode } from '../../core/canvas/CanvasController';
import {
  ALL_CANVAS_PRESETS,
  formatAspectRatio,
  RATIO_PRESETS,
  SOCIAL_PRESETS,
  type CanvasSizePreset,
  type SocialPlatformId,
} from '../../data/canvasSizes';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

interface CanvasSizeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canvasWidth: number;
  canvasHeight: number;
  activePresetId: string | null;
  onApplySize: (width: number, height: number, mode: ResizeMode, presetId: string | null) => void;
}

function PlatformIcon({ platform }: { platform: SocialPlatformId }) {
  switch (platform) {
    case 'avatar':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D92D32]/12 text-[#D92D32]">
          <UserRound className="h-4 w-4" />
        </span>
      );
    case 'facebook':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1877F2]/12 text-[#1877F2]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M13.5 21v-8.2h2.76l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.3-.04-1.3-.14-2.47-.14-2.45 0-4.12 1.5-4.12 4.24v2.36H7.44v3.2h2.76V21h3.3Z" />
          </svg>
        </span>
      );
    case 'tiktok':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#18181B]/10 text-[#18181B]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
          </svg>
        </span>
      );
    case 'youtube':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF0000]/12 text-[#E50914]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M21.58 7.19a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.82.42a2.5 2.5 0 0 0-1.76 1.77C2 8.76 2 12 2 12s0 3.24.42 4.81a2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.82-.42a2.5 2.5 0 0 0 1.76-1.77C22 15.24 22 12 22 12s0-3.24-.42-4.81ZM10 15.02V8.98L15.22 12 10 15.02Z" />
          </svg>
        </span>
      );
    case 'instagram':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E4405F]/12 text-[#E4405F]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.4" cy="6.6" r="1" className="fill-current stroke-none" />
          </svg>
        </span>
      );
    case 'zalo':
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0068FF]/12 text-[#0068FF]">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M12 3C6.92 3 3 6.56 3 11.1c0 2.52 1.21 4.78 3.14 6.28-.14 1.07-.59 2.34-1.26 3.12-.17.2.01.5.27.45 1.56-.3 3.16-.92 4.24-1.56.83.2 1.71.31 2.61.31 5.08 0 9-3.56 9-8.6S17.08 3 12 3Zm2.82 10.68H9.28a.72.72 0 0 1-.57-1.16l3.64-4.72H9.52a.68.68 0 0 1 0-1.36h4.98c.59 0 .93.67.57 1.14l-3.66 4.74h3.41a.68.68 0 0 1 0 1.36Z" />
          </svg>
        </span>
      );
  }
}

function RatioGlyph({ width, height, active }: { width: number; height: number; active: boolean }) {
  const maxBox = 20;
  const scale = Math.min(maxBox / width, maxBox / height);
  const w = Math.max(7, Number((width * scale).toFixed(1)));
  const h = Math.max(7, Number((height * scale).toFixed(1)));
  const x = Number(((24 - w) / 2).toFixed(1));
  const y = Number(((24 - h) / 2).toFixed(1));
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="2.2"
        strokeWidth="1.75"
        className={
          active
            ? 'fill-[#D92D32]/12 stroke-[#D92D32]'
            : 'fill-white stroke-[#7C7268]'
        }
      />
    </svg>
  );
}

export function CanvasSizeModal({
  open,
  onOpenChange,
  canvasWidth,
  canvasHeight,
  activePresetId,
  onApplySize,
}: CanvasSizeModalProps) {
  const { t, lang } = useI18n();
  const cs = t.editor.canvasSize;

  const [mode, setMode] = useState<ResizeMode>('fit');
  const [customW, setCustomW] = useState(String(canvasWidth));
  const [customH, setCustomH] = useState(String(canvasHeight));

  useEffect(() => {
    if (open) {
      setCustomW(String(canvasWidth));
      setCustomH(String(canvasHeight));
    }
  }, [open, canvasWidth, canvasHeight]);

  const hasMatchingActivePreset = Boolean(
    activePresetId &&
      ALL_CANVAS_PRESETS.some(
        (p) => p.id === activePresetId && p.width === canvasWidth && p.height === canvasHeight
      )
  );

  const isPresetActive = (preset: CanvasSizePreset) => {
    if (preset.width !== canvasWidth || preset.height !== canvasHeight) return false;
    if (hasMatchingActivePreset) return preset.id === activePresetId;
    return true;
  };

  const handlePickPreset = (preset: CanvasSizePreset) => {
    onApplySize(preset.width, preset.height, mode, preset.id);
    onOpenChange(false);
  };

  const handleApplyCustom = () => {
    const w = Math.round(Number(customW));
    const h = Math.round(Number(customH));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 200 || h < 200) return;
    onApplySize(Math.min(4096, w), Math.min(4096, h), mode, null);
    onOpenChange(false);
  };

  const handleSwap = () => {
    setCustomW(customH);
    setCustomH(customW);
  };

  const parsedW = Number(customW);
  const parsedH = Number(customH);
  const customValid =
    Number.isFinite(parsedW) &&
    Number.isFinite(parsedH) &&
    parsedW >= 200 &&
    parsedW <= 4096 &&
    parsedH >= 200 &&
    parsedH <= 4096;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{cs.title}</DialogTitle>
          <DialogDescription>
            {cs.subtitle} ({formatAspectRatio(canvasWidth, canvasHeight)} · {canvasWidth} × {canvasHeight} px)
          </DialogDescription>
        </DialogHeader>

        <div className="editor-scroll flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {/* Resize behavior */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('fit')}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                mode === 'fit'
                  ? 'border-[#D92D32] bg-[#FFF9F0]'
                  : 'border-[#EAE0D2] bg-white hover:border-[#D7CBB9]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#252525]">{cs.modeFit}</span>
                {mode === 'fit' && <Check className="h-3.5 w-3.5 text-[#D92D32]" />}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#665E57]">{cs.modeFitDesc}</p>
            </button>
            <button
              type="button"
              onClick={() => setMode('center')}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                mode === 'center'
                  ? 'border-[#D92D32] bg-[#FFF9F0]'
                  : 'border-[#EAE0D2] bg-white hover:border-[#D7CBB9]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#252525]">{cs.modeCenter}</span>
                {mode === 'center' && <Check className="h-3.5 w-3.5 text-[#D92D32]" />}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#665E57]">{cs.modeCenterDesc}</p>
            </button>
          </div>

          {/* Standard aspect ratios */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#665E57]">
              {cs.ratiosHeading}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RATIO_PRESETS.map((preset) => {
                const active = isPresetActive(preset);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePickPreset(preset)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2.5 py-2.5 text-center transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D92D32] bg-[#FFF9F0] ring-1 ring-[#D92D32]/25'
                        : 'border-[#EAE0D2] bg-white hover:border-[#D92D32]/60 hover:bg-[#FFF9F0]/60'
                    }`}
                  >
                    <RatioGlyph width={preset.width} height={preset.height} active={active} />
                    <span className="text-xs font-bold text-[#252525]">{preset.ratio}</span>
                    <span className="text-[11px] text-[#665E57]">
                      {lang === 'vi' ? preset.label : preset.labelEn}
                    </span>
                    <span className="text-[10px] tabular-nums text-[#8B8076]">
                      {preset.width} × {preset.height}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Social platforms & Avatar */}
          <section className="space-y-2.5 border-t border-[#EAE0D2] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#665E57]">
              {cs.socialHeading}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {SOCIAL_PRESETS.map((preset) => {
                const active = isPresetActive(preset);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePickPreset(preset)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D92D32] bg-[#FFF9F0] ring-1 ring-[#D92D32]/25'
                        : 'border-[#EAE0D2] bg-white hover:border-[#D92D32]/60 hover:bg-[#FFF9F0]/60'
                    }`}
                  >
                    {preset.platform && <PlatformIcon platform={preset.platform} />}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-semibold text-[#252525]">
                          {lang === 'vi' ? preset.label : preset.labelEn}
                        </span>
                        <span className="shrink-0 text-[10px] font-medium tabular-nums text-[#665E57]">
                          {preset.ratio}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[#665E57]">
                        {lang === 'vi' ? preset.sublabel : preset.sublabelEn}
                      </p>
                      <p className="text-[10px] tabular-nums text-[#8B8076]">
                        {preset.width} × {preset.height}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom dimensions */}
          <section className="space-y-2.5 border-t border-[#EAE0D2] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#665E57]">
                {cs.customHeading}
              </h3>
              {customValid && (
                <span className="text-[11px] tabular-nums text-[#665E57]">
                  {formatAspectRatio(parsedW, parsedH)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[100px] flex-1 space-y-1">
                <label htmlFor="custom-canvas-w" className="text-[11px] text-[#665E57]">
                  {cs.width} (px)
                </label>
                <Input
                  id="custom-canvas-w"
                  type="number"
                  min={200}
                  max={4096}
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customValid) handleApplyCustom();
                  }}
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={handleSwap}
                title={cs.swap}
                aria-label={cs.swap}
                className="shrink-0"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </Button>
              <div className="min-w-[100px] flex-1 space-y-1">
                <label htmlFor="custom-canvas-h" className="text-[11px] text-[#665E57]">
                  {cs.height} (px)
                </label>
                <Input
                  id="custom-canvas-h"
                  type="number"
                  min={200}
                  max={4096}
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customValid) handleApplyCustom();
                  }}
                />
              </div>
              <Button
                type="button"
                variant="primary"
                disabled={!customValid}
                onClick={handleApplyCustom}
                className="h-9 shrink-0"
              >
                {cs.apply}
              </Button>
            </div>
            {!customValid && (
              <p className="text-[11px] text-[#D92D32]">{cs.rangeHint}</p>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
