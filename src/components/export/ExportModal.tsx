import { AlertCircle, CheckCircle2, Download, ScanLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import type { ExportOptions } from '../../core/export-engine/exportEngine';
import { triggerDownload } from '../../core/image-processing/imageUtils';
import { validateQrDataUrl } from '../../core/qr-generator/qrService';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Slider } from '../ui/slider';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  designName: string;
  canvasWidth: number;
  canvasHeight: number;
  hasQr: boolean;
  onRenderExport: (options: ExportOptions) => string | null;
}

export function ExportModal({
  open,
  onOpenChange,
  designName,
  canvasWidth,
  canvasHeight,
  hasQr,
  onRenderExport,
}: ExportModalProps) {
  const { t } = useI18n();
  const ex = t.editor.exportModal;

  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [multiplier, setMultiplier] = useState<1 | 2>(1);
  const [quality, setQuality] = useState(0.92);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [qrCheck, setQrCheck] = useState<{ state: 'idle' | 'ok' | 'fail'; data?: string }>({ state: 'idle' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQrCheck({ state: 'idle' });
    const url = onRenderExport({
      format,
      multiplier: 1,
      quality,
      transparentBackground: format === 'png' && transparentBackground,
    });
    setPreviewUrl(url);
  }, [open, format, quality, transparentBackground, onRenderExport]);

  const handleVerifyQr = async () => {
    const url = onRenderExport({
      format,
      multiplier,
      quality,
      transparentBackground: format === 'png' && transparentBackground,
    });
    if (!url) return;
    const res = await validateQrDataUrl(url);
    setQrCheck(res.valid ? { state: 'ok', data: res.data } : { state: 'fail' });
  };

  const handleDownload = () => {
    setBusy(true);
    try {
      const url = onRenderExport({
        format,
        multiplier,
        quality,
        transparentBackground: format === 'png' && transparentBackground,
      });
      if (!url) return;
      const safeName = (designName || 'tet-design')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9-_ ]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .toLowerCase();
      const ext = format === 'jpeg' ? 'jpg' : 'png';
      triggerDownload(url, `${safeName || 'tet-design'}-${canvasWidth * multiplier}x${canvasHeight * multiplier}.${ext}`);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const outW = canvasWidth * multiplier;
  const outH = canvasHeight * multiplier;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{ex.title}</DialogTitle>
          <DialogDescription>{ex.subtitle}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-6 overflow-y-auto p-6 sm:grid-cols-12">
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#EAE0D2] checkerboard-bg p-4 sm:col-span-6">
            {previewUrl && (
              <img
                src={previewUrl}
                alt={designName}
                className="max-h-72 max-w-full rounded shadow-sm object-contain"
              />
            )}
            <p className="mt-3 text-xs tabular-nums text-[#665E57]">
              {outW} × {outH} px · {format.toUpperCase()}
            </p>
          </div>

          <div className="space-y-4 sm:col-span-6">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#252525]">{ex.format}</label>
              <div className="grid grid-cols-2 gap-2">
                {(['png', 'jpeg'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      format === f
                        ? 'border-[#D92D32] bg-[#FFF9F0] text-[#9F1D25]'
                        : 'border-[#EAE0D2] bg-white text-[#252525] hover:bg-[#FFF9F0]'
                    }`}
                  >
                    {f === 'jpeg' ? 'JPG' : 'PNG'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#252525]">{ex.resolution}</label>
              <div className="grid grid-cols-2 gap-2">
                {([1, 2] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMultiplier(m)}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      multiplier === m
                        ? 'border-[#D92D32] bg-[#FFF9F0] text-[#9F1D25]'
                        : 'border-[#EAE0D2] bg-white text-[#252525] hover:bg-[#FFF9F0]'
                    }`}
                  >
                    {m === 1 ? ex.standard : ex.high}
                  </button>
                ))}
              </div>
            </div>

            {format === 'jpeg' && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[#665E57]">
                  <span>{ex.quality}</span>
                  <span className="tabular-nums">{Math.round(quality * 100)}%</span>
                </div>
                <Slider
                  value={[Math.round(quality * 100)]}
                  min={50}
                  max={100}
                  step={2}
                  onValueChange={([v]) => setQuality(v / 100)}
                />
              </div>
            )}

            {format === 'png' && (
              <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
                <input
                  type="checkbox"
                  checked={transparentBackground}
                  onChange={(e) => setTransparentBackground(e.target.checked)}
                  className="h-4 w-4 accent-[#D92D32]"
                />
                {ex.transparentBg}
              </label>
            )}

            {hasQr && (
              <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
                <p className="text-xs font-semibold text-[#252525]">{ex.qrVerifyTitle}</p>
                <Button size="sm" variant="outline" className="w-full" onClick={handleVerifyQr}>
                  <ScanLine className="h-3.5 w-3.5" />
                  {ex.qrVerifyBtn}
                </Button>
                {qrCheck.state === 'ok' && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span className="break-all">{ex.qrVerifyOk} {qrCheck.data}</span>
                  </div>
                )}
                {qrCheck.state === 'fail' && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-[#D92D32]/30 bg-[#D92D32]/5 p-2 text-xs text-[#9F1D25]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D92D32]" />
                    <span>{ex.qrVerifyFail}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#EAE0D2] bg-[#FFF9F0] px-6 py-3.5">
          <Button variant="primary" disabled={busy} onClick={handleDownload}>
            <Download className="h-4 w-4" />
            {busy ? ex.exporting : ex.downloadBtn}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
